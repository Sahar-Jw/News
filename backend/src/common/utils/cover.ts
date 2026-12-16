/**
 * Cover picture ("thumbnail") of a record and the card style it needs.
 *
 *  - `wide`   : a landscape picture. Its card shows it whole, edge to edge, at its own proportions (no cut, no empty bands).
 *  - `normal` : any other picture. Its card keeps the existing layout.
 *
 * The admin form measures the picture and sends the style together with the chosen cover; the server only stores it.
 * A record saved before this feature (style = null) is measured by the browser when its card is drawn.
 */
export const COVER_LAYOUTS = ['wide', 'normal'] as const;
export type CoverLayout = (typeof COVER_LAYOUTS)[number];

export const asCoverLayout = (v: unknown): CoverLayout | null => (v === 'wide' || v === 'normal' ? v : null);

/** The cover as sent by a form: the path of a kept picture, or "new:<n>" = the n-th file of this request. Anything else = no choice. */
export function pickCover(given: string | null | undefined, kept: string[], added: string[]): string | null {
  if (!given) return null;
  const m = /^new:(\d+)$/.exec(given);
  if (m) return added[Number(m[1])] ?? null;
  return kept.includes(given) ? given : null;
}

/** The pictures with the cover moved to the front (the first picture is what every card and list shows). The order of the others is kept. */
export function coverFirst(images: string[], cover: string | null): string[] {
  if (!cover || images[0] === cover || !images.includes(cover)) return images;
  return [cover, ...images.filter((p) => p !== cover)];
}

/**
 * The style to store after a save: what the form sent (null = clear it); when it sent nothing, the old style stays only while the
 * first picture is still the same one (a different cover needs a new measurement).
 */
export function nextCoverLayout(sent: unknown, oldLayout: unknown, oldFirst: string | undefined, newFirst: string | undefined): CoverLayout | null {
  if (sent !== undefined) return asCoverLayout(sent);
  return oldFirst !== undefined && oldFirst === newFirst ? asCoverLayout(oldLayout) : null;
}
