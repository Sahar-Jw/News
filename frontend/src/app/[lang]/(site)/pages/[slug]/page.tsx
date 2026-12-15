import type { Metadata } from 'next';
import { clip, siteUrl, stripHtml } from '@/lib/seo';
import { serverGet } from '@/lib/server-api';
import { StaticPage, type PageData } from '@/components/site/static-page';

type Props = { params: Promise<{ lang: string; slug: string }> };

const load = (lang: string, slug: string) => (/^[A-Za-z0-9_-]{1,80}$/.test(slug) ? serverGet<PageData>(`/public/pages/${slug}?lang=${lang}`, lang) : null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  const r = await load(lang, slug);
  if (!r || !r.ok) return { robots: { index: false } };
  const description = clip(stripHtml(r.data.body), 200);
  return {
    title: r.data.title,
    description: description || undefined,
    ...(siteUrl() ? { alternates: { canonical: `/${lang}/pages/${r.data.slug}/` } } : {}),
    openGraph: { type: 'website', title: r.data.title, description: description || undefined },
  };
}

export default async function PageRoute({ params }: Props) {
  const { lang, slug } = await params;
  const r = await load(lang, slug);
  return <StaticPage key={slug} initial={r && r.ok ? r.data : null} />;
}
