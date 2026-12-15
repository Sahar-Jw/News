'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { api, ApiError } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { Button, Center, Field, FilePicker, Spinner, inputCls } from '@/components/ui/ui';

export interface FieldOption { value: string; ar: string; en?: string }
export interface FieldDef {
  key: string; type: string; labelAr: string; labelEn?: string; helpAr?: string; helpEn?: string; required?: boolean; options?: FieldOption[];
  min?: number; max?: number; integer?: boolean; minLength?: number; maxLength?: number; sensitive?: boolean; role?: string; threeParts?: boolean; notPast?: boolean; optionsSource?: string;
  fileKinds?: string[]; maxFiles?: number; maxSizeMb?: number; showIf?: { key: string; equals: string };
}
export interface PublicForm { slug: string; titleAr: string; titleEn?: string | null; descriptionAr?: string | null; descriptionEn?: string | null; isOpen: boolean; requireConsent: boolean; contextType?: string | null; fields: FieldDef[] }

const ACCEPT: Record<string, string> = { image: '.jpg,.jpeg,.png,.webp', pdf: '.pdf', doc: '.doc,.docx,.pdf' };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const isShown = (f: FieldDef, v: Record<string, any>) => {
  if (!f.showIf) return true;
  const x = v[f.showIf.key];
  return Array.isArray(x) ? x.includes(f.showIf.equals) : String(x ?? '') === f.showIf.equals;
};

const PHONE_RE = /^[+()\d][\d\s().\-+]{4,29}$/;
const EXT: Record<string, string[]> = { image: ['jpg', 'jpeg', 'png', 'webp'], pdf: ['pdf'], doc: ['doc', 'docx', 'pdf'] };

/**
 * The same checks the server makes, so a mistake is shown under its input at once instead of after a round trip.
 * Returns the message (in the visitor's language) or '' when the value is fine. The server still checks everything again.
 */
export function fieldProblem(f: FieldDef, x: any, files: File[] | undefined, L: (ar: string, en?: string | null) => string): string {
  if (f.type === 'heading' || f.type === 'note') return '';
  const req = L('هذا الحقل مطلوب', 'This field is required');
  if (f.type === 'file') {
    const list = files ?? [];
    if (f.required && !list.length) return req;
    const max = (f.maxSizeMb ?? 5) * 1024 * 1024;
    const kinds = f.fileKinds ?? ['image', 'pdf', 'doc'];
    const allowed = new Set(kinds.flatMap((k) => EXT[k] ?? []));
    if (list.length > (f.maxFiles ?? 1)) return `${L('الحد الأقصى لعدد الملفات', 'Maximum number of files')}: ${f.maxFiles ?? 1}`;
    for (const file of list) {
      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
      if (!file.size) return `${L('الملف فارغ', 'The file is empty')}: ${file.name}`;
      if (file.size > max) return `${L('الملف أكبر من المسموح', 'The file is too large')} (${f.maxSizeMb ?? 5} MB): ${file.name}`;
      if (!allowed.has(ext)) return `${L('نوع الملف غير مسموح', 'File type not allowed')}: ${file.name}`;
    }
    return '';
  }
  if (f.type === 'checkbox') return f.required && !x ? req : '';
  const text = typeof x === 'string' ? x.trim() : x;
  const empty = text === undefined || text === null || text === '' || (Array.isArray(text) && !text.length);
  if (empty) return f.required ? req : '';
  const s = String(text);
  switch (f.type) {
    case 'text':
    case 'textarea': {
      const max = f.maxLength ?? (f.type === 'text' ? 300 : 5000);
      if (s.length > max) return `${L('الحد الأعلى للأحرف', 'Maximum characters')}: ${max}`;
      if (f.minLength && s.length < f.minLength) return `${L('الحد الأدنى للأحرف', 'Minimum characters')}: ${f.minLength}`;
      if (f.threeParts && s.split(/\s+/).filter(Boolean).length < 3) return L('اكتب الاسم الثلاثي (الاسم والأب والعائلة)', 'Enter your three-part name (first, father, family)');
      return '';
    }
    case 'number': {
      const n = Number(s);
      if (!Number.isFinite(n)) return L('رقم غير صالح', 'Invalid number');
      if (f.integer && !Number.isInteger(n)) return L('أدخل رقماً صحيحاً بلا كسور', 'Enter a whole number');
      if (f.min !== undefined && n < f.min) return `${L('الحد الأدنى', 'Minimum')}: ${f.min}`;
      if (f.max !== undefined && n > f.max) return `${L('الحد الأعلى', 'Maximum')}: ${f.max}`;
      return '';
    }
    case 'email': return s.length > 190 || !EMAIL_RE.test(s) ? L('بريد إلكتروني غير صالح، مثال: name@example.com', 'Invalid e-mail, for example name@example.com') : '';
    case 'phone': return !PHONE_RE.test(s) || (s.match(/\d/g) ?? []).length < 6 ? L('رقم هاتف غير صالح، استخدم أرقاماً فقط (يمكن أن يبدأ بـ +)', 'Invalid phone number, use digits only (it may start with +)') : '';
    case 'url': {
      try { const u = new URL(s); if (!['http:', 'https:'].includes(u.protocol) || s.length > 500) throw new Error('x'); return ''; }
      catch { return L('رابط غير صالح، يجب أن يبدأ بـ https://', 'Invalid link, it must start with https://'); }
    }
    case 'date': {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(new Date(s).getTime())) return L('تاريخ غير صالح', 'Invalid date');
      if (f.notPast && s < new Date().toISOString().slice(0, 10)) return L('لا يمكن أن يكون التاريخ في الماضي', 'The date cannot be in the past');
      return '';
    }
    case 'select':
    case 'radio': return f.options?.length && !f.options.some((o) => o.value === s) ? L('اختر أحد الخيارات', 'Choose one of the options') : '';
    case 'multiselect': return Array.isArray(text) && text.some((v) => !f.options?.some((o) => o.value === v)) ? L('اختيار غير صالح', 'Invalid choice') : '';
    default: return '';
  }
}

/** moves the screen to the first input that has a message and puts the cursor in it */
const focusFirstProblem = (keys: string[]) => {
  if (typeof document === 'undefined' || !keys.length) return;
  requestAnimationFrame(() => {
    for (const k of keys) {
      const box = document.querySelector<HTMLElement>(`[data-field="${CSS.escape(k)}"]`);
      if (!box) continue;
      box.scrollIntoView({ block: 'center', behavior: 'smooth' });
      box.querySelector<HTMLElement>('input:not([type=hidden]),select,textarea,button')?.focus({ preventScroll: true });
      return;
    }
  });
};

/** Draws any form built in the dashboard. Everything it shows comes from the field list: no field is hard-coded here. */
export function DynamicForm({ form, context, initial, onDone, doneExtra, prefix, blockSend, preview = false }: { form: PublicForm; /** show the form only (the form builder): every input is disabled, empty, and nothing can be sent */ preview?: boolean; context?: Record<string, any>; initial?: Record<string, any>; onDone?: (r: { reference: string; message: string }) => void; doneExtra?: React.ReactNode; prefix?: Record<string, string>; blockSend?: string }) {
  const { lang, href } = useI18n();
  const L = (ar: string, en?: string | null) => (lang === 'en' && en ? en : ar);
  const [v, setV] = useState<Record<string, any>>(initial ?? {});
  const [files, setFiles] = useState<Record<string, File[]>>({});
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ reference: string; message: string } | null>(null);
  const set = (k: string, x: any) => { setV((o) => ({ ...o, [k]: x })); setErrs((e) => ({ ...e, [k]: '' })); };
  const req = L('هذا الحقل مطلوب', 'This field is required');

  const validate = () => {
    const e: Record<string, string> = {};
    for (const f of form.fields) {
      if (f.type === 'heading' || f.type === 'note' || !isShown(f, v)) continue;
      const m = fieldProblem(f, v[f.key], files[f.key], L);
      if (m) e[f.key] = m;
    }
    if (form.requireConsent && !consent) e._consent = L('يجب الموافقة على سياسة الخصوصية للمتابعة', 'You must agree to the privacy policy to continue');
    setErrs(e);
    if (Object.keys(e).length) {
      setError(L('راجع الحقول المحددة باللون الأحمر ثم أعد الإرسال', 'Please fix the highlighted fields and send again'));
      focusFirstProblem([...form.fields.map((f) => f.key).filter((k) => e[k]), ...(e._consent ? ['_consent'] : [])]);
    }
    return Object.keys(e).length === 0;
  };

  /** checks one input when the person leaves it, so the message appears while they are still there */
  const check = (f: FieldDef, over?: { value?: any; files?: File[] }) => {
    const m = fieldProblem(f, over && 'value' in over ? over.value : v[f.key], over?.files ?? files[f.key], L);
    setErrs((o) => (m === (o[f.key] ?? '') ? o : { ...o, [f.key]: m }));
  };

  const addFiles = (f: FieldDef, list: FileList | null) => {
    if (!list || !list.length) return;
    const next = [...(files[f.key] ?? []), ...list];
    const m = fieldProblem({ ...f, required: false }, undefined, next, L);
    if (m) { setErrs((e) => ({ ...e, [f.key]: m })); return; } // nothing is added when one of the files is not acceptable: the message says why
    setFiles((o) => ({ ...o, [f.key]: next }));
    setErrs((e) => ({ ...e, [f.key]: '' }));
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setError('');
    if (!validate()) return;
    if (blockSend) { setError(blockSend); return; }
    setBusy(true);
    try {
      const data: Record<string, any> = {};
      for (const f of form.fields) if (f.type !== 'file' && isShown(f, v) && v[f.key] !== undefined) data[f.key] = prefix?.[f.key] && typeof v[f.key] === 'string' && v[f.key] ? `${prefix[f.key]}${v[f.key]}` : v[f.key];
      const fd = new FormData();
      fd.set('data', JSON.stringify(data));
      fd.set('consent', String(consent));
      fd.set('lang', lang);
      fd.set('website', website);
      if (context) fd.set('context', JSON.stringify(context));
      for (const f of form.fields) if (f.type === 'file' && isShown(f, v)) for (const file of files[f.key] ?? []) fd.append(`f_${f.key}`, file);
      const r = await api<{ reference: string; message: string }>(`/public/forms/${encodeURIComponent(form.slug)}/submit`, { method: 'POST', form: fd });
      setDone(r);
      onDone?.(r);
    } catch (e: any) {
      const fe = e instanceof ApiError ? e.fields : undefined;
      if (fe) {
        // the server says which input each problem belongs to: show every message under its own input
        const known = Object.fromEntries(Object.entries(fe).filter(([k]) => form.fields.some((f) => f.key === k)));
        setErrs((o) => ({ ...o, ...known }));
        setError(Object.keys(known).length ? L('راجع الحقول المحددة باللون الأحمر ثم أعد الإرسال', 'Please fix the highlighted fields and send again') : e.message);
        focusFirstProblem(form.fields.map((f) => f.key).filter((k) => known[k]));
      } else setError(e.message);
    } finally { setBusy(false); }
  };

  // the preview shows every input, including the ones that only appear after another answer
  const visible = useMemo(() => (preview ? form.fields : form.fields.filter((f) => isShown(f, v))), [form.fields, v, preview]);

  if (done) {
    return (
      <div className="rounded-2xl bg-emerald-50 p-6 text-center ring-1 ring-emerald-200" role="status">
        <p className="text-lg font-bold text-emerald-800">{done.message}</p>
        {done.reference && <p className="mt-2 text-sm text-emerald-700">{L('رقم الطلب', 'Reference')}: <b dir="ltr">{done.reference}</b></p>}
        {doneExtra && <div className="mt-4">{doneExtra}</div>}
      </div>
    );
  }
  if (!form.isOpen) return <p className="rounded-2xl bg-amber-50 p-5 text-center text-sm text-amber-800 ring-1 ring-amber-200">{L('باب التقديم على هذا النموذج مغلق حالياً', 'This form is currently closed')}</p>;

  return (
    <form onSubmit={preview ? (e) => e.preventDefault() : submit} noValidate className="space-y-4 rounded-2xl bg-white p-5 shadow-card ring-1 ring-line">
      {/* in the preview a disabled fieldset turns every input, list and button off */}
      <fieldset disabled={preview} className="m-0 min-w-0 space-y-4 border-0 p-0">
      {visible.map((f) => {
        const label = L(f.labelAr, f.labelEn) + (f.required && f.type !== 'heading' && f.type !== 'note' ? ' *' : '');
        const help = L(f.helpAr ?? '', f.helpEn) || undefined;
        const err = errs[f.key];
        const optLabel = (o: FieldOption) => L(o.ar, o.en);
        if (f.type === 'heading') return <h3 key={f.key} className="border-s-4 border-accent ps-3 pt-2 text-base font-bold text-secondary">{L(f.labelAr, f.labelEn)}</h3>;
        if (f.type === 'note') return <p key={f.key} className="rounded-xl bg-canvas p-3 text-sm text-gray-700">{L(f.labelAr, f.labelEn)}</p>;
        if (f.type === 'checkbox') return (
          <div key={f.key} data-field={f.key}>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" aria-invalid={!!err} checked={!!v[f.key]} onChange={(e) => { set(f.key, e.target.checked); if (f.required) check(f, { value: e.target.checked }); }} /><span>{label}</span></label>
            {help && <p className="mt-1 text-xs text-gray-500">{help}</p>}{err && <p role="alert" className="mt-1 text-xs font-semibold text-red-600">{err}</p>}
          </div>
        );
        if (f.type === 'radio' || f.type === 'multiselect') {
          const cur: string[] = f.type === 'radio' ? [v[f.key]].filter(Boolean) : v[f.key] ?? [];
          return (
            <fieldset key={f.key} data-field={f.key} className="space-y-1.5" aria-invalid={!!err}>
              <legend className="text-sm font-semibold text-ink/85">{label}</legend>
              {(f.options ?? []).map((o) => (
                <label key={o.value} className="flex items-center gap-2 text-sm">
                  <input type={f.type === 'radio' ? 'radio' : 'checkbox'} name={f.key} checked={cur.includes(o.value)}
                    onChange={(e) => { const nv = f.type === 'radio' ? o.value : e.target.checked ? [...cur, o.value] : cur.filter((x) => x !== o.value); set(f.key, nv); if (f.required || err) check(f, { value: nv }); }} />
                  {optLabel(o)}
                </label>
              ))}
              {help && <p className="text-xs text-gray-500">{help}</p>}{err && <p role="alert" className="text-xs font-semibold text-red-600">{err}</p>}
            </fieldset>
          );
        }
        if (f.type === 'file') {
          const list = files[f.key] ?? [];
          return (
            <div key={f.key} data-field={f.key} className="space-y-2">
              <p className="text-sm font-semibold text-ink/85">{label}</p>
              <FilePicker label={L('اختيار ملف', 'Choose a file')} multiple={(f.maxFiles ?? 1) > 1} accept={(f.fileKinds ?? ['image', 'pdf', 'doc']).map((k) => ACCEPT[k]).join(',')}
                hint={`${(f.fileKinds ?? []).join(' / ')} · ≤ ${f.maxSizeMb ?? 5} MB · ${L('حتى', 'up to')} ${f.maxFiles ?? 1}`} onChange={(l) => addFiles(f, l)} />
              {list.length > 0 && (
                <ul className="space-y-1 text-sm">{list.map((x, i) => <li key={i} className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate">{x.name}</span><button type="button" className="text-xs text-red-600" onClick={() => { const rest = list.filter((_, j) => j !== i); setFiles((o) => ({ ...o, [f.key]: rest })); setErrs((o) => ({ ...o, [f.key]: '' })); }}>{L('إزالة', 'Remove')}</button></li>)}</ul>
              )}
              {help && <p className="text-xs text-gray-500">{help}</p>}{err && <p role="alert" className="text-xs font-semibold text-red-600">{err}</p>}
            </div>
          );
        }
        const common = {
          className: `${inputCls}${err ? ' !border-red-500 focus:!ring-red-200' : ''}`, value: v[f.key] ?? '', 'aria-invalid': !!err,
          onChange: (e: React.ChangeEvent<any>) => set(f.key, e.target.value),
          onBlur: () => check(f), // the message appears when the person leaves the input, not only after pressing Send
        };
        return (
          <div key={f.key} data-field={f.key}>
          <Field label={label} hint={help} error={err}>
            {f.type === 'textarea' ? <textarea rows={4} maxLength={f.maxLength ?? 5000} {...common} />
              : f.type === 'select' ? <select {...common}><option value="">{L('اختر…', 'Select…')}</option>{(f.options ?? []).map((o) => <option key={o.value} value={o.value}>{optLabel(o)}</option>)}</select>
              : <input type={f.type === 'email' ? 'email' : f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'url' ? 'url' : f.type === 'phone' ? 'tel' : 'text'}
                  dir={['email', 'url', 'phone', 'number'].includes(f.type) ? 'ltr' : undefined} min={f.min} max={f.max} step={f.type === 'number' ? (f.integer ? 1 : 'any') : undefined} maxLength={f.type === 'text' ? (f.maxLength ?? 300) - (prefix?.[f.key]?.length ?? 0) : undefined} {...common} />}
          </Field>
          </div>
        );
      })}
      {/* honeypot: hidden from people, filled by bots */}
      <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 opacity-0" value={website} onChange={(e) => setWebsite(e.target.value)} name="website" />
      {form.requireConsent && (
        <div data-field="_consent">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" aria-invalid={!!errs._consent} checked={consent} onChange={(e) => { setConsent(e.target.checked); setErrs((o) => ({ ...o, _consent: '' })); }} />
            <span>{L('أوافق على معالجة بياناتي لغرض هذا الطلب وفق ', 'I agree to my data being processed for this request according to the ')}<Link href={href('/privacy')} target="_blank" className="font-bold text-primary underline">{L('سياسة الخصوصية', 'privacy policy')}</Link></span>
          </label>
          {errs._consent && <p role="alert" className="mt-1 text-xs font-semibold text-red-600">{errs._consent}</p>}
        </div>
      )}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="flex justify-end"><Button type="submit" disabled={busy || preview}>{busy ? L('جارٍ الإرسال…', 'Sending…') : L('إرسال الطلب', 'Submit')}</Button></div>
      </fieldset>
    </form>
  );
}

/** Loads a form of the dashboard by its slug and draws it. The page around it (title, conditions, tabs) stays as it was. */
export function FormBySlug({ slug, context, initial, onDone, doneExtra, prefix }: { slug: string; context?: Record<string, any>; initial?: Record<string, any>; onDone?: (r: { reference: string; message: string }) => void; doneExtra?: React.ReactNode; prefix?: Record<string, string> }) {
  const { lang } = useI18n();
  const [form, setForm] = useState<PublicForm | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setForm(null); setFailed(false);
    api<PublicForm>(`/public/forms/${encodeURIComponent(slug)}`, { cache: 'no-store' }).then(setForm).catch(() => setFailed(true));
  }, [slug]);
  if (failed) return <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{lang === 'en' ? 'The form could not be loaded. Please try again later.' : 'تعذّر تحميل النموذج، حاول لاحقاً.'}</p>;
  if (!form) return <Center><Spinner /></Center>;
  return <DynamicForm form={form} context={context} initial={initial} onDone={onDone} doneExtra={doneExtra} prefix={prefix} />;
}
