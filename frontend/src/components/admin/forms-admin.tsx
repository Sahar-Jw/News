'use client';
import { BuiltinFieldsDialog } from './builtin-fields-dialog';
import { FORM_GROUPS, formGroupKey } from '@/lib/form-groups';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError, download, downloadStream } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { mayOnForms, type SubAction } from '@/lib/form-pages';
import { useI18n } from '@/lib/i18n';
import { fmtDate } from '@/lib/utils';
import { Button, Center, Field, Modal, Spinner, inputCls } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';
import { useConfirm } from '@/components/ui/confirm';
import { Col, DataTable } from '@/components/admin/data-table';
import { DynamicForm, FieldDef, FieldOption, PublicForm, isShown } from '@/components/site/dynamic-form';
import { FileCell, FilePreviewModal, FileThumb, fileSize, type SubFile } from '@/components/admin/submission-files';

import { tr } from '@/lib/lang';
interface Status { key: string; ar: string; en?: string; color?: string }
interface Cat { key: string; ar: string; en?: string }
interface Hook { name: string; url: string; secret?: string; events: string[]; enabled: boolean; hasSecret?: boolean; keepSecret?: boolean }
interface FormDef {
  id: number; slug: string; titleAr: string; titleEn: string | null; descriptionAr: string | null; descriptionEn: string | null; successAr: string | null; successEn: string | null;
  isOpen: boolean; isListed: boolean; fields: FieldDef[]; statuses: Status[]; categories: Cat[]; notifyEmails: string | null; sendReceipt: boolean; requireConsent: boolean;
  retentionDays: number | null; integrations: Hook[]; version: number; contextType?: string | null; dedupe?: string | null; submissionsTotal?: number; submissionsUnread?: number;
}
const TYPES: [string, string, string][] = [
  ['text', 'نص قصير', 'Short text'], ['textarea', 'نص طويل', 'Long text'], ['number', 'رقم', 'Number'], ['email', 'بريد إلكتروني', 'Email'], ['phone', 'هاتف', 'Phone'], ['url', 'رابط', 'Link'],
  ['date', 'تاريخ', 'Date'], ['select', 'قائمة منسدلة', 'Dropdown'], ['radio', 'اختيار واحد', 'Single choice'], ['multiselect', 'اختيار متعدد', 'Multiple choice'], ['checkbox', 'مربع موافقة', 'Checkbox'],
  ['file', 'مرفق (ملفات)', 'Attachment'], ['heading', 'عنوان قسم', 'Section heading'], ['note', 'نص توضيحي', 'Note'],
];
const kb = (n: number) => (n >= 1073741824 ? `${(n / 1073741824).toFixed(2)} GB` : n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${Math.max(0, Math.round(n))} B`);
const keyOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^[^a-z]+/, '');
const move = <T,>(a: T[], i: number, d: number) => { const b = [...a]; const j = i + d; if (j < 0 || j >= b.length) return b; [b[i], b[j]] = [b[j], b[i]]; return b; };
/** the course / space / package a request is about */
const ctxText = (c: Record<string, any> | null | undefined) => [c?.courseName, c?.spaceName, c?.packageName].filter(Boolean).join(' · ');
const chip = (color?: string) => ({ backgroundColor: `${color ?? '#64748b'}22`, color: color ?? '#475569' });

function useL() {
  const { lang } = useI18n();
  return (ar: string, en: string) => (lang === 'ar' ? ar : en);
}

// ============================================================================================ field editor
const OPTION_TYPES = ['select', 'radio', 'multiselect'];
const LAYOUT_TYPES = ['heading', 'note'];
const IDENTITY_ROLE_TYPES = ['text', 'email', 'phone'];

/** a condition can only look at an earlier field that still exists: drop the ones a delete / move made invalid, so the server never refuses the list for it */
function tidy(fields: FieldDef[]): FieldDef[] {
  return fields.map((f, i) => {
    if (!f.showIf) return f;
    const at = fields.findIndex((x) => x.key === f.showIf!.key);
    if (at < 0 || at >= i) { const { showIf: _s, ...rest } = f; return rest; }
    return f;
  });
}

const optNum = (v: string): number | undefined => (v.trim() === '' || !Number.isFinite(Number(v)) ? undefined : Number(v));
/** a type that is checked by its own format, whatever the manager types */
const AUTO_CHECKED: Record<string, [string, string]> = {
  email: ['يُتحقَّق تلقائياً من صيغة البريد الإلكتروني', 'The e-mail format is checked automatically'],
  phone: ['يُتحقَّق تلقائياً من صيغة رقم الهاتف', 'The phone number format is checked automatically'],
  url: ['يُتحقَّق تلقائياً من صحة الرابط (http / https)', 'The link is checked automatically (http / https)'],
};

/**
 * Everything that is wrong with the inputs of a form, per input key. Checked in the browser before saving (the server checks again),
 * so a new input can never be saved half-finished: no label, a list without options, a minimum above the maximum ...
 */
function problems(fields: FieldDef[], L: (ar: string, en: string) => string): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const add = (k: string, m: string) => { (out[k] ??= []).push(m); };
  for (const f of fields) {
    const layout = LAYOUT_TYPES.includes(f.type);
    if (!f.labelAr.trim()) add(f.key, layout ? L('اكتب النص بالعربية', 'Enter the text in Arabic') : L('اكتب عنوان الحقل بالعربية (هذا ما يراه الزائر)', 'Enter the input label in Arabic (what the visitor sees)'));
    if (OPTION_TYPES.includes(f.type) && !f.optionsSource) {
      const opts = f.options ?? [];
      if (!opts.length) add(f.key, L('أضف خياراً واحداً على الأقل', 'Add at least one option'));
      opts.forEach((o, k) => { if (!o.ar.trim()) add(f.key, L(`نص الخيار رقم ${k + 1} فارغ`, `Option ${k + 1} is empty`)); });
      const names = opts.map((o) => o.ar.trim()).filter(Boolean);
      if (new Set(names).size !== names.length) add(f.key, L('يوجد خياران بالنص نفسه', 'Two options have the same text'));
    }
    if (f.type === 'number') {
      if (f.min !== undefined && f.max !== undefined && f.min > f.max) add(f.key, L('الحد الأدنى أكبر من الحد الأعلى', 'The minimum is greater than the maximum'));
    }
    if (f.type === 'text' || f.type === 'textarea') {
      if (f.maxLength !== undefined && f.maxLength < 1) add(f.key, L('الحد الأعلى للأحرف يجب أن يكون 1 أو أكثر', 'The maximum characters must be 1 or more'));
      if (f.minLength !== undefined && f.maxLength !== undefined && f.minLength > f.maxLength) add(f.key, L('الحد الأدنى للأحرف أكبر من الحد الأعلى', 'The minimum characters is greater than the maximum'));
    }
    if (f.type === 'file') {
      if (!f.fileKinds?.length) add(f.key, L('اختر نوع ملف واحد على الأقل (صور / PDF / Word)', 'Choose at least one file type (images / PDF / Word)'));
      if ((f.maxSizeMb ?? 5) < 1 || (f.maxSizeMb ?? 5) > 10) add(f.key, L('حجم الملف بين 1 و 10 ميغابايت', 'File size must be between 1 and 10 MB'));
    }
  }
  return out;
}

/** Add, delete and edit the inputs of a form; each input has a type, a label (Arabic / English), required or not, and its options when it is a choice. */
function FieldEditor({ fields, onChange, errors = {}, serverErrors = {}, showErrors = false }: { fields: FieldDef[]; onChange: (f: FieldDef[]) => void; /** what is wrong, per input key (shown once a save was tried) */ errors?: Record<string, string[]>; /** what the server refused, per input key */ serverErrors?: Record<string, string>; showErrors?: boolean }) {
  const L = useL();
  const confirm = useConfirm();
  const { lang } = useI18n();
  const set = (next: FieldDef[]) => onChange(tidy(next));
  const upd = (i: number, p: Partial<FieldDef>) => set(fields.map((f, j) => (j === i ? { ...f, ...p } : f)));
  const add = (type: string) => {
    let n = fields.length + 1;
    while (fields.some((f) => f.key === `${type}_${n}`)) n++;
    const f: FieldDef = { key: `${type}_${n}`, type, labelAr: '' };
    if (OPTION_TYPES.includes(type)) f.options = [{ value: 'option_1', ar: '' }];
    if (type === 'file') { f.fileKinds = ['pdf', 'image']; f.maxFiles = 1; f.maxSizeMb = 5; }
    set([...fields, f]);
    // bring the new input into view with the cursor in its label, so it is filled in straight away
    requestAnimationFrame(() => {
      const card = document.querySelector<HTMLElement>(`[data-input-card="${f.key}"]`);
      card?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      card?.querySelector<HTMLInputElement>('input[placeholder]')?.focus({ preventScroll: true });
    });
  };
  const changeType = (i: number, type: string) => {
    const f = fields[i];
    const p: Partial<FieldDef> = { type };
    if (OPTION_TYPES.includes(type) && !f.options?.length && !f.optionsSource) p.options = [{ value: 'option_1', ar: '' }];
    if (type === 'file') { p.fileKinds = f.fileKinds ?? ['pdf', 'image']; p.maxFiles = f.maxFiles ?? 1; p.maxSizeMb = f.maxSizeMb ?? 5; }
    upd(i, p);
  };
  const remove = async (i: number) => {
    const f = fields[i];
    if (f.role && !(await confirm({ danger: true, message: L('هذا الحقل يحدد هوية المتقدم (الاسم أو البريد أو الهاتف)، وحذفه يعطّل المراسلة أو العرض في القوائم. متأكد من الحذف؟', 'This input identifies the applicant (name, e-mail or phone); deleting it disables contacting them or showing them in lists. Delete anyway?') }))) return;
    set(fields.filter((_, j) => j !== i));
  };
  const setOpt = (i: number, k: number, p: Partial<FieldOption>) => upd(i, { options: fields[i].options!.map((o, j) => (j === k ? { ...o, ...p } : o)) });

  return (
    <div className="space-y-3">
      {fields.length === 0 && <p className="rounded-xl bg-canvas p-4 text-center text-sm text-gray-500">{L('لا توجد حقول. أضف أول حقل من الأزرار أدناه.', 'No inputs yet. Add the first one with the buttons below.')}</p>}
      {fields.map((f, i) => {
        const layout = LAYOUT_TYPES.includes(f.type);
        const locked = !!f.role; // identifies the applicant: its kind of input cannot change
        const msgs = [...(showErrors ? errors[f.key] ?? [] : []), ...(serverErrors[f.key] && !(errors[f.key] ?? []).includes(serverErrors[f.key]) ? [serverErrors[f.key]] : [])];
        const bad = msgs.length > 0;
        const emptyLabel = showErrors && !f.labelAr.trim();
        return (
          <div key={f.key} data-input-card={f.key} className={`space-y-2 rounded-2xl border bg-white p-3 ${bad ? 'border-red-400 ring-2 ring-red-100' : 'border-line'}`}>
            <div className="grid gap-2 sm:grid-cols-[11rem_1fr_1fr_auto]">
              <select className={inputCls} aria-label={L('نوع الحقل', 'Input type')} value={f.type} disabled={locked && !IDENTITY_ROLE_TYPES.includes(f.type)} onChange={(e) => changeType(i, e.target.value)}
                title={locked ? L('هذا الحقل يحدد هوية المتقدم: يمكن تغيير نوعه بين نص وبريد وهاتف فقط', 'Identifies the applicant: its type can only change between text, e-mail and phone') : undefined}>
                {TYPES.filter((t) => !locked || IDENTITY_ROLE_TYPES.includes(t[0])).map((t) => <option key={t[0]} value={t[0]}>{t[lang === 'ar' ? 1 : 2]}</option>)}
              </select>
              <input className={`${inputCls}${emptyLabel ? ' !border-red-500' : ''}`} placeholder={L('العنوان بالعربية', 'Label (Arabic)')} aria-invalid={emptyLabel} value={f.labelAr} maxLength={300} onChange={(e) => upd(i, { labelAr: e.target.value })} />
              <input dir="ltr" className={inputCls} placeholder={L('العنوان بالإنكليزية', 'Label (English)')} value={f.labelEn ?? ''} maxLength={300} onChange={(e) => upd(i, { labelEn: e.target.value })} />
              <span className="flex items-center gap-1">
                <Button size="sm" variant="ghost" type="button" aria-label={L('نقل للأعلى', 'Move up')} onClick={() => set(move(fields, i, -1))}>↑</Button>
                <Button size="sm" variant="ghost" type="button" aria-label={tr('نقل للأسفل', 'Move down')} onClick={() => set(move(fields, i, 1))}>↓</Button>
                <Button size="sm" variant="danger" type="button" onClick={() => remove(i)}>{L('حذف', 'Delete')}</Button>
              </span>
            </div>
            {!layout && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.required} onChange={(e) => upd(i, { required: e.target.checked })} />{L('مطلوب', 'Required')}</label>}
            {AUTO_CHECKED[f.type] && <p className="text-xs text-emerald-700">✓ {L(AUTO_CHECKED[f.type][0], AUTO_CHECKED[f.type][1])}</p>}
            {f.type === 'number' && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                <label className="flex items-center gap-2">{L('أقل قيمة', 'Min')}<input type="number" dir="ltr" className="w-24 rounded-lg border border-line px-2 py-1" value={f.min ?? ''} onChange={(e) => upd(i, { min: optNum(e.target.value) })} /></label>
                <label className="flex items-center gap-2">{L('أعلى قيمة', 'Max')}<input type="number" dir="ltr" className="w-24 rounded-lg border border-line px-2 py-1" value={f.max ?? ''} onChange={(e) => upd(i, { max: optNum(e.target.value) })} /></label>
                <label className="flex items-center gap-1"><input type="checkbox" checked={!!f.integer} onChange={(e) => upd(i, { integer: e.target.checked || undefined })} />{L('أرقام صحيحة فقط', 'Whole numbers only')}</label>
              </div>
            )}
            {(f.type === 'text' || f.type === 'textarea') && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                <label className="flex items-center gap-2">{L('أقل عدد أحرف', 'Min characters')}<input type="number" min={0} dir="ltr" className="w-24 rounded-lg border border-line px-2 py-1" value={f.minLength ?? ''} onChange={(e) => upd(i, { minLength: optNum(e.target.value) })} /></label>
                <label className="flex items-center gap-2">{L('أعلى عدد أحرف', 'Max characters')}<input type="number" min={1} max={20000} dir="ltr" className="w-24 rounded-lg border border-line px-2 py-1" placeholder={f.type === 'text' ? '300' : '5000'} value={f.maxLength ?? ''} onChange={(e) => upd(i, { maxLength: optNum(e.target.value) })} /></label>
                {f.type === 'text' && <label className="flex items-center gap-1"><input type="checkbox" checked={!!f.threeParts} onChange={(e) => upd(i, { threeParts: e.target.checked || undefined })} />{L('اسم ثلاثي', 'Three-part name')}</label>}
              </div>
            )}
            {f.type === 'date' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.notPast} onChange={(e) => upd(i, { notPast: e.target.checked || undefined })} />{L('لا يُقبل تاريخ في الماضي', 'No dates in the past')}</label>}
            {f.optionsSource && <p className="text-xs text-gray-500">{L('خيارات هذه القائمة تأتي من سجلات النظام (المساحات / الباقات)، لا تُكتب هنا.', 'The options of this list come from the system records (spaces / packages); they are not typed here.')}</p>}
            {OPTION_TYPES.includes(f.type) && !f.optionsSource && (
              <div className="space-y-2">
                {(f.options ?? []).map((o, k) => (
                  <div key={k} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                    <input className={inputCls} placeholder={L('نص الخيار بالعربية', 'Option (Arabic)')} value={o.ar} maxLength={200} onChange={(e) => setOpt(i, k, { ar: e.target.value })} />
                    <input dir="ltr" className={inputCls} placeholder={L('نص الخيار بالإنكليزية', 'Option (English)')} value={o.en ?? ''} maxLength={200} onChange={(e) => setOpt(i, k, { en: e.target.value })} />
                    <Button size="sm" variant="danger" type="button" disabled={(f.options?.length ?? 0) < 2} onClick={() => upd(i, { options: f.options!.filter((_, j) => j !== k) })}>×</Button>
                  </div>
                ))}
                <Button size="sm" variant="outline" type="button" onClick={() => {
                  let n = (f.options?.length ?? 0) + 1;
                  while (f.options?.some((o) => o.value === `option_${n}`)) n++;
                  upd(i, { options: [...(f.options ?? []), { value: `option_${n}`, ar: '' }] });
                }}>+ {L('خيار', 'Option')}</Button>
              </div>
            )}
            {f.type === 'file' && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                {([['image', L('صور', 'Images')], ['pdf', 'PDF'], ['doc', 'Word']] as const).map(([k, name]) => (
                  <label key={k} className="flex items-center gap-1"><input type="checkbox" checked={!!f.fileKinds?.includes(k)} onChange={(e) => upd(i, { fileKinds: e.target.checked ? [...(f.fileKinds ?? []), k] : (f.fileKinds ?? []).filter((x) => x !== k) })} />{name}</label>
                ))}
                <label className="flex items-center gap-2">{L('عدد الملفات', 'Files')}<input type="number" min={1} max={10} className="w-16 rounded-lg border border-line px-2 py-1" value={f.maxFiles ?? 1} onChange={(e) => upd(i, { maxFiles: Math.min(10, Math.max(1, Number(e.target.value) || 1)) })} /></label>
                <label className="flex items-center gap-2">{L('الحجم الأقصى (MB)', 'Max size (MB)')}<input type="number" min={1} max={10} className="w-16 rounded-lg border border-line px-2 py-1" value={f.maxSizeMb ?? 5} onChange={(e) => upd(i, { maxSizeMb: Math.min(10, Math.max(1, Number(e.target.value) || 5)) })} /></label>
              </div>
            )}
            {bad && <ul role="alert" className="space-y-0.5 rounded-lg bg-red-50 p-2 text-xs font-semibold text-red-700">{msgs.map((m, k) => <li key={k}>• {m}</li>)}</ul>}
          </div>
        );
      })}
      <div className="flex flex-wrap gap-2 rounded-2xl bg-canvas p-3">
        <span className="w-full text-xs font-bold text-gray-600">{L('إضافة حقل جديد (اختر نوعه)', 'Add a new input (pick its type)')}</span>
        {TYPES.map((t) => <Button key={t[0]} size="sm" variant="outline" type="button" onClick={() => add(t[0])}>+ {t[lang === 'ar' ? 1 : 2]}</Button>)}
      </div>
    </div>
  );
}

// ============================================================================================ edit dialog: inputs + live form
/** The two things a manager does with a form: change its inputs, and try it (fill it in and send it) exactly as a visitor sees it. */
function FormDialog({ initial, onClose, onSaved }: { initial: FormDef; onClose: () => void; onSaved: () => void }) {
  const L = useL();
  const { lang } = useI18n();
  const toast = useToast();
  const { can } = useAuth();
  const [fields, setFields] = useState<FieldDef[]>(initial.fields);
  const [tab, setTab] = useState<'fields' | 'try'>('fields');
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false); // a save was tried: from now on the problems are shown (and update as they are fixed)
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const canEdit = can('forms.update');
  const dirty = JSON.stringify(fields) !== JSON.stringify(initial.fields);
  const errors = useMemo(() => problems(fields, L), [fields, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const errorKeys = fields.map((f) => f.key).filter((k) => errors[k]?.length || serverErrors[k]);
  const edit = (next: FieldDef[]) => { setFields(next); setServerErrors({}); };
  const jumpTo = (key: string) => requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-input-card="${key}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));

  const save = async () => {
    setTried(true);
    const bad = fields.map((f) => f.key).filter((k) => errors[k]?.length);
    if (bad.length) {
      setTab('fields');
      toast(L(`لا يمكن الحفظ: ${bad.length} حقل يحتاج إلى تصحيح (محدد باللون الأحمر)`, `Cannot save: ${bad.length} input(s) need fixing (marked in red)`), 'err');
      jumpTo(bad[0]);
      return;
    }
    setBusy(true);
    try {
      await api(`/admin/forms/${initial.id}`, { method: 'PATCH', body: { fields: fields.map((f) => ({ ...f, labelAr: f.labelAr.trim() })) } });
      toast(L('تم الحفظ بنجاح', 'Saved'));
      onSaved();
    } catch (e: any) {
      const fe = e instanceof ApiError ? e.fields : undefined;
      if (fe) {
        // the server says which input is refused and why: it is marked on its own card
        const known = Object.fromEntries(Object.entries(fe).filter(([k]) => fields.some((f) => f.key === k)));
        setServerErrors(known);
        setTab('fields');
        const first = fields.map((f) => f.key).find((k) => known[k]);
        if (first) jumpTo(first);
        toast(Object.keys(known).length ? L('رفض الخادم بعض الحقول، راجع المحدد باللون الأحمر', 'The server refused some inputs, check the ones marked in red') : e.message, 'err');
      } else toast(e.message, 'err');
    } finally { setBusy(false); }
  };

  const preview: PublicForm = {
    slug: initial.slug, titleAr: initial.titleAr, titleEn: initial.titleEn, isOpen: true, requireConsent: initial.requireConsent, contextType: initial.contextType,
    // no real records in the editor: a list that is filled from the system (spaces, packages ...) shows one placeholder instead of the data
    fields: fields.map((f) => (f.optionsSource ? { ...f, options: [{ value: '', ar: '(تُعبَّأ تلقائياً من سجلات النظام)', en: '(filled automatically from the system records)' }] } : f)),
  };

  return (
    <Modal open onClose={onClose} title={`${L('تعديل النموذج', 'Edit form')}: ${(lang === 'en' && initial.titleEn) || initial.titleAr}`} wide closeOnBackdrop={false}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1 border-b border-line pb-2">
          <button type="button" onClick={() => setTab('fields')} className={`rounded-lg px-3 py-1.5 text-sm ${tab === 'fields' ? 'bg-primary text-white' : 'bg-canvas text-gray-700'}`}>{L('الحقول', 'Inputs')} ({fields.length}){tried && errorKeys.length > 0 && <b className="ms-1 rounded-full bg-red-600 px-1.5 text-[11px] text-white">{errorKeys.length}</b>}</button>
          <button type="button" onClick={() => setTab('try')} className={`rounded-lg px-3 py-1.5 text-sm ${tab === 'try' ? 'bg-primary text-white' : 'bg-canvas text-gray-700'}`}>{L('النموذج كما يراه الزائر', 'The form as visitors see it')}</button>
        </div>
        {tab === 'fields' && tried && errorKeys.length > 0 && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{L(`يوجد ${errorKeys.length} حقل يحتاج إلى تصحيح قبل الحفظ، وهو محدد باللون الأحمر أدناه.`, `${errorKeys.length} input(s) need fixing before saving; they are marked in red below.`)}</p>
        )}
        {tab === 'fields' && (canEdit ? <FieldEditor fields={fields} onChange={edit} errors={errors} serverErrors={serverErrors} showErrors={tried} /> : <p className="text-sm text-gray-500">{L('ليست لديك صلاحية تعديل النماذج.', 'You cannot edit forms.')}</p>)}
        {tab === 'try' && (
          <div className="space-y-3">
            <p className="rounded-xl bg-amber-50 p-3 text-xs leading-6 text-amber-800">
              {L('هذه معاينة لشكل النموذج بحقوله الحالية فقط: الحقول معطّلة ولا تحتوي أي بيانات، ولا يمكن تعبئتها أو إرسال النموذج من هنا.', 'This is a preview of the form with its current inputs only: the inputs are disabled and empty, and the form cannot be filled in or sent from here.')}
              {dirty && <b className="block text-red-700">{L('لديك تعديلات غير محفوظة: احفظها لتصبح في النموذج الذي يراه الزوّار.', 'You have unsaved changes: save them so they appear in the form visitors see.')}</b>}
            </p>
            <DynamicForm key={JSON.stringify(preview.fields).length} form={preview} preview />
          </div>
        )}
        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <Button type="button" variant="outline" onClick={onClose}>{L('إغلاق', 'Close')}</Button>
          {canEdit && <Button disabled={busy || !dirty} onClick={save}>{L('حفظ', 'Save')}</Button>}
        </div>
      </div>
    </Modal>
  );
}

// ============================================================================================ forms list
export function FormsBuilderAdmin() {
  const L = useL();
  const { lang } = useI18n();
  const { can } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState<FormDef[] | null>(null);
  const [edit, setEdit] = useState<FormDef | null>(null);
  const load = useCallback(() => { api<FormDef[]>('/admin/forms').then(setRows).catch((e) => toast(e.message, 'err')); }, [toast]);
  useEffect(load, [load]);
  const [page, setPage] = useState('');
  const [builtin, setBuiltin] = useState<FormDef | null>(null);
  const [q, setQ] = useState('');

  const open = async (r: FormDef) => { try { setEdit(await api<FormDef>(`/admin/forms/${r.id}`)); } catch (e: any) { toast(e.message, 'err'); } };
  if (!rows) return <Center><Spinner /></Center>;
  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{L('اختر نموذجاً لإضافة حقول جديدة أو حذف حقول أو تعديلها، مع اختيار نوع كل حقل.', 'Pick a form to add, delete or edit its inputs and choose the type of each.')}</p>
      {(() => {
        const title = (r: FormDef) => (lang === 'en' && r.titleEn) || r.titleAr;
        const needle = q.trim().toLowerCase();
        const groups = FORM_GROUPS.map((g) => ({ ...g, forms: rows.filter((r) => formGroupKey(r.slug) === g.key) })).filter((g) => g.forms.length);
        const shown = groups
          .filter((g) => !page || g.key === page)
          .map((g) => ({ ...g, forms: g.forms.filter((r) => !needle || `${r.titleAr} ${r.titleEn ?? ''}`.toLowerCase().includes(needle)) }))
          .filter((g) => g.forms.length);
        const chip = (key: string, label: string, n: number) => (
          <button key={key} type="button" aria-pressed={page === key} onClick={() => setPage(key)}
            className={`rounded-full px-3 py-1.5 text-xs font-bold ring-1 transition ${page === key ? 'bg-primary text-white ring-primary' : 'bg-white text-secondary ring-line hover:bg-primary/10'}`}>
            {label} <span className="opacity-70">({n})</span>
          </button>
        );
        return (
          <>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('ابحث باسم النموذج', 'Search by form name')} aria-label={L('بحث', 'Search')} className={`${inputCls} max-w-sm`} />
            <div className="flex flex-wrap gap-2" role="group" aria-label={L('الصفحة', 'Page')}>
              {chip('', L('كل الصفحات', 'All pages'), rows.length)}
              {groups.map((g) => chip(g.key, L(g.ar, g.en), g.forms.length))}
            </div>
            {shown.length === 0 && <p className="rounded-2xl p-6 text-center text-sm text-gray-500 ring-1 ring-line">{L('لا توجد نماذج', 'No forms')}</p>}
            {shown.map((g) => (
              <section key={g.key} className="overflow-hidden rounded-2xl ring-1 ring-line">
                <h3 className="bg-canvas px-4 py-2.5 text-sm font-extrabold text-secondary">{L(g.ar, g.en)}</h3>
                <ul className="divide-y divide-line bg-white">
                  {g.forms.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <span className="min-w-0 flex-1 text-sm font-bold">{title(r)}</span>
                      <span className="text-xs text-gray-500">{r.fields.filter((f) => !LAYOUT_TYPES.includes(f.type)).length} {r.slug.startsWith('admin-') ? L('حقول مضافة', 'added inputs') : L('حقول', 'inputs')}</span>
                      {r.slug.startsWith('admin-') && can('forms.update') && <Button size="sm" variant="outline" onClick={() => setBuiltin(r)}>{L('الحقول الأساسية', 'Built-in inputs')}</Button>}
                      <Button size="sm" variant="outline" onClick={() => open(r)}>{can('forms.update') ? L('تعديل', 'Edit') : L('عرض', 'View')}</Button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        );
      })()}
      {builtin && <BuiltinFieldsDialog form={builtin.slug.slice(6)} title={(lang === 'en' && builtin.titleEn) || builtin.titleAr} onClose={() => setBuiltin(null)} />}
      {edit && <FormDialog initial={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
    </div>
  );
}

// ============================================================================================ submissions
interface SubRow { cells?: Record<string, string>; files?: SubFile[]; filesHidden?: boolean; context: Record<string, any> | null; id: number; reference: string; formId: number; applicantName: string | null; applicantEmail: string | null; applicantPhone: string | null; status: string; category: string | null; isRead: boolean; createdAt: string; anonymizedAt: string | null; form: { id: number; titleAr: string; titleEn: string | null } | null }
interface SubFull extends SubRow {
  fields: FieldDef[]; answers: Record<string, any>; statuses: Status[]; categories: Cat[]; staffNotes: string | null; filesHidden: boolean;
  files: { id: number; fieldKey: string; name: string; size: number; path: string }[];
  messages: { id: number; subject: string; body: string; delivered: boolean; createdAt: string; sentByName: string | null }[];
}


/** one answer in a table cell, drawn by the type of its question: links open, long text wraps (a few lines), nothing is silently cut to a file name */
function AnswerCell({ f, v }: { f: { type: string }; v: string }) {
  if (!v) return <>—</>;
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  const link = 'block max-w-[14rem] truncate text-primary underline';
  if (f.type === 'url' && /^https?:\/\//i.test(v)) return <a href={v} target="_blank" rel="noopener noreferrer" dir="ltr" title={v} onClick={stop} className={link}>{v}</a>;
  if (f.type === 'email') return <a href={`mailto:${v}`} dir="ltr" title={v} onClick={stop} className={link}>{v}</a>;
  if (f.type === 'phone') return <a href={`tel:${v}`} dir="ltr" title={v} onClick={stop} className={link}>{v}</a>;
  return <span className="block whitespace-pre-line break-words" dir={['number', 'date'].includes(f.type) ? 'ltr' : undefined} title={v}>{v}</span>;
}

function SubmissionDialog({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const L = useL();
  const { lang } = useI18n();
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [s, setS] = useState<SubFull | null>(null);
  // the page's own permission is enough to handle its requests (see lib/form-pages.ts)
  const may = (a: SubAction) => mayOnForms(can, (s as any)?.form?.slug ? [(s as any).form.slug] : undefined, a);
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [notes, setNotes] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ files: SubFile[]; index: number } | null>(null);
  const load = useCallback(async () => {
    try { const r = await api<SubFull>(`/admin/forms/submissions/${id}`); setS(r); setStatus(r.status); setCategory(r.category ?? ''); setNotes(r.staffNotes ?? ''); onChanged(); } catch (e: any) { toast(e.message, 'err'); onClose(); }
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    setBusy(true);
    try { await api(`/admin/forms/submissions/${id}`, { method: 'PATCH', body: { status, category: category || null, staffNotes: notes } }); toast(L('تم الحفظ', 'Saved')); await load(); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  const send = async () => {
    setBusy(true);
    try { await api(`/admin/forms/submissions/${id}/contact`, { method: 'POST', body: { subject, body } }); toast(L('أُرسلت الرسالة', 'Message sent')); setSubject(''); setBody(''); await load(); } catch (e: any) { toast(e.message, 'err'); await load(); } finally { setBusy(false); }
  };
  const erase = async () => {
    if (!(await confirm({ danger: true, confirmLabel: L('مسح', 'Erase'), message: L('مسح البيانات الشخصية والمرفقات لهذا الطلب نهائياً؟', 'Erase this request’s personal data and files permanently?') }))) return;
    try { await api(`/admin/forms/submissions/${id}/anonymize`, { method: 'POST' }); toast(L('تم المسح', 'Erased')); await load(); } catch (e: any) { toast(e.message, 'err'); }
  };
  const getFile = async (f: { path: string; name: string }) => { try { await download(`/files/${f.path}`, {}, f.name); } catch (e: any) { toast(e.message, 'err'); } };

  const show = (f: FieldDef, v: any) => {
    if (v === undefined || v === null || v === '') return '—';
    const lab = (x: string) => { const o = f.options?.find((y) => y.value === x); return o ? (lang === 'en' && o.en ? o.en : o.ar) : x; };
    if (Array.isArray(v)) return v.map(lab).join('، ');
    if (typeof v === 'boolean') return v ? L('نعم', 'Yes') : L('لا', 'No');
    return f.type === 'select' || f.type === 'radio' ? lab(String(v)) : String(v);
  };

  return (
    <>
    <Modal open onClose={onClose} title={s ? `${s.reference} — ${s.form?.titleAr ?? ''}` : '…'} wide>
      {!s ? <Center><Spinner /></Center> : (
        <div className="space-y-5">
          {s.anonymizedAt && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{L('مُسحت البيانات الشخصية لهذا الطلب بناءً على طلب.', 'This request’s personal data was erased.')}</p>}
          {ctxText(s.context) && <p className="rounded-xl bg-primary/5 p-3 text-sm"><b>{L('مرتبط بـ', 'Linked to')}:</b> {ctxText(s.context)}</p>}
          {/* the request is shown inside the form's own inputs, filled with what the applicant wrote (read only) */}
          <div className="grid gap-3 sm:grid-cols-2">
            {s.fields.filter((f) => isShown(f, s.answers)).map((f) => {
              const label = (lang === 'en' && f.labelEn) || f.labelAr;
              if (f.type === 'file') {
                const mine = s.files.filter((x) => x.fieldKey === f.key);
                return (
                  <div key={f.key} className="sm:col-span-2">
                    <Field label={`${label}${f.sensitive ? ' 🔒' : ''}`}>
                      {mine.length === 0
                        ? <p className="rounded-xl border border-line bg-gray-50 px-3 py-2 text-sm text-gray-500">{s.filesHidden ? L('مخفي: تلزم صلاحية «عرض الحقول الحساسة والمرفقات».', 'Hidden: the sensitive-data permission is needed.') : '—'}</p>
                        : <ul className="grid gap-2 sm:grid-cols-2">{mine.map((x, i) => (
                          <li key={x.id} className="flex items-center gap-3 rounded-xl border border-line bg-gray-50 p-2">
                            <FileThumb f={x} size="h-16 w-16" onOpen={() => setPreview({ files: mine, index: i })} />
                            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold" title={x.name}>{x.name}</span><span className="text-xs text-gray-500">{fileSize(x.size)}</span></span>
                            <Button size="sm" variant="outline" onClick={() => setPreview({ files: mine, index: i })}>{L('معاينة', 'Preview')}</Button>
                            <Button size="sm" variant="outline" onClick={() => getFile(x)}>{L('تنزيل', 'Download')}</Button>
                          </li>
                        ))}</ul>}
                    </Field>
                  </div>
                );
              }
              if (f.type === 'heading') return <h3 key={f.key} className="border-s-4 border-accent ps-3 pt-2 text-sm font-bold text-secondary sm:col-span-2">{label}</h3>;
              if (f.type === 'note') return <p key={f.key} className="rounded-xl bg-canvas p-3 text-xs text-gray-600 sm:col-span-2">{label}</p>;
              const v = s.answers[f.key];
              if (f.type === 'checkbox') return <label key={f.key} className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" disabled checked={v === true} />{label}</label>;
              const text = v === undefined || v === null || v === '' ? '' : show(f, v);
              return (
                <div key={f.key} className={f.type === 'textarea' ? 'sm:col-span-2' : ''}>
                  <Field label={`${label}${f.sensitive ? ' 🔒' : ''}`}>
                    {f.type === 'textarea'
                      ? <textarea readOnly rows={Math.min(8, Math.max(2, text.split('\n').length + 1))} className={`${inputCls} bg-gray-50`} value={text} />
                      : <input readOnly className={`${inputCls} bg-gray-50`} dir={['email', 'url', 'phone', 'number', 'date'].includes(f.type) ? 'ltr' : undefined} value={text} />}
                    {text && f.type === 'url' && /^https?:\/\//i.test(text) && <a href={text} target="_blank" rel="noopener noreferrer" dir="ltr" className="mt-1 inline-block text-xs font-bold text-primary underline">{L('فتح الرابط', 'Open link')} ↗</a>}
                    {text && f.type === 'email' && <a href={`mailto:${text}`} dir="ltr" className="mt-1 inline-block text-xs font-bold text-primary underline">{L('إرسال بريد', 'Send e-mail')}</a>}
                    {text && f.type === 'phone' && <a href={`tel:${text}`} dir="ltr" className="mt-1 inline-block text-xs font-bold text-primary underline">{L('اتصال', 'Call')}</a>}
                  </Field>
                </div>
              );
            })}
          </div>
          {(() => {
            // attachments of a question that is no longer in the saved form (or has no question): still listed, never lost
            const loose = s.files.filter((x) => !s.fields.some((f) => f.key === x.fieldKey && f.type === 'file'));
            const noFileField = !s.fields.some((f) => f.type === 'file');
            if (!loose.length && !(noFileField && s.filesHidden)) return null;
            return (
              <div>
                <h3 className="mb-2 text-sm font-bold">{L('مرفقات أخرى', 'Other attachments')}</h3>
                {s.filesHidden && <p className="text-sm text-gray-500">{L('المرفقات مخفية: تلزم صلاحية «عرض الحقول الحساسة والمرفقات».', 'Attachments are hidden: the sensitive-data permission is needed.')}</p>}
                {loose.length > 0 && <ul className="grid gap-2 sm:grid-cols-2">{loose.map((x, i) => (
                  <li key={x.id} className="flex items-center gap-3 rounded-xl border border-line p-2">
                    <FileThumb f={x} size="h-16 w-16" onOpen={() => setPreview({ files: loose, index: i })} />
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold" title={x.name}>{x.name}</span><span className="text-xs text-gray-500">{fileSize(x.size)} · {x.fieldKey}</span></span>
                    <Button size="sm" variant="outline" onClick={() => getFile(x)}>{L('تنزيل', 'Download')}</Button>
                  </li>
                ))}</ul>}
              </div>
            );
          })()}
          {may('update') && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={L('الحالة', 'Status')}><select className={inputCls} value={status} onChange={(e) => setStatus(e.target.value)}>{s.statuses.map((x) => <option key={x.key} value={x.key}>{(lang === 'en' && x.en) || x.ar}</option>)}</select></Field>
              <Field label={L('التصنيف', 'Category')}><select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}><option value="">—</option>{s.categories.map((x) => <option key={x.key} value={x.key}>{(lang === 'en' && x.en) || x.ar}</option>)}</select></Field>
              <div className="sm:col-span-2"><Field label={L('ملاحظات داخلية', 'Internal notes')}><textarea rows={3} maxLength={5000} className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field></div>
              <div className="flex justify-end sm:col-span-2"><Button disabled={busy} onClick={save}>{L('حفظ', 'Save')}</Button></div>
            </div>
          )}
          {may('contact') && (
            <div className="space-y-2 rounded-2xl bg-canvas p-3">
              <h3 className="text-sm font-bold">{L('مراسلة صاحب الطلب', 'Contact the applicant')} {s.applicantEmail ? <span dir="ltr" className="text-xs font-normal text-gray-500">({s.applicantEmail})</span> : <span className="text-xs font-normal text-red-600">{L('لا يوجد بريد', 'no e-mail')}</span>}</h3>
              {s.applicantPhone && <p className="text-xs">{L('الهاتف', 'Phone')}: <a dir="ltr" className="font-bold text-primary" href={`tel:${s.applicantPhone}`}>{s.applicantPhone}</a></p>}
              {s.applicantEmail && (
                <>
                  <input className={inputCls} placeholder={L('الموضوع', 'Subject')} value={subject} maxLength={255} onChange={(e) => setSubject(e.target.value)} />
                  <textarea rows={3} className={inputCls} placeholder={L('نص الرسالة', 'Message')} value={body} maxLength={10000} onChange={(e) => setBody(e.target.value)} />
                  <div className="flex justify-end"><Button disabled={busy || subject.length < 2 || body.length < 2} onClick={send}>{L('إرسال', 'Send')}</Button></div>
                </>
              )}
              {s.messages.length > 0 && <ul className="space-y-1 text-xs">{s.messages.map((m) => <li key={m.id} className="rounded-lg bg-white p-2 ring-1 ring-line"><b>{m.subject}</b> <span className="text-gray-500">· {fmtDate(lang, m.createdAt, true)} · {m.sentByName ?? ''} · {m.delivered ? '✓' : L('لم تُسلَّم', 'not delivered')}</span><p className="mt-1 whitespace-pre-wrap">{m.body}</p></li>)}</ul>}
            </div>
          )}
          {may('delete') && !s.anonymizedAt && <div className="flex justify-start"><Button variant="danger" size="sm" onClick={erase}>{L('مسح البيانات الشخصية (طلب صاحب البيانات)', 'Erase personal data (data-subject request)')}</Button></div>}
        </div>
      )}
    </Modal>
    {/* a sibling, not a child: the dialog has a transform, which would make a fixed overlay inside it sized to the dialog */}
    {preview && <FilePreviewModal files={preview.files} index={preview.index} onIndex={(i) => setPreview({ ...preview, index: i })} onClose={() => setPreview(null)} />}
    </>
  );
}

export function FormSubmissionsAdmin({ slugs }: { slugs?: string[] } = {}) {
  const L = useL();
  const { lang } = useI18n();
  const { can } = useAuth();
  const toast = useToast();
  const [forms, setForms] = useState<FormDef[]>([]);
  const [formId, setFormId] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);
  const [key, setKey] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [preview, setPreview] = useState<{ files: SubFile[]; index: number } | null>(null);
  // keys found in the loaded rows (answers / attachments) that no current question explains: they get a column too
  const [extra, setExtra] = useState<Record<string, 'file' | 'text'>>({});
  const onRows = useCallback((rows: SubRow[]) => {
    setExtra((prev) => {
      const next = { ...prev };
      for (const r of rows) {
        for (const k of Object.keys(r.cells ?? {})) if (!(k in next)) next[k] = 'text';
        for (const f of r.files ?? []) next[f.fieldKey] = 'file';
      }
      return Object.keys(next).length === Object.keys(prev).length && Object.keys(next).every((k) => next[k] === prev[k]) ? prev : next;
    });
  }, []);
  // the forms of this page only (the server sends no more than the person may handle), without the form builder's data
  useEffect(() => { api<FormDef[]>('/admin/forms/for-requests', { params: { slugs: slugs?.join(',') } }).then((all) => { setForms(all); setLoaded(true); }).catch((e) => toast(e.message, 'err')); }, [toast]); // eslint-disable-line react-hooks/exhaustive-deps

  const scope = formId ? forms.filter((f) => String(f.id) === formId) : forms;
  const idsParam = !formId && slugs ? forms.map((f) => f.id).join(',') : '';
  const baseParams = useMemo(() => ({ ...(formId ? { formId } : idsParam ? { formIds: idsParam } : {}), lang }), [formId, idsParam, lang]);
  const statuses = new Map<string, Status>();
  const cats = new Map<string, Cat>();
  for (const f of scope) { f.statuses.forEach((s) => !statuses.has(s.key) && statuses.set(s.key, s)); f.categories.forEach((c) => !cats.has(c.key) && cats.set(c.key, c)); }
  const stName = (k: string, fid: number) => { const s = forms.find((f) => f.id === fid)?.statuses.find((x) => x.key === k); return { label: s ? (lang === 'en' && s.en) || s.ar : k, color: s?.color }; };
  const catName = (k: string | null, fid: number) => { const c = forms.find((f) => f.id === fid)?.categories.find((x) => x.key === k); return c ? (lang === 'en' && c.en) || c.ar : k ?? ''; };
  const title = (r: SubRow) => (lang === 'en' && r.form?.titleEn) || r.form?.titleAr || '';

  // One column per question of the forms in view, titled with the question's own label, so an input added in the form settings shows up here
  // by itself: text answers by their type (links open), attachments as previews (pictures show the picture, PDFs and other files an icon,
  // click = full preview). Older requests, made before the question existed, show a dash. Several forms at once: the questions of all of
  // them (same key = same column). Name and e-mail already have their own columns.
  const seen = new Map<string, FieldDef>();
  for (const f of scope) for (const x of f.fields ?? []) if (!seen.has(x.key) && x.type !== 'heading' && x.type !== 'note') seen.set(x.key, x);
  const known = new Set(seen.keys());
  const shownFields = [...seen.values()].filter((x) => x.role !== 'name' && x.role !== 'email');
  const nameOf = (f: { labelAr?: string; labelEn?: string; key: string }) => (lang === 'en' && f.labelEn) || f.labelAr || f.key;
  const filesOf = (r: SubRow, key: string) => (r.files ?? []).filter((x) => x.fieldKey === key);
  const fileCol = (key: string, label: string): Col<SubRow> => ({
    key: `a_${key}`, searchable: false, label,
    render: (r) => <FileCell files={filesOf(r, key)} hidden={r.filesHidden} onOpen={(f, all) => setPreview({ files: all, index: Math.max(0, all.findIndex((x) => x.id === f.id)) })} />,
    text: (r) => (r.filesHidden ? '🔒' : filesOf(r, key).map((x) => x.name).join('، ')),
  });
  const textCol = (f: { type: string; key: string }, label: string): Col<SubRow> => ({
    key: `a_${f.key}`, searchable: false, label,
    render: (r) => <AnswerCell f={f} v={r.cells?.[f.key] ?? ''} />,
    text: (r) => r.cells?.[f.key] ?? '',
  });
  const questionCols: Col<SubRow>[] = [
    ...shownFields.map((f) => (f.type === 'file' ? fileCol(f.key, nameOf(f)) : textCol(f, nameOf(f)))),
    // an answer / attachment that no form in view asks for (its question was deleted or renamed after the request came in): still a column, titled by its key
    ...Object.entries(extra).filter(([k]) => !known.has(k)).map(([k, kind]) => (kind === 'file' ? fileCol(k, k) : textCol({ type: 'text', key: k }, k))),
  ];

  const cols: Col<SubRow>[] = [
    { key: 'reference', searchable: false, label: '#', render: (r) => <span dir="ltr" className={r.isRead ? '' : 'font-extrabold'}>{!r.isRead && <span className="me-1 inline-block h-2 w-2 rounded-full bg-red-600" />}{r.reference}</span>, text: (r) => r.reference },
    { key: 'form', label: L('النموذج', 'Form'), render: title, text: title },
    { key: 'applicantName', label: L('الاسم', 'Name'), render: (r) => r.applicantName ?? '—' },
    { key: 'applicantEmail', label: L('البريد', 'E-mail'), render: (r) => <span dir="ltr">{r.applicantEmail ?? '—'}</span> },
    ...questionCols,
    { key: 'context', searchable: false, label: L('مرتبط بـ', 'Linked to'), render: (r) => ctxText(r.context) || '—', text: (r) => ctxText(r.context) },
    { key: 'status', searchable: false, label: L('الحالة', 'Status'), render: (r) => { const s = stName(r.status, r.formId); return <span className="rounded px-1.5 py-0.5 text-[10px]" style={chip(s.color)}>{s.label}</span>; }, text: (r) => stName(r.status, r.formId).label },
    { key: 'category', searchable: false, label: L('التصنيف', 'Category'), render: (r) => catName(r.category, r.formId) || '—', text: (r) => catName(r.category, r.formId) },
    { key: 'createdAt', type: 'date', label: L('التاريخ', 'Date'), render: (r) => fmtDate(lang, r.createdAt, true), text: (r) => r.createdAt },
  ];

  if (slugs && !loaded) return <Center><Spinner /></Center>;
  if (slugs && forms.length === 0) return <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">{L('نموذج هذه الصفحة غير موجود. شغّل ترحيل قاعدة البيانات (migration:run) ثم أعد المحاولة.', 'The form of this page does not exist. Run the database migration (migration:run) and try again.')}</p>;
  return (
    <>
      <DataTable<SubRow>
        key={`${formId}|${idsParam}`} endpoint="/admin/forms/submissions" columns={cols} dateFilter refreshKey={key} exportable={mayOnForms(can, slugs, 'export')} exportName="form-submissions"
        baseParams={baseParams} onRows={onRows}
        filters={[
          { key: 'status', label: L('الحالة', 'Status'), options: [...statuses.values()].map((s) => ({ value: s.key, label: (lang === 'en' && s.en) || s.ar })) },
          { key: 'category', label: L('التصنيف', 'Category'), options: [...cats.values()].map((c) => ({ value: c.key, label: (lang === 'en' && c.en) || c.ar })) },
          { key: 'unread', label: L('القراءة', 'Read'), options: [{ value: 'true', label: L('غير مقروء فقط', 'Unread only') }] },
        ]}
        bulkDelete={{ path: '/admin/forms/submissions/bulk-delete', can: mayOnForms(can, slugs, 'delete') }}
        toolbar={(slugs && forms.length < 2) ? undefined : (
          <select className="rounded-lg border border-line bg-white px-2 py-1.5 text-sm" aria-label={L('النموذج', 'Form')} value={formId} onChange={(e) => setFormId(e.target.value)}>
            <option value="">{L('كل النماذج', 'All forms')}</option>{forms.map((f) => <option key={f.id} value={f.id}>{(lang === 'en' && f.titleEn) || f.titleAr}</option>)}
          </select>
        )}
        rowActions={(r) => <Button size="sm" variant="outline" onClick={() => setOpenId(r.id)}>{L('فتح', 'Open')}</Button>}
      />
      {openId !== null && <SubmissionDialog id={openId} onClose={() => setOpenId(null)} onChanged={() => setKey((k) => k + 1)} />}
      {preview && <FilePreviewModal files={preview.files} index={preview.index} onIndex={(i) => setPreview({ ...preview, index: i })} onClose={() => setPreview(null)} />}
    </>
  );
}

// ============================================================================================ backups
interface Backup { filesCount?: number; filesTotalBytes?: number; id: string; createdAt: string; trigger: string; by: string | null; ok: boolean; tables?: number; rows?: number; dbBytes?: number; filesFile?: string | null; filesBytes?: number; filesNote?: string; encrypted: boolean; durationMs: number }
interface BackupStatus { store?: 's3' | 'disk'; persistent?: boolean; dir: string; running: boolean; encrypted: boolean; automatic: boolean; intervalHours: number; keep: number; filesDriver: string }

type Kind = 'db' | 'files' | 'all';

export function BackupsAdmin() {
  const L = useL();
  const { lang } = useI18n();
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [data, setData] = useState<{ status: BackupStatus; data: Backup[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { api<{ status: BackupStatus; data: Backup[] }>('/admin/backups').then(setData).catch((e) => toast(e.message, 'err')); }, [toast]);
  useEffect(load, [load]);
  const create = async () => { setBusy(true); try { await api('/admin/backups', { method: 'POST' }); toast(L('تم إنشاء النسخة الاحتياطية', 'Backup created')); load(); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); } };
  // the download in progress (one per button): its button is disabled and says what is happening, with the bytes received so far
  const [dl, setDl] = useState<Record<string, number | null>>({});
  const [saved, setSaved] = useState<string[]>([]);
  const [asking, setAsking] = useState('');
  const [split, setSplit] = useState<{ id: string; kind: Kind; parts: number } | null>(null);
  const get = async (b: Backup, kind: Kind, part = 1, parts = 1) => {
    const k = `${b.id}:${kind}:${part}`;
    if (k in dl) return;
    setDl((d) => ({ ...d, [k]: 0 }));
    const done = () => setDl((d) => { const n = { ...d }; delete n[k]; return n; });
    const fileName = `${b.id}-${kind === 'all' ? 'full' : kind}${parts > 1 ? `-part${part}of${parts}` : ''}.zip`;
    try {
      const r = await downloadStream(`/admin/backups/${b.id}/${kind}`, { part }, fileName, (bytes) => setDl((d) => (k in d ? { ...d, [k]: bytes } : d)));
      if (r === 'saved') { setSaved((x) => [...x, k]); toast(L('تم حفظ الملف', 'File saved')); }
      else if (r === 'started') { toast(L('بدأ التنزيل: تابعه من قائمة تنزيلات المتصفح', 'Download started: follow it in your browser\'s downloads')); await new Promise((ok) => setTimeout(ok, 3000)); }
    } catch (e: any) { toast(e.message, 'err'); } finally { done(); }
  };
  /** files / both: ask how many parts first; one part downloads at once, several are listed to download one by one */
  const pick = async (b: Backup, kind: Kind) => {
    if (kind === 'db') return get(b, kind);
    setAsking(`${b.id}:${kind}`);
    try {
      const { parts } = await api<{ parts: number }>(`/admin/backups/${b.id}/plan`, { params: { kind }, cache: 'no-store' });
      if (parts > 1) setSplit({ id: b.id, kind, parts });
      else { setSplit(null); await get(b, kind); }
    } catch (e: any) { toast(e.message, 'err'); } finally { setAsking(''); }
  };
  /** a download button: while busy it is disabled and shows the megabytes received */
  const dlBtn = (b: Backup, kind: Kind, label: string, part = 1, parts = 1) => {
    const k = `${b.id}:${kind}:${part}`;
    const on = k in dl || (parts === 1 && asking === `${b.id}:${kind}`);
    return (
      <Button key={k} size="sm" variant="outline" disabled={on} aria-busy={on} onClick={() => (parts > 1 ? get(b, kind, part, parts) : pick(b, kind))}>
        {on ? <span className="inline-flex items-center gap-1.5"><Spinner />{L('جارٍ التنزيل…', 'Downloading…')}{dl[k] ? <span dir="ltr" className="text-[11px] text-gray-500">{kb(dl[k] as number)}</span> : null}</span> : `${saved.includes(k) ? '✓ ' : ''}${label}`}
      </Button>
    );
  };
  const del = async (b: Backup) => { if (!(await confirm({ danger: true, message: L('حذف هذه النسخة؟', 'Delete this backup?') }))) return; try { await api(`/admin/backups/${b.id}`, { method: 'DELETE' }); load(); } catch (e: any) { toast(e.message, 'err'); } };
  if (!data) return <Center><Spinner /></Center>;
  const st = data.status;
  return (
    <div className="space-y-4">
      {st.persistent === false && (
        <div role="alert" className="rounded-2xl bg-red-50 p-4 text-sm leading-7 text-red-800 ring-1 ring-red-200">
          <p className="font-bold">{L('⚠ النسخ الاحتياطية تُحفظ على قرص الحاوية المؤقت وتُمحى عند كل إعادة نشر أو إعادة تشغيل.', '⚠ Backups are stored on the container\'s temporary disk and are erased at every redeploy or restart.')}</p>
          <p>{L(`اربط Volume دائماً بالمسار ${st.dir} (أو غيّر BACKUP_DIR إلى مسار مربوط بـ Volume) ثم أعد التشغيل. نزّل نسخك الحالية الآن قبل ذلك.`, `Mount a persistent volume at ${st.dir} (or point BACKUP_DIR at a mounted volume) and restart. Download your current backups first.`)}</p>
        </div>
      )}
      {can('backups.create') && <Button disabled={busy || st.running} onClick={create}>{busy ? L('جارٍ النسخ…', 'Backing up…') : L('إنشاء نسخة احتياطية الآن', 'Back up now')}</Button>}
      {split && (() => {
        const b = data.data.find((x) => x.id === split.id);
        return b ? (
          <div className="rounded-2xl bg-primary/5 p-4 ring-1 ring-primary/20">
            <p className="mb-1 text-sm font-bold text-secondary">{split.kind === 'all' ? L('الاثنان معاً', 'Both') : L('الملفات فقط', 'Files only')} — <span dir="ltr">{b.id}</span></p>
            <p className="mb-3 text-xs leading-6 text-gray-600">{L('نزّل كل الأجزاء ثم فك ضغطها في المجلد نفسه. إذا انقطع جزء، أعد تنزيله وحده.', 'Download every part, then extract them all into the same folder. If a part is cut off, download only that part again.')}</p>
            <div className="flex flex-wrap gap-1.5">{Array.from({ length: split.parts }, (_, n) => dlBtn(b, split.kind, `${L('الجزء', 'Part')} ${n + 1}/${split.parts}`, n + 1, split.parts))}</div>
          </div>
        ) : null;
      })()}
      <div className="overflow-x-auto rounded-2xl ring-1 ring-line">
        <table className="w-full min-w-[46rem] text-sm">
          <thead className="bg-canvas text-xs text-gray-600"><tr><th className="p-3 text-start">{L('النسخة', 'Backup')}</th><th className="p-3 text-start">{L('التاريخ', 'Date')}</th><th className="p-3 text-start">{L('المحتوى', 'Content')}</th><th className="p-3 text-start">{L('الحجم', 'Size')}</th><th className="p-3" /></tr></thead>
          <tbody className="divide-y divide-line bg-white">
            {data.data.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-gray-500">{L('لا توجد نسخ', 'No backups yet')}</td></tr>}
            {data.data.map((b) => (
              <tr key={b.id}>
                <td className="p-3"><span dir="ltr" className="text-xs">{b.id}</span><br /><span className="text-xs text-gray-500">{b.trigger === 'manual' ? `${L('يدوي', 'Manual')}${b.by ? ` — ${b.by}` : ''}` : L('تلقائي', 'Automatic')}</span></td>
                <td className="p-3">{fmtDate(lang, b.createdAt, true)}</td>
                <td className="p-3 text-xs">{b.ok ? <>{b.tables} {L('جدول', 'tables')} · {b.rows} {L('سجل', 'rows')}{b.filesCount !== undefined ? ` · ${b.filesCount} ${L('ملف', 'files')}` : ''}</> : <span className="text-red-600">{L('فشلت', 'Failed')}</span>}</td>
                <td className="p-3 text-xs">{b.ok ? (() => {
                  // the real size: the database dump + every uploaded file the backup covers (measured when it was made)
                  const files = b.filesTotalBytes ?? b.filesBytes ?? 0;
                  return <><span className="block text-sm font-bold text-secondary" dir="ltr">{kb((b.dbBytes ?? 0) + files)}</span><span className="block text-gray-500">{L('قاعدة البيانات', 'Database')} {kb(b.dbBytes ?? 0)}{files > 0 ? ` + ${L('الملفات', 'files')} ${kb(files)}` : ''}</span></>;
                })() : '—'}</td>
                <td className="p-3"><span className="flex flex-wrap justify-end gap-1">
                  {b.ok && can('backups.download') && <>
                    {dlBtn(b, 'db', L('قاعدة البيانات فقط', 'Database only'))}
                    {dlBtn(b, 'files', L('الملفات فقط', 'Files only'))}
                    {dlBtn(b, 'all', L('الاثنان معاً', 'Both'))}
                  </>}
                  {can('backups.delete') && <Button size="sm" variant="danger" onClick={() => del(b)}>{L('حذف', 'Delete')}</Button>}
                </span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
