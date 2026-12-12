/** Language of the page the code runs in (/ar/... or /en/...). Kept apart from api.ts so small helpers can use it without importing the whole API client. */
export function currentLang(): 'ar' | 'en' {
  if (typeof window === 'undefined') return 'ar';
  const m = /^\/(ar|en)(\/|$)/.exec(window.location.pathname);
  return m ? (m[1] as 'ar' | 'en') : document.documentElement.lang === 'en' ? 'en' : 'ar';
}

/** `tr('نص عربي', 'English text')` - the one that matches the page language. */
export const tr = (ar: string, en: string): string => (currentLang() === 'ar' ? ar : en);
