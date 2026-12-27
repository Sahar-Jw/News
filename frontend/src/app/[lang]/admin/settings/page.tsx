'use client';
import Link from 'next/link';
import { WomenHeroAdmin } from '@/components/admin/women-hero-admin';
import { WomenStatisticsAdmin } from '@/components/admin/women-statistics-admin';
import { WomenMembershipAdmin } from '@/components/admin/women-membership-admin';
import { useRouter, useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { Suspense, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { api } from '@/lib/api';
import { HUBS, hubUrl, normalizeNavUrl, resolveHub } from '@/lib/hubs-meta';
import { HUB_GROUPS } from '@/lib/setting-groups';
import { Center, Spinner, inputCls } from '@/components/ui/ui';
import { RequirePerm } from '@/components/admin/guard';

/**
 * Every screen of the settings is its own downloadable piece, fetched when its tab is first opened (and kept by the browser afterwards).
 * Before, all ~40 screens were one big file that had to download and run before the settings page could react to a single click.
 */
function ScreenLoading() {
  return <Center><Spinner className="h-8 w-8" /></Center>;
}
const StructuredSettings = dynamic(() => import('@/components/admin/structured-settings').then((m) => m.StructuredSettings), { ssr: false, loading: () => <ScreenLoading /> });
const AdsAdmin = dynamic(() => import('@/components/admin/ads-admin').then((m) => m.AdsAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const AppointmentsAdmin = dynamic(() => import('@/components/admin/appointments-admin').then((m) => m.AppointmentsAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const BoardAdmin = dynamic(() => import('@/components/admin/board-admin').then((m) => m.BoardAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const BoardOrderAdmin = dynamic(() => import('@/components/admin/board-order-admin').then((m) => m.BoardOrderAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const MemberRolesAdmin = dynamic(() => import('@/components/admin/member-roles-admin').then((m) => m.MemberRolesAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const CommitteesAdmin = dynamic(() => import('@/components/admin/committees-admin').then((m) => m.CommitteesAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const CoursesAdmin = dynamic(() => import('@/components/admin/courses-admin').then((m) => m.CoursesAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const CustomersAdmin = dynamic(() => import('@/components/admin/customers-admin').then((m) => m.CustomersAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const DatesDashboard = dynamic(() => import('@/components/admin/dates-dashboard').then((m) => m.DatesDashboard), { ssr: false, loading: () => <ScreenLoading /> });
const DocumentsAdmin = dynamic(() => import('@/components/admin/documents-admin').then((m) => m.DocumentsAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const PressAdmin = dynamic(() => import('@/components/admin/documents-admin').then((m) => m.PressAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const ExpoAdmin = dynamic(() => import('@/components/admin/expo-admin').then((m) => m.ExpoAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const ExpoSettingsAdmin = dynamic(() => import('@/components/admin/expo-settings-admin').then((m) => m.ExpoSettingsAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const FaqsAdmin = dynamic(() => import('@/components/admin/faqs-admin').then((m) => m.FaqsAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const FooterAdmin = dynamic(() => import('@/components/admin/footer-admin').then((m) => m.FooterAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const GalleryAdmin = dynamic(() => import('@/components/admin/gallery-admin').then((m) => m.GalleryAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const G2tContent = dynamic(() => import('@/components/admin/get2trade-admin').then((m) => m.G2tContent), { ssr: false, loading: () => <ScreenLoading /> });
const G2tPackages = dynamic(() => import('@/components/admin/get2trade-admin').then((m) => m.G2tPackages), { ssr: false, loading: () => <ScreenLoading /> });
const G2tSpaces = dynamic(() => import('@/components/admin/get2trade-admin').then((m) => m.G2tSpaces), { ssr: false, loading: () => <ScreenLoading /> });
const IncubatorProjectsAdmin = dynamic(() => import('@/components/admin/incubator-projects-admin').then((m) => m.IncubatorProjectsAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const MediaNewsAdmin = dynamic(() => import('@/components/admin/media-news-admin').then((m) => m.MediaNewsAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const MedicalDoctorsEditor = dynamic(() => import('@/components/admin/medical-doctors-editor').then((m) => m.MedicalDoctorsEditor), { ssr: false, loading: () => <ScreenLoading /> });
const SettingsEditor = dynamic(() => import('@/components/admin/settings-editor').then((m) => m.SettingsEditor), { ssr: false, loading: () => <ScreenLoading /> });
const VideoNewsAdmin = dynamic(() => import('@/components/admin/video-news-admin').then((m) => m.VideoNewsAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const MembershipContent = dynamic(() => import('@/components/admin/membership-admin').then((m) => m.MembershipContent), { ssr: false, loading: () => <ScreenLoading /> });
const NavAdmin = dynamic(() => import('@/components/admin/nav-admin').then((m) => m.NavAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const OccasionsAdmin = dynamic(() => import('@/components/admin/occasions-admin').then((m) => m.OccasionsAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const PagesAdmin = dynamic(() => import('@/components/admin/pages-admin').then((m) => m.PagesAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const ScheduleAdmin = dynamic(() => import('@/components/admin/schedule-admin').then((m) => m.ScheduleAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const ServicesAdmin = dynamic(() => import('@/components/admin/services-admin').then((m) => m.ServicesAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const SubscribersAdmin = dynamic(() => import('@/components/admin/subscribers-admin').then((m) => m.SubscribersAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const BackupsAdmin = dynamic(() => import('@/components/admin/forms-admin').then((m) => m.BackupsAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const FormSubmissionsAdmin = dynamic(() => import('@/components/admin/forms-admin').then((m) => m.FormSubmissionsAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const FormsBuilderAdmin = dynamic(() => import('@/components/admin/forms-admin').then((m) => m.FormsBuilderAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const TrainersAdmin = dynamic(() => import('@/components/admin/trainers-admin').then((m) => m.TrainersAdmin), { ssr: false, loading: () => <ScreenLoading /> });
const WomenMenuAdmin = dynamic(() => import('@/components/admin/women-menu-admin').then((m) => m.WomenMenuAdmin), { ssr: false, loading: () => <ScreenLoading /> });

/** what each tab shows: "<hub>.<tab>" (the data about hubs and tabs - names, permissions - lives in lib/hubs-meta.ts) */
const SCREENS: Record<string, () => React.ReactNode> = {
  'home.hero': () => <StructuredSettings tabKey="home.hero" />,
  'home.about': () => <StructuredSettings tabKey="home.about" />,
  'home.chairman': () => <StructuredSettings tabKey="home.chairman" />,
  'home.shortcuts': () => <StructuredSettings tabKey="home.shortcuts" />,
  'home.merchant': () => <StructuredSettings tabKey="home.merchant" />,
  'home.medical': () => <SettingsEditor groups={['medical']} homeTab="medical" />,
  'home.banner': () => <StructuredSettings tabKey="home.banner" />,
  'home.sections': () => <StructuredSettings tabKey="home.sections" />,
  'identity.branding': () => <StructuredSettings tabKey="identity.branding" />,
  'identity.contact': () => <StructuredSettings tabKey="identity.contact" />,
  'identity.mail': () => <StructuredSettings tabKey="identity.mail" />,
  'identity.uploads': () => <StructuredSettings tabKey="identity.uploads" />,
  'identity.footer': () => <FooterAdmin />,
  'identity.menu': () => <NavAdmin />,
  'training.courses': () => <CoursesAdmin />, 'training.trainers': () => <TrainersAdmin />, 'training.trainees': () => <FormSubmissionsAdmin slugs={['course-registration']} />, 'training.trainerApps': () => <FormSubmissionsAdmin slugs={['trainer-application']} />, 'training.settings': () => <StructuredSettings tabKey="training.settings" />,
  'expo.exhibitors': () => <ExpoAdmin kind="exhibitor" />, 'expo.sponsors': () => <ExpoAdmin kind="sponsor" />, 'expo.sessions': () => <ExpoAdmin kind="session" />, 'expo.applications': () => <FormSubmissionsAdmin slugs={['expo-exhibitor', 'expo-visitor', 'expo-info']} />,
  'expo.faqs': () => <FaqsAdmin scope="expo" />, 'expo.links': () => <WomenMenuAdmin site="expo" />,
  'expo.about': () => <ExpoSettingsAdmin section="about" />, 'expo.sectors': () => <ExpoSettingsAdmin section="sectors" />, 'expo.info': () => <ExpoSettingsAdmin section="info" />,
  'expo.contact': () => <ExpoSettingsAdmin section="contact" />, 'expo.identity': () => <ExpoSettingsAdmin section="identity" />,
  'services.messages': () => <FormSubmissionsAdmin slugs={['contact-one-stop']} />, 'women.messages': () => <FormSubmissionsAdmin slugs={['contact-women']} />,
  'women.hero': () => <WomenHeroAdmin />, 'women.chair': () => <StructuredSettings tabKey="women.chair" />, 'women.statistics': () => <WomenStatisticsAdmin />, 'women.texts': () => <StructuredSettings tabKey="women.texts" />,
  'women.membership': () => <WomenMembershipAdmin />, 'women.applications': () => <FormSubmissionsAdmin slugs={['women-membership']} />, 'women.settings': () => <StructuredSettings tabKey="women.settings" />, 'women.links': () => <WomenMenuAdmin />,
  'membership.services': () => <ServicesAdmin kind="membership" />, 'membership.applications': () => <FormSubmissionsAdmin slugs={['membership']} />, 'membership.content': () => <MembershipContent />,
  'medical.info': () => <StructuredSettings tabKey="medical.info" />, 'medical.doctors': () => <MedicalDoctorsEditor />,
  'incubator.projects': () => <IncubatorProjectsAdmin />, 'incubator.applications': () => <FormSubmissionsAdmin slugs={['incubator-application']} />, 'incubator.settings': () => <StructuredSettings tabKey="incubator.settings" />,
  'get2trade.bookings': () => <FormSubmissionsAdmin slugs={['get2trade-booking', 'get2trade-inquiry']} />, 'get2trade.spaces': () => <G2tSpaces />, 'get2trade.packages': () => <G2tPackages />, 'get2trade.content': () => <G2tContent />,
  'services.services': () => <ServicesAdmin />, 'services.hours': () => <ScheduleAdmin />, 'services.dates': () => <AppointmentsAdmin />, 'services.dashboard': () => <DatesDashboard />, 'services.customers': () => <CustomersAdmin />, 'services.settings': () => <StructuredSettings tabKey="services.settings" />, 'services.statuses': () => <StructuredSettings tabKey="services.statuses" />,
  'documents.documents': () => <DocumentsAdmin />, 'library.library': () => <DocumentsAdmin kind="library" />, 'board.board': () => <BoardAdmin />, 'committees.committees': () => <CommitteesAdmin kind="sector" />,
  'media.news': () => <MediaNewsAdmin />, 'media.press': () => <PressAdmin />, 'media.video': () => <VideoNewsAdmin />, 'media.kit': () => <StructuredSettings tabKey="media.kit" />,
  'gallery.gallery': () => <GalleryAdmin />, 'occasions.events': () => <OccasionsAdmin view="events" />, 'agenda.events': () => <OccasionsAdmin view="agenda" />,
  'women.content': () => <CommitteesAdmin kind="women" />,
  'women.roles': () => <MemberRolesAdmin scope="women" />, 'board.positions': () => <MemberRolesAdmin scope="board" />, 'board.order': () => <BoardOrderAdmin />, 'committees.roles': () => <MemberRolesAdmin scope="committee" />,
  'about.about': () => <PagesAdmin slug="about" />, 'privacy.privacy': () => <PagesAdmin slug="privacy" />, 'terms.terms': () => <PagesAdmin slug="terms" />, 'faq.faqs': () => <FaqsAdmin />,
  'subscribers.subscribers': () => <SubscribersAdmin />, 'ads.ads': () => <AdsAdmin />,
  'forms.builder': () => <FormsBuilderAdmin />, 'backups.backups': () => <BackupsAdmin />,
};

/**
 * Settings hub: pick a page of the site, then work in its tabs (courses / trainers / trainees ..., page texts). The address keeps the
 * choice (?page=training&tab=courses), so a tab can be bookmarked. Users see only the pages and tabs they hold permissions for.
 */
function Hub() {
  const { t, lang, href } = useI18n();
  const { can } = useAuth();
  const router = useRouter();
  const sp = useSearchParams();
  const ar = lang === 'ar';
  const [query, setQuery] = useState('');

  // an old link (?page=pages&tab=faqs ...) opens the entry that holds that tab now
  const rawPage = sp.get('page');
  const rawTab = sp.get('tab') ?? undefined;
  useEffect(() => {
    const r = rawPage ? resolveHub(rawPage, rawTab) : null;
    if (r) { const q = new URLSearchParams(sp.toString()); q.set('page', r.hub); if (r.tab) q.set('tab', r.tab); router.replace(href(`/admin/settings?${q.toString()}`)); }
  }, [rawPage, rawTab]); // eslint-disable-line react-hooks/exhaustive-deps

  // every entry is named like its page in the main menu (Arabic and English): rename the menu item and the entry follows
  const [menuNames, setMenuNames] = useState<Record<string, { ar?: string; en?: string }>>({});
  useEffect(() => {
    const load = (l: 'ar' | 'en') => api<{ items: { title: string; url: string }[] }[]>('/public/nav', { params: { lang: l }, cache: 'no-store' }).catch(() => []);
    Promise.all([load('ar'), load('en')]).then(([a, e]) => {
      const m: Record<string, { ar?: string; en?: string }> = {};
      a.forEach((g) => g.items.forEach((i) => { (m[normalizeNavUrl(i.url)] ??= {}).ar = i.title; }));
      e.forEach((g) => g.items.forEach((i) => { (m[normalizeNavUrl(i.url)] ??= {}).en = i.title; }));
      setMenuNames(m);
    });
  }, []);
  const named = (h: (typeof HUBS)[number]) => {
    const hit = h.nav?.map((u) => menuNames[normalizeNavUrl(u)]).find(Boolean);
    return { ...h, ar: hit?.ar || h.ar, en: hit?.en || h.en };
  };

  const hubs = HUBS.map((h) => named({ ...h, tabs: h.tabs.filter((x) => can(...x.perms)) })).filter((h) => h.tabs.length > 0);
  if (hubs.length === 0) return <Center>{t('adm.noAccess')}</Center>;

  const hub = hubs.find((h) => h.key === sp.get('page'));
  const tab = hub ? hub.tabs.find((x) => x.key === sp.get('tab')) ?? hub.tabs[0] : undefined;
  // Switching page / tab only changes the address' query on the very same route. router.push() asked the server for the page again and the screen
  // stayed as it was until the answer came (a click that "did nothing"); the browser's own pushState is understood by Next (useSearchParams follows
  // it at once) and needs no server. The new tab appears in the same moment as the click.
  const go = (url: string) => {
    const full = href(url).replace(/^([^?#]*[^/?#])(\?|#|$)/, '$1/$2'); // the site's addresses end with a slash
    if (full !== window.location.pathname + window.location.search) window.history.pushState(null, '', full);
  };

  const qNorm = query.trim().toLowerCase();
  const matchesQuery = (h: (typeof hubs)[number]) => {
    if (!qNorm) return true;
    const hay = `${h.ar} ${h.en} ${h.hintAr} ${h.hintEn} ${h.tabs.map((x) => `${x.ar} ${x.en}`).join(' ')}`.toLowerCase();
    return hay.includes(qNorm);
  };
  const matchingTabs = (h: (typeof hubs)[number]) =>
    qNorm ? h.tabs.filter((x) => `${x.ar} ${x.en}`.toLowerCase().includes(qNorm)).slice(0, 4) : [];

  const knownHubKeys = new Set(HUB_GROUPS.flatMap((g) => g.keys));
  const groupedHubs = HUB_GROUPS.map((g) => ({
    ...g,
    items: g.keys.map((k) => hubs.find((h) => h.key === k)).filter((h): h is (typeof hubs)[number] => !!h && matchesQuery(h)),
  })).filter((g) => g.items.length > 0);
  const extraHubs = hubs.filter((h) => !knownHubKeys.has(h.key) && matchesQuery(h));

  const renderCard = (h: (typeof hubs)[number]) => {
    const hitTabs = matchingTabs(h);
    return (
      <div key={h.key} className="flex flex-col justify-between rounded-2xl bg-white p-4 shadow-card ring-1 ring-line transition hover:-translate-y-0.5 hover:ring-primary">
        <button type="button" onClick={() => { setQuery(''); go(hubUrl(h.key)); }} className="text-start">
          <span className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl" style={{ backgroundColor: `${h.color}22`, color: h.color }} aria-hidden="true">{h.icon}</span>
            <span className="min-w-0">
              <span className="block truncate font-bold text-secondary">{ar ? h.ar : h.en}</span>
              <span className="block text-xs text-gray-500">{h.tabs.length} {ar ? 'تبويب' : h.tabs.length === 1 ? 'tab' : 'tabs'}</span>
            </span>
          </span>
          <span className="mt-2 line-clamp-2 block text-xs leading-5 text-gray-600">{ar ? h.hintAr : h.hintEn}</span>
        </button>
        {hitTabs.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line/60 pt-2.5">
            {hitTabs.map((x) => (
              <button
                key={x.key}
                type="button"
                onClick={() => { setQuery(''); go(hubUrl(h.key, x.key)); }}
                className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-secondary transition hover:bg-primary hover:text-white"
              >
                {ar ? x.ar : x.en}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('adm.settings')}</h1>
          <p className="mt-1 text-sm text-gray-500">{ar ? 'ابحث أو اختر الصفحة المطلوبة للوصول السريع لتبويباتها وإعداداتها.' : 'Search or pick any section below for quick access to its tabs and settings.'}</p>
        </div>
        {!hub && (
          <div className="relative w-full sm:w-80">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={ar ? 'ابحث عن صفحة أو تبويب (مثل: التذييل، البريد)…' : 'Search settings or tabs (e.g. footer, mail)…'}
              className={`${inputCls} py-2 text-xs`}
            />
          </div>
        )}
      </div>

      {!hub ? (
        groupedHubs.length === 0 && extraHubs.length === 0 ? (
          <div className="rounded-2xl bg-white p-8 text-center shadow-card ring-1 ring-line">
            <p className="text-sm text-gray-500">{ar ? 'لا توجد إعدادات مطابقة لبحثك.' : 'No settings match your search.'}</p>
            <button type="button" onClick={() => setQuery('')} className="mt-3 rounded-full bg-primary/10 px-4 py-1.5 text-xs font-bold text-primary hover:bg-primary/20">
              {ar ? 'إعادة ضبط البحث' : 'Clear search'}
            </button>
          </div>
        ) : (
          <div className="space-y-7">
            {groupedHubs.map((g) => (
              <section key={g.id}>
                <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-secondary">
                  <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
                  <span>{ar ? g.ar : g.en}</span>
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
                  {g.items.map(renderCard)}
                </div>
              </section>
            ))}
            {extraHubs.length > 0 && (
              <section>
                <h2 className="mb-3 text-sm font-extrabold text-secondary">{ar ? 'أخرى' : 'Other'}</h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
                  {extraHubs.map(renderCard)}
                </div>
              </section>
            )}
          </div>
        )
      ) : (
        <>
          {/* phones & tablets: all-settings link + grouped dropdown */}
          <div className="mb-4 flex items-center gap-2 lg:hidden">
            <button type="button" onClick={() => go('/admin/settings')} className="shrink-0 rounded-xl border border-line bg-white px-3 py-2.5 text-xs font-bold text-secondary hover:border-primary">
              {ar ? '← الكل' : '← All'}
            </button>
            <select aria-label={ar ? 'صفحة الإعدادات' : 'Settings page'} value={hub.key} onChange={(e) => go(hubUrl(e.target.value))} className="min-w-0 flex-1 rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-semibold text-secondary">
              {HUB_GROUPS.map((g) => {
                const items = g.keys.map((k) => hubs.find((h) => h.key === k)).filter((h): h is (typeof hubs)[number] => !!h);
                if (!items.length) return null;
                return (
                  <optgroup key={g.id} label={ar ? g.ar : g.en}>
                    {items.map((h) => <option key={h.key} value={h.key}>{h.icon} {ar ? h.ar : h.en}</option>)}
                  </optgroup>
                );
              })}
            </select>
          </div>

          <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
            {/* desktop: grouped side menu with overview button & quick filter */}
            <nav aria-label={t('adm.settings')} className="hidden w-64 shrink-0 overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line lg:sticky lg:top-24 lg:block">
              <div className="border-b border-line p-2.5 space-y-2">
                <button type="button" onClick={() => { setQuery(''); go('/admin/settings'); }}
                  className="flex w-full items-center justify-between rounded-xl bg-gray-50 px-3 py-2 text-xs font-bold text-secondary transition hover:bg-primary/10 hover:text-primary">
                  <span>{ar ? '← كل أقسام الإعدادات' : '← All settings'}</span>
                </button>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={ar ? 'تصفية القائمة…' : 'Filter menu…'}
                  className={`${inputCls} px-3 py-1.5 text-xs`}
                />
              </div>
              {/* the card clips (rounded corners); only this inner box scrolls, so the scrollbar stays inside the card's border */}
              <div className="space-y-4 p-3 [scrollbar-width:thin] lg:max-h-[calc(100vh-12rem)] lg:overflow-y-auto lg:overscroll-contain">
                {groupedHubs.map((g) => (
                  <div key={g.id}>
                    <div className="mb-1.5 px-2.5 text-[11px] font-bold uppercase tracking-wide text-gray-400">{ar ? g.ar : g.en}</div>
                    <div className="space-y-0.5">
                      {g.items.map((h) => (
                        <button key={h.key} type="button" onClick={() => go(hubUrl(h.key))} aria-current={h.key === hub.key ? 'page' : undefined}
                          className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-start text-xs font-semibold transition ${h.key === hub.key ? 'text-white shadow-sm' : 'text-gray-700 hover:bg-primary/5 hover:text-primary'}`}
                          style={h.key === hub.key ? { backgroundColor: h.color } : undefined}>
                          <span className="w-4 shrink-0 text-center" aria-hidden="true">{h.icon}</span>
                          <span className="truncate">{ar ? h.ar : h.en}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                {extraHubs.length > 0 && (
                  <div>
                    <div className="mb-1.5 px-2.5 text-[11px] font-bold uppercase tracking-wide text-gray-400">{ar ? 'أخرى' : 'Other'}</div>
                    <div className="space-y-0.5">
                      {extraHubs.map((h) => (
                        <button key={h.key} type="button" onClick={() => go(hubUrl(h.key))} aria-current={h.key === hub.key ? 'page' : undefined}
                          className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-start text-xs font-semibold transition ${h.key === hub.key ? 'text-white shadow-sm' : 'text-gray-700 hover:bg-primary/5 hover:text-primary'}`}
                          style={h.key === hub.key ? { backgroundColor: h.color } : undefined}>
                          <span className="w-4 shrink-0 text-center" aria-hidden="true">{h.icon}</span>
                          <span className="truncate">{ar ? h.ar : h.en}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </nav>

            <section className="min-w-0 flex-1 rounded-2xl bg-white p-4 shadow-card ring-1 ring-line md:p-6">
              <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl" style={{ backgroundColor: `${hub.color}22`, color: hub.color }} aria-hidden="true">{hub.icon}</span>
                  <div className="min-w-0">
                    <div className="mb-0.5 flex items-center gap-1.5 text-xs text-gray-400">
                      <button type="button" onClick={() => go('/admin/settings')} className="hover:text-primary hover:underline">{t('adm.settings')}</button>
                      <span aria-hidden="true">/</span>
                      <span className="truncate text-gray-600">{ar ? hub.ar : hub.en}</span>
                    </div>
                    <h2 className="text-xl font-extrabold text-secondary">{ar ? hub.ar : hub.en}</h2>
                    <p className="text-xs text-gray-500">{ar ? hub.hintAr : hub.hintEn}</p>
                  </div>
                </div>
                {hub.nav?.[0] && (
                  <Link href={href(hub.nav[0])} className="shrink-0 rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-secondary transition hover:border-primary hover:text-primary">
                    {ar ? 'معاينة الصفحة' : 'View page'}
                  </Link>
                )}
              </header>

              {hub.tabs.length > 1 && (() => {
                // tabs with a `group` are shown in two levels: the groups first, then only the tabs of the open group
                const groups = hub.tabs.reduce<{ label: { ar: string; en: string }; tabs: typeof hub.tabs }[]>((rows, x) => {
                  if (!x.group) return rows;
                  const row = rows.find((r) => r.label.ar === x.group!.ar);
                  if (row) row.tabs.push(x); else rows.push({ label: x.group, tabs: [x] });
                  return rows;
                }, []);
                const open = groups.find((g) => g.tabs.some((x) => x.key === tab?.key));
                const shown = groups.length ? open?.tabs ?? [] : hub.tabs;
                const strip = 'flex gap-1 overflow-x-auto [scrollbar-width:thin] md:flex-wrap';
                return (
                  <div className="mb-5">
                    {groups.length > 0 && (
                      <div className={`${strip} border-b border-line`} role="tablist">
                        {groups.map((g) => (
                          <button key={g.label.ar} type="button" role="tab" aria-selected={g === open} onClick={() => { if (g !== open) go(hubUrl(hub.key, g.tabs[0].key)); }}
                            className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-bold transition ${g === open ? 'border-secondary text-secondary' : 'border-transparent text-gray-500 hover:text-secondary'}`}>{ar ? g.label.ar : g.label.en}</button>
                        ))}
                      </div>
                    )}
                    {shown.length > 1 && (
                      <div className={`${strip} ${groups.length ? 'pt-3' : ''}`} role="tablist">
                        {shown.map((x) => (
                          <button key={x.key} type="button" role="tab" aria-selected={x.key === tab?.key} onClick={() => go(hubUrl(hub.key, x.key))}
                            className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition ${x.key === tab?.key ? 'bg-secondary text-white' : 'bg-primary/10 text-secondary hover:bg-primary/20'}`}>{ar ? x.ar : x.en}</button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* each screen keeps its own permission check; its own title is hidden here because the tab already names it */}
              {tab && <div><RequirePerm key={`${hub.key}.${tab.key}`} any={tab.perms}><div className="[&_h1]:hidden">{SCREENS[`${hub.key}.${tab.key}`]?.() ?? null}</div></RequirePerm></div>}
            </section>
          </div>
        </>
      )}
    </>
  );
}

export default function SettingsPage() {
  return <Suspense fallback={<Center><Spinner /></Center>}><Hub /></Suspense>;
}
