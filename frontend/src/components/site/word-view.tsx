'use client';
import { useI18n } from '@/lib/i18n';
import type { ChairmanCardData } from './chairman-card';

/**
 * The page behind the chairman's / chairwoman's card: just the word itself (its title and the full text written in Settings, in the language
 * of the page), no picture, no news list, no extra links. Paragraphs follow the line breaks of the text. Colours come from the theme around it (main site or women page).
 */
export function WordView({ data }: { data: ChairmanCardData | null }) {
  const { t } = useI18n();
  const text = (data?.word || '').trim();
  const paragraphs = text.split(/\r?\n+/).map((x) => x.trim()).filter(Boolean);
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <article className="overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-line">
        <div className="h-1.5 bg-gradient-to-r from-transparent via-accent to-transparent" aria-hidden="true" />
        <div className="p-6 md:p-10">
          {data?.title && <h1 className="border-s-4 border-accent ps-3 text-2xl font-extrabold leading-snug text-secondary md:text-3xl">{data.title}</h1>}
          {paragraphs.length === 0
            ? <p className="mt-8 rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-gray-500">{t('cw.empty')}</p>
            : <div className="mt-8 space-y-4 text-base leading-8 text-ink/90 md:text-lg md:leading-9" dir="auto">{paragraphs.map((x, i) => <p key={i}>{x}</p>)}</div>}
        </div>
      </article>
    </div>
  );
}
