'use client';
import Link from 'next/link';
import { createContext, useContext, useEffect, useState } from 'react';
import { api, fileSrcSet, fileUrl } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { fmtDay } from '@/lib/utils';
import { Thumb } from '../cards';
import { CoverCard, CoverGrid } from '../cover-grid';
import { useSite } from '../site-context';
import { useMedicalInfo, MedicalHomeCard } from '../medical-home-card';
import { MerchantServicesSlider, useMerchantSlider } from '../merchant-services-slider';
import { MoreLink } from '../more-link';
import { SectionWrap, SmartLink } from './common';

export interface AgendaItem { id: number; title: string; date: string; images: string[] }

/** The chamber agenda: what is coming up or happening now, as a grid of events (the DCC EXPO banner is its own section, see ExpoSection). */
export const HomeSeed = createContext<{ agenda?: AgendaItem[]; women?: WomenData; gallery?: AlbumItem[] }>({});

export function AgendaSection({ code, title }: { code: string; title: string }) {
  const { lang, t, href } = useI18n();
  const seed = useContext(HomeSeed).agenda;
  const [items, setItems] = useState<AgendaItem[] | null>(seed ?? null);
  useEffect(() => {
    if (seed) return;
    // 'agenda' = upcoming + happening now; with 'upcoming' alone the list emptied as soon as an event had started
    api<{ data: AgendaItem[] }>('/public/occasions', { params: { lang, scope: 'agenda', limit: 4 }, cache: 'no-store' }).then((r) => setItems(r.data)).catch(() => setItems([]));
  }, [lang, seed]);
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
export function ExpoSection({ code, title: heading }: { code: string; title: string }) {
  const { s, loc, img } = useSite();
  const title = loc('promo', 'title'), text = loc('promo', 'text'), button = loc('promo', 'button');
  const link = String(s('promo', 'link') ?? '').trim(), image = img('promo', 'image');
  const from = String(s('expo', 'primary_color') ?? '') || '#4b1d7a', accent = String(s('expo', 'accent_color') ?? '') || '#c9a227';
  // no banner title = no slide; the switch is promo.visible (Sections & order)
  if (!title || s('promo', 'visible') === false) return null;
  return (
    <SectionWrap code={code} title={heading}>
      <div className="relative flex min-h-[200px] flex-col justify-center overflow-hidden rounded-2xl p-6 text-white shadow-card" style={{ backgroundImage: `linear-gradient(135deg, ${from}, ${from}d9)` }}>
        {image && <img src={fileUrl(image, 480)} srcSet={fileSrcSet(image, [320, 480, 640])} sizes="(max-width: 1024px) 100vw, 50vw" alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover opacity-30" />}
        <div className="relative">
          <h3 className="text-2xl font-extrabold leading-tight">{title}</h3>
          {text && <p className="mt-2 max-w-md text-sm leading-7 text-white/85">{text}</p>}
          {link && button && <SmartLink link={link} className="mt-4 inline-block rounded-full px-5 py-2 text-sm font-bold transition hover:brightness-110" style={{ backgroundColor: accent, color: from }}>{button}</SmartLink>}
        </div>
      </div>
    </SectionWrap>
  );
}

/** Home section `medical`: the medical center's card. */
export function MedicalSection({ code, title }: { code: string; title: string }) {
  const { img } = useSite();
  const info = useMedicalInfo();
  if (!info.hasInfo && !img('medical', 'slider_image')) return null;
  return <SectionWrap code={code} title={title}><MedicalHomeCard /></SectionWrap>;
}

/** Home section `merchant`: the Merchant Service Center slider. */
export function MerchantSection({ code, title }: { code: string; title: string }) {
  const merchant = useMerchantSlider(); // null = switched off in Settings, still loading, or nothing to show
  if (!merchant) return null;
  return <SectionWrap code={code} title={title}><MerchantServicesSlider {...merchant} /></SectionWrap>;
}

export interface WomenData { name: string; summary: string }

/** Businesswomen committee banner (own rose / charcoal theme from the committee's logo file); opens the committee page. */
export function WomenCommitteeSection({ code, title }: { code: string; title: string }) {
  const { lang, t, href } = useI18n();
  const seed = useContext(HomeSeed).women;
  const [d, setD] = useState<WomenData | null | undefined>(seed);
  useEffect(() => {
    if (seed) return;
    api<WomenData>('/public/committees/women', { params: { lang } }).then(setD).catch(() => setD(null));
  }, [lang, seed]);
  if (!d) return null;
  const to = href('/committees/women');
  const ROSE = '#C7878D', DARK = '#231F20';
  return (
    <SectionWrap code={code} title={title}>
      <div className="relative overflow-hidden rounded-3xl shadow-card" style={{ backgroundColor: DARK, color: '#fff' }}>
        <div className="pointer-events-none absolute -top-24 end-[-4rem] h-72 w-72 rounded-full opacity-20 blur-2xl" style={{ backgroundColor: ROSE }} aria-hidden="true" />
        <Link href={to} className="relative grid min-h-[260px] items-center gap-6 p-6 md:grid-cols-[auto,1fr] md:p-10">
          <img src="/brand/women-committee-icon.svg" alt={d.name} width={120} height={154} className="mx-auto h-36 w-auto md:h-44" />
          <div className="text-center md:text-start">
            <h3 className="text-2xl font-extrabold leading-tight md:text-3xl">{d.name}</h3>
            <p className="mt-2 text-base font-semibold" style={{ color: ROSE }}>{t('women.tagline')}</p>
            {d.summary && <p className="mt-3 line-clamp-3 max-w-2xl text-sm leading-7 text-white/75">{d.summary}</p>}
            <span className="mt-5 inline-block rounded-full px-6 py-2 text-sm font-bold" style={{ backgroundColor: ROSE, color: DARK }}>{t('women.cta')} →</span>
          </div>
        </Link>
      </div>
    </SectionWrap>
  );
}

export interface AlbumItem { id: number; title: string; kind: 'photos' | 'video'; thumb: string | null; thumbLayout?: 'wide' | 'normal' | null }

/** Photo and video strip (wireframe W01): the latest 5 items (albums and videos), each opens its page; a video shows a play badge. */
export function GallerySection({ code, title }: { code: string; title: string }) {
  const { lang, t, href } = useI18n();
  const seed = useContext(HomeSeed).gallery;
  const [items, setItems] = useState<AlbumItem[] | null>(seed ?? null);
  useEffect(() => {
    if (seed) return;
    api<{ data: AlbumItem[] }>('/public/gallery', { params: { lang, limit: 5 }, cache: 'no-store' }).then((r) => setItems(r.data)).catch(() => setItems([]));
  }, [lang, seed]);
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
