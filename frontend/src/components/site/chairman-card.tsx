'use client';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { fileSrcSet, fileUrl } from '@/lib/api';
import { useSite } from './site-context';

export interface ChairmanCardData { image: string; title: string; description: string }

/**
 * The "كلمة رئيس الغرفة" card next to the home hero slider (picture, title, description: all edited in Settings -> Home page).
 * Returns null while it is switched off or completely empty, so the hero then shows no card.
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
 * The card of the chairman's word. On large screens it floats over the hero (`glass`): the picture stays as it is, the strip under it is clear
 * glass (blurred, almost see-through) so the slide behind it still shows. On phones and tablets it sits under the hero as a plain white card.
 * A click opens the list of the chairman's word news.
 */
export function ChairmanCard({ data, glass = false }: { data: ChairmanCardData; glass?: boolean }) {
  const { href, t } = useI18n();
  const img = data.image ? (
    <img src={fileUrl(data.image, 960)} srcSet={fileSrcSet(data.image)} sizes={glass ? '(min-width: 1024px) 280px, 40vw' : '(min-width: 640px) 33vw, 40vw'}
      alt={data.title} decoding="async" draggable={false} className="block h-auto w-full" />
  ) : (
    <div className="aspect-square w-full bg-gradient-to-br from-primary/60 to-secondary" aria-hidden />
  );
  const arrow = <img src="/icons/arrow-right.svg" alt="" aria-hidden="true" width={16} height={16} draggable={false} className={`h-4 w-4 transition group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5 ${glass ? 'brightness-0 invert' : ''}`} />;
  if (glass) {
    return (
      <Link href={href('/chairman-word')} className="group flex max-h-full flex-col overflow-hidden rounded-3xl shadow-lift ring-1 ring-white/50 transition hover:-translate-y-0.5">
        <div className="shrink-0">{img}</div>
        {/* clear glass under the picture: blurred, nearly transparent, readable text with a soft shadow */}
        <div className="min-h-0 flex-1 space-y-1 overflow-hidden bg-gradient-to-b from-white/25 to-black/25 p-3 text-white backdrop-blur-md backdrop-saturate-150 [text-shadow:0_1px_8px_rgb(0_0_0/0.65)]">
          {data.title && <h2 className="text-base font-extrabold leading-snug">{data.title}</h2>}
          {data.description && <p className="line-clamp-2 text-xs leading-5 text-white/95">{data.description}</p>}
          <span className="inline-flex items-center gap-1.5 text-xs font-bold">{t('hero.chairmanMore')}{arrow}</span>
        </div>
      </Link>
    );
  }
  return (
    <Link
      href={href('/chairman-word')}
      className="group flex min-h-[200px] flex-row overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-line transition hover:-translate-y-0.5 hover:shadow-lift"
    >
      {/* the picture sets its own height from its real proportions: shown whole, never cropped, no bars above/below, no blurred copy behind it */}
      <div className="w-2/5 shrink-0 self-start sm:w-1/3">{img}</div>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5 p-4">
        {data.title && <h2 className="text-base font-extrabold leading-snug text-secondary md:text-lg">{data.title}</h2>}
        {data.description && <p className="line-clamp-3 text-sm leading-6 text-gray-600">{data.description}</p>}
        <span className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-primary">{t('hero.chairmanMore')}{arrow}</span>
      </div>
    </Link>
  );
}
