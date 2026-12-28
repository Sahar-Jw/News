'use client';
import { useEffect, useState } from 'react';
import { api, fileUrl } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import type { Col } from './data-table';

interface Def { key: string; type: string; labelAr: string; labelEn?: string; options?: { value: string; ar: string; en?: string }[] }
type Set_ = { form: string; fields: Def[]; records: Record<string, Record<string, any>> };

/** one table column for every input added (Settings -> Forms) to the windows of this table */
export function useExtraColumns<T extends { id: number }>(forms: string[] | undefined, rows: T[]): Col<T>[] {
  const ar = useI18n().lang === 'ar';
  const [sets, setSets] = useState<Set_[]>([]);
  const names = forms?.join(',') ?? '';
  const ids = rows.map((r) => r.id).join(',');
  useEffect(() => {
    if (!names) return;
    let live = true;
    Promise.all(names.split(',').map((form) => api<Omit<Set_, 'form'>>(`/admin/form-extras/${form}/records`, { params: { ids }, cache: 'no-store' }).then((r) => ({ form, ...r }))))
      .then((r) => { if (live) setSets(r); })
      .catch(() => { if (live) setSets([]); });
    return () => { live = false; };
  }, [names, ids, rows]);

  return sets.flatMap((s) => s.fields.filter((f) => f.type !== 'heading' && f.type !== 'note').map((f) => {
    const show = (v: unknown): string => {
      if (v === undefined || v === null || v === '') return '';
      if (v === true) return ar ? 'نعم' : 'Yes';
      if (Array.isArray(v)) return v.map(show).join('، ');
      const o = f.options?.find((x) => x.value === v);
      return o ? (ar ? o.ar : o.en || o.ar) : String(v);
    };
    const value = (r: T) => s.records[String(r.id)]?.[f.key];
    return {
      key: `x_${s.form}_${f.key}`,
      label: (ar ? f.labelAr : f.labelEn || f.labelAr),
      exportable: false,
      text: (r: T) => show(value(r)),
      render: (r: T) => (f.type === 'file' && value(r) ? <a href={fileUrl(String(value(r)))} target="_blank" rel="noreferrer" className="font-bold text-primary underline">{ar ? 'عرض الملف' : 'View file'}</a> : show(value(r)) || '—'),
    };
  }));
}
