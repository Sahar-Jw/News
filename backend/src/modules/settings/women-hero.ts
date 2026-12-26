/** Extra slides of the women page hero (the first slide is the hero itself): one JSON setting, women / hero_slides. */
export interface WomenHeroSlide { id: string; titleAr: string; titleEn: string; image: string }
export interface WomenHero { seconds: number; slides: WomenHeroSlide[] }

export const WOMEN_HERO_KEY = 'hero_slides';

export function readWomenHero(raw: string | null | undefined): WomenHero {
  let v: any = null;
  try { v = raw ? JSON.parse(raw) : null; } catch { v = null; }
  const seconds = Number(v?.seconds);
  return {
    seconds: seconds >= 1.5 && seconds <= 30 ? seconds : 2,
    slides: Array.isArray(v?.slides) ? v.slides.filter((x: any) => x && typeof x.id === 'string' && typeof x.image === 'string' && x.image) : [],
  };
}
