import { serverData } from '@/lib/server-api';
import { HomeView, type Home } from '@/components/site/home-view';

export default async function HomePage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const initial = await serverData<Home>(`/public/home?lang=${lang}`, lang);
  return <HomeView key={lang} initial={initial} />;
}
