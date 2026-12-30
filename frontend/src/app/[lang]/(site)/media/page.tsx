import { MediaCenter } from '@/components/site/media-center';
import type { NewsList } from '@/components/site/initial-news';
import { newsQuery } from '@/lib/news-query';
import { serverData } from '@/lib/server-api';
import { qs } from '@/lib/api';

type Props = { params: Promise<{ lang: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

/** The news tab arrives with its list already in the HTML (a failed read is loaded in the browser as before). */
export default async function MediaPage({ params, searchParams }: Props) {
  const [{ lang }, sp] = await Promise.all([params, searchParams]);
  const get = (name: string) => { const v = sp[name]; return Array.isArray(v) ? v[0] : v; };
  let initial = null;
  if (!['press', 'kit', 'video'].includes(get('tab') ?? '')) {
    const query = newsQuery(lang === 'en' ? 'en' : 'ar', get);
    const data = await serverData<NewsList>(`/public/news${qs(query)}`, query.lang);
    if (data) initial = { key: JSON.stringify(query), data };
  }
  return <MediaCenter initial={initial} />;
}
