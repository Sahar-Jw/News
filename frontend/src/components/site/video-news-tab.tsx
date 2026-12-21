'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { newsCategoryLabel } from '@/lib/news-categories';
import { useNewsSaved } from '@/lib/news-events';
import { Center, Spinner } from '@/components/ui/ui';
import { Card, NewsCard } from '@/components/site/cards';
import { Pager } from '@/components/site/pager';

const PAGE_SIZE = 12;

/**
 * The «أخبار مصورة» tab of the Media center: the Chamber's video news. Each one is a normal news item of the fixed category "video"
 * (a title, a YouTube link, its news text and optionally pictures); its page (/news/<id>) shows the video, the pictures and the text.
 * Adding and managing them is done from the manage bar of the Media center and from Settings -> Media center -> Video news.
 */
export function VideoNewsTab() {
  const { lang, t } = useI18n();
  const label = newsCategoryLabel('video', lang);
  const topRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(1);
  const [tick, setTick] = useState(0);
  const [res, setRes] = useState<{ data: Card[]; meta: { totalPages: number } } | null>(null);
  useNewsSaved(() => setTick((n) => n + 1));
  useEffect(() => {
    setRes(null);
    api<{ data: Card[]; meta: { totalPages: number } }>('/public/news', { params: { lang, category: label, page, limit: PAGE_SIZE }, cache: 'no-store' }).then(setRes).catch(() => setRes({ data: [], meta: { totalPages: 1 } }));
  }, [lang, label, page, tick]);
  const goPage = (p: number) => { setPage(p); topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };

  return (
    <div ref={topRef} className="scroll-mt-24">
      <p className="mb-5 text-center text-sm text-gray-600">{t('vn.hint')}</p>
      {!res ? <Center><Spinner /></Center> : res.data.length === 0 ? <Center>{t('vn.empty')}</Center> : (
        <>
          <div className="grid gap-5 lg:grid-cols-2">{res.data.map((n) => <NewsCard key={n.id} n={{ ...n, hasVideo: true }} />)}</div>
          <Pager page={page} totalPages={res.meta.totalPages} onPage={goPage} />
        </>
      )}
    </div>
  );
}
