'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useNewsSaved } from '@/lib/news-events';
import { Center } from '@/components/ui/ui';
import { ListSkeleton } from '@/components/ui/skeletons';
import { Card, NewsCard } from '@/components/site/cards';
import { Pager } from '@/components/site/pager';
import { useSite } from '@/components/site/site-context';

/** Every news item that contains "كلمة رئيس الغرفة" (title, subject or body): the page behind the card next to the home hero slider. */
function ChairmanWord() {
  const { lang, t, href } = useI18n();
  const { loc } = useSite();
  const router = useRouter();
  const topRef = useRef<HTMLDivElement>(null);
  const page = Math.max(1, Number(useSearchParams().get('page') ?? 1) || 1);
  const [data, setData] = useState<{ data: Card[]; meta: { totalPages: number; total: number } } | null>(null);
  const [tick, setTick] = useState(0);
  useNewsSaved(() => setTick((n) => n + 1));

  useEffect(() => {
    setData(null);
    api('/public/news', { params: { lang, chairmanWord: 'true', page, limit: 12 } })
      .then(setData)
      .catch(() => setData({ data: [], meta: { totalPages: 1, total: 0 } }));
  }, [lang, page, tick]);

  const title = loc('chairman', 'title') || t('cw.title');
  const go = (p: number) => {
    router.push(href(`/chairman-word${p > 1 ? `?page=${p}` : ''}`));
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div ref={topRef} className="mx-auto max-w-6xl scroll-mt-24 px-4 py-8">
      <h1 className="border-s-4 border-accent ps-3 text-2xl font-extrabold text-secondary">{title}</h1>
      <p className="mb-6 mt-2 ps-4 text-sm text-gray-600">{t('cw.hint')}</p>
      {!data ? <ListSkeleton /> : data.data.length === 0 ? <Center>{t('cw.empty')}</Center> : (
        <>
          <div className="grid gap-5 lg:grid-cols-2">{data.data.map((n) => <NewsCard key={n.id} n={n} />)}</div>
          <Pager page={page} totalPages={data.meta.totalPages} onPage={go} />
        </>
      )}
    </div>
  );
}

export default function ChairmanWordPage() {
  return <Suspense fallback={<div className="mx-auto max-w-6xl px-4 py-8"><ListSkeleton /></div>}><ChairmanWord /></Suspense>;
}
