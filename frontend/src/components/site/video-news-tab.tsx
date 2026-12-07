'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { api, fileUrl } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { newsCategoryLabel } from '@/lib/news-categories';
import { useNewsSaved } from '@/lib/news-events';
import { fmtDate } from '@/lib/utils';
import { Center, Spinner } from '@/components/ui/ui';
import { Card } from '@/components/site/cards';
import { Pager } from '@/components/site/pager';
import { PlayBadge } from '@/components/site/play-badge';

const PAGE_SIZE = 12;

/**
 * The «أخبار مصورة» tab of the Media center: the Chamber's video news. Each one is a normal news item of the fixed category "video"
 * (a title, a YouTube link, its news text and optionally pictures); its page (/news/<id>) shows the video, the pictures and the text.
 * Adding and managing them is done from the manage bar of the Media center and from Settings -> Media center -> Video news.
 */
export function VideoNewsTab() {
  const { lang, t, href } = useI18n();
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
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {res.data.map((n) => (
              <article key={n.id} className="group relative flex flex-col overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line transition hover:-translate-y-0.5 hover:shadow-lg">
                <div className="relative aspect-video w-full overflow-hidden bg-black">
                  {n.images[0] && <img src={fileUrl(n.images[0])} alt={n.title} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-105" />}
                  <PlayBadge />
                </div>
                <div className="flex flex-1 flex-col gap-2 p-4">
                  <h2 className="line-clamp-2 font-extrabold leading-8 text-secondary group-hover:text-primary"><Link href={href(`/news/${n.id}`)} className="after:absolute after:inset-0 after:content-['']">{n.title}</Link></h2>
                  {n.excerpt && <p className="line-clamp-2 text-sm leading-7 text-gray-600">{n.excerpt}</p>}
                  <span className="mt-auto text-xs font-semibold text-gray-500">{fmtDate(lang, n.publishAt)}</span>
                </div>
              </article>
            ))}
          </div>
          <Pager page={page} totalPages={res.meta.totalPages} onPage={goPage} />
        </>
      )}
    </div>
  );
}
