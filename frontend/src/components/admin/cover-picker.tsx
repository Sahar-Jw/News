'use client';
import { useState } from 'react';
import { CoverItem, CoverLayout, CoverStyle } from '@/lib/cover';
import { tr } from '@/lib/lang';

/** A small card drawn the way the site draws it, so the manager sees what the chosen cover and style give. */
function CardMock({ src, layout, gallery }: { src: string; layout: CoverLayout; gallery?: boolean }) {
  const [ratio, setRatio] = useState(0.75);
  const wide = layout === 'wide';
  const lines = (
    <div className="flex-1 space-y-1.5 p-2.5" aria-hidden="true">
      <div className="h-2.5 w-full rounded bg-gray-300" /><div className="h-2.5 w-4/5 rounded bg-gray-300" />
      <div className="h-2 w-3/5 rounded bg-gray-200" />
    </div>
  );
  const img = <img src={src} alt="" className="block h-auto w-full" onLoad={(e) => setRatio(e.currentTarget.naturalWidth / (e.currentTarget.naturalHeight || 1))} />;
  // gallery cards take the picture's shape; news cards put a normal picture beside the text and a wide one above it
  if (gallery) return <div className="max-w-full overflow-hidden rounded-xl border bg-white shadow-sm" style={{ width: Math.round(Math.min(320, Math.max(140, ratio * 180))) }}>{img}{lines}</div>;
  return (
    <div className={`flex w-72 max-w-full overflow-hidden rounded-xl border bg-white shadow-sm ${wide ? 'flex-col' : 'items-start'}`}>
      <div className={wide ? 'w-full' : ratio > 0.85 ? 'w-1/2 shrink-0' : 'w-[42%] shrink-0'}>{img}</div>
      {lines}
    </div>
  );
}

const label = (l: CoverLayout | null) => (l === 'wide' ? tr('عريضة', 'Wide') : l === 'normal' ? tr('عادية', 'Normal') : '…');

/**
 * Preview of the card, shown as soon as there is a picture. With several pictures the manager also chooses the cover; with one
 * there is nothing to choose and the card follows that picture's shape.
 *  - `onCover`: lets the manager click the picture that is the cover (thumbnail);
 *  - news / events: the style is "Auto" (the shape of the cover) or forced to Wide / Normal;
 *  - `gallery`: gallery cards always take the picture's own shape, so there is no style to choose.
 */
export function CoverStylePanel({ items, coverKey, onCover, style, onStyle, detected, layout, sizes, gallery }: {
  items: CoverItem[]; coverKey: string | null; onCover?: (key: string) => void; style: CoverStyle; onStyle: (s: CoverStyle) => void;
  detected: CoverLayout | null; layout: CoverLayout | null; sizes: Record<string, CoverLayout | null>; gallery?: boolean;
}) {
  if (items.length === 0) return null;
  const several = items.length > 1;
  const cover = items.find((i) => i.key === coverKey) ?? items[0];
  const seg = (v: CoverStyle, text: string) => (
    <button key={v} type="button" aria-pressed={style === v} onClick={() => onStyle(v)}
      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${style === v ? 'bg-primary text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}>{text}</button>
  );
  return (
    <div className="space-y-3 rounded-xl border border-primary/20 bg-primary/[0.03] p-3">
      <div className="text-sm font-semibold">{tr('الصورة المصغّرة وشكل البطاقة', 'Thumbnail and card style')}</div>
      {onCover && several && (
        <div>
          <p className="mb-1.5 text-xs text-gray-600">{tr('اختر الصورة التي تظهر على البطاقة:', 'Choose the picture shown on the card:')}</p>
          <div className="flex flex-wrap gap-2">
            {items.map((i) => (
              <button key={i.key} type="button" aria-pressed={i.key === cover.key} onClick={() => onCover(i.key)}
                className={`relative h-16 w-20 overflow-hidden rounded-lg bg-gray-100 ${i.key === cover.key ? 'ring-2 ring-accent' : 'border hover:border-primary'}`}>
                <img src={i.src} alt="" className="h-full w-full object-contain" />
                <span className="absolute bottom-0.5 start-0.5 rounded bg-black/60 px-1 text-[10px] text-white">{label(sizes[i.src] ?? null)}</span>
                {i.key === cover.key && <span className="absolute end-0.5 top-0.5 rounded-full bg-accent px-1 text-[10px] font-bold text-secondary" aria-hidden="true">★</span>}
              </button>
            ))}
          </div>
        </div>
      )}
      {several && !gallery && (
        <div>
          <p className="mb-1.5 text-xs text-gray-600">{tr('شكل البطاقة:', 'Card style:')}</p>
          <div className="flex flex-wrap gap-1.5">
            {seg('auto', `${tr('تلقائي', 'Auto')}${detected ? ` (${label(detected)})` : ''}`)}
            {seg('wide', tr('عريضة (الصورة كاملة بعرض البطاقة)', 'Wide (whole picture across the card)'))}
            {seg('normal', tr('عادية', 'Normal'))}
          </div>
        </div>
      )}
      <div>
        <p className="mb-1.5 text-xs text-gray-600">{tr('معاينة:', 'Preview:')}</p>
        <CardMock key={cover.src} src={cover.src} layout={layout ?? 'normal'} gallery={gallery} />
      </div>
    </div>
  );
}
