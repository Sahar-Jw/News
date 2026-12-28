'use client';
import { ExtraValues } from '@/components/site/extra-values';
import { useRecordId } from '@/lib/use-record-id';
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { fmtDay } from '@/lib/utils';
import { Center, Spinner } from '@/components/ui/ui';
import { ImageSlider } from './image-slider';
import { YoutubeEmbed } from './youtube-embed';
import { NotFoundContent } from './not-found-content';

interface Item { id: number; title: string; images: string[]; date?: string; youtubeId?: string | null; newsId?: number | null }

function View({ endpoint, back, backLabel }: { endpoint: string; back: string; backLabel: string }) {
  const { lang, t, href } = useI18n();
  const id = useRecordId('id');
  const [item, setItem] = useState<Item | null>(null);
  const [state, setState] = useState<'load' | 'ok' | '404'>('load');

  useEffect(() => {
    if (!id || !/^\d+$/.test(id)) { setState('404'); return; }
    setState('load');
    api<Item>(`${endpoint}/${id}`, { params: { lang } }).then((d) => { setItem(d); setState('ok'); }).catch(() => setState('404'));
  }, [id, lang, endpoint]);

  if (state === 'load') return <Center><Spinner /></Center>;
  if (state === '404' || !item) return <NotFoundContent lang={lang} />;
  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <article className="rounded-3xl bg-white p-6 shadow-card ring-1 ring-line md:p-10">
        {item.date && <p className="text-sm font-semibold text-primary">{fmtDay(lang, item.date)}</p>}
        <h1 className="mt-2 text-2xl font-extrabold leading-snug md:text-3xl">{item.title}</h1>
        {endpoint === '/public/gallery' && <ExtraValues form="gallery" id={item.id} />}
        {item.youtubeId && <YoutubeEmbed id={item.youtubeId} title={item.title} />}
        {item.images.length > 0 && <ImageSlider images={item.images} title={item.title} />}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <Link href={href(back)} className="text-sm text-primary">← {t(backLabel)}</Link>
          {item.newsId && <Link href={href(`/news/${item.newsId}`)} className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:brightness-110">{t('gl.openNews')}</Link>}
        </div>
      </article>
    </div>
  );
}

/** Detail page of an occasion or a gallery: title (+ date) and the news-style picture slider. */
export function TitledImagesView(props: { endpoint: string; back: string; backLabel: string }) {
  return <Suspense fallback={<Center><Spinner /></Center>}><View {...props} /></Suspense>;
}
