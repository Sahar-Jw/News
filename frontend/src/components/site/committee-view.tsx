'use client';
import { CoverCard, CoverGrid } from './cover-grid';
import { NumberedList } from '@/components/site/pro-icon';
import { useCrumbTitle } from '@/components/site/breadcrumbs';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, fileUrl, onSiteChange } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSite } from '@/components/site/site-context';
import { fmtDate, fmtDay, fmtNum } from '@/lib/utils';
import { Center, Spinner } from '@/components/ui/ui';
import { NotFoundContent } from '@/components/site/not-found-content';
import { PlayBadge } from '@/components/site/play-badge';
import { ContactIcon, SocialIcon } from './icons';
import { readWomenMenu, womenPageHref, WOMEN_BUILT_IN_PAGES } from '@/lib/women-menu';
import { ChairmanCard, useWomenChairCard } from '@/components/site/chairman-card';
import { WomenPages } from '@/components/women/women-pages';
import { Paged } from '@/components/women/women-pager';
import { WomenManageBar } from '@/components/women/women-manage';
import { useAuth } from '@/lib/auth';
import { CommitteeDialog } from '@/components/admin/committees-admin';
import { ManageBtn, PageManageBar } from '@/components/site/page-manage-bar';
import { useMemberRoles } from '@/lib/member-roles';
import { WomenError, WomenLoader, WomenNotFound, WomenSoon } from '@/components/women/women-states';

export interface Member { id: number; role: string; name: string; title: string; photoUrl: string | null }
export interface Activity { id: number; kind: string; title: string; body: string; goals?: string; results?: string; eventDate: string | null; endDate?: string | null; status?: 'upcoming' | 'ongoing' | 'finished' | null; upcoming: boolean; subtitle?: string; eventType?: string | null; archived?: boolean; image?: string | null }
export interface NewsItem {
  id: number; title: string; excerpt: string; image: string | null; publishAt: string | null;
  /** the rest of the main site's news-card fields (sent by the committee endpoint so the women page can show the very same card) */
  subject?: string | null; mainCategory?: string; subcategory?: string | null; topics?: string[]; images?: string[]; rating?: number | null; language?: string; viewCount?: number; hasVideo?: boolean;
}
interface Video { id: number; title: string; youtubeId: string; cover: string | null; count?: number }
interface Album { id: number; title: string; cover: string | null; count: number; hasVideo?: boolean }
/** a gallery item of the committee as a card: it can hold pictures and/or a video */
interface MediaItem { coverLayout?: 'wide' | 'normal' | null; id: number; title: string; cover: string | null; count: number; hasVideo: boolean }
export interface CommitteeData {
  id: number; kind: string; name: string; summary: string; chairName: string; tags: string[]; logoUrl: string | null; duties: string;
  members: Member[]; meetings: Activity[]; visits?: Activity[]; recommendations: Activity[]; outputs?: Activity[]; events?: Activity[]; initiatives: Activity[]; successStories?: Activity[]; news: NewsItem[]; gallery: Album[]; videos?: Video[];
}

const Heading = ({ children }: { children: React.ReactNode }) => <h2 className="mb-3 border-s-4 border-accent ps-3 text-lg font-bold text-secondary">{children}</h2>;
const Box = ({ children }: { children: React.ReactNode }) => <section className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-line">{children}</section>;

function MemberGrid({ members, kind }: { members: Member[]; kind: string }) {
  const { label: roleOf } = useMemberRoles();
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {members.map((m) => (
        <div key={m.id} className="text-center">
          {m.photoUrl
            ? <img src={fileUrl(m.photoUrl)} alt="" loading="lazy" className="mx-auto h-24 w-24 rounded-2xl object-cover ring-2 ring-accent/50" />
            : <span className="mx-auto flex h-24 w-24 items-center justify-center rounded-2xl bg-primary/10 text-3xl text-primary" aria-hidden="true">👤</span>}
          <div className="mt-2 text-sm font-bold text-secondary">{m.name}</div>
          <div className="text-xs text-primary">{m.role !== 'member' ? roleOf(kind === 'women' ? 'women' : 'committee', m.role) : ''}</div>
          {m.title && <div className="text-xs text-gray-600">{m.title}</div>}
        </div>
      ))}
    </div>
  );
}

/** Gallery-style card (same as the Gallery page): the cover (thumbnail), a play badge when the item has a video, its title; opens the item with its pictures and video. */
function MediaCard({ g }: { g: MediaItem }) {
  const { t, href, lang } = useI18n();
  const meta = [g.count > 0 && `${fmtNum(lang, g.count)} ${t('pub.photos')}`, g.hasVideo && t('gl.video')].filter(Boolean).join(' • ');
  return (
    <CoverCard href={href(`/gallery/${g.id}`)} src={g.cover} alt={g.title} layout={g.coverLayout} overlay={g.hasVideo && <PlayBadge small />}>
      <span className="block p-3">
        <h3 className="line-clamp-2 text-sm font-bold text-secondary group-hover:text-primary">{g.title}</h3>
        {meta && <span className="mt-1 block text-xs text-gray-500">{meta}</span>}
      </span>
    </CoverCard>
  );
}
const MediaGrid = ({ items }: { items: MediaItem[] }) => <CoverGrid rowClass="[--h:160px] md:[--h:180px]">{items.map((g) => <MediaCard key={g.id} g={g} />)}</CoverGrid>;

function NewsList({ items, limit }: { items: NewsItem[]; limit?: number }) {
  const { lang, t, href } = useI18n();
  const shown = limit ? items.slice(0, limit) : items;
  if (!shown.length) return <p className="text-sm text-gray-500">{t('cm.noContent')}</p>;
  return (
    <ul className="space-y-3">
      {shown.map((n) => (
        <li key={n.id}>
          <Link href={href(`/news/${n.id}`)} className="group flex items-start gap-3">
            {n.image && <img src={fileUrl(n.image)} alt="" loading="lazy" className="h-16 w-24 shrink-0 rounded-lg object-contain bg-gray-100" />}
            <span className="min-w-0">
              <span className="block font-semibold text-secondary group-hover:text-primary">{n.title}</span>
              {n.publishAt && <span className="block text-xs text-gray-500">{fmtDate(lang, n.publishAt)}</span>}
              {!limit && n.excerpt && <span className="mt-1 block text-sm text-gray-600">{n.excerpt}</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ActivityList({ items, empty }: { items: Activity[]; empty: string }) {
  const { lang, t } = useI18n();
  if (!items.length) return <p className="text-sm text-gray-500">{empty}</p>;
  return (
    <ul className="space-y-4">
      {items.map((a) => (
        <li key={a.id} className="rounded-xl border border-line p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">{t(`cm.act.${a.kind}`)}</span>
            {a.eventDate && (a.kind !== 'success' || a.eventDate <= new Date().toISOString().slice(0, 10)) && <span className="text-xs text-gray-500">{fmtDay(lang, a.eventDate)}{a.endDate && a.endDate !== a.eventDate && a.kind !== 'success' ? ` – ${fmtDay(lang, a.endDate)}` : ''}</span>}
            {a.upcoming && a.kind !== 'success' && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700">{t('cm.upcoming')}</span>}
          </div>
          <h3 className="mt-2 font-bold text-secondary">{a.title}</h3>
          {a.body && <div className="prose-news mt-2" dangerouslySetInnerHTML={{ __html: a.body }} />}
          {a.goals && <div className="mt-3 rounded-lg bg-primary/5 p-3"><h4 className="text-sm font-bold text-secondary">{t('women.goals')}</h4><div className="prose-news mt-1" dangerouslySetInnerHTML={{ __html: a.goals }} /></div>}
          {a.results && <div className="mt-3 rounded-lg bg-accent/10 p-3"><h4 className="text-sm font-bold text-secondary">{t('women.results')}</h4><div className="prose-news mt-1" dangerouslySetInnerHTML={{ __html: a.results }} /></div>}
        </li>
      ))}
    </ul>
  );
}

/**
 * Committee page (wireframe 6.6): header with logo, chair, business activities and summary, then tabs:
 * overview, members, duties, news, meetings & visits, recommendations & outputs (+ initiatives for the women committee).
 * `path` is the API path of the committee ("/public/committees/3" or "/public/committees/women").
 * News shown here are the ones linked to the committee (content_links): nothing is typed twice.
 */
export function CommitteeView({ path, womenPage = 'home' }: { path: string; womenPage?: string }) {
  const { lang, t, href } = useI18n();
  const { loc, s } = useSite();
  const chairWoman = useWomenChairCard(); // the chairwoman's word card beside the women page hero (Settings -> Women Business Committee)
  const [c, setC] = useState<CommitteeData | null>(null);
  const [state, setState] = useState<'load' | 'ok' | '404' | 'error'>('load');
  useCrumbTitle(path.includes('/women') ? null : c?.name);
  const [tab, setTab] = useState('overview');
  const [mediaType, setMediaType] = useState<'all' | 'photos' | 'video'>('all');
  const { can } = useAuth();
  // manager tools of a sector committee: the committee window, opened on the chosen tab
  const [edit, setEdit] = useState<{ tab: 'details' | 'members' | 'activities' | 'news' } | null>(null);

  const load = useCallback((quiet = false) => {
    if (!quiet) setState('load');
    api<CommitteeData>(path, { params: { lang }, cache: 'no-store' }).then((r) => { setC(r); setState('ok'); }).catch((e) => { if (!quiet) setState(e?.status === 404 ? '404' : 'error'); });
  }, [path, lang]);
  useEffect(() => { load(); }, [load]);
  // changes made from the page itself (add / edit / archive) show up without a reload
  useEffect(() => onSiteChange(() => load(true)), [load]);

  useEffect(() => {
    const syncHash = () => {
      const hash = window.location.hash.slice(1);
      const next = hash === 'about' ? 'overview' : hash;
      if (['overview', 'organization', 'duties', 'news', 'meetings', 'visits', 'recommendations', 'outputs', 'events', 'activities', 'initiatives', 'success', 'archive', 'media', 'videos', 'contact'].includes(next)) {
        setTab(next);
        requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
      }
    };
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  const tabs = useMemo(() => {
    if (!c) return [];
    if (c.kind === 'women') return [];
    return [
      { key: 'overview', show: true },
      { key: 'members', show: c.members.length > 0 },
      { key: 'duties', show: !!c.duties },
      { key: 'news', show: c.news.length > 0 },
      { key: 'meetings', show: c.meetings.length > 0 },
      { key: 'visits', show: (c.visits ?? []).length > 0 },
      { key: 'recommendations', show: c.recommendations.length > 0 },
      { key: 'outputs', show: (c.outputs ?? []).length > 0 },
      { key: 'events', show: (c.events ?? []).length > 0 },
      { key: 'initiatives', show: c.kind === 'women' },
      { key: 'media', show: (c.gallery ?? []).length > 0 },
      { key: 'videos', show: (c.videos ?? []).length > 0 },
    ].filter((x) => x.show);
  }, [c]);

  // pictures and videos of the committee as one list of cards (an item with both is one card), newest first
  const mediaItems = useMemo<MediaItem[]>(() => {
    if (!c) return [];
    const byId = new Map<number, MediaItem>();
    for (const g of c.gallery ?? []) byId.set(g.id, { id: g.id, title: g.title, cover: g.cover, count: g.count, hasVideo: !!g.hasVideo });
    for (const v of c.videos ?? []) { const own = byId.get(v.id); if (own) own.hasVideo = true; else byId.set(v.id, { id: v.id, title: v.title, cover: v.cover, count: v.count ?? 0, hasVideo: true }); }
    return [...byId.values()].sort((a, b) => b.id - a.id);
  }, [c]);
  const hasPhotos = mediaItems.some((m) => m.count > 0);
  const hasVideos = mediaItems.some((m) => m.hasVideo);
  const shownMedia = mediaItems.filter((m) => (mediaType === 'photos' ? m.count > 0 : mediaType === 'video' ? m.hasVideo : true));

  const isWomenPath = path.includes('/women');
  if (state === 'load') return isWomenPath ? <WomenLoader lang={lang} /> : <Center><Spinner /></Center>;
  if (state === 'error') return isWomenPath ? <WomenError lang={lang} onRetry={() => load()} /> : <Center>{t('app.error')}</Center>;
  if (state === '404' || !c) return isWomenPath ? <WomenSoon lang={lang} /> : <NotFoundContent lang={lang} />;
  const allActivities = [...c.meetings, ...(c.visits ?? []), ...(c.events ?? []), ...c.recommendations, ...(c.outputs ?? []), ...c.initiatives, ...(c.successStories ?? [])];
  const upcoming = [...c.meetings, ...(c.events ?? [])].filter((m) => m.upcoming).sort((a, b) => (a.eventDate ?? '').localeCompare(b.eventDate ?? ''));
  const vision = loc('women', 'vision');
  const mission = loc('women', 'mission');
  const goals = loc('women', 'goals').split(/\r?\n/).map((goal) => goal.trim()).filter(Boolean);
  const structure = loc('women', 'structure');
  const today = new Date().toISOString().slice(0, 10);
  const isArchived = (activity: Activity) => !!activity.eventDate && (activity.endDate || activity.eventDate) < today;
  const womenActivities = [...c.meetings, ...(c.visits ?? []), ...(c.events ?? [])].filter((activity) => !isArchived(activity));
  const womenInitiatives = c.initiatives.filter((activity) => !isArchived(activity));
  const archived = allActivities.filter(isArchived);
  const womenMenu = readWomenMenu(s('women', 'page_links'));
  const customPage = [...womenMenu.navigation, ...womenMenu.footer]
    .flatMap((entry) => entry.type === 'page' ? [entry] : entry.items)
    .find((entry) => entry.slug === womenPage && !WOMEN_BUILT_IN_PAGES.has(entry.slug));
  const women = c.kind === 'women';
  if (women && !WOMEN_BUILT_IN_PAGES.has(womenPage) && !customPage) return <WomenNotFound lang={lang} />;

  const OWN = ['home', 'about', 'organization', 'initiatives', 'activities', 'membership', 'success', 'news', 'archive', 'contact', 'chair-word'];
  if (women && OWN.includes(womenPage)) {
    return (
      <div className="women-theme">
        <div className="mx-auto max-w-6xl px-4 py-6">
          {womenPage === 'home' && <div className="mb-5"><WomenManageBar quickAdd /></div>}
          {womenPage === 'home' && (
            <div className={`mb-6 grid items-stretch gap-5 ${chairWoman ? 'lg:grid-cols-4' : ''}`}>
            <header className={`relative overflow-hidden rounded-3xl bg-secondary text-white shadow-card ${chairWoman ? 'lg:col-span-3' : ''}`}>
              <div className="pointer-events-none absolute -top-28 end-[-5rem] h-80 w-80 rounded-full bg-accent/25 blur-3xl" aria-hidden="true" />
              <div className="relative grid items-center gap-6 p-6 md:grid-cols-[auto,1fr] md:p-10">
                <img loading="lazy" decoding="async" src={c.logoUrl ? fileUrl(c.logoUrl) : '/brand/women-committee-icon.svg'} alt={c.name} className="mx-auto h-40 w-auto max-w-[12rem] object-contain md:h-48" />
                <div className="min-w-0 text-center md:text-start">
                  <h1 className="text-2xl font-extrabold leading-snug md:text-4xl">{c.name}</h1>
                  <p className="mt-2 text-base font-semibold text-accent">{loc('women', 'tagline') || t('women.tagline')}</p>
                  {c.chairName && <p className="mt-3 text-sm text-white/75">{t('cm.chairWoman')}: <b className="text-white">{c.chairName}</b></p>}
                  {c.summary && <p className="mt-4 max-w-3xl leading-7 text-white/85">{c.summary}</p>}
                </div>
              </div>
              <div className="h-1.5 bg-gradient-to-r from-transparent via-accent to-transparent" aria-hidden="true" />
            </header>
            {chairWoman && <div className="lg:col-span-1"><ChairmanCard data={chairWoman} to={womenPageHref('chair-word')} /></div>}
            </div>
          )}
          <WomenPages c={c} page={womenPage} reload={() => load(true)} />
        </div>
      </div>
    );
  }

  return (
    <div className={women ? 'women-theme' : undefined}>
    <div className="mx-auto max-w-6xl px-4 py-6">

      {women ? (
        <header id="about" className="relative mb-5 scroll-mt-24 overflow-hidden rounded-3xl bg-secondary text-white shadow-card">
          <div className="pointer-events-none absolute -top-28 end-[-5rem] h-80 w-80 rounded-full bg-accent/25 blur-3xl" aria-hidden="true" />
          <div className="relative grid items-center gap-6 p-6 md:grid-cols-[auto,1fr] md:p-10">
            <img loading="lazy" decoding="async" src={c.logoUrl ? fileUrl(c.logoUrl) : '/brand/women-committee-icon.svg'} alt={c.name} className="mx-auto h-40 w-auto max-w-[12rem] object-contain md:h-48" />
            <div className="min-w-0 text-center md:text-start">
              <h1 className="text-2xl font-extrabold leading-snug md:text-4xl">{c.name}</h1>
              <p className="mt-2 text-base font-semibold text-accent">{loc('women', 'tagline') || t('women.tagline')}</p>
              {c.chairName && <p className="mt-3 text-sm text-white/75">{t('cm.chairWoman')}: <b className="text-white">{c.chairName}</b></p>}
              {c.tags.length > 0 && (
                <p className="mt-3 flex flex-wrap items-center justify-center gap-1.5 text-xs md:justify-start">
                  {c.tags.map((x) => <span key={x} className="rounded-full bg-accent/20 px-2.5 py-0.5 font-semibold text-white ring-1 ring-accent/50">{x}</span>)}
                </p>
              )}
              {c.summary && <p className="mt-4 max-w-3xl leading-7 text-white/85">{c.summary}</p>}
            </div>
          </div>
          <div className="h-1.5 bg-gradient-to-r from-transparent via-accent to-transparent" aria-hidden="true" />
        </header>
      ) : (
      <header className="flex flex-col-reverse items-stretch gap-5 rounded-3xl bg-white p-6 shadow-card ring-1 ring-line md:flex-row md:items-center">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-extrabold leading-snug text-secondary md:text-3xl">{c.name}</h1>
          {c.chairName && <p className="mt-1 text-sm text-gray-600">{t('cm.chair')}: <b className="text-secondary">{c.chairName}</b></p>}
          {c.tags.length > 0 && (
            <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-gray-500">{t('cm.activity')}:</span>
              {c.tags.map((x) => <span key={x} className="rounded-full bg-primary/10 px-2.5 py-0.5 font-semibold text-primary">{x}</span>)}
            </p>
          )}
          {c.summary && <p className="mt-3 leading-7 text-ink/90">{c.summary}</p>}
        </div>
        {c.logoUrl
          ? <img loading="lazy" decoding="async" src={fileUrl(c.logoUrl)} alt="" className="h-36 w-full shrink-0 rounded-2xl bg-canvas object-contain p-2 md:w-52" />
          : <span className="flex h-36 w-full shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-4xl text-primary md:w-52" aria-hidden="true">🏛</span>}
      </header>
      )}

      {!women && can('committees.update') && can('committees.read') && (
        <div className="mt-5">
          <PageManageBar show settingsUrl="/admin/settings?page=committees&tab=committees">
            <ManageBtn onClick={() => setEdit({ tab: 'details' })}>✎ {t('cm.edit')}</ManageBtn>
            <ManageBtn tone="ghost" onClick={() => setEdit({ tab: 'members' })}>＋ {t('cm.addMember')}</ManageBtn>
            <ManageBtn tone="ghost" onClick={() => setEdit({ tab: 'activities' })}>＋ {t('cm.addActivity')}</ManageBtn>
            <ManageBtn tone="ghost" onClick={() => setEdit({ tab: 'news' })}>📰 {t('cm.manage.news')}</ManageBtn>
          </PageManageBar>
        </div>
      )}
      {edit && <CommitteeDialog key={edit.tab} id={c.id} initialTab={edit.tab} onClose={() => setEdit(null)} onChanged={() => load(true)} />}

      {tabs.length > 0 && <div role="tablist" className="my-5 flex flex-wrap gap-2">
        {tabs.map((x) => (
          <button key={x.key} role="tab" aria-selected={tab === x.key} onClick={() => { setTab(x.key); if (women) window.history.replaceState(null, '', `#${x.key === 'overview' ? 'about' : x.key}`); }} className={`rounded-full px-4 py-2 text-sm font-semibold transition ${tab === x.key ? 'bg-secondary text-white shadow-card' : 'bg-primary/10 text-ink/80 hover:bg-primary/20'}`}>{t(`cm.tab.${x.key}`)}</button>
        ))}
      </div>}

      {tab === 'overview' && (!women || womenPage === 'home') && (
        <div id={women ? 'overview' : undefined} className="scroll-mt-24 space-y-5">
          {women && (vision || mission || goals.length > 0) && <div className="grid gap-4 md:grid-cols-3">
            {vision && <Box><Heading>{t('women.vision')}</Heading><p className="whitespace-pre-line text-sm leading-7 text-ink/80">{vision}</p></Box>}
            {mission && <Box><Heading>{t('women.mission')}</Heading><p className="whitespace-pre-line text-sm leading-7 text-ink/80">{mission}</p></Box>}
            {goals.length > 0 && <Box><Heading>{t('women.goals')}</Heading><NumberedList items={goals} /></Box>}
          </div>}
          <div className="grid gap-5 md:grid-cols-2">
            <Box><Heading>{t('cm.latestNews')}</Heading><NewsList items={c.news} limit={3} /></Box>
            <Box><Heading>{t('cm.upcomingMeetings')}</Heading><ActivityList items={upcoming.slice(0, 3)} empty={t('cm.noContent')} /></Box>
          </div>
          {c.members.length > 0 && <Box><Heading>{t('cm.tab.members')}</Heading><MemberGrid members={c.members.slice(0, 6)} kind={c.kind} /></Box>}
        </div>
      )}
      {women && womenPage === 'about' && <div className="space-y-5">
        <Box><Heading>{t('women.about')}</Heading><div className="whitespace-pre-line text-sm leading-8 text-ink/80">{c.summary}</div></Box>
        {(vision || mission || goals.length > 0) && <div className="grid gap-4 md:grid-cols-3">
          {vision && <Box><Heading>{t('women.vision')}</Heading><p className="whitespace-pre-line text-sm leading-7 text-ink/80">{vision}</p></Box>}
          {mission && <Box><Heading>{t('women.mission')}</Heading><p className="whitespace-pre-line text-sm leading-7 text-ink/80">{mission}</p></Box>}
          {goals.length > 0 && <Box><Heading>{t('women.goals')}</Heading><NumberedList items={goals} /></Box>}
        </div>}
      </div>}
      {women && womenPage === 'organization' && <div id="organization" className="scroll-mt-24 space-y-5">
        <Box><Heading>{t('women.organization')}</Heading>
          {structure && <p className="mb-4 whitespace-pre-line text-sm leading-7 text-ink/80">{structure}</p>}
          {c.duties && <><h3 className="mb-2 font-bold text-secondary">{t('women.duties')}</h3><div className="prose-news" dangerouslySetInnerHTML={{ __html: c.duties }} /></>}
          <div className="mt-5"><MemberGrid members={c.members} kind={c.kind} /></div>
        </Box>
      </div>}
      {women && womenPage === 'activities' && <div id="activities" className="scroll-mt-24"><Box><Heading>{t('women.activities')}</Heading><ActivityList items={womenActivities} empty={t('cm.noContent')} /></Box></div>}
      {women && womenPage === 'success' && <div id="success" className="scroll-mt-24"><Box><Heading>{t('women.success')}</Heading><ActivityList items={c.successStories ?? []} empty={t('cm.noContent')} /></Box></div>}
      {women && womenPage === 'archive' && <div id="archive" className="scroll-mt-24"><Box><Heading>{t('women.archive')}</Heading><ActivityList items={archived} empty={t('cm.noContent')} /></Box></div>}
      {women && womenPage === 'news' && <div id="news" className="scroll-mt-24"><Box><Heading>{t('women.news')}</Heading><NewsList items={c.news} /></Box></div>}
      {women && womenPage === 'media' && <div id="media" className="scroll-mt-24"><Box><Heading>{t('women.media')}</Heading>
        {mediaItems.length === 0 ? <p className="text-sm text-gray-500">{t('cm.noContent')}</p> : <>
          {(hasPhotos && hasVideos) && (
            <div role="tablist" className="mb-4 flex flex-wrap gap-2">
              {([['all', 'gl.all'], ['photos', 'gl.kind.photos'], ['video', 'gl.kind.video']] as const).map(([k, label]) => (
                <button key={k} type="button" role="tab" aria-selected={mediaType === k} onClick={() => setMediaType(k)} className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${mediaType === k ? 'bg-secondary text-white shadow-card' : 'bg-primary/10 text-ink/80 hover:bg-primary/20'}`}>{t(label)}</button>
              ))}
            </div>
          )}
          <Paged key={mediaType} items={shownMedia} size={12} render={(slice) => <MediaGrid items={slice} />} />
        </>}
      </Box></div>}
      {women && womenPage === 'contact' && <div id="contact" className="scroll-mt-24">
        <Box><Heading>{t('women.contact')}</Heading>
          <div className="grid gap-3 sm:grid-cols-2">
            {s('women', 'contact_phone') && <a href={`tel:${String(s('women', 'contact_phone')).replace(/[^\d+]/g, '')}`} className="flex items-center gap-3 rounded-xl border border-line p-4 hover:border-primary"><ContactIcon name="phone" size={18} /><bdi dir="ltr">{s('women', 'contact_phone')}</bdi></a>}
            {s('women', 'contact_email') && <a href={`mailto:${s('women', 'contact_email')}`} className="flex items-center gap-3 rounded-xl border border-line p-4 hover:border-primary"><ContactIcon name="email" size={18} /><bdi dir="ltr">{s('women', 'contact_email')}</bdi></a>}
            {s('women', 'contact_website') && <a href={s('women', 'contact_website')} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-xl border border-line p-4 hover:border-primary"><ContactIcon name="website" size={18} />{t('site.website')}</a>}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {['facebook_url', 'x_url', 'instagram_url', 'linkedin_url', 'youtube_url', 'whatsapp_url', 'telegram_url'].map((key) => {
              const url = s('women', `social_${key}`);
              return url ? <a key={key} href={url} target="_blank" rel="noopener noreferrer" aria-label={key.replace('_url', '')} className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary hover:bg-primary hover:text-white"><SocialIcon name={key} size={17} /></a> : null;
            })}
          </div>
        </Box>
      </div>}
      {customPage && <Box><Heading>{lang === 'ar' ? customPage.labelAr : customPage.labelEn}</Heading><p className="whitespace-pre-line text-sm leading-8 text-ink/80">{lang === 'ar' ? customPage.bodyAr : customPage.bodyEn}</p></Box>}
      {tab === 'members' && <div id="members" className="scroll-mt-24"><Box><MemberGrid members={c.members} kind={c.kind} /></Box></div>}
      {tab === 'duties' && <div id="duties" className="scroll-mt-24"><Box><div className="prose-news" dangerouslySetInnerHTML={{ __html: c.duties }} /></Box></div>}
      {tab === 'news' && <div id="news" className="scroll-mt-24"><Box><NewsList items={c.news} /></Box></div>}
      {tab === 'meetings' && <div id="meetings" className="scroll-mt-24"><Box><ActivityList items={c.meetings} empty={t('cm.noContent')} /></Box></div>}
      {tab === 'visits' && <div id="visits" className="scroll-mt-24"><Box><ActivityList items={c.visits ?? []} empty={t('cm.noContent')} /></Box></div>}
      {tab === 'outputs' && <div id="outputs" className="scroll-mt-24"><Box><ActivityList items={c.outputs ?? []} empty={t('cm.noContent')} /></Box></div>}
      {tab === 'events' && <div id="events" className="scroll-mt-24"><Box><ActivityList items={c.events ?? []} empty={t('cm.noContent')} /></Box></div>}
      {tab === 'videos' && (
        <div id="videos" className="scroll-mt-24"><Box>
          <MediaGrid items={(c.videos ?? []).map((v) => ({ id: v.id, title: v.title, cover: v.cover, count: v.count ?? 0, hasVideo: true }))} />
        </Box></div>
      )}
      {tab === 'recommendations' && <div id="recommendations" className="scroll-mt-24"><Box><ActivityList items={c.recommendations} empty={t('cm.noContent')} /></Box></div>}
      {tab === 'media' && (
        <div id="media" className="scroll-mt-24"><Box>
          <MediaGrid items={c.gallery.map((g) => ({ id: g.id, title: g.title, cover: g.cover, count: g.count, hasVideo: !!g.hasVideo }))} />
        </Box></div>
      )}
      {women && womenPage === 'initiatives' && <div id="initiatives" className="scroll-mt-24"><Box><Heading>{t('women.initiatives')}</Heading><ActivityList items={womenInitiatives} empty={t('cm.noContent')} /></Box></div>}

      {!women && <p className="mt-5 text-sm text-gray-500">⟲ {t('cm.archiveNote')}</p>}
    </div>
    </div>
  );
}
