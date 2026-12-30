import { cache } from 'react';
import { headers } from 'next/headers';

/**
 * Server-side reads of the public API, used by server components (page.tsx / layout.tsx / sitemap.ts).
 *
 *  - The address comes from INTERNAL_API_URL (an address only the server can reach, e.g. http://backend:3001/api), else API_URL.
 *  - The visitor's IP and browser are forwarded, so the API's per-visitor view counter keeps working
 *    (otherwise every article view would look like it came from this one server).
 *  - A read never throws: an unreachable API, a timeout or a non-JSON answer comes back as { ok: false }, and the page then falls back
 *    to loading in the browser exactly as before.
 *  - Reads are not cached by Next.js (the API has its own short cache that is cleared on every admin change), and the same path asked twice
 *    during one render (generateMetadata + the page) is sent once.
 */
const firstUrl = (v: string) => (v.match(/https?:\/\/\S+/)?.[0] ?? v.trim()).replace(/\/$/, '');

export function serverApiUrl(): string {
  return firstUrl(process.env.INTERNAL_API_URL || process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api');
}

export type ServerResult<T> = { ok: true; data: T } | { ok: false; status: number };

const TIMEOUT_MS = 5000;

const read = cache(async (path: string, lang: string): Promise<ServerResult<unknown>> => {
  const sent: Record<string, string> = { Accept: 'application/json', 'X-Lang': lang };
  if (process.env.SSR_KEY) sent['X-SSR-Key'] = process.env.SSR_KEY; // server only, never sent to the browser
  try {
    const h = await headers();
    const ip = h.get('x-forwarded-for') ?? h.get('x-real-ip');
    if (ip) sent['X-Forwarded-For'] = ip;
    const ua = h.get('user-agent');
    if (ua) sent['User-Agent'] = ua;
  } catch { /* no request scope (e.g. a build-time call): the read still works */ }
  try {
    const res = await fetch(serverApiUrl() + path, { headers: sent, cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return { ok: false, status: res.status };
    if (!(res.headers.get('content-type') ?? '').includes('json')) return { ok: false, status: 502 }; // a proxy / maintenance page
    return { ok: true, data: await res.json() };
  } catch {
    return { ok: false, status: 0 };
  }
});

export const serverGet = <T,>(path: string, lang = 'ar') => read(path, lang) as Promise<ServerResult<T>>;

/** The data of a read, or null when it failed. */
export async function serverData<T>(path: string, lang = 'ar'): Promise<T | null> {
  const r = await serverGet<T>(path, lang);
  return r.ok ? r.data : null;
}
