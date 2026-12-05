'use client';
import { useCrumbTitle } from '@/components/site/breadcrumbs';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { Center, Spinner } from '@/components/ui/ui';
import { DocResults, type Result } from '@/components/site/documents-browser';
import { useDocsManage } from '@/components/site/docs-manage';
import { ProIcon } from '@/components/site/pro-icon';

/**
 * Decisions & circulars: one section of its own with three parts, shown as tabs (decisions, circulars, laws & regulations), each with its own documents.
 *  1. Circulars: the official circulars, by date, with search and filters.
 *  2. Decisions: government decisions, commercial / economic decisions, decisions about members.
 *  3. Laws & regulations: laws, instructions, regulations and guides, each with its PDF.
 * /documents shows the section home; /documents?part=circular|decision|law opens a part (part=all searches all of them).
 */
type Part = 'circular' | 'decision' | 'law';
interface Chip { key: string; label: string; kind: string; subtype?: string }

const TAB_ORDER: Part[] = ['decision', 'circular', 'law'];
const PARTS: { key: Part; icon: string; title: string; text: string; kinds: string[] }[] = [
  { key: 'circular', icon: 'megaphone', title: 'doc.part.circular', text: 'doc.part.circularText', kinds: ['circular'] },
  { key: 'decision', icon: 'scale', title: 'doc.part.decision', text: 'doc.part.decisionText', kinds: ['decision'] },
  { key: 'law', icon: 'book', title: 'doc.part.law', text: 'doc.part.lawText', kinds: ['law', 'guide'] },
];
const CHIPS: Record<Part, Chip[]> = {
  circular: [],
  decision: [
    { key: 'government', label: 'doc.sub.government', kind: 'decision', subtype: 'government' },
    { key: 'economic', label: 'doc.sub.economic', kind: 'decision', subtype: 'economic' },
    { key: 'members', label: 'doc.sub.members', kind: 'decision', subtype: 'members' },
  ],
  law: [
    { key: 'law', label: 'doc.sub.law', kind: 'law', subtype: 'law' },
    { key: 'instruction', label: 'doc.sub.instruction', kind: 'law', subtype: 'instruction' },
    { key: 'regulation', label: 'doc.sub.regulation', kind: 'law', subtype: 'regulation' },
    { key: 'guide', label: 'doc.sub.guide', kind: 'guide' },
  ],
};
const dateOk = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
const chip = (on: boolean) => `rounded-full border px-4 py-1.5 text-sm font-semibold transition ${on ? 'border-primary bg-primary text-white' : 'bg-white text-gray-700 hover:border-primary'}`;

function Header({ title, text }: { title: string; text?: string }) {
  return (
    <header className="mb-6 text-center">
      <h1 className="text-2xl font-extrabold text-secondary">{title}</h1>
      {text && <p className="mx-auto mt-2 max-w-2xl text-sm leading-7 text-gray-600">{text}</p>}
      <div className="mt-3 flex items-center justify-center gap-1.5" aria-hidden="true"><span className="h-1 w-10 rounded-full bg-primary" /><span className="h-1 w-2 rounded-full bg-primary/50" /><span className="h-1 w-1 rounded-full bg-primary/25" /></div>
    </header>
  );
}

/** one part (or all of them): sub-type chips, year chips, search + date range + issuer, then the results */
function PartPage({ part }: { part: Part | 'all' }) {
  const { lang, t, href } = useI18n();
  const router = useRouter();
  const sp = useSearchParams();
  const def = part === 'all' ? null : PARTS.find((p) => p.key === part)!;
  useCrumbTitle(def ? t(def.title) : null);
  const chips = part === 'all' ? [] : CHIPS[part];
  const sub = chips.find((c) => c.key === sp.get('sub'))?.key ?? '';
  const chosen = chips.find((c) => c.key === sub);
  const kind = chosen ? chosen.kind : def && def.kinds.length === 1 ? def.kinds[0] : '';
  const scope = !kind ? 'official' : undefined; // no single kind: every official kind (for a part, narrowed below)
  const year = /^\d{4}$/.test(sp.get('year') ?? '') ? (sp.get('year') as string) : '';
  const q = sp.get('q') ?? '';
  const issuer = sp.get('issuer') ?? '';
  const from = year ? `${year}-01-01` : dateOk(sp.get('from'));
  const to = year ? `${year}-12-31` : dateOk(sp.get('to'));
  const page = Math.max(1, Number(sp.get('page')) || 1);
  const manage = useDocsManage({ kind: kind || def?.kinds[0], subtype: chosen?.subtype });
  const [text, setText] = useState(q);
  const [res, setRes] = useState<Result | null>(null);
  const [years, setYears] = useState<number[]>([]);
  const [issuers, setIssuers] = useState<string[]>([]);
  useEffect(() => { setText(q); }, [q]);
  useEffect(() => {
    const kinds = kind ? [kind] : def ? def.kinds : [''];
    Promise.all(kinds.map((k) => api<number[]>('/public/documents/years', { params: { kind: k || undefined, scope: k ? undefined : 'official' }, cache: 'no-store' }).catch(() => [])))
      .then((ys) => setYears([...new Set(ys.flat())].sort().reverse()));
    api<string[]>('/public/documents/issuers', { params: { lang, kind: kind || undefined, scope: kind ? undefined : 'official' }, cache: 'no-store' }).then(setIssuers).catch(() => setIssuers([]));
  }, [lang, kind, part]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setRes(null);
    // the "all laws" view holds the laws and the guides: ask for both kinds and merge by date
    const kinds = kind ? [kind] : def ? def.kinds : [''];
    const subtype = chosen?.subtype;
    if (kinds.length === 1) {
      api<Result>('/public/documents', { params: { lang, kind: kinds[0] || undefined, scope: kinds[0] ? undefined : scope, subtype, q, issuer, from, to, page, limit: 12 }, cache: 'no-store' }).then(setRes).catch(() => setRes({ data: [], meta: { page: 1, totalPages: 1, total: 0 } }));
    } else {
      Promise.all(kinds.map((k) => api<Result>('/public/documents', { params: { lang, kind: k, q, issuer, from, to, page, limit: 12 }, cache: 'no-store' }).catch(() => null)))
        .then((rs) => {
          const data = rs.flatMap((r) => r?.data ?? []).sort((a, b) => (b.docDate ?? '').localeCompare(a.docDate ?? '') || b.id - a.id).slice(0, 12);
          setRes({ data, meta: { page, totalPages: Math.max(...rs.map((r) => r?.meta.totalPages ?? 1)), total: rs.reduce((n, r) => n + (r?.meta.total ?? 0), 0) } });
        });
    }
  }, [lang, kind, part, sub, q, issuer, from, to, year, page, manage.rev]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (next: { sub?: string; q?: string; issuer?: string; year?: string; from?: string; to?: string; page?: number }) => {
    const p = new URLSearchParams({ part });
    const v = { sub, q, issuer, year, from: sp.get('from') ?? '', to: sp.get('to') ?? '', ...next };
    if (v.sub) p.set('sub', v.sub);
    if (v.q) p.set('q', v.q);
    if (v.issuer) p.set('issuer', v.issuer);
    if (v.year) p.set('year', v.year);
    else { if (v.from) p.set('from', v.from); if (v.to) p.set('to', v.to); }
    if ((next.page ?? 1) > 1) p.set('page', String(next.page));
    router.push(href(`/documents?${p}`));
  };
  const filtered = !!(q || issuer || year || sp.get('from') || sp.get('to'));
  const activeCount = [sub, issuer, year, !year && sp.get('from'), !year && sp.get('to')].filter(Boolean).length;
  const [showFilters, setShowFilters] = useState(false);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <Header title={t('doc.title')} text={def ? t(def.text) : t('doc.sectionText')} />
      {manage.bar}
      {/* the three parts as tabs: each one shows its own documents right here */}
      <div className="mb-5 flex flex-wrap justify-center gap-2" role="tablist" aria-label={t('doc.title')}>
        {TAB_ORDER.map((k) => {
          const p = PARTS.find((x) => x.key === k)!;
          const on = part === k;
          return (
            <button key={k} type="button" role="tab" aria-selected={on} onClick={() => router.push(href(`/documents?part=${k}`))}
              className={`inline-flex items-center gap-2 rounded-full border px-6 py-2.5 text-sm font-extrabold transition ${on ? 'border-primary bg-primary text-white shadow-lift' : 'border-line bg-white text-secondary hover:border-primary'}`}>
              <ProIcon name={p.icon} size={18} />{t(p.title)}
            </button>
          );
        })}
      </div>
      {/* one slim card like the media center: search + the filters button + search on one row; the rest (type buttons, years, dates, issuer) opens under it */}
      <form className="mb-6 rounded-xl border border-line bg-white p-2.5 shadow-sm" onSubmit={(e) => { e.preventDefault(); go({ q: text.trim() }); }} aria-label={t('doc.filters')}>
        <div className="flex flex-wrap items-center gap-2">
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder={t('doc.search')} aria-label={t('doc.search')} className="min-w-[12rem] flex-1 rounded-xl border border-line bg-white px-4 py-2 text-sm outline-none focus:border-primary" />
          <button type="button" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters} aria-controls="doc-filters"
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold transition ${showFilters || activeCount ? 'border-primary bg-primary/10 text-primary' : 'border-line bg-white text-secondary hover:border-primary'}`}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 5h18l-7 8v6l-4 2v-8z" /></svg>
            {t('doc.filters')}
            {activeCount > 0 && <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-white">{activeCount}</span>}
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`transition-transform ${showFilters ? 'rotate-180' : ''}`}><path d="m6 9 6 6 6-6" /></svg>
          </button>
          <button className="rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-white transition hover:brightness-110">{t('doc.searchBtn')}</button>
          {(filtered || sub) && <button type="button" onClick={() => go({ sub: '', q: '', issuer: '', year: '', from: '', to: '' })} className="rounded-xl px-3 py-2 text-sm font-semibold text-gray-600 hover:text-primary">{t('os.clear')}</button>}
        </div>
        {showFilters && (
          <div id="doc-filters" className="mt-3 space-y-4 border-t border-line pt-3">
            {chips.length > 0 && (
              <div className="flex flex-wrap items-center gap-2" role="tablist">
                <button type="button" role="tab" aria-selected={!sub} className={`${chip(!sub)} !px-3 !py-1 !text-xs`} onClick={() => go({ sub: '' })}>{t('faq.all')}</button>
                {chips.map((c) => <button key={c.key} type="button" role="tab" aria-selected={sub === c.key} className={`${chip(sub === c.key)} !px-3 !py-1 !text-xs`} onClick={() => go({ sub: c.key })}>{t(c.label)}</button>)}
              </div>
            )}
            {years.length > 0 && (
              <div className="flex flex-wrap items-center gap-2" aria-label={t('doc.byYear')}>
                <span className="text-xs text-gray-500">{t('doc.byYear')}:</span>
                <button type="button" aria-pressed={!year} className={`${chip(!year)} !px-3 !py-1 !text-xs`} onClick={() => go({ year: '' })}>{t('md.allYears')}</button>
                {years.map((y) => <button key={y} type="button" aria-pressed={year === String(y)} className={`${chip(year === String(y))} !px-3 !py-1 !text-xs`} onClick={() => go({ year: String(y), from: '', to: '' })}>{y}</button>)}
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
      <DocResults official res={res} onPage={(n) => go({ page: n })} actions={manage.actions} />
      {manage.dialogs}
    </div>
  );
}

function Section() {
  const part = useSearchParams().get('part');
  // no part chosen: open the first tab (decisions) with its documents; part=all (the search over everything) still works
  const p: Part | 'all' = part === 'all' || part === 'circular' || part === 'decision' || part === 'law' ? part : 'decision';
  return <PartPage part={p} />;
}

export function DecisionsSection() {
  return <Suspense fallback={<Center><Spinner /></Center>}><Section /></Suspense>;
}
