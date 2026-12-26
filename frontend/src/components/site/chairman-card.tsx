'use client';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { fileSrcSet, fileUrl } from '@/lib/api';
import { useSite } from './site-context';

export interface ChairmanCardData { image: string; title: string; description: string; word?: string }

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
  const word = loc('chairman', 'word');
  if (!image && !title && !description) return null;
  return { image, title, description, word };
}

/**
 * The chairwoman's word card of the Women Business Committee page (Settings -> Women Business Committee): same card, its own settings (women.chair_*).
 * Returns null while it is switched off or completely empty.
 */
export function useWomenChairCard(): ChairmanCardData | null {
  const { s, loc, img } = useSite();
  const on = s('women', 'chair_visible');
  if (on === false || on === 'false' || on === 0 || on === '0') return null;
  const image = img('women', 'chair_image');
  const title = loc('women', 'chair_title');
  const description = loc('women', 'chair_description');
  const word = loc('women', 'chair_word');
  if (!image && !title && !description && !word) return null;
  return { image, title, description, word };
}

/**
 * The card of the chairman's word: a plain solid white card (no glass, no blur). In its quarter of the home row (large screens) the picture sits on
 * top and the text under it; on phones and tablets, and when it is alone in the row (`layout="row"`), the picture is on the side of the text.
 * The picture sets its own height from its real proportions: shown whole, never cropped. A click opens the word itself (written in Settings), not a list of news.
 */
export function ChairmanCard({ data, layout = 'auto', to = '/chairman-word' }: { data: ChairmanCardData; layout?: 'auto' | 'row' | 'fit'; to?: string }) {
  const { href } = useI18n();
  const column = layout !== 'row';
  // `fit`: in a column of a fixed height (women page), the picture takes what the text leaves and is still shown whole
  const fit = layout === 'fit';
  const img = data.image ? (
    <img src={fileUrl(data.image, 480)} srcSet={fileSrcSet(data.image, [320, 480, 640])} sizes={column ? '(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 40vw' : '(min-width: 640px) 33vw, 40vw'}
      alt={data.title} width={480} height={480} loading="lazy" decoding="async" draggable={false} className={`block h-auto w-full ${fit ? 'lg:h-full lg:object-contain' : ''}`} />
  ) : (
    <div className="aspect-square w-full bg-gradient-to-br from-primary/60 to-secondary" aria-hidden />
  );
  return (
    <Link
      prefetch={false}
      href={href(to)}
      className={`group flex h-full min-h-[200px] flex-row overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-line transition hover:-translate-y-0.5 hover:shadow-lift ${column ? 'lg:flex-col' : ''}`}
    >
      <div className={`w-2/5 shrink-0 self-start sm:w-1/3 ${column ? 'lg:w-full' : ''} ${fit ? 'lg:min-h-0 lg:flex-1 lg:self-stretch' : ''}`}>{img}</div>
      <div className={`flex min-w-0 flex-1 flex-col justify-center gap-1.5 p-4 ${column ? 'lg:justify-start' : ''} ${fit ? 'lg:flex-none' : ''}`}>
        {data.title && <h2 className="text-base font-extrabold leading-snug text-secondary md:text-lg">{data.title}</h2>}
        {data.description && <p className={`line-clamp-3 text-sm leading-6 text-gray-600 ${column ? (fit ? 'lg:line-clamp-2' : 'lg:line-clamp-4') : ''}`}>{data.description}</p>}
      </div>
    </Link>
  );
}
