/**
 * Two spellings of one trainer name compare equal: extra spaces, letter case, Arabic diacritics / tatweel
 * and the usual variants (أ إ آ = ا, ى = ي, ة = ه) are ignored.
 */
export const trainerNameKey = (name: string | null | undefined): string =>
  (name ?? '')
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
