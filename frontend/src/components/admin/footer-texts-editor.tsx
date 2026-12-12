'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Button, Field, inputCls } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';

import { tr } from '@/lib/lang';
interface Row { id: number; category: string; key: string; valueType: string; value: unknown }
export interface FooterField {
  /** setting key; a pair (Arabic + English) uses key_ar / key_en */
  key: string;
  ar: string;
  en: string;
  kind?: 'text' | 'area' | 'color';
  /** Arabic + English side by side (default for text and area) */
  single?: boolean;
  /** the setting's category, when it is not the panel's */
  category?: string;
  hintAr?: string;
  hintEn?: string;
}

/**
 * "Footer texts" panel: every text (and the colour) of ONE footer, edited in one place next to that footer's links. Used by Settings -> Footer
 * (the chamber's footer) and by the DCC EXPO and Women pages' "Navigation & footer" tab, so each footer has its settings where it belongs.
 * Fields whose setting row does not exist yet (database not migrated) are left out instead of failing.
 */
export function FooterTextsEditor({ category, fields, noteAr, noteEn }: { category: string; fields: FooterField[]; noteAr?: string; noteEn?: string }) {
  const { lang } = useI18n();
  const { can } = useAuth();
  const toast = useToast();
  const ar = lang === 'ar';
  const editable = can('settings.update');
  const [rows, setRows] = useState<Record<string, Row> | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const cats = [...new Set([category, ...fields.map((f) => f.category ?? category)])];
  const rk = (cat: string, key: string) => `${cat}.${key}`;
  const keysOf = (f: FooterField) => (f.kind === 'color' || f.single ? [f.key] : [`${f.key}_ar`, `${f.key}_en`]).map((k) => rk(f.category ?? category, k));

  const load = useCallback(() => {
    Promise.all(cats.map((c) => api<{ data: Row[] }>('/admin/settings', { params: { category: c, limit: 'all' }, cache: 'no-store' })))
      .then((all) => { setRows(Object.fromEntries(all.flatMap((r) => r.data).map((x) => [rk(x.category, x.key), x]))); setDraft({}); setErr(''); })
      .catch((e: unknown) => setErr(e instanceof Error ? e.message : String(e)));
  }, [category]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setRows(null); load(); }, [load]);

  const val = (k: string) => (k in draft ? draft[k] : String(rows?.[k]?.value ?? ''));
  const set = (k: string, v: string) => setDraft((d) => ({ ...d, [k]: v }));
  const dirty = Object.keys(draft).length > 0;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rows || busy || !dirty) return;
    setBusy(true);
    try {
      for (const [k, v] of Object.entries(draft)) {
        const row = rows[k];
        if (row) await api(`/admin/settings/${row.id}`, { method: 'PATCH', body: { value: v.trim() === '' ? null : v } });
      }
      toast(ar ? 'تم حفظ نصوص التذييل' : 'Footer texts saved');
      load();
    } catch (x: unknown) { toast(x instanceof Error ? x.message : String(x), 'err'); }
    finally { setBusy(false); }
  };

  const visible = (rows ? fields.filter((f) => keysOf(f).every((k) => rows[k])) : []);
  const input = (f: FooterField, k: string, dir?: 'rtl' | 'ltr') => {
    const label = ar ? f.ar : f.en;
    if (f.kind === 'color') {
      const v = val(k);
      return (
        <div className="flex items-center gap-2">
          <input type="color" disabled={!editable || busy} value={/^#[0-9a-f]{6}$/i.test(v) ? v : '#000000'} onChange={(e) => set(k, e.target.value)} className="h-10 w-14 cursor-pointer rounded border border-line" aria-label={label} />
          {editable && v && <Button type="button" size="sm" variant="outline" onClick={() => set(k, '')}>{ar ? 'الافتراضي' : 'Default'}</Button>}
        </div>
      );
    }
    if (f.kind === 'area') return <textarea className={inputCls} dir={dir} rows={3} maxLength={2000} disabled={!editable || busy} value={val(k)} onChange={(e) => set(k, e.target.value)} aria-label={label} />;
    return <input className={inputCls} dir={dir} maxLength={500} disabled={!editable || busy} value={val(k)} onChange={(e) => set(k, e.target.value)} aria-label={label} />;
  };

  if (err) return <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>;
  if (!rows || !visible.length) return null;
  return (
    <form onSubmit={save} className="mb-6 rounded-2xl bg-white p-4 shadow-card ring-1 ring-line">
      <h2 className="flex items-center gap-2 text-sm font-bold text-primary"><span className="h-4 w-1 rounded-full bg-accent" />{ar ? 'نصوص التذييل وألوانه' : 'Footer texts & colour'}</h2>
      {(ar ? noteAr : noteEn) && <p className="mt-1 text-xs text-gray-500">{ar ? noteAr : noteEn}</p>}
      <div className="mt-3 space-y-4">
        {visible.map((f) => (
          <div key={`${f.category ?? category}.${f.key}`}>
            <h3 className="text-xs font-semibold text-secondary">{ar ? f.ar : f.en}</h3>
            {(ar ? f.hintAr : f.hintEn) && <p className="mb-1 text-[11px] text-gray-500">{ar ? f.hintAr : f.hintEn}</p>}
            {f.kind === 'color' || f.single
              ? <div className="mt-1">{input(f, keysOf(f)[0], undefined)}</div>
              : (
                <div className="mt-1 grid gap-3 md:grid-cols-2">
                  <Field label="العربية">{input(f, rk(f.category ?? category, `${f.key}_ar`), 'rtl')}</Field>
                  <Field label={tr('الإنجليزية', 'English')}>{input(f, rk(f.category ?? category, `${f.key}_en`), 'ltr')}</Field>
                </div>
              )}
          </div>
        ))}
      </div>
      {editable && <div className="mt-4 flex justify-end"><Button disabled={busy || !dirty}>{ar ? 'حفظ نصوص التذييل' : 'Save footer texts'}</Button></div>}
    </form>
  );
}

/** The fields of the chamber's own footer (Settings -> Identity & menu -> Footer). */
export const CHAMBER_FOOTER_FIELDS: FooterField[] = [
  { key: 'company_summary', kind: 'area', ar: 'ملخص عن الغرفة (تحت الشعار)', en: 'Company summary (under the logo)', hintAr: 'إن تُرك فارغاً يظهر وصف الموقع من إعدادات الهوية.', hintEn: 'Empty = the site description from the identity settings.' },
  { key: 'contact_title', ar: 'عنوان عمود التواصل', en: 'Contact column title' },
  { key: 'social_title', ar: 'عنوان وسائل التواصل الاجتماعي', en: 'Social media title' },
  { key: 'tagline', ar: 'الشعار النصي (أسفل التذييل)', en: 'Tagline (bottom line)' },
  { key: 'rights', ar: 'سطر الحقوق', en: 'Rights line' },
  { key: 'footer_background', single: true, kind: 'color', category: 'appearance', ar: 'لون خلفية التذييل', en: 'Footer background colour' },
];

const labels = (): FooterField[] => [
  { key: 'footer_website_label', ar: 'نص رابط الموقع الإلكتروني', en: 'Website link text', hintAr: 'اتركه فارغاً للنص الافتراضي.', hintEn: 'Empty = the default wording.' },
  { key: 'footer_back_label', ar: 'نص رابط العودة إلى موقع الغرفة', en: 'Link text back to the chamber site', hintAr: 'اتركه فارغاً للنص الافتراضي.', hintEn: 'Empty = the default wording.' },
];

/** The fields of the DCC EXPO footer (Settings -> DCC EXPO -> Navigation & footer). Contact details and social links are in its "Contact & team" tab. */
export const EXPO_FOOTER_FIELDS: FooterField[] = [
  { key: 'footer_text', kind: 'area', ar: 'ملخص عن المعرض (تحت الشعار)', en: 'Expo summary (under the logo)', hintAr: 'إن تُرك فارغاً يظهر الشعار النصي للمعرض.', hintEn: 'Empty = the expo tagline.' },
  { key: 'rights', ar: 'سطر الحقوق', en: 'Rights line' },
  ...labels(),
  { key: 'footer_color', single: true, kind: 'color', ar: 'لون التذييل', en: 'Footer colour' },
];

/** The fields of the Women Business Committee footer (Settings -> Women Business Committee -> Navigation & footer). */
export const WOMEN_FOOTER_FIELDS: FooterField[] = [
  { key: 'footer_text', kind: 'area', ar: 'ملخص عن اللجنة (تحت الشعار)', en: 'Committee summary (under the logo)', hintAr: 'إن تُرك فارغاً يظهر الشعار النصي للجنة.', hintEn: 'Empty = the committee tagline.' },
  { key: 'rights', ar: 'سطر الحقوق', en: 'Rights line' },
  ...labels(),
  { key: 'footer_color', single: true, kind: 'color', ar: 'لون التذييل', en: 'Footer colour' },
];
