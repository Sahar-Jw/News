import { BRANDED_PATH_SOURCE } from './branded';
/**
 * Brand colours chosen in Settings → appearance are loaded from the API after the page has opened. To stop the old
 * (default) colours from showing for a moment on every visit, the last colours are remembered in this browser
 * (localStorage) and applied by THEME_BOOT_SCRIPT inside <head> - before the first paint, before React starts.
 * The values from the API still win as soon as they arrive (see applyTheme, called by SiteProvider).
 *
 * When no colors are remembered yet, data-theme-pending keeps the default palette hidden until the API responds. The new-tab
 * intro cover stays above that fallback, and a safety timer lifts the pending state if the API is slow or down.
 */
// v2: the palette changed to the logo's green / gold, so colours remembered by older visits are dropped instead of flashing blue first
export const THEME_STORAGE_KEY = 'site-theme-v2';
// the brand sites (EXPO, Women Business Committee) have their own look and loaders: the chamber's cover and loader never run there
const ON_BRAND_SITE = `new RegExp(${JSON.stringify(BRANDED_PATH_SOURCE)}).test(location.pathname)`;
/**
 * Decides, before the first paint, whether the opening animation plays: on every OPEN of the site, never on a refresh.
 *  - a reload (F5, the browser's refresh button) and back / forward do not play it;
 *  - a new tab, a typed address, a bookmark, or a link from another site do play it, however many times the visitor comes back;
 *  - a full page load made from inside the site (a plain link, the language switch) does not play it, because the visitor is
 *    already in the site; the one exception is the bare address "/", which only redirects to /ar/ or /en/ and is where an open starts.
 * Nothing is remembered between visits, so there is no "seen" flag to get stuck. If the browser cannot tell, the animation plays.
 */
export const INTRO_BOOT_SCRIPT = `(function(){var d=document.documentElement;try{
if(${ON_BRAND_SITE})return;
if(sessionStorage.getItem("intro_seen"))return;
var e=performance.getEntriesByType&&performance.getEntriesByType("navigation")[0];
var type=e?e.type:(performance.navigation?(performance.navigation.type===1?"reload":performance.navigation.type===2?"back_forward":"navigate"):"navigate");
if(type==="reload"||type==="back_forward")return;
var r=document.referrer;
if(r){var u=new URL(r);if(u.origin===location.origin&&u.pathname!=="/"&&u.pathname!=="/index.html")return}
sessionStorage.setItem("intro_seen","1");
}catch(x){return}
d.setAttribute("data-intro-pending","")})();`;

/** setting key -> CSS variable (+ values that count as "not customised", they keep the built-in look) */
const THEME_VARS: Record<string, { cssVar: string; fg?: string }> = {
  primary_color: { cssVar: '--primary' },
  secondary_color: { cssVar: '--secondary' },
  accent_color: { cssVar: '--accent' },
  header_background: { cssVar: '--header-bg' },
  footer_background: { cssVar: '--footer-bg' },
  breaking_bg_color: { cssVar: '--breaking-bg', fg: '--breaking-fg' },
  breaking_label_bg_color: { cssVar: '--breaking-label-bg', fg: '--breaking-label-fg' },
};

/** Black or white text, whichever reads better on the given #hex background. */
export function readableOn(hex: string) {
  let h = hex.replace('#', '');
  if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? '#111827' : '#ffffff';
}

/** The first-visit hold (the page stays hidden until the colours are known) is never kept longer than this (ms). */
export const THEME_PENDING_MAX_MS = 1000;

const HEX = /^#[0-9a-fA-F]{3,8}$/;

/** Lifts the first-visit loader (the colours are known, or the API did not answer). */
export function themeReady() {
  document.documentElement.removeAttribute('data-theme-pending');
}

/** Applies the appearance settings to <html> (an emptied colour goes back to the stylesheet default) and remembers them. */
export function applyTheme(appearance: Record<string, any> | undefined) {
  const a = appearance ?? {};
  const root = document.documentElement.style;
  const saved: Record<string, string> = {};
  for (const [key, { cssVar, fg }] of Object.entries(THEME_VARS)) {
    const v = typeof a[key] === 'string' ? a[key].trim() : '';
    if (v && HEX.test(v)) {
      // every colour that is set in Settings is used exactly as saved (nothing is treated as \"default\")
      root.setProperty(cssVar, v);
      saved[cssVar] = v;
      if (fg) {
        const c = readableOn(v);
        root.setProperty(fg, c);
        saved[fg] = c;
      }
    } else {
      root.removeProperty(cssVar);
      if (fg) root.removeProperty(fg);
    }
  }
  themeReady();
  try { localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(saved)); } catch { /* private mode / storage full: only the first paint is affected */ }
}

/** Runs synchronously in <head>. Plain ES5 on purpose; every value is validated before it touches the page. */
export const THEME_BOOT_SCRIPT = `(function(){try{var d=document.documentElement,s=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(!s){if(!(${ON_BRAND_SITE})){d.setAttribute("data-theme-pending","");setTimeout(function(){d.removeAttribute("data-theme-pending")},${THEME_PENDING_MAX_MS})}return}var t=JSON.parse(s)||{},r=d.style;for(var k in t){if(/^--[a-z-]+$/.test(k)&&/^#[0-9a-fA-F]{3,8}$/.test(t[k]))r.setProperty(k,t[k])}}catch(e){}})();`;
