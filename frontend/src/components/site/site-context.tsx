'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { applyUploadLimits } from '@/lib/upload-limits';
import { api, fileUrl, onSiteChange, readSnap, sessionHint, writeSnap } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { applyTheme, themeReady } from '@/lib/theme';

/** Two independent lists: a subcategory does not belong to any main category. */
export interface Categories { main: string[]; sub: string[]; /** the fixed media-center categories, in display order */ fixed: string[] }
const NO_CATEGORIES: Categories = { main: [], sub: [], fixed: [] };
type Settings = Record<string, Record<string, any>>;

interface SiteCtx {
  settings: Settings;
  categories: Categories;
  /** raw setting value (null when unset) */
  s: (cat: string, key: string) => any;
  /** localised setting: <key>_ar / <key>_en */
  loc: (cat: string, key: string) => string;
  img: (cat: string, key: string) => string;
  ready: boolean;
  /** reload settings + categories now (also runs by itself after admin changes and when the tab regains focus) */
  refresh: () => void;
}
const Ctx = createContext<SiteCtx>(null as unknown as SiteCtx);

/** Points every <link rel="icon"> at the uploaded favicon (Next.js static export has no built-in hook for a DB-driven icon). */
function applyFavicon(url: string) {
  if (!url) return;
  const ext = url.split('?')[0].split('.').pop()?.toLowerCase();
  const type = ext === 'ico' ? 'image/x-icon' : ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'gif' ? 'image/gif' : 'image/jpeg';
  document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]').forEach((l) => l.remove());
  for (const rel of ['icon', 'shortcut icon']) {
    const l = document.createElement('link');
    l.rel = rel;
    l.type = type;
    l.href = url;
    document.head.appendChild(l);
  }
}

/** Browser-tab title (Settings → branding → meta_title_ar / meta_title_en, else the site name) and meta description. */
function applyMeta(st: Settings, lang: string) {
  const b = st.branding ?? {};
  const title = (b[`meta_title_${lang}`] || b[`site_name_${lang}`] || '').toString().trim();
  if (title) document.title = title;
  const desc = (b[`site_description_${lang}`] || '').toString().trim();
  let m = document.querySelector<HTMLMetaElement>('meta[name="description"]');
  if (desc) {
    if (!m) { m = document.createElement('meta'); m.name = 'description'; document.head.appendChild(m); }
    m.content = desc;
  } else m?.remove();
}

/** Settings and categories read on the server (see app/[lang]/(site)/layout.tsx). */
export interface SiteInitial { settings: Settings | null; categories: Categories | null }

export function SiteProvider({ children, initial }: { children: React.ReactNode; initial?: SiteInitial }) {
  const { lang } = useI18n();
  const [settings, setSettings] = useState<Settings>(initial?.settings ?? {});
  const [categories, setCategories] = useState<Categories>(initial?.categories ?? NO_CATEGORIES);
  const [ready, setReady] = useState(!!initial?.settings);
  // the server already put the title, description and icon in the page (generateMetadata): the browser must not overwrite them with the site-wide ones
  const serverMeta = useRef(!!initial?.settings);
  const seeded = useRef(false);

  const alive = useRef(true);
  const lastLoadAt = useRef(0);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const applyAll = useCallback((st: Settings | null, cats: Categories | null) => {
    if (st) {
      setSettings(st);
      applyUploadLimits(st.uploads);
      applyTheme(st.appearance); // sets the colours and remembers them for the next visit's first paint
      if (!serverMeta.current) {
        applyFavicon(fileUrl(st.branding?.favicon_url));
        applyMeta(st, lang);
      }
    }
    if (cats) setCategories(cats);
    themeReady(); // also when the API did not answer: never leave the first-visit page blank
    setReady(true);
  }, [lang]);

  const load = useCallback(() => {
    lastLoadAt.current = Date.now();
    return Promise.all([
      api<Settings>('/public/settings').catch(() => null),
      api<Categories>('/public/categories', { params: { lang } }).catch(() => null),
    ]).then(([st, cats]) => {
      if (!alive.current) return;
      applyAll(st, cats);
      if (st || cats) writeSnap(`site:${lang}`, { settings: st, categories: cats });
    });
  }, [lang, applyAll]);

  useEffect(() => {
    if (initial?.settings && !seeded.current) {
      // first load: use what the server sent (no request, no flash of default values); a signed-in person may see more categories, so refresh quietly for them
      seeded.current = true;
      lastLoadAt.current = Date.now();
      applyAll(initial.settings, initial.categories);
      if (sessionHint.has()) void load();
      return;
    }
    const snap = readSnap<{ settings: Settings | null; categories: Categories | null }>(`site:${lang}`);
    if (snap) applyAll(snap.settings, snap.categories);
    void load();
  }, [lang, applyAll, load, initial]);

  // live updates: after any admin change (this tab or another one) and on focus only if stale (>60s)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => { clearTimeout(timer); timer = setTimeout(() => void load(), 150); };
    const ifStale = () => { if (Date.now() - lastLoadAt.current > 60_000) soon(); };
    const onVisible = () => { if (document.visibilityState === 'visible') ifStale(); };
    const off = onSiteChange(soon);
    window.addEventListener('focus', ifStale);
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearTimeout(timer); off(); window.removeEventListener('focus', ifStale); document.removeEventListener('visibilitychange', onVisible); };
  }, [load]);

  const s = (cat: string, key: string) => settings[cat]?.[key] ?? null;
  const value: SiteCtx = {
    settings,
    categories,
    ready,
    s,
    loc: (cat, key) => s(cat, `${key}_${lang}`) ?? '',
    img: (cat, key) => fileUrl(settings[cat]?.[`${key}_url`]),
    refresh: () => void load(),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useSite = () => useContext(Ctx);
