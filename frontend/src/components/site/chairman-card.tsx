'use client';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { fileSrcSet, fileUrl } from '@/lib/api';
import { useSite } from './site-context';

export interface ChairmanCardData { image: string; title: string; description: string }

/**
 * The "كلمة رئيس الغرفة" card next to the home About slider (picture, title, description: all edited in Settings -> Home page).
 * Returns null while it is switched off or completely empty, so the home row then shows no card.
 */
export function useChairmanCard(): ChairmanCardData | null {
  const { s, loc, img } = useSite();
  const on = s('chairman', 'visible');
  if (on === false || on === 'false' || on === 0 || on === '0') return null;
  const image = img('chairman', 'image');
  const title = loc('chairman', 'title');
  const description = loc('chairman', 'description');
  if (!image && !title && !description) return null;
  return { image, title, description };
}

/**
 * The card of the chairman's word: a plain solid white card (no glass, no blur). In its quarter of the home row (large screens) the picture sits on
 * top and the text under it; on phones and tablets, and when it is alone in the row (`layout="row"`), the picture is on the side of the text.
 * The picture sets its own height from its real proportions: shown whole, never cropped. A click opens the list of the chairman's word news.
 */
export function ChairmanCard({ data, layout = 'auto' }: { data: ChairmanCardData; layout?: 'auto' | 'row' }) {
  const { href, t } = useI18n();
  const column = layout === 'auto';
  const img = data.image ? (
    <img src={fileUrl(data.image, 480)} srcSet={fileSrcSet(data.image, [320, 480, 640])} sizes={column ? '(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 40vw' : '(min-width: 640px) 33vw, 40vw'}
      alt={data.title} width={480} height={480} loading="lazy" decoding="async" draggable={false} className="block h-auto w-full" />
  ) : (
    <div className="aspect-square w-full bg-gradient-to-br from-primary/60 to-secondary" aria-hidden />
  );
  const arrow = <img src="/icons/arrow-right.svg" alt="" aria-hidden="true" width={16} height={16} draggable={false} className="h-4 w-4 transition group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" />;
  return (
    <Link
      prefetch={false}
      href={href('/chairman-word')}
      className={`group flex h-full min-h-[200px] flex-row overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-line transition hover:-translate-y-0.5 hover:shadow-lift ${column ? 'lg:flex-col' : ''}`}
    >
      <div className={`w-2/5 shrink-0 self-start sm:w-1/3 ${column ? 'lg:w-full' : ''}`}>{img}</div>
      <div className={`flex min-w-0 flex-1 flex-col justify-center gap-1.5 p-4 ${column ? 'lg:justify-start' : ''}`}>
        {data.title && <h2 className="text-base font-extrabold leading-snug text-secondary md:text-lg">{data.title}</h2>}
        {data.description && <p className={`line-clamp-3 text-sm leading-6 text-gray-600 ${column ? 'lg:line-clamp-4' : ''}`}>{data.description}</p>}
        <span className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-primary">{t('hero.chairmanMore')}{arrow}</span>
      </div>
    </Link>
  );
}
