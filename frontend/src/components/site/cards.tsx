'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { API_URL, fileSrcSet, fileUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/components/ui/toast';
import { useI18n } from '@/lib/i18n';
import { SECTIONS, fmtDate, fmtNum, newsPerm, shareLinks } from '@/lib/utils';
import { ContactIcon, SocialIcon } from './icons';
import { CoverLayout, asCoverLayout, useCardCover } from '@/lib/cover';

import { tr } from '@/lib/lang';
export interface Card {
  id: number;
  hasVideo?: boolean;
  title: string;
  subject: string | null;
  mainCategory: string;
  subcategory: string | null;
  topics: string[];
  excerpt: string;
  images: string[];
  /** card style of the first picture: 'wide' (landscape, shown whole across the card) | 'normal'; empty = measured by the browser */
  coverLayout?: CoverLayout | null;
  rating: number | null;
  publishAt: string | null;
  viewCount: number;
  body?: string | null;
  /** attached PDF (detail page only) */
  pdf?: string | null;
  /** every attached PDF (detail page only); `pdf` is the first one */
  pdfs?: string[];
  language: string;
}

/** Newspaper icon used when a news item has no picture. */
export function NewsGlyph({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
      <path d="M18 14h-8" /><path d="M15 18h-5" /><path d="M10 6h8v4h-8V6Z" />
    </svg>
  );
}

/** classes that fix a height (h-40, md:h-36, min-h-0 ...): a wide picture sets its own height */
const FIXED_HEIGHT = /^(?:[a-z0-9-]+:)*(?:min-|max-)?h-/;

/**
 * `layout` is for cards that show the cover of a record (gallery, events):
 *  - left out: the picture sits in the fixed frame given by `className` (everything that is not such a card);
 *  - 'wide': a landscape picture is shown whole across the card at its own height (the frame's height is ignored: no cut, no empty bands);
 *  - 'normal': the usual frame;
 *  - 'auto': as stored for older records that were never measured: the browser measures the picture and picks one of the two.
 */
export function Thumb({ src, className = '', alt = '', layout }: { src?: string | null; className?: string; alt?: string; layout?: CoverLayout | 'auto' | null }) {
  const cover = useCardCover(layout === 'wide' || layout === 'normal' ? layout : null, src);
  if (src && layout !== undefined && cover.layout === 'wide') {
    const free = className.split(/\s+/).filter((c) => c && !FIXED_HEIGHT.test(c)).join(' ');
    return <img ref={cover.ref} onLoad={cover.onLoad} src={fileUrl(src, 960)} srcSet={fileSrcSet(src)} sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px" alt={alt} loading="lazy" decoding="async" className={`block h-auto bg-gray-100 ${free}`} />;
  }
  if (src) {
    // a picture is shown whole on a plain background (never cropped); only round avatars fill their circle
    const round = /\brounded-full\b/.test(className);
    return <img ref={layout === 'auto' || layout === null ? cover.ref : undefined} onLoad={layout === 'auto' || layout === null ? cover.onLoad : undefined} src={fileUrl(src, 480)} srcSet={fileSrcSet(src)} sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px" alt={alt} loading="lazy" decoding="async" className={`${round ? 'object-cover' : 'object-contain bg-gray-100'} ${className}`} />;
  }
  return <div className={`flex items-center justify-center bg-gradient-to-br from-primary/20 to-secondary/20 text-primary/50 ${className}`} aria-hidden><NewsGlyph className="h-10 w-10" /></div>;
}

/** Default picture for a testimonial that has no image: a neutral person silhouette (inline, so nothing to host). */
export function DefaultAvatar({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" role="img" aria-label="" className={`shrink-0 ${className}`}>
      <rect width="64" height="64" fill="#e5e7eb" />
      <circle cx="32" cy="24" r="11" fill="#9ca3af" />
      <path d="M10 64c0-13 10-22 22-22s22 9 22 22z" fill="#9ca3af" />
    </svg>
  );
}

/**
 * Image that is never stretched or cropped: always shown whole (object-contain) on the frame's own plain colour, with no
 * blurred copy of the picture behind or beside it. The parent must be `relative` with a fixed size.
 * `cover` is the only way to fill a frame edge to edge (kept for a deliberate full-bleed use); `plain` is the same as the default now.
 */
export function FitImage({ src, alt = '', cover = false }: { src?: string | null; alt?: string; cover?: boolean; /** kept so existing callers still compile: the default is already the plain, whole picture */ plain?: boolean }) {
  if (!src) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-primary/60 to-secondary" aria-hidden>
        <NewsGlyph className="h-1/3 w-1/3 max-h-32 max-w-32 text-white/40" />
      </div>
    );
  }
  if (cover) return <img loading="lazy" decoding="async" src={fileUrl(src)} alt={alt} className="absolute inset-0 h-full w-full object-cover object-center" />;
  return <img src={fileUrl(src, 960)} srcSet={fileSrcSet(src)} sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" alt={alt} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-contain" />;
}

/**
 * Share buttons. They point at the API's share page (/public/news/:id/share): it carries the Open Graph tags
 * (title, description, picture) that Facebook / WhatsApp / LinkedIn need, then sends visitors on to the article.
 */
export function ShareRow({ id, title }: { id: number; title: string }) {
  const { t, href } = useI18n();
  const toast = useToast();
  const url = `${API_URL}/public/news/${id}/share`;
  const l = shareLinks(url, title);
  const [native, setNative] = useState(false);
  // plain link to the article itself (no preview page in between) – paste it anywhere
  const copy = async () => {
    const link = `${window.location.origin}${href(`/news/${id}`)}`;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // http / old browsers: select-and-copy fallback
      const ta = document.createElement('textarea');
      ta.value = link;
      ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } finally { ta.remove(); }
    }
    toast(t('site.copied'));
  };
  useEffect(() => setNative(typeof navigator !== 'undefined' && typeof navigator.share === 'function'), []);
  const items: [string, React.ReactNode, string][] = [
    ['facebook', <SocialIcon key="f" name="facebook_url" size={12} />, l.facebook],
    ['whatsapp', <SocialIcon key="w" name="whatsapp_url" size={12} />, l.whatsapp],
    ['linkedin', <SocialIcon key="l" name="linkedin_url" size={12} />, l.linkedin],
    ['email', <ContactIcon key="e" name="email" size={12} />, l.email],
  ];
  const cls = 'flex h-7 w-7 items-center justify-center rounded-full bg-primary/[0.07] text-ink/70 transition hover:-translate-y-px hover:bg-primary hover:text-white';
  return (
    <div className="flex items-center gap-1 text-xs text-gray-500">
      <span className="me-1">{t('site.share')}</span>
      {native && (
        <button type="button" aria-label={t('site.share')} title={t('site.share')} className={cls} onClick={() => navigator.share({ title, url }).catch(() => {})}>
          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><line x1="8.59" x2="15.42" y1="13.51" y2="17.49" /><line x1="15.41" x2="8.59" y1="6.51" y2="10.49" /></svg>
        </button>
      )}
      {items.map(([k, icon, h]) => (
        <a key={k} href={h} target="_blank" rel="noopener noreferrer" aria-label={`${t('site.share')} ${k}`} title={k} className={cls}>{icon}</a>
      ))}
      <button type="button" aria-label={t('site.copyLink')} title={t('site.copyLink')} className={cls} onClick={copy}>
        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>
      </button>
    </div>
  );
}

/** Characters shown from the excerpt before the "…" (about two lines in a card; change to taste). */
const EXCERPT_CHARS = 90;
function shortExcerpt(text: string) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= EXCERPT_CHARS) return clean;
  return clean.slice(0, EXCERPT_CHARS).replace(/\s+\S*$/, '') + '…';
}

/**
 * Excerpt of the side-picture card: it takes all the room left under the title and shows as many whole lines as fit there
 * (from `sm` up; on a phone the card has no spare height, so it is simply limited to 5 lines).
 */
function FillExcerpt({ text }: { text: string }) {
  const box = useRef<HTMLDivElement>(null);
  const p = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const el = box.current;
    const para = p.current;
    if (!el || !para || typeof ResizeObserver === 'undefined') return;
    const fit = () => {
      const style = getComputedStyle(para);
      const line = parseFloat(style.lineHeight) || 24;
      para.style.webkitLineClamp = style.position === 'absolute' ? String(Math.max(2, Math.floor(el.clientHeight / line))) : '';
    };
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text]);
  return (
    <div ref={box} className="sm:relative sm:min-h-[3rem] sm:flex-1">
      <p ref={p} className="line-clamp-5 text-sm leading-6 text-gray-600 sm:absolute sm:inset-x-0 sm:top-0">{text}</p>
    </div>
  );
}

/**
 * The whole card opens the news: the title link is stretched over the card (after:absolute inset-0),
 * and the links that do something else (category, subcategory, share, edit) sit above it with `relative z-10`.
 * Both styles have exactly the same card width (the grid decides it); only the picture frame differs.
 * Two styles, by the shape of the cover picture (`coverLayout`, chosen / measured when the news is saved):
 *  - normal (portrait, square ...): the picture on one side filling that whole side (top to bottom, edge to edge), the information on the other;
 *  - wide (landscape): the picture across the top over the card's full width, edge to edge (no side bands), at its own shape (a very little trimmed at top/bottom only when it is taller than 1.75:1).
 */
/** lets other records (statements, occasions) use the news card: their own link, label and date; no views / share */
export interface CardView { href: string; badge: string; date: string | null; editHref?: string; action?: React.ReactNode }

export function NewsCard({ n, view }: { n: Card; view?: CardView }) {
  const { href, lang, t } = useI18n();
  const { can } = useAuth();
  const link = href(view ? view.href : `/news/${n.id}`);
  const section = (SECTIONS as readonly string[]).includes(n.mainCategory) ? n.mainCategory : '';
  const mayEdit = view ? !!view.editHref : can(newsPerm('update', section));
  const meta = 'inline-flex items-center gap-1.5';
  const cover = useCardCover(asCoverLayout(n.coverLayout), n.images[0]);
  const wide = !!n.images[0] && cover.layout === 'wide';
  // a wide picture spans the card's full width; its frame follows the picture's own shape, kept between 1.75 and 2.1 so every wide card looks alike
  const wideRatio = Math.min(2.1, Math.max(1.75, cover.ratio ?? 1.9));
  return (
    <article className="group relative flex h-full w-full flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-card transition duration-300 hover:-translate-y-1 hover:border-accent hover:shadow-lift sm:min-h-[28.5rem]">
      <span className="pointer-events-none absolute inset-y-0 start-0 z-10 w-1 bg-gradient-to-b from-primary via-accent to-primary opacity-0 transition-opacity duration-300 group-hover:opacity-100" aria-hidden="true" />
      <div className={`flex min-h-0 flex-1 overflow-hidden ${wide ? 'flex-col' : 'flex-col sm:flex-row'}`}>
        {/* Whole picture shown at its own proportions (never cropped); both card styles share the exact same width; a wide picture fills the card's full width */}
        <div style={wide ? { aspectRatio: wideRatio } : undefined} className={wide ? 'relative w-full shrink-0 overflow-hidden bg-gray-50' : 'relative h-56 w-full shrink-0 overflow-hidden bg-gray-50 sm:h-auto sm:min-h-[16rem] sm:w-[54%]'}>
          {n.images[0]
            ? wide
              ? <img ref={cover.ref} onLoad={cover.onLoad} src={fileUrl(n.images[0], 640)} srcSet={fileSrcSet(n.images[0], [480, 640, 960])} sizes="(max-width: 640px) 100vw, 640px" alt={n.title} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover object-center" />
              : <img ref={cover.ref} onLoad={cover.onLoad} src={fileUrl(n.images[0], 640)} srcSet={fileSrcSet(n.images[0], [320, 480, 640])} sizes="(max-width: 640px) 100vw, 400px" alt={n.title} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-contain object-center" />
            : <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-primary/15 to-secondary/15 text-primary/50" aria-hidden><NewsGlyph className="h-12 w-12" /></div>}
          {n.hasVideo && <span className="absolute end-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-secondary/80 text-xs text-white shadow-sm" aria-label={tr('فيديو', 'Video')}>▶</span>}
        </div>
        <div className={`flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${wide ? 'gap-2 px-4 py-3.5 sm:px-5' : 'gap-2.5 p-4 sm:p-5'}`}>
          <div className="flex flex-wrap items-center gap-2">
            {view ? <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-bold text-white">{view.badge}</span> : <Link prefetch={false} href={href(`/media?category=${encodeURIComponent(n.mainCategory)}`)} className="relative z-10 inline-flex max-w-full items-center gap-1.5 rounded-md bg-secondary px-2.5 py-1 text-xs font-bold text-white transition hover:bg-primary">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" /><span className="truncate">{n.mainCategory}</span>
            </Link>}
            {n.subcategory && <Link prefetch={false} href={href(`/media?subcategory=${encodeURIComponent(n.subcategory)}`)} className="relative z-10 max-w-full truncate rounded-md bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary transition hover:bg-primary hover:text-white">{n.subcategory}</Link>}
            {mayEdit && <Link prefetch={false} href={href(view?.editHref ?? `/admin/news/edit?id=${n.id}${section ? `&section=${section}` : ''}`)} className="relative z-10 ms-auto rounded-full bg-primary px-3 py-1 text-xs font-semibold text-white shadow-sm transition hover:brightness-110">{t('app.edit')}</Link>}
          </div>
          <h3 className={`${wide ? 'line-clamp-2' : 'line-clamp-3'} text-base font-extrabold leading-[1.7] text-secondary transition group-hover:text-primary md:text-lg`}><Link prefetch={false} href={link} className="after:absolute after:inset-0 after:content-['']">{n.title}</Link></h3>
          {n.subject && <p className="line-clamp-1 text-sm font-semibold text-primary">{n.subject}</p>}
          {n.excerpt && (wide ? <p className="line-clamp-1 text-sm leading-6 text-gray-600">{shortExcerpt(n.excerpt)}</p> : <FillExcerpt text={n.excerpt} />)}
        </div>
      </div>
      {/* pinned footer across both card layouts */}
      <div className="mt-auto flex w-full shrink-0 flex-col gap-2.5 px-4 pb-4 sm:px-5 sm:pb-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-3 text-xs font-semibold text-gray-500">
          <span className={meta}>
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>
            {fmtDate(lang, view ? view.date : n.publishAt)}
          </span>
          {!view && <span className={meta}>
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>
            {fmtNum(lang, n.viewCount)} {t('site.views')}
          </span>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-primary">
            {t('site.readMore')}
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1"><path d="M3 8h10" /><path d="m9 4 4 4-4 4" /></svg>
          </span>
          <div className="relative z-10 shrink-0">{view ? view.action : <ShareRow id={n.id} title={n.title} />}</div>
        </div>
      </div>
    </article>
  );
}
