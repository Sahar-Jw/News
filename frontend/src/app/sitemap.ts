import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/seo';
import { serverData } from '@/lib/server-api';

export const dynamic = 'force-dynamic';

interface NewsRow { id: number; publishAt: string | null }
interface NewsPage { data: NewsRow[]; meta: { totalPages: number } }

const LANGS = ['ar', 'en'] as const;
const STATIC_PAGES = ['about', 'privacy', 'terms'];
const SECTIONS = ['media', 'documents', 'library', 'board', 'committees', 'occasions', 'agenda', 'gallery', 'one-stop', 'membership', 'training', 'incubator', 'medical', 'contact', 'faq'];
const PER_PAGE = 50; // the API's public maximum
const MAX_PAGES = 20; // 1,000 newest articles per language; a sitemap file may hold 50,000 addresses, this keeps the answer fast
const CACHE_TTL_MS = 30 * 60_000;
let cached: { at: number; base: string; entries: MetadataRoute.Sitemap } | null = null;

/** /sitemap.xml: home, the static pages and the newest articles of each language. Needs SITE_URL (or FRONTEND_URL); without it there is nothing to publish. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  if (!base) return [];
  if (cached && cached.base === base && Date.now() - cached.at < CACHE_TTL_MS) return cached.entries;
  const out: MetadataRoute.Sitemap = [];
  let gotArticles = false;
  for (const lang of LANGS) {
    out.push({ url: `${base}/${lang}/`, changeFrequency: 'daily', priority: 1 });
    for (const s of SECTIONS) out.push({ url: `${base}/${lang}/${s}/`, changeFrequency: 'weekly', priority: 0.6 });
    for (const slug of STATIC_PAGES) out.push({ url: `${base}/${lang}/pages/${slug}/`, changeFrequency: 'monthly', priority: 0.3 });
    const first = await serverData<NewsPage>(`/public/news?lang=${lang}&limit=${PER_PAGE}&page=1`, lang);
    if (!first?.data?.length) continue;
    gotArticles = true;
    for (const n of first.data) out.push({ url: `${base}/${lang}/news/${n.id}/`, lastModified: n.publishAt ?? undefined, changeFrequency: 'weekly', priority: 0.7 });
    const last = Math.min(MAX_PAGES, first.meta?.totalPages ?? 1);
    if (last > 1) {
      const rest = await Promise.all(
        Array.from({ length: last - 1 }, (_, i) => serverData<NewsPage>(`/public/news?lang=${lang}&limit=${PER_PAGE}&page=${i + 2}`, lang)),
      );
      for (const r of rest) {
        if (!r?.data?.length) continue;
        for (const n of r.data) out.push({ url: `${base}/${lang}/news/${n.id}/`, lastModified: n.publishAt ?? undefined, changeFrequency: 'weekly', priority: 0.7 });
      }
    }
  }
  if (gotArticles) cached = { at: Date.now(), base, entries: out };
  return out;
}
