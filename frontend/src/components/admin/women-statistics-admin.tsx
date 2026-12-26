'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Button, Center, Spinner, inputCls } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';
import { readWomenStats, type WomenStat } from '@/lib/women-stats';

/** Settings -> Women Business Committee -> Statistics: the numbers of the fourth card on the women home page. */
export function WomenStatisticsAdmin() {
  const ar = useI18n().lang === 'ar';
  const { can } = useAuth();
  const toast = useToast();
  const [row, setRow] = useState<number | null>(null);
  const [items, setItems] = useState<WomenStat[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ data: { id: number; key: string; value: unknown }[] }>('/admin/settings', { params: { category: 'women', limit: 'all' }, cache: 'no-store' })
      .then((r) => {
        const found = r.data.find((x) => x.key === 'statistics');
        if (!found) return setErr(ar ? 'إعداد الإحصائيات غير موجود. نفّذ ملف SQL أولاً.' : 'The statistics setting is missing. Run the SQL file first.');
        setRow(found.id);
        setItems(readWomenStats(found.value));
      })
      .catch((e) => setErr(e.message));
  }, [ar]);

  if (err) return <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>;
  if (!items) return <Center><Spinner /></Center>;

  const change = (i: number, p: Partial<WomenStat>) => setItems(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const move = (i: number, to: number) => { const c = [...items]; [c[i], c[to]] = [c[to], c[i]]; setItems(c); };
  const save = async () => {
    if (items.some((x) => !x.labelAr.trim() || !x.value.trim())) return toast(ar ? 'أكمل العنوان بالعربية والقيمة لكل إحصائية' : 'Fill in the Arabic title and the value of every statistic', 'err');
    setBusy(true);
    try {
      await api(`/admin/settings/${row}`, { method: 'PATCH', body: { value: items } });
      toast(ar ? 'تم الحفظ' : 'Saved');
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  const field = (i: number, key: 'labelAr' | 'labelEn' | 'value', label: string, dir: 'rtl' | 'ltr') => (
    <label className="block text-xs font-semibold text-gray-600">{label}
      <input dir={dir} maxLength={key === 'value' ? 20 : 80} className={`${inputCls} mt-1 w-full`} value={items[i][key]} onChange={(e) => change(i, { [key]: e.target.value })} />
    </label>
  );

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-600">{ar ? 'تظهر هذه الأرقام في البطاقة الرابعة على الصفحة الرئيسية للجنة.' : 'These numbers show in the fourth card of the committee home page.'}</p>
      {items.map((x, i) => (
        <div key={x.id} className="space-y-3 rounded-xl p-3 ring-1 ring-line">
          <div className="grid gap-3 md:grid-cols-3">
            {field(i, 'labelAr', ar ? 'العنوان (عربي)' : 'Title (Arabic)', 'rtl')}
            {field(i, 'labelEn', ar ? 'العنوان (إنجليزي)' : 'Title (English)', 'ltr')}
            {field(i, 'value', ar ? 'القيمة' : 'Value', 'ltr')}
          </div>
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" disabled={i === 0} onClick={() => move(i, i - 1)}>↑</Button>
            <Button type="button" size="sm" variant="outline" disabled={i === items.length - 1} onClick={() => move(i, i + 1)}>↓</Button>
            <Button type="button" size="sm" variant="danger" onClick={() => setItems(items.filter((_, j) => j !== i))}>{ar ? 'حذف' : 'Delete'}</Button>
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={items.length >= 6} onClick={() => setItems([...items, { id: Date.now().toString(36), labelAr: '', labelEn: '', value: '' }])}>＋ {ar ? 'إضافة إحصائية' : 'Add a statistic'}</Button>
        {can('settings.update') && <Button type="button" disabled={busy} onClick={save}>{ar ? 'حفظ التغييرات' : 'Save changes'}</Button>}
      </div>
    </div>
  );
}
