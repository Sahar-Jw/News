'use client';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { fmtDate } from '@/lib/utils';
import { tr } from '@/lib/lang';
import Link from 'next/link';
import { Center, Spinner } from '@/components/ui/ui';
import type { Doc, Result } from '@/components/site/documents-browser';
import { useDocsManage } from '@/components/site/docs-manage';
import { ProIcon } from '@/components/site/pro-icon';

/**
 * Decisions & circulars: one page with three cards side by side (decisions, circulars, laws & regulations). Each card lists its own documents in a
 * scroll area that loads more as it is scrolled; one search / filter box above filters the three of them. /documents?q=&year=&issuer=&from=&to=
 */
type Part = 'decision' | 'circular' | 'law';
const dateOk = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
const chip = (on: boolean) => `rounded-full border px-3 py-1 text-xs font-semibold transition ${on ? 'border-primary bg-primary text-white' : 'bg-white text-gray-700 hover:border-primary'}`;

/** The three cards, in reading order. Colours come from the site theme (primary / accent / secondary); the icon is the default picture of the kind. */
const COLUMNS: { key: Part; icon: string; title: string; text: string; params: Record<string, string>; subs: string[];
  band: string; tint: string; titleCls: string; ring: string }[] = [
  { key: 'decision', icon: 'scale', title: 'doc.part.decision', text: 'doc.part.decisionText', params: { kind: 'decision' }, subs: ['government', 'economic', 'members'],
    band: 'bg-primary', tint: 'bg-primary/10', titleCls: 'text-primary', ring: 'hover:border-primary' },
  { key: 'circular', icon: 'megaphone', title: 'doc.part.circular', text: 'doc.part.circularText', params: { kind: 'circular' }, subs: [],
    band: 'bg-accent', tint: 'bg-accent/15', titleCls: 'text-secondary', ring: 'hover:border-accent' },
  { key: 'law', icon: 'book', title: 'doc.part.law', text: 'doc.part.lawText', params: { kinds: 'law,guide' }, subs: ['law', 'instruction', 'regulation', 'guide'],
    band: 'bg-secondary', tint: 'bg-secondary/10', titleCls: 'text-secondary', ring: 'hover:border-secondary' },
];

function Header({ title, text }: { title: string; text?: string }) {
  return (
    <header className="mb-6 text-center">
      <h1 className="text-2xl font-extrabold text-secondary">{title}</h1>
      {text && <p className="mx-auto mt-2 max-w-2xl text-sm leading-7 text-gray-600">{text}</p>}
      <div className="mt-3 flex items-center justify-center gap-1.5" aria-hidden="true"><span className="h-1 w-10 rounded-full bg-primary" /><span className="h-1 w-2 rounded-full bg-primary/50" /><span className="h-1 w-1 rounded-full bg-primary/25" /></div>
    </header>
  );
}

interface Filters { q: string; issuer: string; from: string; to: string }

/**
 * One card of the board: its own list of documents inside a scroll area. More documents load by themselves while the list is scrolled,
 * so every document of the kind can be reached without pages. Each row: a coloured band with the default picture and the category, then
 * the title, the date and the start of the text (the document's own picture is not shown here).
 */
function BoardColumn({ col, f, rev, actions }: { col: (typeof COLUMNS)[number]; f: Filters; rev: number; actions: (d: Doc) => React.ReactNode }) {
  const { lang, t, href } = useI18n();
  const [sub, setSub] = useState('');
  const [rows, setRows] = useState<Doc[]>([]);
  const [meta, setMeta] = useState({ page: 0, totalPages: 1, total: 0 });
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const run = useRef(0); // answers of an older search never overwrite a newer one
  const q = JSON.stringify([col.key, lang, sub, f.q, f.issuer, f.from, f.to, rev]);

  const load = useCallback((page: number) => {
    const id = run.current;
    setBusy(true);
    api<Result>('/public/documents', { params: { lang, ...col.params, subtype: sub || undefined, q: f.q, issuer: f.issuer, from: f.from, to: f.to, page, limit: 15 }, cache: 'no-store' })
      .then((r) => { if (id !== run.current) return; setFailed(false); setRows((cur) => (page === 1 ? r.data : [...cur, ...r.data.filter((d) => !cur.some((c) => c.id === d.id))])); setMeta(r.meta); })
      .catch(() => { if (id === run.current) setFailed(true); })
      .finally(() => { if (id === run.current) setBusy(false); });
  }, [lang, col.params, sub, f.q, f.issuer, f.from, f.to]);

  useEffect(() => { run.current += 1; setRows([]); setMeta({ page: 0, totalPages: 1, total: 0 }); scroller.current?.scrollTo({ top: 0 }); load(1); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  // the sentinel under the last row asks for the next page when the list is scrolled to its end
  const more = meta.page > 0 && meta.page < meta.totalPages;
  useEffect(() => {
    const el = end.current; const root = scroller.current;
    if (!el || !root || !more || busy) return;
    const io = new IntersectionObserver((e) => { if (e[0]?.isIntersecting) load(meta.page + 1); }, { root, rootMargin: '160px' });
    io.observe(el);
    return () => io.disconnect();
  }, [more, busy, meta.page, load]);

  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-3xl border border-line bg-white shadow-card" aria-labelledby={`board-${col.key}`}>
      <header className={`flex items-center gap-3 px-4 py-3 text-white ${col.band}`}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20"><ProIcon name={col.icon} size={22} /></span>
        <div className="min-w-0 flex-1">
          <h2 id={`board-${col.key}`} className="truncate text-base font-extrabold leading-6">{t(col.title)}</h2>
          <p className="truncate text-xs text-white/80">{t(col.text)}</p>
        </div>
        {meta.page > 0 && <span className="rounded-full bg-white/25 px-2.5 py-0.5 text-xs font-bold" aria-label={tr('عدد الوثائق', 'Documents')}>{meta.total}</span>}
      </header>
      {col.subs.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto border-b border-line px-3 py-2 [scrollbar-width:none]" role="tablist">
          <button type="button" role="tab" aria-selected={!sub} className={chip(!sub)} onClick={() => setSub('')}>{t('faq.all')}</button>
          {col.subs.map((k) => <button key={k} type="button" role="tab" aria-selected={sub === k} className={`${chip(sub === k)} whitespace-nowrap`} onClick={() => setSub(k)}>{t(`doc.sub.${k}`)}</button>)}
        </div>
      )}
      <div ref={scroller} className="h-[30rem] space-y-3 overflow-y-auto overscroll-contain p-3 [scrollbar-width:thin] lg:h-[36rem]" tabIndex={0} aria-label={t(col.title)}>
        {rows.map((d) => (
          <article key={d.id} className={`group relative flex overflow-hidden rounded-2xl border border-line shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-lift focus-within:ring-2 focus-within:ring-primary ${col.tint} ${col.ring}`}>
            {/* the band: default picture of the kind + the category (decision type, circular, law type…) */}
            <div className={`flex w-[5.5rem] shrink-0 flex-col items-center justify-center gap-1.5 px-2 py-3 text-center text-white sm:w-24 ${col.band}`} aria-hidden="true">
              <span className="text-white/55"><ProIcon name={col.icon} size={38} /></span>
              <span className="text-[11px] font-bold leading-4">{d.subtype ? t(`doc.sub.${d.subtype}`) : t(`doc.kind.${d.kind}`)}</span>
            </div>
            <div className="min-w-0 flex-1 py-3 pe-11 ps-3">
              <h3 className={`line-clamp-2 text-[15px] font-extrabold leading-7 ${col.titleCls}`}>
                <Link href={href(`/documents/${d.id}`)} className="after:absolute after:inset-0 after:z-0 after:content-[''] focus:outline-none">{d.title}</Link>
              </h3>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs font-bold text-gray-500">
                {d.docDate && <span>{fmtDate(lang, d.docDate)}</span>}
                {d.docNumber && <span>{t('doc.number')}: <bdi dir="ltr">{d.docNumber}</bdi></span>}
              </p>
              {(d.summary || d.issuer) && <p className="mt-1 line-clamp-2 text-sm leading-6 text-gray-700">{d.summary || d.issuer}</p>}
              {actions(d) && <div className="relative z-10 mt-2">{actions(d)}</div>}
            </div>
            <span className={`absolute end-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border text-xs ${col.titleCls} border-current opacity-70 transition group-hover:opacity-100`} aria-hidden="true">{lang === 'ar' ? '←' : '→'}</span>
          </article>
        ))}
        {rows.length === 0 && !busy && <p className="py-10 text-center text-sm text-gray-500">{failed ? tr('تعذّر تحميل الوثائق، أعد المحاولة بعد قليل', 'Could not load the documents, try again shortly') : t('doc.empty')}</p>}
        {more && <div ref={end} className="h-1" aria-hidden="true" />}
        {busy && <div className="flex justify-center py-3"><Spinner /></div>}
        {failed && rows.length > 0 && <button type="button" onClick={() => load(meta.page + 1)} className="mx-auto block rounded-full border border-line bg-white px-4 py-1.5 text-xs font-bold text-primary">{tr('إعادة المحاولة', 'Try again')}</button>}
      </div>
    </section>
  );
}

/** the three cards side by side (stacked on a phone) + one search that filters all of them */
function Board() {
  const { lang, t, href } = useI18n();
  const router = useRouter();
  const sp = useSearchParams();
  const year = /^\d{4}$/.test(sp.get('year') ?? '') ? (sp.get('year') as string) : '';
  const q = sp.get('q') ?? '';
  const issuer = sp.get('issuer') ?? '';
  const from = year ? `${year}-01-01` : dateOk(sp.get('from'));
  const to = year ? `${year}-12-31` : dateOk(sp.get('to'));
  const manage = useDocsManage({});
  const [text, setText] = useState(q);
  const [years, setYears] = useState<number[]>([]);
  const [issuers, setIssuers] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  useEffect(() => { setText(q); }, [q]);
  useEffect(() => {
    api<number[]>('/public/documents/years', { params: { scope: 'official' }, cache: 'no-store' }).then((ys) => setYears([...ys].sort().reverse())).catch(() => setYears([]));
    api<string[]>('/public/documents/issuers', { params: { lang, scope: 'official' }, cache: 'no-store' }).then(setIssuers).catch(() => setIssuers([]));
  }, [lang]);
  const go = (next: Partial<{ q: string; issuer: string; year: string; from: string; to: string }>) => {
    const v = { q, issuer, year, from: sp.get('from') ?? '', to: sp.get('to') ?? '', ...next };
    const p = new URLSearchParams();
    if (v.q) p.set('q', v.q);
    if (v.issuer) p.set('issuer', v.issuer);
    if (v.year) p.set('year', v.year);
    else { if (v.from) p.set('from', v.from); if (v.to) p.set('to', v.to); }
    const qs = p.toString();
    router.push(href(`/documents${qs ? `?${qs}` : ''}`));
  };
  const filtered = !!(q || issuer || year || sp.get('from') || sp.get('to'));
  const activeCount = [issuer, year, !year && sp.get('from'), !year && sp.get('to')].filter(Boolean).length;
  const f: Filters = { q, issuer, from, to };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <Header title={t('doc.title')} text={t('doc.sectionText')} />
      {manage.bar}
      <form className="mx-auto mb-6 max-w-5xl rounded-xl border border-line bg-white p-2.5 shadow-sm" onSubmit={(e) => { e.preventDefault(); go({ q: text.trim() }); }} aria-label={t('doc.filters')}>
        <div className="flex flex-wrap items-center gap-2">
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder={t('doc.search')} aria-label={t('doc.search')} className="min-w-[12rem] flex-1 rounded-xl border border-line bg-white px-4 py-2 text-sm outline-none focus:border-primary" />
          <button type="button" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters} aria-controls="doc-filters"
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold transition ${showFilters || activeCount ? 'border-primary bg-primary/10 text-primary' : 'border-line bg-white text-secondary hover:border-primary'}`}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 5h18l-7 8v6l-4 2v-8z" /></svg>
            {t('doc.filters')}
            {activeCount > 0 && <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-white">{activeCount}</span>}
          </button>
          <button className="rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-white transition hover:brightness-110">{t('doc.searchBtn')}</button>
          {filtered && <button type="button" onClick={() => go({ q: '', issuer: '', year: '', from: '', to: '' })} className="rounded-xl px-3 py-2 text-sm font-semibold text-gray-600 hover:text-primary">{t('os.clear')}</button>}
        </div>
        {showFilters && (
          <div id="doc-filters" className="mt-3 space-y-4 border-t border-line pt-3">
            {years.length > 0 && (
              <div className="flex flex-wrap items-center gap-2" aria-label={t('doc.byYear')}>
                <span className="text-xs text-gray-500">{t('doc.byYear')}:</span>
                <button type="button" aria-pressed={!year} className={chip(!year)} onClick={() => go({ year: '' })}>{t('md.allYears')}</button>
                {years.map((y) => <button key={y} type="button" aria-pressed={year === String(y)} className={chip(year === String(y))} onClick={() => go({ year: String(y), from: '', to: '' })}>{y}</button>)}
              </div>
            )}
            <div className="grid gap-2 md:grid-cols-3">
              <label className="flex items-center gap-1.5 text-xs text-gray-500">{t('doc.from')}<input type="date" value={year ? '' : from} max={to || undefined} onChange={(e) => go({ from: e.target.value, year: '' })} className="min-w-0 flex-1 rounded-xl border border-line bg-white px-2 py-2 text-sm text-ink outline-none focus:border-primary" /></label>
              <label className="flex items-center gap-1.5 text-xs text-gray-500">{t('doc.to')}<input type="date" value={year ? '' : to} min={from || undefined} onChange={(e) => go({ to: e.target.value, year: '' })} className="min-w-0 flex-1 rounded-xl border border-line bg-white px-2 py-2 text-sm text-ink outline-none focus:border-primary" /></label>
              <select value={issuer} onChange={(e) => go({ issuer: e.target.value })} aria-label={t('doc.issuer')} className="rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-primary">
                <option value="">{t('doc.allIssuers')}</option>
                {issuers.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
            </div>
          </div>
        )}
      </form>
      {/* decisions, circulars, laws & regulations: three cards, each with its own scroll */}
      <div className="grid gap-5 lg:grid-cols-3">
        {COLUMNS.map((c) => <BoardColumn key={c.key} col={c} f={f} rev={manage.rev} actions={manage.actions} />)}
      </div>
      {manage.dialogs}
    </div>
  );
}

export function DecisionsSection() {
  return <Suspense fallback={<Center><Spinner /></Center>}><Board /></Suspense>;
}
