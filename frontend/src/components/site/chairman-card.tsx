'use client';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { fileSrcSet, fileUrl } from '@/lib/api';
import { useSite } from './site-context';

export interface ChairmanCardData { image: string; title: string; description: string }

/**
 * The "كلمة رئيس الغرفة" card next to the home hero slider (picture, title, description: all edited in Settings -> Home page).
 * Returns null while it is switched off or completely empty, so the hero then takes the whole row.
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

/** Quarter of the hero's row on large screens (the hero takes the other three quarters); under the hero on phones and tablets. A click opens the list of the chairman's word news. */
export function ChairmanCard({ data }: { data: ChairmanCardData }) {
  const { href, t } = useI18n();
  return (
    <Link
      href={href('/chairman-word')}
      className="group flex h-full min-h-[200px] flex-row overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-line transition hover:-translate-y-0.5 hover:shadow-lift lg:flex-col"
    >
      {/* the picture sets its own height from its real proportions: shown whole, never cropped, no bars above/below, no blurred copy behind it */}
      <div className="w-2/5 shrink-0 self-start sm:w-1/3 lg:w-full">
        {data.image ? (
          <img
            src={fileUrl(data.image, 960)}
            srcSet={fileSrcSet(data.image)}
            sizes="(min-width: 1024px) 25vw, 40vw"
            alt={data.title}
            decoding="async"
            draggable={false}
            className="block h-auto w-full"
          />
        ) : (
          <div className="aspect-square w-full bg-gradient-to-br from-primary/60 to-secondary" aria-hidden />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5 p-4 lg:flex-1 lg:justify-start">
        {data.title && <h2 className="text-base font-extrabold leading-snug text-secondary md:text-lg">{data.title}</h2>}
        {data.description && <p className="line-clamp-3 text-sm leading-6 text-gray-600">{data.description}</p>}
        <span className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-primary">
          {t('hero.chairmanMore')}
          <img src="/icons/arrow-right.svg" alt="" aria-hidden="true" width={16} height={16} draggable={false} className="h-4 w-4 transition group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}
