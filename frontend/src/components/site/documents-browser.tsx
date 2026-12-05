'use client';
// shared by the Documents and Library pages
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, downloadUrl, fileUrl } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { fmtDate } from '@/lib/utils';
import { Center, Spinner } from '@/components/ui/ui';
import { FitImage } from '@/components/site/cards';
import { Pager } from '@/components/site/pager';
import { ProIcon } from '@/components/site/pro-icon';

export interface Doc { id: number; kind: string; subtype?: string | null; docNumber: string; docDate: string | null; issuer: string; title: string; summary: string; fileUrl: string | null; cover?: string | null }
export interface Result { data: Doc[]; meta: { page: number; totalPages: number; total: number } }
const dateOk = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');

/** The results of a documents search: a grid of cards and the pager. Shared by the Library and the Decisions & circulars section. */
export function DocResults({ res, onPage, actions: rowTools, official = false }: { res: Result | null; onPage: (page: number) => void; /** the document-sheet card style of the Decisions & circulars section (the Library keeps the picture cards) */ official?: boolean; /** extra buttons under a row (edit / delete for the people who manage documents) */ actions?: (d: Doc) => React.ReactNode }) {
  const { lang, t, href } = useI18n();
  // the whole card opens the details (stretched link on the title); the buttons exist only for the attached FILE and sit above that link
  const ext = (d: Doc) => (d.fileUrl?.match(/\.([a-z0-9]{2,5})(?:\?|#|$)/i)?.[1] ?? '').toUpperCase();
  const actions = (d: Doc) => d.fileUrl ? (
    <div className="relative z-10 flex flex-wrap gap-2 text-sm">
      <a href={fileUrl(d.fileUrl)} target="_blank" rel="noopener noreferrer" title={t('doc.viewFileHint')} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 font-semibold text-white transition hover:brightness-110">
        <ProIcon name="file" size={15} />{t('doc.viewFile')}{ext(d) && <span className="rounded bg-white/20 px-1 text-[10px]" dir="ltr">{ext(d)}</span>}
      </a>
      <a href={downloadUrl(d.fileUrl, d.title)} download title={t('doc.downloadFileHint')} className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 font-semibold text-gray-700 transition hover:border-primary hover:text-primary">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12m0 0-4-4m4 4 4-4M4 21h16" /></svg>{t('doc.downloadFile')}
      </a>
    </div>
  ) : null;
  const tools = (d: Doc) => { const x = rowTools?.(d); return x ? <div className="relative z-10 mt-2">{x}</div> : null; };
  // numbered pages (1 2 3 … 9) above and below the list; changing page brings the list back into view
  const change = (n: number) => { onPage(n); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  if (!res) return <Center><Spinner /></Center>;
  if (res.data.length === 0) return <Center>{t('doc.empty')}</Center>;
  if (official) {
    return (
      <>
        <Pager page={res.meta.page} totalPages={res.meta.totalPages} onPage={change} className="mb-4" />
        {/* one document sheet per row: a coloured side band with the kind icon and the number, then date, title, issuer, summary and the file buttons */}
        <ul className="grid gap-4 lg:grid-cols-2">
          {res.data.map((d) => (
            <li key={d.id} className="group relative flex overflow-hidden rounded-2xl border border-line bg-white shadow-card transition duration-300 hover:-translate-y-0.5 hover:border-accent hover:shadow-lift focus-within:ring-2 focus-within:ring-primary">
              {/* side band: the document's picture shown whole (never cut), or the icon tile when it has none; the number sits under it */}
              <div className="flex w-28 shrink-0 flex-col items-stretch bg-gradient-to-b from-secondary to-primary sm:w-36">
                <Link href={href(`/documents/${d.id}`)} tabIndex={-1} aria-hidden="true" className="relative flex min-h-[8rem] flex-1 items-center justify-center bg-white/95">
                  {d.cover
                    ? <img src={fileUrl(d.cover)} alt="" loading="lazy" className="block h-auto max-h-60 w-full object-contain" />
                    : <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10 text-primary"><ProIcon name={d.fileUrl ? 'file' : 'image'} size={28} /></span>}
                </Link>
                {d.docNumber && <span className="px-2 py-2 text-center text-[11px] font-bold leading-4 text-white"><span className="block text-[10px] font-semibold text-accent">{t('doc.number')}</span><bdi dir="ltr" className="break-words">{d.docNumber}</bdi></span>}
              </div>
              <div className="flex min-w-0 flex-1 flex-col p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {d.subtype && <span className="rounded-md bg-accent/25 px-2 py-0.5 font-bold text-secondary">{t(`doc.sub.${d.subtype}`)}</span>}
                  {d.docDate && <span className="inline-flex items-center gap-1 font-semibold text-gray-500"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>{fmtDate(lang, d.docDate)}</span>}
                </div>
                <h2 className="mt-2 line-clamp-3 text-base font-extrabold leading-7 text-secondary"><Link href={href(`/documents/${d.id}`)} className="after:absolute after:inset-0 after:z-0 after:content-[''] group-hover:text-primary focus:outline-none">{d.title}</Link></h2>
                {d.issuer && <p className="mt-1 text-xs font-semibold text-primary">{d.issuer}</p>}
                {d.summary && <p className="mt-2 line-clamp-2 text-sm leading-7 text-gray-600">{d.summary}</p>}
                <div className="mt-auto pt-3">
                  {actions(d)}
                  <span className={`inline-flex items-center gap-1 text-xs font-bold text-primary ${d.fileUrl ? 'mt-3' : ''}`}>{t('doc.open')} <span aria-hidden="true">{lang === 'ar' ? '←' : '→'}</span></span>
                  {tools(d)}
                </div>
              </div>
            </li>
          ))}
        </ul>
        <Pager page={res.meta.page} totalPages={res.meta.totalPages} onPage={change} />
      </>
    );
  }
  return (
        <>
          <Pager page={res.meta.page} totalPages={res.meta.totalPages} onPage={change} className="mb-4" />
          {/* cards: cover picture (or a document tile), kind, title, summary, number / date / issuer */}
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {res.data.map((d) => (
              <li key={d.id} className="group relative flex flex-col overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line transition hover:shadow-lg focus-within:ring-2 focus-within:ring-primary">
                {/* same frame as the news card: the picture is shown whole (never cropped), contained over a blurred copy of itself */}
                <Link href={href(`/documents/${d.id}`)} className="relative block aspect-[16/10] overflow-hidden bg-primary/5" aria-label={d.title}>
                  {d.cover ? <div className="absolute inset-0"><FitImage src={d.cover} alt="" /></div>
                    : <span className="grid h-full w-full place-items-center text-5xl text-primary/40" aria-hidden="true"><ProIcon name={d.fileUrl ? 'file' : 'image'} size={44} /></span>}
                  <span className="absolute start-3 top-3 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold text-primary shadow">{t(`doc.kind.${d.kind}`)}</span>
                    {/* the category (government / economic / members decisions, laws, instructions…) */}
                    {d.subtype && <span className="rounded-full bg-accent/90 px-3 py-1 text-[11px] font-semibold text-secondary shadow">{t(`doc.sub.${d.subtype}`)}</span>}
                  </span>
                </Link>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                    {d.docNumber && <span>{t('doc.number')}: <bdi dir="ltr">{d.docNumber}</bdi></span>}
                    {d.docDate && <span>{fmtDate(lang, d.docDate)}</span>}
                  </div>
                  <h2 className="mt-2 text-base font-bold leading-snug text-secondary"><Link href={href(`/documents/${d.id}`)} className="after:absolute after:inset-0 after:z-0 after:content-[''] group-hover:text-primary focus:outline-none">{d.title}</Link></h2>
                  {d.issuer && <p className="mt-1 text-xs text-gray-500">{d.issuer}</p>}
                  {d.summary && <p className="mt-2 line-clamp-3 text-sm leading-7 text-gray-600">{d.summary}</p>}
                  <div className="mt-auto pt-4">
                    {actions(d)}
                    <span className={`inline-flex items-center gap-1 text-xs font-semibold text-primary ${d.fileUrl ? 'mt-3' : ''}`}>{t('doc.open')} <span aria-hidden="true">{lang === 'ar' ? '←' : '→'}</span></span>
                    {tools(d)}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Pager page={res.meta.page} totalPages={res.meta.totalPages} onPage={change} />
        </>
      
  );
}

/** Documents browser shared by /documents (official kinds only) and /library (every kind). Wireframe W06: tabs by kind, search + issuer + date range, table on wide screens (cards on phones), 12 per page. Each row opens the PDF page or downloads the file. */
/** base = the page path; kinds = the tabs; scope = "official" keeps the "All" tab to official kinds; title = dictionary key of the heading. */
function Browser({ base, kinds, scope, title }: { base: string; kinds: readonly string[]; scope?: 'official'; title: string }) {
  const { lang, t, href } = useI18n();
  const router = useRouter();
  const sp = useSearchParams();
  const kind = kinds.includes(sp.get('kind') as string) ? (sp.get('kind') as string) : '';
  const page = Math.max(1, Number(sp.get('page')) || 1);
  const q = sp.get('q') ?? '';
  const issuer = sp.get('issuer') ?? '';
  const from = dateOk(sp.get('from'));
  const to = dateOk(sp.get('to'));
  const [text, setText] = useState(q);
  const [res, setRes] = useState<Result | null>(null);
  const [issuers, setIssuers] = useState<string[]>([]);

  useEffect(() => { setText(q); }, [q]);
  useEffect(() => {
    api<string[]>('/public/documents/issuers', { params: { lang, kind, scope }, cache: 'no-store' }).then(setIssuers).catch(() => setIssuers([]));
  }, [lang, kind, scope]);
  useEffect(() => {
    setRes(null);
    api<Result>('/public/documents', { params: { lang, kind, scope, q, issuer, from, to, page, limit: 12 }, cache: 'no-store' }).then(setRes).catch(() => setRes({ data: [], meta: { page: 1, totalPages: 1, total: 0 } }));
  }, [lang, kind, scope, q, issuer, from, to, page]);

  const go = (next: { kind?: string; q?: string; issuer?: string; from?: string; to?: string; page?: number }) => {
    const p = new URLSearchParams();
    const v = { kind, q, issuer, from, to, ...next };
    if (v.kind) p.set('kind', v.kind);
    if (v.q) p.set('q', v.q);
    if (v.issuer) p.set('issuer', v.issuer);
    if (v.from) p.set('from', v.from);
    if (v.to) p.set('to', v.to);
    if ((next.page ?? 1) > 1) p.set('page', String(next.page));
    router.push(href(`${base}${p.toString() ? `?${p}` : ''}`));
  };
  const filtered = !!(q || issuer || from || to);


  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <header className="mb-6 text-center">
        <h1 className="text-2xl font-extrabold text-secondary">{t(title)}</h1>
        <div className="mt-3 flex items-center justify-center gap-1.5" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-primary" /><span className="h-1 w-2 rounded-full bg-primary/50" /><span className="h-1 w-1 rounded-full bg-primary/25" />
        </div>
      </header>
      <div className="mb-5 flex flex-wrap justify-center gap-2" role="tablist">
        {['', ...kinds].map((k) => (
          <button key={k || 'all'} type="button" role="tab" aria-selected={kind === k} onClick={() => go({ kind: k, issuer: '' })}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition ${kind === k ? 'border-primary bg-primary text-white' : 'bg-white text-gray-700 hover:border-primary'}`}>
            {k ? t(`doc.kind.${k}`) : t('faq.all')}
          </button>
        ))}
      </div>
      <form className="mb-6 grid gap-2 md:grid-cols-[1fr_auto_auto_auto_auto]" onSubmit={(e) => { e.preventDefault(); go({ q: text.trim() }); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder={t('doc.search')} aria-label={t('doc.search')} className="min-w-0 rounded-xl border border-line bg-white px-4 py-2 text-sm outline-none focus:border-primary" />
        <label className="flex items-center gap-1.5 text-xs text-gray-500">{t('doc.from')}<input type="date" value={from} max={to || undefined} onChange={(e) => go({ from: e.target.value })} className="rounded-xl border border-line bg-white px-2 py-2 text-sm text-ink outline-none focus:border-primary" /></label>
        <label className="flex items-center gap-1.5 text-xs text-gray-500">{t('doc.to')}<input type="date" value={to} min={from || undefined} onChange={(e) => go({ to: e.target.value })} className="rounded-xl border border-line bg-white px-2 py-2 text-sm text-ink outline-none focus:border-primary" /></label>
        <select value={issuer} onChange={(e) => go({ issuer: e.target.value })} aria-label={t('doc.issuer')} className="rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-primary">
          <option value="">{t('doc.allIssuers')}</option>
          {issuers.map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
        <div className="flex gap-2">
          <button className="rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-white transition hover:brightness-110">{t('doc.searchBtn')}</button>
          {filtered && <button type="button" onClick={() => go({ q: '', issuer: '', from: '', to: '' })} className="rounded-xl border border-line px-3 py-2 text-sm text-gray-600 hover:border-primary">{t('os.clear')}</button>}
        </div>
      </form>
      <DocResults res={res} onPage={(page) => go({ page })} />
    </div>
  );
}

export function DocumentsBrowser(props: { base: string; kinds: readonly string[]; scope?: 'official'; title: string }) {
  return <Suspense fallback={<Center><Spinner /></Center>}><Browser {...props} /></Suspense>;
}
