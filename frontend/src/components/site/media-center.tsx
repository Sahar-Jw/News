'use client';
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { api, downloadUrl, fileUrl, withDownload } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { fmtDate } from '@/lib/utils';
import { Center, Spinner } from '@/components/ui/ui';
import { useSite } from '@/components/site/site-context';
import { AllNews } from '@/components/site/news-all';
import { InitialNews } from '@/components/site/initial-news';
import { Card, NewsCard } from '@/components/site/cards';
import { VideoNewsTab } from '@/components/site/video-news-tab';
import { newsCategoryKeyOf } from '@/lib/news-categories';
import dynamic from 'next/dynamic';
import type { Draft } from '@/components/admin/document-dialog';
import { MoreLink } from '@/components/site/more-link';
const NewsFormDialog = dynamic(() => import('@/components/admin/news-form').then((m) => m.NewsFormDialog), { ssr: false });
const DocumentDialog = dynamic(() => import('@/components/admin/document-dialog').then((m) => m.DocumentDialog), { ssr: false });
const OccasionDialog = dynamic(() => import('@/components/admin/occasions-admin').then((m) => m.OccasionDialog), { ssr: false });
const PRESS_DRAFT: Draft = { kind: 'press', subtype: '', docNumber: '', titleAr: '', titleEn: '', summaryAr: '', summaryEn: '', issuerAr: '', issuerEn: '', docDate: '', isActive: true, fileUrl: null, images: [], imageUrls: [] };

const TABS = ['news', 'video', 'press', 'kit'] as const;
type Tab = (typeof TABS)[number];
interface Paged<T> { data: T[]; meta: { totalPages: number } }
interface Doc { id: number; title: string; summary: string; docDate: string | null; fileUrl: string | null; images?: string[]; coverLayout?: 'wide' | 'normal' | null }

interface GalleryCard { id: number; title: string; kind: 'photos' | 'video'; category: string | null; thumb: string | null; images: string[]; createdAt: string }

/** a statement / occasion in the shape the news card draws */
const asCard = (id: number, title: string, excerpt: string, images: string[], coverLayout: Doc['coverLayout']): Card => ({
  id, title, excerpt, images, coverLayout, subject: null, mainCategory: '', subcategory: null, topics: [], rating: null, publishAt: null, viewCount: 0, language: '',
});

/** press materials and the Media Kit are documents of kind "press" / "mediakit" */
function DocsTab({ kind, rev = 0 }: { kind: 'press' | 'mediakit'; rev?: number }) {
  const { lang, t, href } = useI18n();
  const [res, setRes] = useState<Paged<Doc> | null>(null);
  const { can } = useAuth();
  useEffect(() => {
    setRes(null);
    api<Paged<Doc>>('/public/documents', { params: { lang, kind, limit: 50 } }).then(setRes).catch(() => setRes({ data: [], meta: { totalPages: 1 } }));
  }, [lang, kind, rev]);
  if (!res) return <Center><Spinner /></Center>;
  if (!res.data.length) return <Center>{t('md.empty')}</Center>;
  return (
    <>
      <div className="grid gap-5 lg:grid-cols-2">
        {res.data.map((d) => (
          <NewsCard key={d.id} n={asCard(d.id, d.title, d.summary, d.images ?? [], d.coverLayout)} view={{
            href: `/documents/${d.id}`, badge: t(`md.tab.${kind === 'press' ? 'press' : 'kit'}`), date: d.docDate,
            editHref: can('documents.update') ? '/admin/settings?page=media&tab=press' : undefined,
            action: d.fileUrl ? <a href={downloadUrl(d.fileUrl, d.title)} download className="rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-white hover:brightness-110">{t('doc.download')}</a> : null,
          }} />
        ))}
      </div>
    </>
  );
}

interface OccasionCard { id: number; title: string; date: string; images: string[]; coverLayout?: 'wide' | 'normal' | null; location?: string; sector?: string }

/** The «بيانات ومناسبات» tab: the official statements (documents of kind \"press\") and the latest occasions of the Chamber. */
function StatementsAndOccasions({ rev = 0 }: { rev?: number }) {
  const { lang, t, href } = useI18n();
  const [occ, setOcc] = useState<OccasionCard[]>([]);
  const { can } = useAuth();
  useEffect(() => {
    api<Paged<OccasionCard>>('/public/occasions', { params: { lang, scope: 'all', type: 'occasion', limit: 6 }, cache: 'no-store' }).then((r) => setOcc(r.data)).catch(() => setOcc([]));
  }, [lang, rev]);
  return (
    <div className="space-y-10">
      <section>
        <h2 className="mb-4 border-s-4 border-accent ps-3 text-lg font-extrabold text-secondary">{t('md.pressStatements')}</h2>
        <DocsTab kind="press" rev={rev} />
      </section>
      {occ.length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="border-s-4 border-accent ps-3 text-lg font-extrabold text-secondary">{t('md.pressOccasions')}</h2>
            <MoreLink href={href('/occasions')}>{t('md.allOccasions')}</MoreLink>
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            {occ.map((o) => (
              <NewsCard key={o.id} n={asCard(o.id, o.title, [o.location, o.sector].filter(Boolean).join(' - '), o.images ?? [], o.coverLayout)}
                view={{ href: `/occasions/${o.id}`, badge: t('md.pressOccasions'), date: o.date, editHref: can('occasions.update') ? '/admin/settings?page=occasions&tab=events' : undefined }} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Download({ href: h, children }: { href: string; children: React.ReactNode }) {
  return <a href={withDownload(h)} download target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-110">⬇ {children}</a>;
}
function KitBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-line"><h2 className="mb-4 border-s-4 border-accent ps-3 text-lg font-extrabold text-secondary">{title}</h2>{children}</section>;
}

/** The Media Kit: logo, visual identity, officials' photos, the building, general information and the media files. Shown once approved (Settings → media center). */
function KitTab() {
  const { lang, t } = useI18n();
  const { s, loc, img } = useSite();
  const { can } = useAuth();
  const enabled = s('media', 'kit_enabled') === true || s('media', 'kit_enabled') === 'true';
  const manager = can('settings.read', 'settings.update');
  const [officials, setOfficials] = useState<{ id: number; name: string; jobTitle: string; photoUrl: string | null }[]>([]);
  const [hq, setHq] = useState<GalleryCard | null>(null);
  const hqId = Number(s('media', 'kit_hq_album')) || 0;
  useEffect(() => {
    api<typeof officials>('/public/board', { params: { lang }, cache: 'no-store' }).then((r) => setOfficials(r.filter((m) => m.photoUrl))).catch(() => setOfficials([]));
  }, [lang]);
  useEffect(() => {
    if (!hqId) { setHq(null); return; }
    api<GalleryCard>(`/public/gallery/${hqId}`, { params: { lang }, cache: 'no-store' }).then(setHq).catch(() => setHq(null));
  }, [hqId, lang]);

  if (!enabled && !manager) return <Center>{t('md.kitSoon')}</Center>;
  const logo = img('media', 'kit_logo') || img('branding', 'logo');
  const logoAlt = img('media', 'kit_logo_alt');
  const guide = img('media', 'kit_identity_file');
  const identity = loc('media', 'kit_identity');
  const about = loc('media', 'kit_about');
  const colors = [['primary_color', '#0a5c3d'], ['secondary_color', '#043323'], ['accent_color', '#bd9f6e']].map(([k, d]) => String(s('appearance', k) || d));
  return (
    <div className="space-y-6">
      {!enabled && <p className="rounded-xl bg-amber-50 px-4 py-2 text-center text-sm text-amber-800 ring-1 ring-amber-200">{t('md.kitDraft')}</p>}
      <p className="text-center text-sm text-gray-600">{t('md.kitIntro')}</p>

      {(logo || logoAlt) && (
        <KitBlock title={t('md.kitLogo')}>
          <div className="grid gap-4 sm:grid-cols-2">
            {logo && <div className="rounded-xl bg-canvas p-5 text-center"><img src={logo} alt="" className="mx-auto h-28 w-auto max-w-full object-contain" /><div className="mt-3"><Download href={logo}>{t('md.kitDownload')}</Download></div></div>}
            {logoAlt && <div className="rounded-xl bg-secondary p-5 text-center"><img src={logoAlt} alt="" className="mx-auto h-28 w-auto max-w-full object-contain" /><div className="mt-3"><Download href={logoAlt}>{t('md.kitLogoAlt')}</Download></div></div>}
          </div>
        </KitBlock>
      )}

      <KitBlock title={t('md.kitIdentity')}>
        {identity && <p className="mb-4 whitespace-pre-line text-sm leading-8 text-ink/85">{identity}</p>}
        <h3 className="mb-2 text-sm font-bold text-gray-600">{t('md.kitColors')}</h3>
        <div className="flex flex-wrap gap-3">
          {colors.map((c) => <div key={c} className="w-28 overflow-hidden rounded-xl ring-1 ring-line"><div className="h-14" style={{ background: c }} /><div className="bg-white px-2 py-1 text-center text-xs font-mono" dir="ltr">{c.toUpperCase()}</div></div>)}
        </div>
        {guide && <div className="mt-4"><Download href={guide}>{t('md.kitGuide')}</Download></div>}
      </KitBlock>

      {officials.length > 0 && (
        <KitBlock title={t('md.kitOfficials')}>
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4">
            {officials.map((m) => (
              <div key={m.id} className="text-center">
                <img src={fileUrl(m.photoUrl)} alt="" loading="lazy" className="mx-auto h-32 w-32 rounded-2xl object-cover ring-1 ring-line" />
                <div className="mt-2 text-sm font-bold text-secondary">{m.name}</div>
                {m.jobTitle && <div className="text-xs text-gray-600">{m.jobTitle}</div>}
                <div className="mt-2"><Download href={fileUrl(m.photoUrl)}>{t('md.kitDownload')}</Download></div>
              </div>
            ))}
          </div>
        </KitBlock>
      )}

      {hq && hq.images.length > 0 && (
        <KitBlock title={t('md.kitHq')}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {hq.images.map((src, i) => (
              <div key={src} className="overflow-hidden rounded-xl ring-1 ring-line"><img src={src} alt={`${hq.title} ${i + 1}`} loading="lazy" className="h-44 w-full object-contain bg-gray-100" /><div className="bg-white p-2 text-center"><Download href={src}>{t('md.kitDownload')}</Download></div></div>
            ))}
          </div>
        </KitBlock>
      )}

      {about && <KitBlock title={t('md.kitAbout')}><p className="whitespace-pre-line text-sm leading-8 text-ink/85">{about}</p></KitBlock>}

      <KitBlock title={t('md.kitFiles')}><DocsTab kind="mediakit" /></KitBlock>
    </div>
  );
}

/**
 * Shortcuts for people who may manage the media center (they are not shown to visitors). Each tab has the buttons that belong to it:
 * news tabs = add / manage news; the statements & occasions tab = add / manage a statement and add / manage an occasion (not news, not a generic file).
 */
function ManageBar({ onChanged }: { onChanged: () => void }) {
  const { t, href } = useI18n();
  const { can } = useAuth();
  // a category chip is selected: "add news" is then pinned to that category (it cannot be changed in the form)
  const sp = useSearchParams();
  const tab = sp.get('tab');
  const onVideo = tab === 'video'; // the video news tab: add / manage pin the category "video"
  const onPress = tab === 'press'; // statements & occasions
  const cat = onVideo || onPress ? '' : sp.get('category') ?? '';
  const catKey = onVideo ? ('video' as const) : newsCategoryKeyOf(cat);
  const [dialog, setDialog] = useState<'news' | 'statement' | 'occasion' | null>(null);
  const chip = 'rounded-full bg-primary px-3 py-1 text-xs font-bold text-white hover:brightness-110';
  const items = (onPress ? [
    can('documents.create') && { key: 'statement', onClick: () => setDialog('statement'), label: `＋ ${t('md.pressAdd')}` },
    can('documents.read') && { key: 'statements', to: '/admin/settings?page=media&tab=press', label: `✎ ${t('md.pressManage')}` },
    can('occasions.create') && { key: 'occasion', onClick: () => setDialog('occasion'), label: `＋ ${t('md.occAdd')}` },
    can('occasions.read') && { key: 'occasions', to: '/admin/settings?page=occasions&tab=events', label: `✎ ${t('md.occManage')}` },
  ] : [
    can('news.create') && { key: 'news', onClick: () => setDialog('news'), label: `＋ ${t(onVideo ? 'vn.add' : 'md.addNews')}` },
    can('news.read') && { key: 'manage', to: onVideo ? '/admin/settings?page=media&tab=video' : `/admin/settings?page=media&tab=news${cat ? `&cat=${encodeURIComponent(catKey ?? `o:${cat}`)}` : ''}`, label: `✎ ${t(onVideo ? 'vn.manage' : 'md.manageNews')}` },
    can('settings.update') && { key: 'kit', to: '/admin/settings?page=media&tab=kit', label: `⚙ ${t('md.kitSettings')}` },
  ]).filter(Boolean) as { key: string; label: string; to?: string; onClick?: () => void }[];
  if (!items.length) return null;
  const done = () => { setDialog(null); onChanged(); };
  return (
    <div className="mb-6 flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-dashed border-primary/40 bg-primary/5 px-4 py-3">
      <span className="text-xs font-bold text-primary">{t('md.manage')}:</span>
      {items.map((x) => x.to
        ? <Link key={x.key} href={href(x.to)} className={chip}>{x.label}</Link>
        : <button key={x.key} type="button" onClick={x.onClick} className={chip}>{x.label}</button>)}
      {dialog === 'news' && <NewsFormDialog category={catKey} onClose={() => setDialog(null)} />}
      {dialog === 'statement' && <DocumentDialog draft={PRESS_DRAFT} lockKind onClose={() => setDialog(null)} onSaved={done} />}
      {dialog === 'occasion' && <OccasionDialog onClose={() => setDialog(null)} onSaved={done} />}
    </div>
  );
}

/** A clear, big link from the media center to the Decisions & circulars page (it is on every tab). */
function DecisionsLink() {
  const { t, href } = useI18n();
  return (
    <Link href={href('/documents')} className="group mb-6 flex flex-col items-start gap-4 rounded-2xl bg-white p-5 shadow-card ring-1 ring-line transition hover:-translate-y-0.5 hover:ring-primary sm:flex-row sm:items-center">
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="M9 13h6" /><path d="M9 17h6" /></svg>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xl font-extrabold leading-snug text-secondary">{t('md.decisionsTitle')}</span>
        <span className="mt-1 block text-base leading-7 text-gray-700">{t('md.decisionsHint')}</span>
      </span>
      <span className="inline-flex shrink-0 items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-base font-extrabold text-white shadow-sm transition group-hover:brightness-110">
        {t('md.decisionsOpen')}
        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="rtl:rotate-180"><path d="M3 8h10" /><path d="m9 4 4 4-4 4" /></svg>
      </span>
    </Link>
  );
}

/** P18: the Media Center, one page with tabs (wireframe): it only gathers what other screens already manage. */
function MediaTabs() {
  const { t, href } = useI18n();
  const router = useRouter();
  const raw = useSearchParams().get('tab');
  const { s } = useSite();
  const { can } = useAuth();
  const kitVisible = s('media', 'kit_enabled') === true || s('media', 'kit_enabled') === 'true' || can('settings.read', 'settings.update');
  const tab: Tab = (TABS as readonly string[]).includes(raw ?? '') ? (raw as Tab) : 'news';
  const [rev, setRev] = useState(0); // goes up after a statement / occasion is added from the bar, so the tab reloads

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6 text-center">
        <h1 className="text-2xl font-extrabold text-secondary">{t('md.title')}</h1>
        <div className="mt-3 flex items-center justify-center gap-1.5" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-primary" /><span className="h-1 w-2 rounded-full bg-primary/50" /><span className="h-1 w-1 rounded-full bg-primary/25" />
        </div>
      </header>
      <ManageBar onChanged={() => setRev((n) => n + 1)} />
      <div className="mb-6 flex flex-wrap justify-center gap-2" role="tablist">
        {TABS.filter((k) => k !== 'kit' || kitVisible).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => router.push(href(`/media${k === 'news' ? '' : `?tab=${k}`}`))}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition ${tab === k ? 'border-primary bg-primary text-white' : 'bg-white text-gray-700 hover:border-primary'}`}>{t(`md.tab.${k}`)}</button>
        ))}
      </div>
      <DecisionsLink />
      {tab === 'press' ? <StatementsAndOccasions rev={rev} /> : tab === 'kit' ? <KitTab /> : tab === 'video' ? <VideoNewsTab /> : <AllNews />}
    </div>
  );
}

export function MediaCenter({ initial }: { initial: React.ContextType<typeof InitialNews> }) {
  return <InitialNews.Provider value={initial}><Suspense fallback={<Center><Spinner /></Center>}><MediaTabs /></Suspense></InitialNews.Provider>;
}
