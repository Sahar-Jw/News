import type { Metadata } from 'next';
import { siteUrl } from '@/lib/seo';
import { serverData } from '@/lib/server-api';
import { HomeView, type Home } from '@/components/site/home-view';
import { HomeData } from '@/components/site/home-data';

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return siteUrl() ? { alternates: { canonical: `/${lang}/` } } : {};
}

export default async function HomePage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  // read together on the server, so the browser does not ask again; a failed read is loaded in the browser as before
  const [initial, agenda, women, gallery] = await Promise.all([
    serverData<Home>(`/public/home?lang=${lang}`, lang),
    serverData<{ data: any[] }>(`/public/occasions?lang=${lang}&scope=agenda&limit=4`, lang),
    serverData<any>(`/public/committees/women?lang=${lang}`, lang),
    serverData<{ data: any[] }>(`/public/gallery?lang=${lang}&limit=5`, lang),
  ]);
  return (
    <HomeData key={lang} agenda={agenda?.data} women={women ?? undefined} gallery={gallery?.data}>
      <HomeView initial={initial} />
    </HomeData>
  );
}
