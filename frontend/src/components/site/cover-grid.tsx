'use client';
import Link from 'next/link';
import { fileSrcSet, fileUrl } from '@/lib/api';
import { CoverLayout, asCoverLayout, useCardCover } from '@/lib/cover';
import { NewsGlyph } from './cards';

/**
 * Cards whose picture is shown whole with no bands around it: each card takes the shape of its picture. Cards of one row share
 * the same picture height, so a landscape picture gets a wide card and a portrait one a narrow card (a "justified" gallery).
 * `rowClass` sets the wanted picture height through the --h variable.
 */
export function CoverGrid({ children, rowClass = '[--h:210px]' }: { children: React.ReactNode; rowClass?: string }) {
  return (
    <div className={`flex flex-wrap items-stretch gap-4 ${rowClass}`}>
      {children}
      {/* takes the free room of the last row, so its cards are not stretched */}
      <i aria-hidden="true" style={{ flex: '1000 1 0' }} />
    </div>
  );
}

export function CoverCard({ src, alt, layout, href, onClick, pressed, overlay, children, footer }: {
  src?: string | null; alt: string; layout?: CoverLayout | null; href?: string; onClick?: () => void; pressed?: boolean;
  /** badges drawn over the picture */
  overlay?: React.ReactNode; children?: React.ReactNode; /** under the card, outside the link (manager buttons) */ footer?: React.ReactNode;
}) {
  const stored = asCoverLayout(layout);
  const cover = useCardCover(stored, src);
  // until the picture has loaded, reserve a likely shape
  const r = cover.ratio ?? (src && stored !== 'wide' ? 0.75 : 1.6);
  const box = `group flex w-full flex-1 flex-col overflow-hidden rounded-2xl bg-white text-start shadow-card ring-1 transition hover:-translate-y-0.5 hover:shadow-lg ${pressed ? 'ring-2 ring-accent' : 'ring-line'}`;
  const body = (
    <>
      <span className="relative block w-full" style={{ aspectRatio: r }}>
        {src
          ? <img ref={cover.ref} onLoad={cover.onLoad} src={fileUrl(src, r > 1.2 ? 960 : 480)} srcSet={fileSrcSet(src)} sizes="(max-width: 640px) 100vw, 420px" alt={alt} loading="lazy" decoding="async" className="block h-full w-full" />
          : <span aria-hidden className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary/20 to-secondary/20 text-primary/50"><NewsGlyph className="h-10 w-10" /></span>}
        {overlay}
      </span>
      {children}
    </>
  );
  return (
    <div className="flex flex-col gap-2" style={{ flex: `${r} ${r} calc(${r} * var(--h))`, minWidth: 'min(9rem, 100%)', maxWidth: `calc(${r} * var(--h) * 1.5)` }}>
      {href ? <Link prefetch={false} href={href} className={box}>{body}</Link> : <button type="button" onClick={onClick} aria-pressed={pressed} className={box}>{body}</button>}
      {footer}
    </div>
  );
}
