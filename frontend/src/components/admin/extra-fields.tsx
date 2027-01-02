'use client';
import { useContext, useEffect, useRef, useState } from 'react';
import { api, fileUrl, saveHooks, type SaveHook } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { Field, FieldRules, inputCls } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';
import { ROUTES } from '@/components/admin/extra-routes';
import { WindowRulesContext } from '@/components/admin/window-rules';

interface Def { key: string; type: string; labelAr: string; labelEn?: string; helpAr?: string; helpEn?: string; required?: boolean; options?: { value: string; ar: string; en?: string }[]; showIf?: { key: string; equals: string } }

/** The inputs added to this window in Settings -> Forms. They are saved together with the record. */
export function ExtraFields({ form, id }: { form: keyof typeof ROUTES; id?: number | string | null }) {
  const ar = useI18n().lang === 'ar';
  const toast = useToast();
  const rules = useContext(WindowRulesContext);
  const [fields, setFields] = useState<Def[]>([]);
  const [values, setValues] = useState<Record<string, any>>({});
  const now = useRef({ fields, values });
  now.current = { fields, values };

  // another record (or a new one) starts empty
  useEffect(() => { setValues({}); }, [form, id]);

  useEffect(() => {
    let live = true;
    api<{ fields: Def[]; values: Record<string, any> }>(`/admin/form-extras/${form}`, { params: id ? { record: String(id) } : {}, cache: 'no-store' })
      .then((r) => { if (live) { setFields(r.fields); if (id) setValues(r.values); } })
      .catch(() => {}); // the window still works without the added inputs
    return () => { live = false; };
  }, [form, id]);

  useEffect(() => {
    const put = (recordId?: string) => api(`/admin/form-extras/${form}`, { method: 'PUT', body: { values: now.current.values, recordId } });
    const hook: SaveHook = {
      matches: (method, path) => (method === 'POST' || method === 'PATCH') && now.current.fields.length > 0 && ROUTES[form].test(path),
      check: async () => { await put(); },
      done: async (result) => {
        // the doctors live inside one setting, so their own id is used; everything else uses the saved record's id
        const record = form === 'doctor' ? id : (result?.id ?? id);
        if (record) await put(String(record)).catch((e) => toast(e.message, 'err'));
      },
    };
    saveHooks.add(hook);
    return () => { saveHooks.delete(hook); };
  }, [form, id, toast]);

  const set = (k: string, v: unknown) => setValues((o) => ({ ...o, [k]: v }));
  const input = (f: Def) => {
    const v = values[f.key];
    const text = String(v ?? '');
    const label = (o: { ar: string; en?: string }) => (ar ? o.ar : o.en || o.ar);
    if (f.type === 'file') {
      return (
        <div className="space-y-1.5">
          <input type="file" className={inputCls} onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const body = new FormData();
            body.set('file', file);
            try { set(f.key, (await api<{ url: string }>(`/admin/form-extras/${form}/file`, { method: 'POST', form: body })).url); } catch (err: any) { toast(err.message, 'err'); e.target.value = ''; }
          }} />
          {text && <div className="flex gap-3 text-xs"><a href={fileUrl(text)} target="_blank" rel="noreferrer" className="font-bold text-primary underline">{ar ? 'عرض الملف' : 'View file'}</a><button type="button" className="text-red-600" onClick={() => set(f.key, '')}>{ar ? 'حذف' : 'Remove'}</button></div>}
        </div>
      );
    }
    if (f.type === 'textarea') return <textarea rows={3} className={inputCls} value={text} onChange={(e) => set(f.key, e.target.value)} />;
    if (f.type === 'select' || f.type === 'radio') return <select className={inputCls} value={text} onChange={(e) => set(f.key, e.target.value)}><option value="">—</option>{f.options?.map((o) => <option key={o.value} value={o.value}>{label(o)}</option>)}</select>;
    if (f.type === 'checkbox') return <input type="checkbox" className="h-4 w-4" checked={v === true || v === 'true'} onChange={(e) => set(f.key, e.target.checked)} />;
    if (f.type === 'multiselect') {
      const list: string[] = Array.isArray(v) ? v : [];
      return <div className="flex flex-wrap gap-3">{f.options?.map((o) => <label key={o.value} className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={list.includes(o.value)} onChange={(e) => set(f.key, e.target.checked ? [...list, o.value] : list.filter((x) => x !== o.value))} />{label(o)}</label>)}</div>;
    }
    const type = ({ number: 'number', email: 'email', phone: 'tel', url: 'url', date: 'date' } as Record<string, string>)[f.type] ?? 'text';
    return <input type={type} dir={type === 'text' ? undefined : 'ltr'} className={inputCls} value={text} onChange={(e) => set(f.key, e.target.value)} />;
  };
  const shown = fields.filter((f) => !f.showIf || String(values[f.showIf.key] ?? '') === f.showIf.equals);
  if (!shown.length) return null;
  return (
    <div className="space-y-3">
      {shown.map((f) => {
        const label = `${ar ? f.labelAr : f.labelEn || f.labelAr}${f.required ? ' *' : ''}`;
        const order = rules[f.key]?.order;
        if (f.type === 'heading' || f.type === 'note') return <p key={f.key} data-order={order} style={{ order }} className={f.type === 'heading' ? 'text-sm font-extrabold text-secondary' : 'text-xs text-gray-500'}>{label}</p>;
        return (
          <FieldRules.Provider key={f.key} value={{ [label]: { order } }}>
            <Field plain={f.type === 'multiselect' || f.type === 'file'} label={label} hint={ar ? f.helpAr : f.helpEn || f.helpAr}>{input(f)}</Field>
          </FieldRules.Provider>
        );
      })}
    </div>
  );
}
