/**
 * Exact size (CSS pixels, width x height) of a home hero slide picture. The slider box is max 1248 px wide (page width 1280 minus the side padding)
 * and 460 px high; with the "كلمة رئيس الغرفة" card next to it the slider takes three quarters of the row (3 of 4 columns + their 2 gaps = 932 px).
 */
export const HERO_SIZE = { full: { w: 1248, h: 460 }, withCard: { w: 932, h: 460 } } as const;
export type HeroSize = { w: number; h: number };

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
