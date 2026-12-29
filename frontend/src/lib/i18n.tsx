'use client';
import { use } from 'react';
import { I18nBase } from './i18n-base';
import type { Lang } from './utils';

export { useI18n } from './i18n-base';

type Dict = Record<string, string>;
// each language is its own file, fetched only when it is the one on screen (next/dynamic would preload both)
const loaders: Record<Lang, () => Promise<{ default: Dict }>> = { ar: () => import('./dict/ar'), en: () => import('./dict/en') };
const loaded: Partial<Record<Lang, Promise<{ default: Dict }>>> = {};

export function I18nProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  const dict = use((loaded[lang] ??= loaders[lang]())).default;
  return <I18nBase lang={lang} dict={dict}>{children}</I18nBase>;
}
