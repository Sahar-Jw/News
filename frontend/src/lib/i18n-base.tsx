'use client';
import { createContext, useContext, useMemo, useSyncExternalStore } from 'react';
import { fillLimits, limitsVersion, subscribeLimits } from './upload-limits';
import type { Lang } from './utils';

interface I18n {
  lang: Lang;
  dir: 'rtl' | 'ltr';
  t: (key: string) => string;
  /** build an internal link for the current language */
  href: (path: string) => string;
  /** same page in the other language */
  otherLangHref: (pathname: string) => string;
}

const Ctx = createContext<I18n>(null as unknown as I18n);

export function I18nBase({ lang, dict, children }: { lang: Lang; dict: Record<string, string>; children: React.ReactNode }) {
  // a new upload limit in Settings gives every text that mentions a limit its new value (new `t` => the readers re-render)
  const limits = useSyncExternalStore(subscribeLimits, limitsVersion, () => 0);
  const value = useMemo<I18n>(
    () => ({
      lang,
      dir: lang === 'ar' ? 'rtl' : 'ltr',
      t: (k) => fillLimits(dict[k] ?? k),
      href: (p) => {
        const [path, q] = p.split('?');
        const base = `/${lang}${path === '/' ? '' : path}`;
        const withSlash = base.endsWith('/') ? base : base + '/';
        return q ? `${withSlash}?${q}` : withSlash;
      },
      otherLangHref: (pathname) => {
        const other = lang === 'ar' ? 'en' : 'ar';
        const rest = pathname.replace(/^\/(ar|en)/, '');
        return `/${other}${rest || '/'}`;
      },
    }),
    [lang, dict, limits],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n = () => useContext(Ctx);
