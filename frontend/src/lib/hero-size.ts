/**
 * Size of a home hero slide picture. The hero is as wide as the page (edge to edge), 31% of the page width high (380 px at least, 640 px at most),
 * so the picture to upload is 1920 x 600 px (ratio 3.2 : 1). Pictures with a ratio close to that and at least 1600 px wide are accepted;
 * a slightly different shape is trimmed a little at the sides / top and bottom, a very different one would lose too much, so it is refused.
 */
export const HERO_SIZE = { w: 1920, h: 600, minW: 1600, tolerance: 0.1 } as const;

/** null when the picture suits the hero, else why not (`tooSmall` or `badRatio`). */
export function heroSizeProblem(got: { w: number; h: number }): 'tooSmall' | 'badRatio' | null {
  if (got.w < HERO_SIZE.minW) return 'tooSmall';
  const ratio = got.w / got.h; const want = HERO_SIZE.w / HERO_SIZE.h;
  return Math.abs(ratio - want) / want > HERO_SIZE.tolerance ? 'badRatio' : null;
}

/** The picture's real size, or null when the browser cannot read it. */
export function readImageSize(file: File): Promise<{ w: number; h: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => { URL.revokeObjectURL(url); resolve({ w: im.naturalWidth, h: im.naturalHeight }); };
    im.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    im.src = url;
  });
}
