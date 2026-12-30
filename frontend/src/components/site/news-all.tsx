'use client';
import { useContext, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, sessionHint } from '@/lib/api';
import { InitialNews, type NewsList } from '@/components/site/initial-news';
import { newsQuery } from '@/lib/news-query';
import { useI18n } from '@/lib/i18n';
import { Center, Spinner } from '@/components/ui/ui';
import { Card, NewsCard } from '@/components/site/cards';
import { Pager } from '@/components/site/pager';
import { NewsFilters, NewsFilterValues } from '@/components/site/news-filters';
import { useNewsSaved } from '@/lib/news-events';

/**
 * The full news list (search, category / date / sort filters, topic links, pages) shown on the Media Center "News" tab.
 * Everything is kept in the URL (/media?category=...&q=...&page=2), so old /news links keep working through the redirect.
 */
export function AllNews() {
  const { lang, t, href } = useI18n();
  const sp = useSearchParams();
  const router = useRouter();
  const query = newsQuery(lang, (name) => sp.get(name));
  const { category, subcategory, topics, q, dateFrom, dateTo, sort, page } = query;
  const key = JSON.stringify(query);
  const initial = useContext(InitialNews);
  const fromServer = initial && initial.key === key ? initial : null;
  const used = useRef<object | null>(null);
  const [data, setData] = useState<NewsList | null>(fromServer?.data ?? null);
  // a news item added from the window on this page: load the list again
  const [tick, setTick] = useState(0);
  useNewsSaved(() => setTick((n) => n + 1));

  useEffect(() => {
    const load = () => api<NewsList>('/public/news', { params: query }).then(setData);
    if (fromServer && used.current !== fromServer) {
      used.current = fromServer;
      setData(fromServer.data);
      // the server read as an anonymous visitor: a signed-in person may see more, so ask again without blanking the list
      if (sessionHint.has()) load().catch(() => undefined);
      return;
    }
    setData(null);
    load().catch(() => setData({ data: [], meta: { totalPages: 1, total: 0 } }));
  }, [key, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const push = (v: Partial<NewsFilterValues> & { topics?: string }, p: number) => {
    const next: Record<string, string> = { category, subcategory, topics, q, dateFrom, dateTo, sort, ...v };
    const params = new URLSearchParams();
    Object.entries(next).forEach(([k, val]) => { if (val) params.set(k, val); });
    if (p > 1) params.set('page', String(p));
    const qs = params.toString();
    router.push(href(`/media${qs ? `?${qs}` : ''}`));
  };
  const go = (p: number) => push({}, p);
  const apply = (v: NewsFilterValues) => push({ ...v, topics: '' }, 1);
  const heading = topics ? `${t('site.relatedTo')} ${topics.split(',').join(' • ')}` : [category, subcategory].filter(Boolean).join(' / ');

  return (
    <>
      {heading && <h2 className="mb-4 text-lg font-bold text-secondary">{heading}</h2>}
      <NewsFilters value={{ q, category, subcategory, dateFrom, dateTo, sort }} onApply={apply} />
      {!data ? <Center><Spinner /></Center> : data.data.length === 0 ? <Center>{t('site.noNews')}</Center> : (
        <>
          <div className="grid gap-5 lg:grid-cols-2">{data.data.map((n) => <NewsCard key={n.id} n={n} />)}</div>
          <Pager page={page} totalPages={data.meta.totalPages} onPage={go} />
        </>
      )}
    </>
  );
}
