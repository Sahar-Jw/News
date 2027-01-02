'use client';
import { WindowRules } from '@/components/admin/window-rules';
import { ExtraFields } from '@/components/admin/extra-fields';
import { DAY_TIME } from '@/lib/list-fields';
import { ListField } from '@/components/ui/list-field';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/components/ui/toast';
import { Button, Field, Modal, inputCls } from '@/components/ui/ui';

import { tr } from '@/lib/lang';
export interface Doctor {
  id: string; active: boolean;
  specialtyAr: string; specialtyEn: string; nameAr: string; nameEn: string;
  scheduleAr: string; scheduleEn: string; notesAr: string; notesEn: string;
}
interface Row { id: number; category: string; key: string; value: unknown }

export const blankDoctor = (): Doctor => ({ id: `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, active: true, specialtyAr: '', specialtyEn: '', nameAr: '', nameEn: '', scheduleAr: '', scheduleEn: '', notesAr: '', notesEn: '' });
export const normDoctors = (v: unknown): Doctor[] => (Array.isArray(v) ? v : []).filter(Boolean).map((d: Partial<Doctor>) => ({ ...blankDoctor(), ...d, id: d.id || blankDoctor().id }));

/**
 * Save helpers of the medical page. They read the row ids of the `medical` settings (needs settings.read) and write with PATCH (needs settings.update).
 * The doctors list is always read again right before it is written, so two managers do not overwrite each other's change.
 */
export function useMedicalManage() {
  const { can } = useAuth();
  const mayUpdate = can('settings.update') && can('settings.read');
  const [rows, setRows] = useState<Record<string, Row>>({});
  const load = useCallback(async () => {
    const r = await api<{ data: Row[] }>('/admin/settings', { params: { category: 'medical', limit: 'all' }, cache: 'no-store' });
    const map: Record<string, Row> = {};
    for (const x of r.data) if (x.category === 'medical') map[x.key] = x;
    setRows(map);
    return map;
  }, []);
  useEffect(() => { if (mayUpdate) load().catch(() => {}); }, [mayUpdate, load]);

  const patch = async (key: string, value: unknown) => {
    const row = rows[key] ?? (await load())[key];
    if (!row) throw new Error(tr(`إعداد المركز الطبي (${key}) غير موجود، شغّل ترحيل قاعدة البيانات أولاً`, `The medical center setting (${key}) is missing, run the database migration first`));
    await api(`/admin/settings/${row.id}`, { method: 'PATCH', body: { value } });
  };
  /** read the doctors fresh, let `change` return the new list, write it */
  const changeDoctors = async (change: (list: Doctor[]) => Doctor[]) => {
    const map = await load();
    if (!map.doctors) throw new Error(tr('إعداد الأطباء غير موجود، شغّل ترحيل قاعدة البيانات أولاً', 'The doctors setting is missing, run the database migration first'));
    await api(`/admin/settings/${map.doctors.id}`, { method: 'PATCH', body: { value: change(normDoctors(map.doctors.value)) } });
  };
  return { mayUpdate, patch, changeDoctors };
}

/** Add / edit window of one doctor or department. */
export function DoctorDialog({ doctor, onClose, onSave }: { doctor: Doctor | null; onClose: () => void; onSave: (d: Doctor) => Promise<void> }) {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const toast = useToast();
  const [d, setD] = useState<Doctor>(() => doctor ?? blankDoctor());
  const [err, setErr] = useState<Record<string, string>>({});
  const set = (p: Partial<Doctor>) => { setD((x) => ({ ...x, ...p })); setErr({}); };
  const submit = async () => {
    const e: Record<string, string> = {};
    if (![d.nameAr, d.nameEn, d.specialtyAr, d.specialtyEn].some((x) => x.trim())) e.nameAr = ar ? 'أدخل الاسم أو الاختصاص على الأقل' : 'Enter a name or a specialty';
    if (![d.scheduleAr, d.scheduleEn].some((x) => x.trim())) e.scheduleAr = ar ? 'أدخل وقت دوام واحداً على الأقل' : 'Enter at least one time slot';
    setErr(e);
    if (Object.keys(e).length) return;
    try { await onSave({ ...d, nameAr: d.nameAr.trim(), nameEn: d.nameEn.trim(), specialtyAr: d.specialtyAr.trim(), specialtyEn: d.specialtyEn.trim() }); onClose(); }
    catch (x: any) { toast(x.message, 'err'); }
  };
  const inp = (k: keyof Doctor, label: string, dir?: 'ltr', error?: string) => (
    <Field label={label} error={error}><input dir={dir} className={inputCls} value={String(d[k] ?? '')} onChange={(e) => set({ [k]: e.target.value })} /></Field>
  );
  const area = (k: keyof Doctor, label: string, rows: number, hint?: string, dir?: 'ltr', error?: string) => (
    <Field label={label} hint={hint} error={error}><textarea rows={rows} dir={dir} className={inputCls} value={String(d[k] ?? '')} onChange={(e) => set({ [k]: e.target.value })} /></Field>
  );
  const times = (k: 'scheduleAr' | 'scheduleEn', label: string, hint?: string, dir?: 'ltr', error?: string) => (
    <Field plain label={label} hint={hint} error={error}><ListField label={label} dir={dir} parts={DAY_TIME} value={d[k]} onChange={(v) => set({ [k]: v })} /></Field>
  );
  return (
    <Modal open onClose={onClose} wide closeOnBackdrop={false} title={doctor ? (ar ? 'تعديل طبيب / قسم' : 'Edit doctor / department') : (ar ? 'إضافة طبيب / قسم' : 'Add doctor / department')}>
      <WindowRules form="doctor"><div className="grid gap-4 md:grid-cols-2">
        {inp('nameAr', ar ? 'الاسم (عربي)' : 'Name (Arabic)', undefined, err.nameAr)}
        {inp('nameEn', ar ? 'الاسم (إنجليزي) — اتركه فارغاً لاستعمال العربي' : 'Name (English) — empty uses Arabic', 'ltr')}
        {inp('specialtyAr', ar ? 'الاختصاص (عربي)' : 'Specialty (Arabic)')}
        {inp('specialtyEn', ar ? 'الاختصاص (إنجليزي)' : 'Specialty (English)', 'ltr')}
        {times('scheduleAr', ar ? 'الأيام والأوقات (عربي)' : 'Days & times (Arabic)', undefined, undefined, err.scheduleAr)}
        {times('scheduleEn', ar ? 'الأيام والأوقات (إنجليزي)' : 'Days & times (English)', ar ? 'اتركه فارغاً لاستعمال العربي' : 'Empty uses Arabic', 'ltr')}
        {area('notesAr', ar ? 'ملاحظات (عربي)' : 'Notes (Arabic)', 2)}
        {area('notesEn', ar ? 'ملاحظات (إنجليزي)' : 'Notes (English)', 2, undefined, 'ltr')}
      </div>
      <label className="mt-4 flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-4 w-4" checked={d.active} onChange={(e) => set({ active: e.target.checked })} />{ar ? 'ظاهر للزوار' : 'Visible to visitors'}</label>
      <div className="mt-4"><ExtraFields form="doctor" id={d.id} /></div>
      </WindowRules>
      <div className="mt-5 flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>{ar ? 'إلغاء' : 'Cancel'}</Button>
        <Button type="button" onClick={submit}>{ar ? 'حفظ' : 'Save'}</Button>
      </div>
    </Modal>
  );
}

const INFO_KEYS = ['name_ar', 'name_en', 'about_ar', 'about_en', 'services_ar', 'services_en', 'hours_winter_ar', 'hours_winter_en', 'hours_summer_ar', 'hours_summer_en', 'phones', 'facebook_url'] as const;
type InfoKey = (typeof INFO_KEYS)[number];

/** Window that edits the text of the center: name, description, services, hours, phones and the Facebook page (the logo stays in Settings). */
export function InfoDialog({ values, onClose, onSave }: { values: Record<InfoKey, string>; onClose: () => void; onSave: (v: Record<InfoKey, string>) => Promise<void> }) {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const toast = useToast();
  const [v, setV] = useState(values);
  const [err, setErr] = useState<Record<string, string>>({});
  const set = (k: InfoKey, x: string) => { setV((o) => ({ ...o, [k]: x })); setErr((o) => ({ ...o, [k]: '' })); };
  const submit = async () => {
    const e: Record<string, string> = {};
    if (!v.name_ar.trim() && !v.name_en.trim()) e.name_ar = ar ? 'اسم المركز مطلوب' : 'The center name is required';
    if (v.facebook_url.trim() && !/^https?:\/\/\S+$/i.test(v.facebook_url.trim())) e.facebook_url = ar ? 'أدخل رابطاً صحيحاً يبدأ بـ https://' : 'Enter a valid link starting with https://';
    const badPhone = v.phones.split('\n').map((x) => x.trim()).filter(Boolean).find((p) => !/^[+\d][\d\s\-().]{5,}$/.test(p));
    if (badPhone) e.phones = ar ? `رقم غير صالح: ${badPhone}` : `Invalid number: ${badPhone}`;
    setErr(e);
    if (Object.values(e).some(Boolean)) return;
    try { await onSave(v); onClose(); } catch (x: any) { toast(x.message, 'err'); }
  };
  const txt = (k: InfoKey, label: string, rows = 0, hint?: string, dir?: 'ltr') => (
    <Field label={label} hint={hint} error={err[k]}>
      {rows ? <textarea rows={rows} dir={dir} className={inputCls} value={v[k]} onChange={(e) => set(k, e.target.value)} /> : <input dir={dir} className={inputCls} value={v[k]} onChange={(e) => set(k, e.target.value)} />}
    </Field>
  );
  const items = (k: InfoKey, label: string, hint?: string, dir?: 'ltr') => (
    <Field plain label={label} hint={hint} error={err[k]}><ListField label={label} dir={dir} value={v[k]} onChange={(x) => set(k, x)} /></Field>
  );
  return (
    <Modal open onClose={onClose} wide closeOnBackdrop={false} title={ar ? 'تعديل معلومات المركز' : 'Edit center information'}>
      <div className="grid gap-4 md:grid-cols-2">
        {txt('name_ar', ar ? 'اسم المركز (عربي)' : 'Name (Arabic)')}
        {txt('name_en', ar ? 'اسم المركز (إنجليزي)' : 'Name (English)', 0, undefined, 'ltr')}
        {txt('about_ar', ar ? 'نبذة (عربي)' : 'About (Arabic)', 3)}
        {txt('about_en', ar ? 'نبذة (إنجليزي)' : 'About (English)', 3, undefined, 'ltr')}
        {items('services_ar', ar ? 'الخدمات (عربي)' : 'Services (Arabic)', ar ? 'إن تُركت فارغة تُعرض اختصاصات الأطباء' : 'When empty the doctors’ specialties are shown')}
        {items('services_en', ar ? 'الخدمات (إنجليزي)' : 'Services (English)', undefined, 'ltr')}
        {txt('hours_winter_ar', ar ? 'الدوام الشتوي (عربي)' : 'Winter hours (Arabic)')}
        {txt('hours_winter_en', ar ? 'الدوام الشتوي (إنجليزي)' : 'Winter hours (English)', 0, undefined, 'ltr')}
        {txt('hours_summer_ar', ar ? 'الدوام الصيفي (عربي)' : 'Summer hours (Arabic)')}
        {txt('hours_summer_en', ar ? 'الدوام الصيفي (إنجليزي)' : 'Summer hours (English)', 0, undefined, 'ltr')}
        {items('phones', ar ? 'أرقام التواصل' : 'Phone numbers', undefined, 'ltr')}
        {txt('facebook_url', ar ? 'رابط صفحة فيسبوك' : 'Facebook page link', 0, undefined, 'ltr')}
      </div>
      <p className="mt-3 text-xs text-gray-500">{ar ? 'شعار المركز والخيارات الأخرى من: الإعدادات ← المركز الطبي.' : 'The logo and the other options are in Settings → Medical center.'}</p>
      <div className="mt-5 flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>{ar ? 'إلغاء' : 'Cancel'}</Button>
        <Button type="button" onClick={submit}>{ar ? 'حفظ' : 'Save'}</Button>
      </div>
    </Modal>
  );
}
export { INFO_KEYS };
export type { InfoKey };
