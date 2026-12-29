'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, onSiteChange, readSnap, sessionHint, writeSnap } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { Center } from '@/components/ui/ui';
import { PageLoader } from '@/components/ui/page-loader';
import { Card } from '@/components/site/cards';
import { AboutRow, AgendaSection, WomenCommitteeSection, BreakingTicker, Company, Experts, FeaturedCarousel, GallerySection, HeroSlider, ExpoSection, MedicalSection, MerchantSection, Partners, RegularNews, SectionWrap, ServicesGrid, ShortcutsGrid, StatsRow, SubscribeSection, TeamSlider, Testimonials } from '@/components/site/home-sections';
import { AdMiddle } from '@/components/site/ad-slot';
import { SECTION_ORDER_KEYS } from '@/components/site/sections-meta';
import { useSite } from '@/components/site/site-context';
import { MoreLink } from '@/components/site/more-link';

export interface Home {
  breaking: Card[]; featured: Card[]; news: Card[]; team: Card[]; services: Card[]; testimonials: Card[];
  partners: { id: number; title: string; logo: string }[]; experts: Card[]; statistics: { id: number; title: string; excerpt?: string | null; subject?: string | null }[]; company: Card[];
}

/** The home page. `initial` is the home data read on the server (the news cards are then already in the HTML). */
export function HomeView({ initial = null }: { initial?: Home | null }) {
  const { lang, t, href } = useI18n();
  const { settings, loc, ready } = useSite();
  const [home, setHome] = useState<Home | null>(initial);
  const [err, setErr] = useState('');

  const jumped = useRef(false);
  const lastLoadAt = useRef(0);

  const load = useCallback((silent: boolean) => {
    if (!silent) setHome(null);
    lastLoadAt.current = Date.now();
    return api<Home>('/public/home', { params: { lang } })
      .then((h) => { setHome(h); setErr(''); writeSnap(`home:${lang}`, h); })
      .catch((e) => { if (!silent) setErr(e.message); }); // a failed background refresh keeps what is on screen
  }, [lang]);

  useEffect(() => {
    jumped.current = false;
    if (initial) {
      // fresh from the server: no request now; a signed-in person may see members-only items, so refresh quietly for them
      lastLoadAt.current = Date.now();
      if (sessionHint.has()) void load(true);
      return;
    }
    const snap = readSnap<Home>(`home:${lang}`);
    if (snap) { setHome(snap); void load(true); }
    else void load(false);
  }, [lang, load, initial]);

  // live updates: after an admin change (this tab or another) and on focus only if stale (>60s)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => { clearTimeout(timer); timer = setTimeout(() => void load(true), 250); };
    const ifStale = () => { if (Date.now() - lastLoadAt.current > 60_000) soon(); };
    const off = onSiteChange(soon);
    window.addEventListener('focus', ifStale);
    return () => { clearTimeout(timer); off(); window.removeEventListener('focus', ifStale); };
  }, [load]);

  // jump to #sec-x once, after the async content has rendered (not again on every background refresh)
  useEffect(() => {
    if (home && !jumped.current) {
      jumped.current = true;
      if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
    }
  }, [home]);

  if (err) return <Center>{err}</Center>;
  if (!home) return <PageLoader label={t('app.loadingPage')} />;

  const sh = settings.sections_home ?? {};
  const order = [...SECTION_ORDER_KEYS].filter((k) => sh[`${k}_visible`] !== false).sort((a, b) => (sh[`${a}_order`] ?? (a === 'breaking' ? 0 : 99)) - (sh[`${b}_order`] ?? (b === 'breaking' ? 0 : 99)));
  const title = (k: string) => loc('sections_home', `${k}_title`) || t(`sec.${k}`);

  const siteName = loc('branding', 'site_name');

  const render = (k: string) => {
    switch (k) {
      case 'breaking': return <BreakingTicker key={k} items={home.breaking} />;
      case 'ads': return <AdMiddle key={k} />;
      case 'hero': return <HeroSlider key={k} />;
      case 'about': return <AboutRow key={k} code={k} title={title(k)} />;
      case 'shortcuts': return <SectionWrap key={k} code={k} title={title(k)} compact><ShortcutsGrid /></SectionWrap>;
      case 'medical': return <MedicalSection key={k} code={k} title={title(k)} />;
      case 'merchant': return <MerchantSection key={k} code={k} title={title(k)} />;
      case 'expo': return <ExpoSection key={k} code={k} title={title(k)} />;
      case 'featured': return home.featured.length ? <SectionWrap key={k} code={k} title={title(k)}><FeaturedCarousel items={home.featured} /></SectionWrap> : null;
      case 'news': return <SectionWrap key={k} code={k} title={title(k)} action={<MoreLink href={href('/media')}>{t('site.allNews')}</MoreLink>}><RegularNews items={home.news} /></SectionWrap>;
      case 'agenda': return <AgendaSection key={k} code={k} title={title(k)} />;
      case 'women': return <WomenCommitteeSection key={k} code={k} title={title(k)} />;
      case 'gallery': return <GallerySection key={k} code={k} title={title(k)} />;
      case 'team': return home.team.length ? <SectionWrap key={k} code={k} title={title(k)}><TeamSlider items={home.team} /></SectionWrap> : null;
      case 'services': return home.services.length ? <SectionWrap key={k} code={k} title={title(k)}><ServicesGrid items={home.services} /></SectionWrap> : null;
      case 'testimonials': return home.testimonials.length ? <SectionWrap key={k} code={k} title={title(k)}><Testimonials items={home.testimonials} /></SectionWrap> : null;
      case 'partners': return home.partners.length ? <SectionWrap key={k} code={k} title={title(k)}><Partners items={home.partners} /></SectionWrap> : null;
      case 'experts': return home.experts.length ? <SectionWrap key={k} code={k} title={title(k)}><Experts items={home.experts} /></SectionWrap> : null;
      case 'statistics': return home.statistics.length ? <SectionWrap key={k} code={k} title={title(k)}><StatsRow items={home.statistics} /></SectionWrap> : null;
      case 'company': return home.company.length ? <SectionWrap key={k} code={k} title={title(k)}><Company items={home.company} /></SectionWrap> : null;
      case 'subscribe': return <SectionWrap key={k} code={k} title={title(k)} compact><SubscribeSection /></SectionWrap>;
      default: return null;
    }
  };

  // the bronze ads are a section too; until the database has its position they stay halfway down the page
  const sections = order.filter((k) => k !== 'ads' || sh.ads_order != null).map(render).filter(Boolean);
  if (sh.ads_order == null) sections.splice(Math.ceil(sections.length / 2), 0, <AdMiddle key="ads" />);

  return (
    <>
      {/* the page's one main heading, for screen readers and search engines (the hero titles are h2) */}
      <h1 className="sr-only">{siteName}</h1>
      {sections}
    </>
  );
}
