'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Button, Center, Spinner, inputCls } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';
import { readWomenStats, type WomenStat } from '@/lib/women-stats';

/** Settings -> Women Business Committee -> Statistics: the one number of the fourth card on the women home page. */
export function WomenStatisticsAdmin() {
  const ar = useI18n().lang === 'ar';
  const { can } = useAuth();
  const toast = useToast();
  const [row, setRow] = useState<number | null>(null);
  const [item, setItem] = useState<WomenStat | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ data: { id: number; key: string; value: unknown }[] }>('/admin/settings', { params: { category: 'women', limit: 'all' }, cache: 'no-store' })
      .then((r) => {
        const found = r.data.find((x) => x.key === 'statistics');
        if (!found) return setErr(ar ? 'إعداد الإحصائيات غير موجود. نفّذ ملف SQL أولاً.' : 'The statistics setting is missing. Run the SQL file first.');
        setRow(found.id);
        setItem(readWomenStats(found.value)[0] ?? { id: 'stat', labelAr: '', labelEn: '', value: '' });
      })
      .catch((e) => setErr(e.message));
  }, [ar]);

  if (err) return <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>;
  if (!item) return <Center><Spinner /></Center>;

  const save = async () => {
    const empty = !item.labelAr.trim() && !item.labelEn.trim() && !item.value.trim(); // all cleared = no statistic
    if (!empty && (!item.labelAr.trim() || !item.value.trim())) return toast(ar ? 'أكمل العنوان بالعربية والقيمة' : 'Fill in the Arabic title and the value', 'err');
    setBusy(true);
    try {
      await api(`/admin/settings/${row}`, { method: 'PATCH', body: { value: empty ? [] : [item] } });
      toast(ar ? 'تم الحفظ' : 'Saved');
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  const field = (key: 'labelAr' | 'labelEn' | 'value', label: string, dir: 'rtl' | 'ltr') => (
    <label className="block text-xs font-semibold text-gray-600">{label}
      <input dir={dir} maxLength={key === 'value' ? 20 : 80} className={`${inputCls} mt-1 w-full`} value={item[key]} onChange={(e) => setItem({ ...item, [key]: e.target.value })} />
    </label>
  );

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-600">{ar ? 'تظهر هذه الإحصائية في البطاقة الرابعة على الصفحة الرئيسية للجنة. لإخفائها أفرغ الحقول واحفظ.' : 'This statistic shows in the fourth card of the committee home page. To hide it, clear the fields and save.'}</p>
      <div className="grid gap-3 rounded-xl p-3 ring-1 ring-line md:grid-cols-3">
        {field('labelAr', ar ? 'العنوان (عربي)' : 'Title (Arabic)', 'rtl')}
        {field('labelEn', ar ? 'العنوان (إنجليزي)' : 'Title (English)', 'ltr')}
        {field('value', ar ? 'القيمة' : 'Value', 'ltr')}
      </div>
      {can('settings.update') && <Button type="button" disabled={busy} onClick={save}>{ar ? 'حفظ التغييرات' : 'Save changes'}</Button>}
    </div>
  );
}
