import type { Metadata } from 'next';
import { siteUrl } from '@/lib/seo';
import { serverData } from '@/lib/server-api';
import { HomeView, type Home } from '@/components/site/home-view';

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return siteUrl() ? { alternates: { canonical: `/${lang}/` } } : {};
}

export default async function HomePage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const initial = await serverData<Home>(`/public/home?lang=${lang}`, lang);
  return <HomeView key={lang} initial={initial} />;
}
