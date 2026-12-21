'use client';
import { Fragment, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { SECTION_ORDER_KEYS } from '@/components/site/sections-meta';
import { useToast } from '@/components/ui/toast';

export interface OrderRow { id: number; category: string; key: string; value: any }
interface Item { code: string; orderId?: number; visId?: number; visible: boolean }

/**
 * Parts of the home page that are not sections of their own but still need a show / hide switch. Each one is a boolean setting row;
 * it is listed right after the section it belongs to (`after`), or at the very top. Hidden = gone from the page (the About slider
 * then takes the whole row when the chairman's card is hidden). A switch only appears when its row exists (see the migration that adds them).
 */
const EXTRAS = [
  { code: 'breaking', after: '__top', category: 'sections_home', key: 'breaking_visible', ar: 'شريط الأخبار العاجلة (أعلى الصفحة)', en: 'Breaking news ticker (top of the page)' },
  { code: 'chairman', after: 'about', category: 'chairman', key: 'visible', ar: 'بطاقة كلمة رئيس الغرفة (بجانب شريط «عن الموقع»)', en: 'Chairman’s word card (next to the About slider)' },
  { code: 'aboutSlider', after: 'about', category: 'about', key: 'visible', ar: 'شريط «عن الموقع» (3/4 الصف)', en: 'About slider (3/4 of the row)' },
  { code: 'merchant', after: 'medical', category: 'one_stop', key: 'slider_visible', ar: 'سلايدر مركز خدمة التجار (بجانب المركز الطبي)', en: 'Merchant Service Center slider (next to the medical center)' },
  { code: 'expo', after: 'medical', category: 'promo', key: 'visible', ar: 'بانر DCC EXPO', en: 'DCC EXPO banner' },
] as const;

const asBool = (v: any) => v === true || v === 'true';
const num = (v: any) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? 99 : Number(v));

/**
 * "Order of the home page sections": one list, top = first on the page. Move a section with the arrows (or drag it) and switch it on or off
 * with its toggle; every change is saved on the spot. Uses the same settings rows as before (sections_home.<code>_order / _visible),
 * so nothing changes in the database or on the public page.
 */
export function HomeOrderEditor({ rows, onChanged }: { rows: OrderRow[]; onChanged: () => void }) {
  const { t, lang } = useI18n();
  const { can } = useAuth();
  const toast = useToast();
  const ar = lang === 'ar';
  const canEdit = can('settings.update');
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [extra, setExtra] = useState<Record<string, { id: number; visible: boolean }>>({});

  useEffect(() => {
    const by = new Map(rows.filter((r) => r.category === 'sections_home').map((r) => [r.key, r]));
    const list: Item[] = SECTION_ORDER_KEYS.filter((code) => by.has(`${code}_order`) || by.has(`${code}_visible`)).map((code) => ({
      code, orderId: by.get(`${code}_order`)?.id, visId: by.get(`${code}_visible`)?.id,
      visible: by.has(`${code}_visible`) ? asBool(by.get(`${code}_visible`)!.value) : true,
      _o: num(by.get(`${code}_order`)?.value),
    } as Item & { _o: number }));
    list.sort((a, b) => (a as any)._o - (b as any)._o);
    setItems(list);
    const ex: Record<string, { id: number; visible: boolean }> = {};
    for (const e of EXTRAS) { const r = rows.find((x) => x.category === e.category && x.key === e.key); if (r) ex[e.code] = { id: r.id, visible: asBool(r.value) }; }
    setExtra(ex);
  }, [rows]);
  const toggleExtra = async (code: string) => {
    const cur = extra[code];
    if (!canEdit || busy || !cur) return;
    setExtra((x) => ({ ...x, [code]: { ...cur, visible: !cur.visible } }));
    setBusy(true);
    try { await patch(cur.id, !cur.visible); toast(t('app.saved')); onChanged(); } catch (e: any) { toast(e.message, 'err'); onChanged(); } finally { setBusy(false); }
  };
  /** one toggle-only row: indented under its section, no arrows (it moves with its section) */
  const extraRow = (after: string) => EXTRAS.filter((e) => e.after === after && extra[e.code]).map((e) => {
    const on = extra[e.code].visible;
    const label = ar ? e.ar : e.en;
    return (
      <li key={e.code} className={`flex items-center gap-3 rounded-xl border border-dashed border-primary/40 bg-primary/5 px-3 py-2 text-sm ${after === '__top' ? '' : 'ms-6'}`}>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-xs text-primary" aria-hidden="true">↳</span>
        <span className={`min-w-0 flex-1 truncate font-semibold ${on ? 'text-secondary' : 'text-gray-400 line-through'}`}>{label}</span>
        <span className={`hidden rounded-full px-2 py-0.5 text-[11px] font-semibold sm:inline ${on ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>{on ? (ar ? 'ظاهر' : 'Shown') : (ar ? 'مخفي' : 'Hidden')}</span>
        <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={!canEdit || busy} onClick={() => toggleExtra(e.code)}
          className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-60 ${on ? 'bg-primary' : 'bg-gray-300'}`}>
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'start-[1.375rem]' : 'start-0.5'}`} />
        </button>
        <span className="w-[4.5rem] shrink-0" aria-hidden="true" />
      </li>
    );
  });

  const patch = (id: number | undefined, value: unknown) => (id ? api(`/admin/settings/${id}`, { method: 'PATCH', body: { value } }) : Promise.resolve());

  const commitOrder = async (next: Item[]) => {
    setItems(next); // shown at once; rolled back by the reload if saving fails
    setBusy(true);
    try {
      await Promise.all(next.map((it, i) => patch(it.orderId, i + 1)));
      toast(t('app.saved')); onChanged();
    } catch (e: any) { toast(e.message, 'err'); onChanged(); } finally { setBusy(false); }
  };
  const move = (from: number, to: number) => {
    if (!canEdit || busy || to < 0 || to >= items.length || from === to) return;
    const next = [...items]; const [it] = next.splice(from, 1); next.splice(to, 0, it);
    void commitOrder(next);
  };
  const toggle = async (it: Item) => {
    if (!canEdit || busy) return;
    setItems((cur) => cur.map((x) => (x.code === it.code ? { ...x, visible: !x.visible } : x)));
    setBusy(true);
    try { await patch(it.visId, !it.visible); toast(t('app.saved')); onChanged(); } catch (e: any) { toast(e.message, 'err'); onChanged(); } finally { setBusy(false); }
  };

  const T = ar
    ? { hint: 'الأعلى يظهر أولاً في الصفحة الرئيسية. حرّك القسم بالأسهم أو اسحبه، وأوقفه بالمفتاح لإخفائه. الصفوف المنقّطة (مثل بطاقة كلمة رئيس الغرفة) تتبع القسم الذي تحته ولها مفتاح إخفاء خاص. يُحفظ كل تغيير فوراً.', up: 'أعلى', down: 'أسفل', shown: 'ظاهر', hidden: 'مخفي', drag: 'اسحب لإعادة الترتيب' }
    : { hint: 'The top one is shown first on the home page. Move a section with the arrows (or drag it) and switch it off to hide it. Every change is saved at once.', up: 'Move up', down: 'Move down', shown: 'Shown', hidden: 'Hidden', drag: 'Drag to reorder' };
  if (!items.length) return null;
  const arrow = (d: 'up' | 'down') => <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d === 'up' ? 'm3 10 5-5 5 5' : 'm3 6 5 5 5-5'} /></svg>;

  return (
    <div>
      <p className="mb-3 text-xs text-gray-500">{T.hint}</p>
      <ol className="space-y-1.5">
        {extraRow('__top')}
        {items.map((it, i) => (
          <Fragment key={it.code}>
          <li draggable={canEdit && !busy} title={canEdit ? T.drag : undefined}
            onDragStart={() => setDragFrom(i)} onDragOver={(e) => { e.preventDefault(); setDragOver(i); }} onDragEnd={() => { setDragFrom(null); setDragOver(null); }}
            onDrop={(e) => { e.preventDefault(); if (dragFrom !== null) move(dragFrom, i); setDragFrom(null); setDragOver(null); }}
            className={`flex items-center gap-3 rounded-xl border bg-white px-3 py-2 text-sm transition ${dragOver === i && dragFrom !== null && dragFrom !== i ? 'border-primary ring-2 ring-primary/20' : 'border-line'} ${it.visible ? '' : 'bg-gray-50'}`}>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">{i + 1}</span>
            <span className={`min-w-0 flex-1 truncate font-semibold ${it.visible ? 'text-secondary' : 'text-gray-400 line-through'}`}>{t(`sec.${it.code}`)}</span>
            <span className={`hidden rounded-full px-2 py-0.5 text-[11px] font-semibold sm:inline ${it.visible ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>{it.visible ? T.shown : T.hidden}</span>
            <button type="button" role="switch" aria-checked={it.visible} aria-label={t(`sec.${it.code}`)} disabled={!canEdit || busy} onClick={() => toggle(it)}
              className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-60 ${it.visible ? 'bg-primary' : 'bg-gray-300'}`}>
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${it.visible ? 'start-[1.375rem]' : 'start-0.5'}`} />
            </button>
            <span className="flex shrink-0 gap-1">
              <button type="button" aria-label={T.up} title={T.up} disabled={!canEdit || busy || i === 0} onClick={() => move(i, i - 1)} className="rounded-lg border border-line p-1.5 text-gray-600 hover:border-primary hover:text-primary disabled:opacity-30">{arrow('up')}</button>
              <button type="button" aria-label={T.down} title={T.down} disabled={!canEdit || busy || i === items.length - 1} onClick={() => move(i, i + 1)} className="rounded-lg border border-line p-1.5 text-gray-600 hover:border-primary hover:text-primary disabled:opacity-30">{arrow('down')}</button>
            </span>
          </li>
          {extraRow(it.code)}
          </Fragment>
        ))}
      </ol>
    </div>
  );
}
