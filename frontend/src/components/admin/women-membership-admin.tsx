'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Button, Center, Modal, Spinner, inputCls } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';
import { useConfirm } from '@/components/ui/confirm';
import { Item, WomenMembershipData, bySortOrder, isShown, newId, readMembership } from '@/lib/women-membership';
import { WomenServiceDialog } from '@/components/admin/women-service-dialog';

type ListKey = 'services' | 'faqs';
export { WomenServiceDialog };
type Row = { id: number; key: string; value: unknown };

/** Reads the saved page again, applies one change and saves it, so a button on the page never overwrites newer edits with what the page loaded earlier. */
export async function changeMembership(change: (d: WomenMembershipData) => WomenMembershipData, missing: string) {
  const r = await api<{ data: Row[] }>('/admin/settings', { params: { category: 'women', limit: 'all' }, cache: 'no-store' });
  const found = r.data.find((x) => x.key === 'membership');
  if (!found) throw new Error(missing);
  const next = change(readMembership(found.value));
  await api(`/admin/settings/${found.id}`, { method: 'PATCH', body: { value: next } });
  return next;
}

/** Add (no `item`) or edit one question, in a window over the page (services have their own form). */
export function WomenItemDialog({ item, onClose, onSaved }: { item?: Item; onClose: () => void; onSaved: (d: WomenMembershipData) => void }) {
  const ar = useI18n().lang === 'ar';
  const toast = useToast();
  const [v, setV] = useState<Item>(() => item ?? { id: newId() });
  const [busy, setBusy] = useState(false);
  const fields = [['q', 'السؤال', 'Question', 0], ['a', 'الجواب', 'Answer', 4]] as const;
  const save = async () => {
    if (!v.qAr?.trim() || !v.aAr?.trim()) return toast(ar ? 'أكمل السؤال وجوابه بالعربية' : 'Fill in the question and its answer in Arabic', 'err');
    setBusy(true);
    try {
      const next = await changeMembership((d) => ({ ...d, faqs: d.faqs.some((x) => x.id === v.id) ? d.faqs.map((x) => (x.id === v.id ? v : x)) : [...d.faqs, v] }), ar ? 'نفّذ ملف SQL أولاً' : 'Run the SQL file first');
      toast(ar ? 'تم الحفظ' : 'Saved');
      onSaved(next);
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  const title = item ? (ar ? 'تعديل السؤال' : 'Edit question') : ar ? 'إضافة سؤال' : 'Add question';
  return (
    <Modal open onClose={onClose} title={title} wide brand>
      <div className="space-y-3">
        {fields.map(([key, arLabel, enLabel, rows]) => (
          <div key={key} className="grid gap-3 md:grid-cols-2">
            {(['Ar', 'En'] as const).map((l) => {
              const k = `${key}${l}`;
              const props = { dir: l === 'Ar' ? 'rtl' : 'ltr', className: `${inputCls} mt-1 w-full`, value: v[k] ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value }) };
              return (
                <label key={k} className="block text-xs font-semibold text-gray-600">{ar ? arLabel : enLabel} ({l === 'Ar' ? (ar ? 'عربي' : 'Arabic') : ar ? 'إنجليزي' : 'English'})
                  {rows ? <textarea rows={rows} {...props} /> : <input {...props} />}
                </label>
              );
            })}
          </div>
        ))}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>{ar ? 'إلغاء' : 'Cancel'}</Button>
          <Button type="button" disabled={busy} onClick={save}>{ar ? 'حفظ' : 'Save'}</Button>
        </div>
      </div>
    </Modal>
  );
}

/** Edit the women's membership page: texts, open / closed, services and questions (add, edit, reorder, delete). Saving needs settings.update. */
export function WomenMembershipAdmin({ onSaved }: { onSaved?: (d: WomenMembershipData) => void }) {
  const ar = useI18n().lang === 'ar';
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [row, setRow] = useState<number | null>(null);
  const [d, setD] = useState<WomenMembershipData | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [service, setService] = useState<{ item?: Item } | null>(null);
  useEffect(() => {
    api<{ data: { id: number; key: string; value: unknown }[] }>('/admin/settings', { params: { category: 'women', limit: 'all' }, cache: 'no-store' })
      .then((r) => {
        const found = r.data.find((x) => x.key === 'membership');
        if (!found) return setErr(ar ? 'إعداد صفحة الانتساب غير موجود. نفّذ ملف SQL أولاً.' : 'The membership setting is missing. Run the SQL file first.');
        setRow(found.id); setD(readMembership(found.value));
      })
      .catch((e) => setErr(e.message));
  }, [ar]);
  if (err) return <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>;
  if (!d) return <Center><Spinner /></Center>;

  const save = async () => {
    if (d.faqs.some((f) => !f.qAr?.trim() || !f.aAr?.trim())) return toast(ar ? 'أكمل السؤال والجواب لكل سؤال بالعربية' : 'Fill in every question and answer in Arabic', 'err');
    setBusy(true);
    try {
      // services are saved by their own form, so keep what is stored now
      const next = await changeMembership((now) => ({ ...d, services: now.services }), ar ? 'نفّذ ملف SQL أولاً' : 'Run the SQL file first');
      setD(next); toast(ar ? 'تم الحفظ' : 'Saved'); onSaved?.(next);
    }
    catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  const field = (label: string, value: string, set: (v: string) => void, rows = 0, dir: 'rtl' | 'ltr' = 'rtl') => (
    <label key={label} className="block text-xs font-semibold text-gray-600">{label}
      {rows ? <textarea rows={rows} dir={dir} className={`${inputCls} mt-1 w-full`} value={value} onChange={(e) => set(e.target.value)} />
        : <input dir={dir} className={`${inputCls} mt-1 w-full`} value={value} onChange={(e) => set(e.target.value)} />}
    </label>
  );
  const both = (key: string, arLabel: string, enLabel: string, rows: number, get: Record<string, any>, set: (p: Record<string, string>) => void) => (
    <div key={key} className="grid gap-3 md:grid-cols-2">
      {field(`${ar ? arLabel : enLabel} (${ar ? 'عربي' : 'Arabic'})`, get[`${key}Ar`] ?? '', (v) => set({ [`${key}Ar`]: v }), rows)}
      {field(`${ar ? arLabel : enLabel} (${ar ? 'إنجليزي' : 'English'})`, get[`${key}En`] ?? '', (v) => set({ [`${key}En`]: v }), rows, 'ltr')}
    </div>
  );
  const removeService = async (id: string) => {
    if (!(await confirm({ danger: true, message: ar ? 'حذف هذه الخدمة؟' : 'Delete this service?' }))) return;
    try {
      const next = await changeMembership((now) => ({ ...now, services: now.services.filter((x) => x.id !== id) }), ar ? 'نفّذ ملف SQL أولاً' : 'Run the SQL file first');
      setD({ ...d, services: next.services }); toast(ar ? 'تم الحذف' : 'Deleted');
    } catch (e: any) { toast(e.message, 'err'); }
  };
  const list = (key: 'faqs', title: string, add: string, name: (i: Item) => string, body: (i: Item, set: (p: Record<string, string>) => void) => React.ReactNode) => {
    const items = d[key];
    const put = (next: Item[]) => setD({ ...d, [key]: next });
    const move = (n: number, to: number) => { const c = [...items]; [c[n], c[to]] = [c[to], c[n]]; put(c); };
    return (
      <section className="space-y-2">
        <h3 className="font-bold text-secondary">{title}</h3>
        {items.map((i, n) => (
          <details key={i.id} open={!name(i)} className="rounded-xl ring-1 ring-line">
            <summary className="cursor-pointer p-3 text-sm font-semibold">{name(i) || (ar ? 'جديد' : 'New')}</summary>
            <div className="space-y-3 border-t border-line p-3">
              {body(i, (p) => put(items.map((x) => (x.id === i.id ? { ...x, ...p } : x))))}
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" disabled={n === 0} onClick={() => move(n, n - 1)}>↑</Button>
                <Button type="button" size="sm" variant="outline" disabled={n === items.length - 1} onClick={() => move(n, n + 1)}>↓</Button>
                <Button type="button" size="sm" variant="danger" onClick={async () => { if (await confirm({ danger: true, message: ar ? 'حذف هذا العنصر؟' : 'Delete this item?' })) put(items.filter((x) => x.id !== i.id)); }}>{ar ? 'حذف' : 'Delete'}</Button>
              </div>
            </div>
          </details>
        ))}
        <Button type="button" size="sm" variant="outline" onClick={() => put([...items, { id: newId() }])}>＋ {add}</Button>
      </section>
    );
  };
  const top = (p: Record<string, string>) => setD({ ...d, ...p });
  return (
    <div className="space-y-5">
      <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-4 w-4" checked={d.isOpen} onChange={(e) => setD({ ...d, isOpen: e.target.checked })} />{ar ? 'استقبال طلبات الانتساب مفتوح' : 'Applications are open'}</label>
      {both('title', 'عنوان الصفحة', 'Page title', 0, d, top)}
      {both('intro', 'نص التعريف', 'Introduction', 3, d, top)}
      {field(ar ? 'رابط نموذج للتنزيل (اختياري)' : 'Downloadable form link (optional)', d.formLink, (v) => top({ formLink: v }), 0, 'ltr')}
      <section className="space-y-2">
        <h3 className="font-bold text-secondary">{ar ? 'الخدمات' : 'Services'}</h3>
        {[...d.services].sort(bySortOrder).map((x) => (
          <div key={x.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl p-3 ring-1 ring-line">
            <span className="text-sm font-semibold">{(ar ? x.nameAr : x.nameEn) || x.nameAr}{!isShown(x) && <span className="ms-2 rounded bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-600">{ar ? 'مخفية' : 'Hidden'}</span>}</span>
            {can('settings.update') && <span className="flex gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setService({ item: x })}>{ar ? 'تعديل' : 'Edit'}</Button>
              <Button type="button" size="sm" variant="danger" onClick={() => removeService(x.id)}>{ar ? 'حذف' : 'Delete'}</Button>
            </span>}
          </div>
        ))}
        {can('settings.update') && <Button type="button" size="sm" variant="outline" onClick={() => setService({})}>＋ {ar ? 'إضافة خدمة' : 'Add service'}</Button>}
      </section>
      {service && <WomenServiceDialog key={service.item?.id ?? 'new'} item={service.item} onClose={() => setService(null)} onSaved={(next) => setD({ ...d, services: next.services })} />}
      {list('faqs', ar ? 'الأسئلة الشائعة' : 'FAQ', ar ? 'إضافة سؤال' : 'Add question', (i) => i.qAr ?? '', (i, set) => <>{both('q', 'السؤال', 'Question', 0, i, set)}{both('a', 'الجواب', 'Answer', 3, i, set)}</>)}
      <div className="sticky bottom-0 bg-white py-2">{can('settings.update') && <Button type="button" disabled={busy} onClick={save}>{ar ? 'حفظ التغييرات' : 'Save changes'}</Button>}</div>
    </div>
  );
}
