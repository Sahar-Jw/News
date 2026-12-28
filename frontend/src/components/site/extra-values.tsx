'use client';
import { useEffect, useState } from 'react';
import { api, fileUrl } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

interface Def { key: string; type: string; labelAr: string; labelEn?: string; options?: { value: string; ar: string; en?: string }[] }
type Result = { fields: Def[]; values: Record<string, any> };
type Waiting = { id: string; done: (r: Result) => void };
const queue = new Map<string, Waiting[]>();

/** all cards of one kind that appear together are asked for in one request */
function load(form: string, id: string, done: (r: Result) => void) {
  const waiting = queue.get(form);
  if (waiting) { waiting.push({ id, done }); return; }
  queue.set(form, [{ id, done }]);
  setTimeout(() => {
    const list = queue.get(form)!;
    queue.delete(form);
    api<{ fields: Def[]; records: Record<string, Record<string, any>> }>(`/public/form-extras/${form}`, { params: { ids: [...new Set(list.map((w) => w.id))].join(',') } })
      .then((r) => list.forEach((w) => w.done({ fields: r.fields, values: r.records[w.id] ?? {} })))
      .catch(() => {});
  }, 20);
}

/** the values of the inputs added in Settings -> Forms, shown with their record */
export function ExtraValues({ form, id }: { form: string; id: number | string }) {
  const ar = useI18n().lang === 'ar';
  const [data, setData] = useState<Result | null>(null);
  useEffect(() => {
    let live = true;
    setData(null);
    load(form, String(id), (r) => { if (live) setData(r); });
    return () => { live = false; };
  }, [form, id]);
  const rows = (data?.fields ?? []).filter((f) => { const v = data!.values[f.key]; return v !== undefined && v !== null && v !== '' && v !== false && !(Array.isArray(v) && !v.length); });
  if (!rows.length) return null;
  return (
    <dl className="mt-3 space-y-1.5 text-start text-sm leading-7">
      {rows.map((f) => {
        const v = data!.values[f.key];
        const one = (x: unknown) => { const o = f.options?.find((p) => p.value === x); return o ? (ar ? o.ar : o.en || o.ar) : x === true ? (ar ? 'نعم' : 'Yes') : String(x); };
        const url = f.type === 'file' ? fileUrl(String(v)) : f.type === 'url' && /^https?:/i.test(String(v)) ? String(v) : null;
        return (
          <div key={f.key} className="flex flex-wrap gap-x-2">
            <dt className="font-bold text-secondary">{(ar ? f.labelAr : f.labelEn || f.labelAr)}:</dt>
            <dd className="whitespace-pre-line text-gray-700">{url ? <a href={url} target="_blank" rel="noopener noreferrer" className="font-bold text-primary underline">{f.type === 'file' ? (ar ? 'عرض الملف' : 'View file') : String(v)}</a> : Array.isArray(v) ? v.map(one).join('، ') : one(v)}</dd>
          </div>
        );
      })}
    </dl>
  );
}
