import type { Metadata } from 'next';
import { fileUrl } from '@/lib/api';
import { clip, jsonLd, siteUrl, stripHtml } from '@/lib/seo';
import { serverGet } from '@/lib/server-api';
import { NewsDetail, type Detail } from '@/components/site/news-detail';

type Props = { params: Promise<{ lang: string; id: string }> };

/** Only a real record number is asked for on the server; anything else (an old /view address) is left to the browser. */
const load = (lang: string, id: string) => (/^[0-9]{1,12}$/.test(id) ? serverGet<Detail>(`/public/news/${id}`, lang) : null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, id } = await params;
  const r = await load(lang, id);
  // not readable by an anonymous visitor (members only, scheduled, missing): the browser decides what to show; search engines must not index that
  if (!r || !r.ok) return { robots: { index: false } };
  const n = r.data;
  const description = clip(n.subject || n.excerpt || stripHtml(n.body), 200);
  const image = n.images?.[0] ? fileUrl(n.images[0], 1200) : undefined;
  return {
    title: n.title,
    description,
    ...(siteUrl() ? { alternates: { canonical: `/${lang}/news/${n.id}/` } } : {}),
    openGraph: { type: 'article', title: n.title, description, locale: n.language === 'ar' ? 'ar_AR' : 'en_US', publishedTime: n.publishAt ?? undefined, images: image ? [image] : undefined },
    twitter: { card: image ? 'summary_large_image' : 'summary', title: n.title, description, images: image ? [image] : undefined },
  };
}

export default async function NewsPage({ params }: Props) {
  const { lang, id } = await params;
  const r = await load(lang, id);
  const initial = r && r.ok ? r.data : null;
  const base = siteUrl();
  return (
    <>
      {initial && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: jsonLd({
              '@context': 'https://schema.org',
              '@type': 'NewsArticle',
              headline: initial.title,
              description: clip(initial.subject || initial.excerpt || stripHtml(initial.body), 200),
              inLanguage: initial.language,
              datePublished: initial.publishAt ?? undefined,
              image: initial.images?.slice(0, 3).map((p) => fileUrl(p)),
              ...(base ? { mainEntityOfPage: `${base}/${lang}/news/${initial.id}/` } : {}),
            }),
          }}
        />
      )}
      {/* key: opening another article starts from that article's own data, never from the previous one's */}
      <NewsDetail key={id} initial={initial} />
    </>
  );
}
