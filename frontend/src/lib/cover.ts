'use client';
import { useEffect, useRef, useState } from 'react';

/**
 * Card style of a cover picture:
 *  - 'wide'   : a landscape picture. The card shows it whole, edge to edge, at its own proportions (no cut, no empty bands).
 *  - 'normal' : any other picture. The card keeps the usual layout.
 */
export type CoverLayout = 'wide' | 'normal';
export const asCoverLayout = (v: unknown): CoverLayout | null => (v === 'wide' || v === 'normal' ? v : null);

/** width / height from which a picture counts as wide (a 4:3 photo is 1.33, a 16:9 one 1.78, a poster about 0.7). */
export const WIDE_RATIO = 1.2;
export const layoutOfSize = (w: number, h: number): CoverLayout | null => (w > 0 && h > 0 ? (w / h >= WIDE_RATIO ? 'wide' : 'normal') : null);

// ---------------------------------------------------------------------------------------------------------------------------
// admin side: measuring the pictures of a form
// ---------------------------------------------------------------------------------------------------------------------------
const measured = new Map<string, CoverLayout | null>();
const pending = new Map<string, Promise<CoverLayout | null>>();

/** Loads a picture (by any url, also a blob: url of a file just chosen) and tells its style. Remembered per url. */
export function measureCover(url: string): Promise<CoverLayout | null> {
  if (measured.has(url)) return Promise.resolve(measured.get(url)!);
  let p = pending.get(url);
  if (!p) {
    p = new Promise<CoverLayout | null>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(layoutOfSize(img.naturalWidth, img.naturalHeight));
      img.onerror = () => resolve(null);
      img.src = url;
    }).then((l) => { measured.set(url, l); pending.delete(url); return l; });
    pending.set(url, p);
  }
  return p;
}

/** The style of every given picture url (null until it has been measured). */
export function useMeasuredCovers(urls: string[]): Record<string, CoverLayout | null> {
  const [out, setOut] = useState<Record<string, CoverLayout | null>>({});
  const key = urls.join('\n');
  useEffect(() => {
    let alive = true;
    urls.forEach((u) => { measureCover(u).then((l) => alive && setOut((o) => (o[u] === l ? o : { ...o, [u]: l }))); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return out;
}

/** One picture of a form: `key` identifies it (saved path, or the blob url of a new file), `src` is what the browser can load. */
export interface CoverItem { key: string; src: string }
/** 'auto' = the style of the cover picture itself (what the manager normally wants); 'wide' / 'normal' = chosen by hand. */
export type CoverStyle = 'auto' | CoverLayout;

/**
 * The cover and the card style a form will save.
 *  - one picture (or none): no choice to make, the cover is that picture and the style follows its shape;
 *  - several pictures: `cover` is the one the manager picked (else the first) and `style` may override the measured shape.
 * `layout` is null until the cover has been measured (the form then saves no style and the browser measures it later).
 */
export function useCoverChoice(items: CoverItem[], cover: string | null, style: CoverStyle) {
  const sizes = useMeasuredCovers(items.map((i) => i.src));
  const several = items.length > 1;
  const coverItem = (several && cover ? items.find((i) => i.key === cover) : null) ?? items[0] ?? null;
  const detected = coverItem ? sizes[coverItem.src] ?? null : null;
  const effectiveStyle: CoverStyle = several ? style : 'auto';
  const layout: CoverLayout | null = effectiveStyle === 'auto' ? detected : effectiveStyle;
  return { several, coverKey: coverItem?.key ?? null, detected, layout, sizes };
}

/** The `thumbnail` form value for a cover key: the saved path, or "new:<n>" for the n-th newly chosen file ("" = no choice). */
export function coverFormValue(coverKey: string | null, freshKeys: string[]): string {
  if (!coverKey) return '';
  const n = freshKeys.indexOf(coverKey);
  return n >= 0 ? `new:${n}` : coverKey;
}

// ---------------------------------------------------------------------------------------------------------------------------
// public side: a card whose cover was never measured (records saved before this existed) measures it once the picture has loaded
// ---------------------------------------------------------------------------------------------------------------------------
/**
 * The style and the real shape of a card's picture. Style: the stored one, else the one measured in the browser ('normal' until
 * then). `ratio` (width / height) is null until the picture has loaded. Put `ref` and `onLoad` on the card's <img>.
 */
export function useCardCover(stored?: CoverLayout | null, src?: string | null) {
  const [found, setFound] = useState<{ src?: string | null; ratio: number } | null>(null);
  const ref = useRef<HTMLImageElement | null>(null);
  const read = (img: HTMLImageElement | null) => {
    if (!img || !img.complete || !img.naturalWidth || !img.naturalHeight) return;
    const ratio = img.naturalWidth / img.naturalHeight;
    setFound((f) => (f && f.src === src && Math.abs(f.ratio - ratio) < 0.01 ? f : { src, ratio }));
  };
  // a picture that finished loading before the page became interactive does not fire onLoad
  useEffect(() => read(ref.current)); // eslint-disable-line react-hooks/exhaustive-deps
  const ratio = found && found.src === src ? found.ratio : null;
  const layout: CoverLayout = stored ?? (ratio ? layoutOfSize(ratio, 1)! : 'normal');
  return { layout, ratio, ref, onLoad: (e: React.SyntheticEvent<HTMLImageElement>) => read(e.currentTarget) };
}

/**
 * An edited record that was saved with a hand-chosen style (different from what its picture measures) opens with that style selected,
 * not with "Auto" (which would silently reset it on the next save). Runs once, as soon as the cover has been measured.
 */
export function useCoverStyleSeed(stored: CoverLayout | null | undefined, detected: CoverLayout | null, setStyle: (s: CoverStyle) => void) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !detected) return;
    done.current = true;
    if (stored && stored !== detected) setStyle(stored);
  }, [detected, stored]); // eslint-disable-line react-hooks/exhaustive-deps
}
