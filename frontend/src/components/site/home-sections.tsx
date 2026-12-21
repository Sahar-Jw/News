'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, fileSrcSet, fileUrl } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { fmtDay, prettyUrl, telHref } from '@/lib/utils';
import { Modal, Stars } from '@/components/ui/ui';
import { Card, DefaultAvatar, FitImage, NewsCard, Thumb } from './cards';
import { CoverCard, CoverGrid } from './cover-grid';
import { ContactIcon, SocialIcon } from './icons';
import { CountUp, Reveal, Stagger } from './motion';
import { ContactForm } from './contact-form';
import { useSite } from './site-context';
import { MedicalHomeCard, useMedicalInfo } from './medical-home-card';
import { MerchantServicesSlider, useMerchantSlider } from './merchant-services-slider';
import { MoreLink } from './more-link';
import { ChairmanCard, useChairmanCard } from './chairman-card';
import { AboutSlider, useAboutSlides } from './about-slider';

export { BreakingTicker } from './breaking-ticker';
export { SubscribeSection } from './subscribe-section';
export { MedicalSlider } from './medical-slider';

/** Background band per section, so the page has rhythm instead of one flat sheet. */
const BANDS: Record<string, 'tint' | 'dark'> = { team: 'tint', experts: 'tint', testimonials: 'dark' };

/**
 * Section frame: optional eyebrow (small label above), title, accent bar and optional subtitle.
 * Eyebrow and subtitle come from Settings (sections_home → <section>_eyebrow / <section>_subtitle, per language)
 * and are simply not shown while empty.
 */
export function SectionWrap({ code, title, children, action, compact }: { code: string; title: string; children: React.ReactNode; action?: React.ReactNode; compact?: boolean }) {
  const { loc } = useSite();
  const eyebrow = loc('sections_home', `${code}_eyebrow`);
  const subtitle = loc('sections_home', `${code}_subtitle`);
  const band = BANDS[code];
  const dark = band === 'dark';
  return (
    <section
      id={`sec-${code}`}
      className={`relative scroll-mt-20 ${band === 'tint' ? 'bg-gradient-to-b from-transparent via-primary/[0.07] to-transparent' : ''} ${dark ? 'my-4 overflow-hidden bg-gradient-to-br from-secondary via-secondary to-primary/60 text-white' : ''}`}
    >
      {dark && <><div className="grid-lines pointer-events-none absolute inset-0" aria-hidden="true" /><div className="sheen" aria-hidden="true" /><div className="edge-glow pointer-events-none absolute inset-x-0 top-0" aria-hidden="true" /></>}
      <div className={`relative mx-auto max-w-7xl px-4 ${compact ? 'pb-1 pt-8 md:pb-2 md:pt-10' : 'py-8 md:py-10'}`}>
        <Reveal className="mb-6 text-center">
          {eyebrow && <span className={`inline-block rounded-full px-3.5 py-1 text-xs font-semibold ${dark ? 'bg-accent/20 text-white ring-1 ring-accent/50' : 'bg-accent/15 text-secondary ring-1 ring-accent/40'}`}>{eyebrow}</span>}
          <h2 className={`${eyebrow ? 'mt-3' : ''} text-xl font-extrabold leading-tight md:text-2xl ${dark ? '' : 'text-secondary'}`}>{title}</h2>
          {/* gold ornament: hairlines either side of a small diamond, like the logo's flourishes */}
          <div className="mt-3 flex items-center justify-center gap-2.5" aria-hidden="true">
            <span className="bar-draw h-px w-14 bg-gradient-to-r from-transparent to-accent" />
            <span className="relative h-2.5 w-2.5 rotate-45 border border-accent"><span className="absolute inset-[2px] bg-accent" /></span>
            <span className="bar-draw h-px w-14 bg-gradient-to-l from-transparent to-accent" />
          </div>
          {subtitle && <p className={`mx-auto mt-3 max-w-2xl text-sm leading-7 ${dark ? 'text-white/70' : 'text-[color:var(--muted)]'}`}>{subtitle}</p>}
        </Reveal>
        {children}
        {action && <div className="mt-5 text-center">{action}</div>}
      </div>
    </section>
  );
}

/** A setting link: "/path#hash" stays inside the site, "https://…" opens a new tab. */
function SmartLink({ link, className, style, children }: { link: string; className: string; style?: React.CSSProperties; children: React.ReactNode }) {
  const { href } = useI18n();
  if (/^https?:\/\//i.test(link)) return <a href={link} target="_blank" rel="noopener noreferrer" className={className} style={style}>{children}</a>;
  const [path, hash] = link.split('#');
  return <Link href={`${href(path || '/')}${hash ? `#${hash}` : ''}`} className={className} style={style}>{children}</Link>;
}

interface AgendaItem { id: number; title: string; date: string; images: string[] }

/** Small heading of one column of the agenda row (same look as the section titles: title, gold ornament, optional subtitle). */
function ColumnTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-5 text-center">
      <h2 className="text-xl font-extrabold leading-tight text-secondary md:text-2xl">{title}</h2>
      <div className="mt-3 flex items-center justify-center gap-2.5" aria-hidden="true">
        <span className="h-px w-14 bg-gradient-to-r from-transparent to-accent" />
        <span className="relative h-2.5 w-2.5 rotate-45 border border-accent"><span className="absolute inset-[2px] bg-accent" /></span>
        <span className="h-px w-14 bg-gradient-to-l from-transparent to-accent" />
      </div>
      {subtitle && <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-[color:var(--muted)]">{subtitle}</p>}
    </div>
  );
}

/** The chamber agenda: what is coming up or happening now, as a grid of events (the DCC EXPO banner lives in the medical row, see MedicalExpoRow). */
export function AgendaSection({ code, title }: { code: string; title: string }) {
  const { lang, t, href } = useI18n();
  const [items, setItems] = useState<AgendaItem[] | null>(null);
  useEffect(() => {
    // 'agenda' = upcoming + happening now; with 'upcoming' alone the list emptied as soon as an event had started
    api<{ data: AgendaItem[] }>('/public/occasions', { params: { lang, scope: 'agenda', limit: 4 }, cache: 'no-store' }).then((r) => setItems(r.data)).catch(() => setItems([]));
  }, [lang]);
  if (items === null) return null;
  return (
    <SectionWrap code={code} title={title} action={<MoreLink href={href('/agenda')}>{t('home.allEvents')}</MoreLink>}>
      {items.length > 0 ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {items.map((o) => (
            <li key={o.id}>
              <Link prefetch={false} href={href(`/occasions/${o.id}`)} className="group flex items-center gap-4 rounded-2xl bg-white p-3 shadow-card ring-1 ring-line transition hover:-translate-y-0.5 hover:ring-accent">
                <Thumb src={o.images[0]} alt="" className="h-16 w-24 shrink-0 rounded-xl" />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-primary">{fmtDay(lang, o.date)}</span>
                  <span className="mt-0.5 line-clamp-2 block font-bold text-secondary group-hover:text-primary">{o.title}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="rounded-2xl bg-white p-6 text-center text-sm text-gray-500 shadow-card ring-1 ring-line">{t('pub.noOccasions')}</p>}
    </SectionWrap>
  );
}

/**
 * The EXPO slide of the home page. Its content is ONLY what Settings -> Home page -> Banner holds (title, text, button, link, image): an empty title = no slide.
 * Its colours are the EXPO theme (Settings -> DCC EXPO -> colours), not the site theme.
 */
function ExpoColumn() {
  const { t } = useI18n();
  const { s, loc, img } = useSite();
  const title = loc('promo', 'title'), text = loc('promo', 'text'), button = loc('promo', 'button');
  const link = String(s('promo', 'link') ?? '').trim(), image = img('promo', 'image');
  const from = String(s('expo', 'primary_color') ?? '') || '#4b1d7a', accent = String(s('expo', 'accent_color') ?? '') || '#c9a227';
  return (
    <div className="flex h-full flex-col">
      <ColumnTitle title={t('home.promoHeading')} />
      <div className="relative flex min-h-[200px] flex-1 flex-col justify-center overflow-hidden rounded-2xl p-6 text-white shadow-card" style={{ backgroundImage: `linear-gradient(135deg, ${from}, ${from}d9)` }}>
        {image && <img src={fileUrl(image, 480)} srcSet={fileSrcSet(image, [320, 480, 640])} sizes="(max-width: 1024px) 100vw, 50vw" alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover opacity-30" />}
        <div className="relative">
          <h3 className="text-2xl font-extrabold leading-tight">{title}</h3>
          {text && <p className="mt-2 max-w-md text-sm leading-7 text-white/85">{text}</p>}
          {link && button && <SmartLink link={link} className="mt-4 inline-block rounded-full px-5 py-2 text-sm font-bold transition hover:brightness-110" style={{ backgroundColor: accent, color: from }}>{button}</SmartLink>}
        </div>
      </div>
    </div>
  );
}

/**
 * Home row "medical center + Merchant Service Center": the medical center's card next to the slider of the Merchant Service Center
 * (an introduction slide, then one slide per service). It is the home section `medical` (order / visibility / title in Settings -> Home page).
 * The DCC EXPO banner takes its own full-width line under the two when both are there; with only one of them, the EXPO banner sits beside it
 * as before, and without any medical data or services it simply takes the whole row.
 */
export function MedicalExpoRow({ code, title }: { code: string; title: string }) {
  const { t } = useI18n();
  const { loc, s } = useSite();
  const { hasInfo } = useMedicalInfo();
  const merchant = useMerchantSlider(); // null = switched off in Settings, still loading, or nothing to show
  const hasMerchant = !!merchant;
  // the EXPO slide shows only while it has a title (Settings -> Home page -> Banner) and its switch in Sections & order is on; otherwise the medical card takes the whole row
  const showExpo = !!loc('promo', 'title') && s('promo', 'visible') !== false;
  if (!hasInfo && !showExpo && !hasMerchant) return null;

  const cols: React.ReactNode[] = [];
  if (hasInfo) cols.push(
    <div key="medical" className="flex h-full flex-col">
      <ColumnTitle title={title} subtitle={loc('sections_home', `${code}_subtitle`)} />
      <div className="mt-auto h-[500px]"><MedicalHomeCard /></div>
    </div>,
  );
  if (hasMerchant) cols.push(
    <div key="merchant" className="flex h-full flex-col">
      <ColumnTitle title={t('os.title')} />
      <div className="mt-auto h-[500px]"><MerchantServicesSlider {...merchant!} /></div>
    </div>,
  );
  const expoBelow = cols.length === 2 && showExpo;
  if (showExpo && !expoBelow) cols.push(<ExpoColumn key="expo" />);

  return (
    <section id={`sec-${code}`} className="relative scroll-mt-20">
      <div className="relative mx-auto max-w-7xl px-4 py-8 md:py-10">
        <Reveal className={`grid grid-cols-1 items-stretch gap-8 ${cols.length > 1 ? 'lg:grid-cols-2' : ''}`}>{cols}</Reveal>
        {expoBelow && <Reveal className="mt-8"><ExpoColumn /></Reveal>}
      </div>
    </section>
  );
}

interface WomenAct { id: number; kind: string; title: string; body?: string; eventDate?: string | null }
interface WomenData { name: string; summary: string; tags: string[]; meetings: WomenAct[]; initiatives: WomenAct[]; recommendations: WomenAct[] }

/**
 * Businesswomen committee slider (own rose / charcoal theme from the committee's logo file).
 * Slide 1 is the committee card (logo, tagline); the next slides are its latest activities. Any slide opens the committee page.
 */
export function WomenCommitteeSection({ code, title }: { code: string; title: string }) {
  const { lang, t, href } = useI18n();
  const [d, setD] = useState<WomenData | null | undefined>(undefined);
  const [i, setI] = useState(0);
  const [hover, setHover] = useState(false);
  useEffect(() => {
    api<WomenData>('/public/committees/women', { params: { lang } }).then(setD).catch(() => setD(null));
  }, [lang]);
  const acts = useMemo(() => (d ? [...d.initiatives, ...d.meetings].slice(0, 4) : []), [d]);
  const count = 1 + acts.length;
  useEffect(() => {
    if (count < 2 || hover) return;
    const h = setInterval(() => setI((x) => (x + 1) % count), 6000);
    return () => clearInterval(h);
  }, [count, hover]);
  if (!d) return null;
  const to = href('/committees/women');
  const ROSE = '#C7878D', DARK = '#231F20';
  const go = (n: number) => setI((n + count) % count);
  return (
    <SectionWrap code={code} title={title}>
      <div
        className="relative overflow-hidden rounded-3xl shadow-card"
        style={{ backgroundColor: DARK, color: '#fff' }}
        onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      >
        <div className="pointer-events-none absolute -top-24 end-[-4rem] h-72 w-72 rounded-full opacity-20 blur-2xl" style={{ backgroundColor: ROSE }} aria-hidden="true" />
        <div className="relative min-h-[260px]">
          {i === 0 ? (
            <Link href={to} className="grid items-center gap-6 p-6 md:grid-cols-[auto,1fr] md:p-10">
              <img src="/brand/women-committee-icon.svg" alt={d.name} width={120} height={154} className="mx-auto h-36 w-auto md:h-44" />
              <div className="text-center md:text-start">
                <h3 className="text-2xl font-extrabold leading-tight md:text-3xl">{d.name}</h3>
                <p className="mt-2 text-base font-semibold" style={{ color: ROSE }}>{t('women.tagline')}</p>
                {d.summary && <p className="mt-3 line-clamp-3 max-w-2xl text-sm leading-7 text-white/75">{d.summary}</p>}
                <span className="mt-5 inline-block rounded-full px-6 py-2 text-sm font-bold" style={{ backgroundColor: ROSE, color: DARK }}>{t('women.cta')} →</span>
              </div>
            </Link>
          ) : (
            (() => {
              const a = acts[i - 1];
              return (
                <Link href={to} className="flex h-full min-h-[260px] flex-col justify-center gap-3 p-6 md:p-10">
                  <span className="inline-block w-fit rounded-full px-3 py-1 text-xs font-bold" style={{ backgroundColor: ROSE, color: DARK }}>
                    {a.eventDate ? fmtDay(lang, a.eventDate) : d.name}
                  </span>
                  <h3 className="max-w-3xl text-xl font-extrabold leading-snug md:text-2xl">{a.title}</h3>
                  {a.body && <p className="line-clamp-3 max-w-3xl text-sm leading-7 text-white/75">{a.body}</p>}
                  <span className="mt-2 text-sm font-bold" style={{ color: ROSE }}>{t('women.cta')} →</span>
                </Link>
              );
            })()
          )}
        </div>
        {count > 1 && (
          <div className="relative flex items-center justify-center gap-3 pb-4">
            <button type="button" aria-label="‹" onClick={() => go(i - 1)} className="h-7 w-7 rounded-full text-sm ring-1 ring-white/30 hover:bg-white/10">‹</button>
            {Array.from({ length: count }).map((_, n) => (
              <button key={n} type="button" aria-label={String(n + 1)} onClick={() => setI(n)} className="h-2 rounded-full transition-all" style={{ width: n === i ? 24 : 8, backgroundColor: n === i ? ROSE : 'rgba(255,255,255,.35)' }} />
            ))}
            <button type="button" aria-label="›" onClick={() => go(i + 1)} className="h-7 w-7 rounded-full text-sm ring-1 ring-white/30 hover:bg-white/10">›</button>
          </div>
        )}
      </div>
    </SectionWrap>
  );
}

interface AlbumItem { id: number; title: string; kind: 'photos' | 'video'; thumb: string | null; thumbLayout?: 'wide' | 'normal' | null }

/** Photo and video strip (wireframe W01): the latest 5 items (albums and videos), each opens its page; a video shows a play badge. */
export function GallerySection({ code, title }: { code: string; title: string }) {
  const { lang, t, href } = useI18n();
  const [items, setItems] = useState<AlbumItem[] | null>(null);
  useEffect(() => {
    api<{ data: AlbumItem[] }>('/public/gallery', { params: { lang, limit: 5 }, cache: 'no-store' }).then((r) => setItems(r.data)).catch(() => setItems([]));
  }, [lang]);
  if (!items || items.length === 0) return null;
  return (
    <SectionWrap code={code} title={title} action={<MoreLink href={href('/gallery')}>{t('home.allPhotos')}</MoreLink>}>
      <CoverGrid rowClass="[--h:150px] lg:[--h:170px]">
        {items.map((g) => (
          <CoverCard key={g.id} href={href(`/gallery/${g.id}`)} src={g.thumb} alt={g.title} layout={g.thumbLayout}
            overlay={g.kind === 'video' && (
              <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white ring-2 ring-white/70 transition group-hover:scale-110 group-hover:bg-primary/90"><svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><path d="M8 5v14l11-7z" /></svg></span>
              </span>
            )}>
            <span className="block truncate px-3 py-2 text-xs font-bold text-secondary">{g.title}</span>
          </CoverCard>
        ))}
      </CoverGrid>
    </SectionWrap>
  );
}

/** Quick links under the hero: up to 6 shortcuts from Settings (shortcuts → itemN_title_ar/en + itemN_link). Empty title or link = not shown. */
export function ShortcutsGrid() {
  const { s, loc } = useSite();
  const { href } = useI18n();
  const items = [1, 2, 3, 4, 5, 6]
    .map((n) => ({ n, title: loc('shortcuts', `item${n}_title`), link: String(s('shortcuts', `item${n}_link`) ?? '').trim() }))
    .filter((x) => x.title && x.link);
  if (!items.length) return null;
  const cls = 'group flex h-full flex-col items-center justify-center gap-2 rounded-2xl bg-white px-3 py-5 text-center text-sm font-bold text-secondary shadow-card ring-1 ring-line transition hover:-translate-y-0.5 hover:text-primary hover:ring-accent';
  const body = (title: string) => (
    <>
      <span className="relative h-2.5 w-2.5 rotate-45 border border-accent transition group-hover:bg-accent" aria-hidden="true" />
      <span className="leading-6">{title}</span>
    </>
  );
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
      {items.map((x) => {
        if (/^https?:\/\//i.test(x.link)) return <a key={x.n} href={x.link} target="_blank" rel="noopener noreferrer" className={cls}>{body(x.title)}</a>;
        const [path, hash] = x.link.split('#');
        return <Link key={x.n} href={`${href(path || '/')}${hash ? `#${hash}` : ''}`} className={cls}>{body(x.title)}</Link>;
      })}
    </div>
  );
}

/**
 * Home hero: as wide as the page (edge to edge). The picture fills it (1920x600 is the size to upload); the title, the description and the slide's
 * button (a page chosen in Settings, with its own text) sit at the bottom-start corner. The chairman's word card is no longer on the hero:
 * it sits in the About row under it (see AboutRow).
 */
export function HeroSlider() {
  const { s, loc, img } = useSite();
  const { t, href, dir } = useI18n();
  const slides = [1, 2, 3, 4, 5]
    .map((n) => ({
      image: img('hero', `slide${n}_image`), title: loc('hero', `slide${n}_title`), desc: loc('hero', `slide${n}_description`),
      link: String(s('hero', `slide${n}_link`) ?? '').trim(), button: loc('hero', `slide${n}_button`),
      has: !!(s('hero', `slide${n}_image`) || s('hero', `slide${n}_title_ar`) || s('hero', `slide${n}_title_en`)),
    }))
    .filter((x) => x.has);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const many = slides.length > 1;
  useEffect(() => {
    if (!many || paused) return;
    const timer = window.setTimeout(() => setI((current) => (current + 1) % slides.length), 6000);
    return () => window.clearTimeout(timer);
  }, [i, many, paused, slides.length]);
  if (!slides.length) return null;
  const cur = slides[Math.min(i, slides.length - 1)];
  const rtl = dir === 'rtl';
  const go = (d: number) => setI((v) => (Math.min(v, slides.length - 1) + d + slides.length) % slides.length);
  const btnCls = 'inline-flex shrink-0 items-center gap-2 rounded-full bg-accent px-5 py-2 text-sm font-bold text-white shadow-lift transition hover:-translate-y-px hover:brightness-110 active:scale-[0.97]';
  const label = cur.button || t('hero.more');
  // plain <img> files (not text glyphs / inline icons), so switching the language never garbles them; the button arrow is mirrored in Arabic
  const arrow = <img src="/icons/arrow-right.svg" alt="" aria-hidden="true" width={16} height={16} draggable={false} className="h-4 w-4 rtl:-scale-x-100" />;
  let button: React.ReactNode = null;
  if (cur.link) {
    if (/^https?:\/\//i.test(cur.link)) button = <a href={cur.link} target="_blank" rel="noopener noreferrer" className={btnCls}>{label}{arrow}</a>;
    else { const [path, hash] = cur.link.split('#'); button = <Link href={`${href(path || '/')}${hash ? `#${hash}` : ''}`} className={btnCls}>{label}{arrow}</Link>; }
  }
  return (
    <section id="sec-hero" className="w-full" aria-roledescription="carousel">
      <div onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} className="relative h-[240px] w-full overflow-hidden bg-secondary/5 sm:h-[340px] lg:h-[clamp(380px,31vw,640px)]">
        {slides.map((sl, k) => (
          <div key={k} aria-hidden={k !== i} className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${k === i ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
            {sl.image
              ? <img src={fileUrl(sl.image, 960)} srcSet={fileSrcSet(sl.image, [480, 640, 960, 1280])} sizes="100vw" alt={sl.title} loading={k === 0 ? 'eager' : 'lazy'} fetchPriority={k === 0 ? 'high' : undefined} decoding="async" draggable={false} className="absolute inset-0 h-full w-full object-cover object-center" />
              : <FitImage src={sl.image} alt={sl.title} />}
          </div>
        ))}
        {/* soft shade at the bottom only, so the text and the dots stay readable while the picture stays whole */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/65 via-black/25 to-transparent" aria-hidden="true" />
        {(cur.title || cur.desc || button) && (
          <div key={i} className="hero-in absolute inset-x-0 bottom-0">
           <div className="mx-auto max-w-7xl px-5 pb-11 text-white md:px-8 md:pb-12">
            {cur.title && <h2 className="hero-desc max-w-3xl text-lg font-extrabold leading-snug drop-shadow sm:text-xl md:text-3xl">{cur.title}</h2>}
            {cur.desc && <p className="hero-desc mt-1 line-clamp-2 max-w-2xl text-sm leading-7 text-white/90 drop-shadow md:text-base">{cur.desc}</p>}
            {button && <div className="hero-desc mt-3">{button}</div>}
           </div>
          </div>
        )}
        {many && (
          <>
            {/* the arrows are image files fixed to the physical left / right edge; in Arabic the left one goes forward, in English backward */}
            <HeroArrow side="left" onClick={() => go(rtl ? 1 : -1)} label={rtl ? t('app.next') : t('app.prev')} />
            <HeroArrow side="right" onClick={() => go(rtl ? -1 : 1)} label={rtl ? t('app.prev') : t('app.next')} />
          </>
        )}
        {many && (
          <div className="absolute inset-x-0 bottom-2 z-10 flex items-center justify-center gap-1.5" role="tablist">
            {slides.map((_, k) => (
              <button key={k} type="button" role="tab" aria-selected={k === i} aria-label={`slide ${k + 1}`} onClick={() => setI(k)} className="flex min-h-[24px] min-w-[24px] items-center justify-center p-2">
                <span className={`block h-2 rounded-full shadow transition-all ${k === i ? 'w-6 bg-accent' : 'w-2 bg-white/70 hover:bg-white'}`} />
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * Home row under the hero: the About slider (3/4 of the row: text slides written in Settings -> Home page -> About) next to the chairman's word
 * card (1/4, a plain solid card). One of the two alone takes the whole row; with neither, the section is not shown. It is the home section
 * `about` (order / visibility / title in Settings -> Home page).
 */
export function AboutRow({ code, title }: { code: string; title: string }) {
  const about = useAboutSlides();
  const chairman = useChairmanCard();
  if (!about && !chairman) return null;
  const both = !!about && !!chairman;
  const cards = (
    <Reveal className={`grid items-stretch gap-5 ${both ? 'lg:grid-cols-4' : ''}`}>
      {about && <div className={`h-full ${both ? 'lg:col-span-3' : ''}`}><AboutSlider {...about} /></div>}
      {chairman && <div className={`h-full ${both ? 'lg:col-span-1' : 'mx-auto w-full max-w-3xl'}`}><ChairmanCard data={chairman} layout={both ? 'auto' : 'row'} /></div>}
    </Reveal>
  );
  // without a written slide there is no "About" to title: the chairman's card stands alone, without the section heading
  if (!about) return <section id={`sec-${code}`} className="relative mx-auto max-w-7xl scroll-mt-20 px-4 py-8 md:py-10">{cards}</section>;
  return <SectionWrap code={code} title={title}>{cards}</SectionWrap>;
}

/** Arrow of the home hero: a round button holding an <img> (SVG file from /public/icons), on the physical left / right edge. */
function HeroArrow({ side, onClick, label }: { side: 'left' | 'right'; onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label}
      className={`absolute top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 ring-1 ring-white/40 backdrop-blur-sm transition hover:bg-black/60 active:scale-95 md:h-11 md:w-11 ${side === 'left' ? 'left-2 md:left-4' : 'right-2 md:right-4'}`}>
      <img src={side === 'left' ? '/icons/chevron-left.svg' : '/icons/chevron-right.svg'} alt="" aria-hidden="true" width={24} height={24} draggable={false} className="h-5 w-5 md:h-6 md:w-6" />
    </button>
  );
}

/** Round carousel arrow on the physical left / right edge (an SVG, so the browser never mirrors it in RTL). */
function Arrow({ side, onClick, label, below = false, disabled = false }: { side: 'left' | 'right'; onClick: () => void; label: string; below?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={below
        ? 'flex h-11 w-11 items-center justify-center rounded-full bg-primary text-white shadow-card transition hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-40'
        : `absolute top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-secondary/60 text-white ring-1 ring-accent/50 transition hover:bg-secondary/85 disabled:cursor-not-allowed disabled:opacity-40 ${side === 'left' ? 'left-3' : 'right-3'}`}
    >
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={side === 'left' ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'} />
      </svg>
    </button>
  );
}

/** Latest featured news (max 5), one at a time: auto-advances, pauses on hover, arrows + dots. */
export function FeaturedCarousel({ items }: { items: Card[] }) {
  const { href, dir, t } = useI18n();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = items.length;
  useEffect(() => {
    if (n < 2 || paused) return;
    const id = setInterval(() => setI((v) => (v + 1) % n), 5000);
    return () => clearInterval(id);
  }, [n, paused]);
  useEffect(() => { if (i >= n) setI(0); }, [i, n]);
  if (!n) return null;
  const go = (d: number) => setI((v) => (v + d + n) % n);
  const rtl = dir === 'rtl';
  return (
    <div
      className="relative h-60 overflow-hidden rounded-3xl bg-secondary shadow-lift ring-2 ring-accent/60 md:h-80"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      role="region"
      aria-roledescription="carousel"
    >
      {items.map((x, k) => (
        <Link
          key={x.id}
          href={href(`/news/${x.id}`)}
          aria-hidden={k !== i}
          tabIndex={k === i ? 0 : -1}
          className={`absolute inset-0 block transition-opacity duration-700 ${k === i ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        >
          <FitImage src={x.images[0]} alt={x.title} />
          <div className="absolute inset-0 bg-gradient-to-t from-secondary/90 via-secondary/25 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-5 pb-10 text-white md:p-8 md:pb-12">
            <span className="rounded-full bg-accent px-3 py-1 text-xs font-bold text-secondary">{x.mainCategory}</span>
            <h3 className="mt-2 line-clamp-2 max-w-3xl pb-1.5 text-lg font-bold leading-[1.7] md:text-2xl md:leading-[1.6]">{x.title}</h3>
            {x.subject && <p className="mt-1 line-clamp-1 max-w-2xl text-xs text-gray-200 md:text-sm">{x.subject}</p>}
          </div>
        </Link>
      ))}
      {n > 1 && (
        <>
          {/* left/right are physical: in Arabic the left arrow goes forward, in English backward */}
          <Arrow side="left" onClick={() => go(rtl ? 1 : -1)} label={rtl ? t('app.next') : t('app.prev')} />
          <Arrow side="right" onClick={() => go(rtl ? -1 : 1)} label={rtl ? t('app.prev') : t('app.next')} />
          <div className="absolute inset-x-0 bottom-3 z-10 flex justify-center gap-2" dir={dir}>
            {items.map((x, k) => <button key={x.id} type="button" onClick={() => setI(k)} aria-label={`${k + 1} / ${n}`} className={`h-2.5 rounded-full transition-all ${k === i ? 'w-7 bg-white' : 'w-2.5 bg-white/50'}`} />)}
          </div>
        </>
      )}
    </div>
  );
}

export function RegularNews({ items }: { items: Card[] }) {
  const { t } = useI18n();
  if (!items.length) return <p className="text-gray-500">{t('site.noNews')}</p>;
  return <Stagger className="grid gap-6 lg:grid-cols-2">{items.map((n) => <NewsCard key={n.id} n={n} />)}</Stagger>;
}

/** Team: up to six random members (picked by the API on every load), with three picture-only cards visible. */
export function TeamSlider({ items }: { items: Card[] }) {
  const { dir, t } = useI18n();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const [viewW, setViewW] = useState(0);
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const measure = () => setViewW(element.getBoundingClientRect().width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const gap = 16;
  const perView = 3;
  const n = items.length;
  const slides = n > perView;
  const max = Math.max(0, n - perView);
  useEffect(() => { if (i > max) setI(max); }, [i, max]);
  useEffect(() => {
    if (!slides || paused || i >= max) return;
    const id = setInterval(() => setI((v) => Math.min(v + 1, max)), 3000);
    return () => clearInterval(id);
  }, [slides, paused, i, max]);
  if (!n) return null;
  const rtl = dir === 'rtl';
  const size = Math.min(120, Math.max(64, (viewW - (perView - 1) * gap) / perView));
  const frameW = perView * size + (perView - 1) * gap;
  const go = (d: number) => setI((v) => Math.max(0, Math.min(v + d, max)));
  return (
    <div className="mx-auto w-full max-w-5xl" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} role="region" aria-roledescription="carousel">
      <div ref={viewport} className="w-full py-1">
        <div className="flex justify-center">
          <div className="overflow-hidden" style={{ width: frameW }}>
            <div className={`flex transition-transform duration-500 ease-in-out ${slides ? '' : 'justify-center'}`} style={{ gap, transform: `translateX(${(rtl ? 1 : -1) * i * (size + gap)}px)` }}>
              {items.map((m) => (
                <div key={m.id} title={m.title} style={{ width: size, height: size }} className="shrink-0 overflow-hidden rounded-full border-2 border-white bg-white shadow-card ring-2 ring-accent/70">
                  {m.images[0] ? <img src={fileUrl(m.images[0])} alt={m.title} loading="lazy" className="h-full w-full rounded-full object-cover" /> : <DefaultAvatar className="h-full w-full rounded-full" />}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      {slides && (
        <div dir="ltr" className="mt-5 flex justify-center gap-4">
          <Arrow below side="left" disabled={rtl ? i === max : i === 0} onClick={() => go(rtl ? 1 : -1)} label={rtl ? t('app.next') : t('app.prev')} />
          <Arrow below side="right" disabled={rtl ? i === 0 : i === max} onClick={() => go(rtl ? -1 : 1)} label={rtl ? t('app.prev') : t('app.next')} />
        </div>
      )}
    </div>
  );
}

/** Service cards: icon, title, subject and a short content excerpt; each opens the full news item. */
export function ServicesGrid({ items }: { items: Card[] }) {
  const { href } = useI18n();
  if (!items.length) return null;
  return (
    <Stagger className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((x) => (
        <Link prefetch={false} key={x.id} href={href(`/news/${x.id}`)} className="group block rounded-2xl bg-white p-7 text-center shadow-card ring-1 ring-line transition duration-300 hover:-translate-y-1 hover:shadow-lift">
          {x.images[0] ? (
            <img src={fileUrl(x.images[0], 160)} loading="lazy" decoding="async" alt="" className="mx-auto mb-5 h-16 w-16 object-contain" />
          ) : (
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/15 to-accent/25 text-primary transition duration-300 group-hover:rotate-6 group-hover:from-primary group-hover:to-primary group-hover:text-white" aria-hidden>
              <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="14" x="2" y="7" rx="2" ry="2" /><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" /></svg>
            </div>
          )}
          <h3 className="mb-1 text-base font-bold transition group-hover:text-primary">{x.title}</h3>
          {x.subject && <p className="mb-2 text-sm font-medium text-[color:var(--muted)]">{x.subject}</p>}
          {x.excerpt && x.excerpt !== x.subject && <p className="line-clamp-3 text-sm leading-7 text-gray-600">{x.excerpt}</p>}
        </Link>
      ))}
    </Stagger>
  );
}

export function Testimonials({ items }: { items: Card[] }) {
  if (!items.length) return null;
  return (
    <div className="grid content-start gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((x) => (
        <div key={x.id} className="relative rounded-2xl bg-white p-6 text-ink shadow-card ring-1 ring-line">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" className="absolute end-5 top-5 text-primary/15" aria-hidden="true"><path d="M7.2 4C4.9 4 3 5.9 3 8.2V20h8.4V11.6H7.2V8.2h4.2V4H7.2Zm9.6 0c-2.3 0-4.2 1.9-4.2 4.2V20H21V11.6h-4.2V8.2H21V4h-4.2Z" /></svg>
          <Stars value={x.rating} />
          <h4 className="mt-2 font-bold">{x.title}</h4>
          <p className="mt-2 text-sm leading-7 text-gray-600">{x.excerpt}</p>
          <div className="mt-4 flex items-center gap-3">
            {x.images[0] ? <Thumb src={x.images[0]} className="h-10 w-10 rounded-full" /> : <DefaultAvatar className="h-10 w-10 rounded-full" />}
            <span className="text-sm text-gray-500">{x.subject}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

export function Partners({ items }: { items: { id: number; title: string; logo: string }[] }) {
  if (!items.length) return null;
  return (
    <Stagger className="grid grid-cols-2 items-center gap-6 rounded-2xl bg-white p-7 shadow-card ring-1 ring-line sm:grid-cols-3 md:grid-cols-5">
      {items.map((p) => <img key={p.id} src={fileUrl(p.logo)} alt={p.title} title={p.title} loading="lazy" className="mx-auto max-h-16 w-auto object-contain opacity-70 grayscale transition duration-300 hover:opacity-100 hover:grayscale-0" />)}
    </Stagger>
  );
}

/** Latest four experts; each card opens the full news item. */
export function Experts({ items }: { items: Card[] }) {
  const { href } = useI18n();
  if (!items.length) return null;
  return (
    <Stagger className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((x) => (
        <Link prefetch={false} key={x.id} href={href(`/news/${x.id}`)} className="group block overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line transition duration-300 hover:-translate-y-1 hover:shadow-lift">
          <div className="h-52 w-full overflow-hidden">
            {x.images[0] ? <Thumb src={x.images[0]} className="h-full w-full transition-transform duration-700 ease-out group-hover:scale-105" alt={x.title} /> : <DefaultAvatar className="h-full w-full" />}
          </div>
          <div className="p-5">
            <h3 className="text-sm font-bold transition group-hover:text-primary">{x.title}</h3>
            {x.subject && <div className="mt-0.5 text-xs font-medium text-primary">{x.subject}</div>}
            {x.excerpt && x.excerpt !== x.subject && <p className="mt-2 line-clamp-3 text-sm leading-7 text-gray-600">{x.excerpt}</p>}
          </div>
        </Link>
      ))}
    </Stagger>
  );
}

/** Up to five figures on one band: the value large on top (counts up when first seen), its title small underneath. */
export function StatsRow({ items }: { items: { id: number; title: string; excerpt?: string | null; subject?: string | null }[] }) {
  if (!items.length) return null;
  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-secondary via-secondary to-primary p-4 shadow-card md:p-4">
      <div className="grid-lines pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="sheen" aria-hidden="true" />
      {/* flex + grow (not a fixed 5-column grid): 5 cards share the band equally, 4 (or 3, 2, 1) stretch to fill it, and a short last row stretches too, so there is never an empty slot */}
      <Stagger className="relative flex flex-wrap justify-center gap-3">
        {items.map((x) => (
          <div key={x.id} className="flex min-w-0 grow basis-[calc(50%-0.375rem)] flex-col items-center justify-center rounded-2xl sm:basis-[calc(33.333%-0.5rem)] lg:basis-[calc(20%-0.6rem)] bg-white/[0.07] px-4 py-4 text-center text-white ring-1 ring-accent/40 backdrop-blur-sm">
            <CountUp value={x.excerpt || x.subject || ''} className="break-words font-display text-lg font-extrabold leading-tight text-[#ecdcb8] md:text-xl" />
            <div className="mt-3 text-xs text-white/80 md:text-sm">{x.title}</div>
          </div>
        ))}
      </Stagger>
    </div>
  );
}
/** Company overview: up to five pictures (random on every load); each opens its news item. */
export function Company({ items }: { items: Card[] }) {
  const { href } = useI18n();
  if (!items.length) return null;
  return (
    <Stagger className="flex flex-wrap justify-center gap-5">
      {items.map((x) => (
        <Link
          key={x.id}
          href={href(`/news/${x.id}`)}
          title={x.title}
          className="group relative block aspect-[4/3] w-[calc(50%-0.625rem)] overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line transition duration-300 hover:-translate-y-1 hover:shadow-lift sm:w-[calc(33.333%-0.85rem)] lg:w-[calc(20%-1rem)]"
        >
          {x.images[0] ? (
            <FitImage src={x.images[0]} alt={x.title} />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-primary/10 to-secondary/20 text-primary/60" aria-hidden>
              <svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" /><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" /><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" /><path d="M10 6h4" /><path d="M10 10h4" /><path d="M10 14h4" /><path d="M10 18h4" /></svg>
            </div>
          )}
        </Link>
      ))}
    </Stagger>
  );
}

export function ContactSection() {
  const { t, lang } = useI18n();
  const { s, loc } = useSite();
  const [mapOpen, setMapOpen] = useState(false);
  const socialKeys = ['facebook_url', 'x_url', 'instagram_url', 'linkedin_url', 'youtube_url', 'whatsapp_url', 'telegram_url'];
  const socialLabels: Record<string, [string, string]> = {
    facebook_url: ['فيسبوك', 'Facebook'], x_url: ['إكس', 'X'], instagram_url: ['إنستغرام', 'Instagram'],
    linkedin_url: ['لينكدإن', 'LinkedIn'], youtube_url: ['يوتيوب', 'YouTube'],
    whatsapp_url: ['واتساب', 'WhatsApp'], telegram_url: ['تيليغرام', 'Telegram'],
  };
  // label, text, icon, always left-to-right (numbers / email / url), optional link
  type Row = { label: string; value: string | null; icon: 'phone' | 'mobile' | 'fax' | 'email' | 'website' | 'address' | 'hours'; ltr: boolean; link?: string; external?: boolean };
  const phone = s('contact', 'phone');
  const mobile = s('contact', 'mobile');
  const email = s('contact', 'email');
  const website = s('contact', 'website_url');
  const rows: Row[] = [
    { label: t('site.phone'), value: phone, icon: 'phone', ltr: true, link: phone ? telHref(phone) : undefined },
    { label: t('site.mobile'), value: s('contact', 'mobile'), icon: 'mobile', ltr: true, link: mobile ? telHref(mobile) : undefined },
    { label: t('site.fax'), value: s('contact', 'fax'), icon: 'fax', ltr: true },
    { label: t('site.email'), value: email, icon: 'email', ltr: true, link: email ? `mailto:${email}` : undefined },
    { label: t('site.website'), value: website ? prettyUrl(website) : null, icon: 'website', ltr: true, link: website || undefined, external: true },
    { label: t('site.address'), value: loc('contact', 'address'), icon: 'address', ltr: false },
    { label: t('site.hours'), value: loc('contact', 'working_hours'), icon: 'hours', ltr: false },
  ];
  const map = s('contact', 'map_url');
  return (
    <div className="grid items-start gap-5 md:grid-cols-2">
      <Reveal className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-line">
        <ul className="divide-y divide-line">
          {rows.filter((r) => r.value).map((r) => {
            const text = r.ltr ? <bdi dir="ltr">{r.value}</bdi> : r.value;
            return (
              <li key={r.label} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><ContactIcon name={r.icon} size={16} /></span>
                <div className="min-w-0">
                  <div className="text-xs text-gray-500">{r.label}</div>
                  <div className="break-words text-sm font-medium">
                    {r.link ? <a href={r.link} {...(r.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className="hover:text-primary hover:underline">{text}</a> : text}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        {socialKeys.some((key) => s('social', key)) && (
          <div className="mt-5 border-t border-line pt-4">
            <h3 className="mb-3 text-sm font-bold text-secondary">{loc('footer', 'social_title') || (lang === 'ar' ? 'منصات التواصل' : 'Social media')}</h3>
            <div className="flex flex-wrap gap-2">
              {socialKeys.filter((key) => s('social', key)).map((key) => (
                <a key={key} href={s('social', key)} target="_blank" rel="noopener noreferrer" aria-label={socialLabels[key][lang === 'ar' ? 0 : 1]} title={socialLabels[key][lang === 'ar' ? 0 : 1]} className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary transition hover:-translate-y-0.5 hover:bg-primary hover:text-white">
                  <SocialIcon name={key} size={18} />
                </a>
              ))}
            </div>
          </div>
        )}
        {map && (
          <button type="button" onClick={() => setMapOpen(true)} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2 text-sm font-medium text-primary transition hover:bg-primary/10 active:scale-[0.97]">
            <ContactIcon name="address" size={16} />{t('site.showMap')}
          </button>
        )}
      </Reveal>
      {s('contact', 'show_form') !== false && <Reveal className="self-start rounded-2xl bg-white p-5 shadow-card ring-1 ring-line"><ContactForm /></Reveal>}
      {map && (
        <Modal open={mapOpen} onClose={() => setMapOpen(false)} title={t('site.map')} wide>
          <iframe src={map} title={t('site.map')} loading="lazy" className="h-[60vh] w-full rounded-lg border-0" />
        </Modal>
      )}
    </div>
  );
}
