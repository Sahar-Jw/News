'use client';
import { useI18n } from '@/lib/i18n';
import { Button, inputCls } from '@/components/ui/ui';
import { useConfirm } from '@/components/ui/confirm';
import { FieldDef, FieldOption } from '@/components/site/dynamic-form';
import { tr } from '@/lib/lang';
import { useL, LAYOUT_TYPES } from '@/components/admin/forms/shared';
import type { EditorField } from '@/components/admin/forms/window-fields';
import { TYPES, move, OPTION_TYPES, IDENTITY_ROLE_TYPES, tidy, optNum, AUTO_CHECKED } from '@/components/admin/forms/field-rules';

/** Add, delete and edit the inputs of a form; each input has a type, a label (Arabic / English), required or not, and its options when it is a choice. */
export function FieldEditor({ fields, onChange, errors = {}, serverErrors = {}, showErrors = false }: { fields: EditorField[]; onChange: (f: EditorField[]) => void; /** what is wrong, per input key (shown once a save was tried) */ errors?: Record<string, string[]>; /** what the server refused, per input key */ serverErrors?: Record<string, string>; showErrors?: boolean }) {
  const L = useL();
  const confirm = useConfirm();
  const { lang } = useI18n();
  const set = (next: EditorField[]) => onChange(tidy(next));
  const upd = (i: number, p: Partial<EditorField>) => set(fields.map((f, j) => (j === i ? { ...f, ...p } : f)));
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
        const emptyLabel = showErrors && !f.builtin && !f.labelAr.trim();
        if (f.builtin) return (
          <div key={f.key} data-input-card={f.key} className={`space-y-2 rounded-2xl border border-line p-3 ${f.hidden ? 'bg-canvas opacity-70' : 'bg-white'}`}>
            <div className="grid gap-2 sm:grid-cols-[11rem_1fr_1fr_auto]">
              <select className={inputCls} aria-label={L('نوع الحقل', 'Input type')} value={f.type} disabled title={L('نوع هذا الحقل ثابت لأن بياناته محفوظة في السجل', 'The type of this input is fixed: the record stores it')}>
                {TYPES.map((t) => <option key={t[0]} value={t[0]}>{t[lang === 'ar' ? 1 : 2]}</option>)}
              </select>
              <input dir="rtl" className={inputCls} placeholder={f.defaultAr} aria-label={L('العنوان بالعربية', 'Label (Arabic)')} value={f.labelAr} maxLength={120} onChange={(e) => upd(i, { labelAr: e.target.value })} />
              <input dir="ltr" className={inputCls} placeholder={f.defaultEn} aria-label={L('العنوان بالإنكليزية', 'Label (English)')} value={f.labelEn ?? ''} maxLength={120} onChange={(e) => upd(i, { labelEn: e.target.value })} />
              <span className="flex items-center gap-1">
                <Button size="sm" variant="ghost" type="button" aria-label={L('نقل للأعلى', 'Move up')} onClick={() => set(move(fields, i, -1))}>↑</Button>
                <Button size="sm" variant="ghost" type="button" aria-label={L('نقل للأسفل', 'Move down')} onClick={() => set(move(fields, i, 1))}>↓</Button>
                {f.hidden
                  ? <Button size="sm" variant="outline" type="button" onClick={() => upd(i, { hidden: false })}>{L('استرجاع', 'Restore')}</Button>
                  : <Button size="sm" variant="danger" type="button" disabled={f.locked} title={f.locked ? L('لا يمكن حفظ السجل دون هذا الحقل', 'The record cannot be saved without this input') : undefined} onClick={() => upd(i, { hidden: true })}>{L('حذف', 'Delete')}</Button>}
              </span>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.locked || !!f.required} disabled={f.locked || !f.requirable} onChange={(e) => upd(i, { required: e.target.checked })} />{L('مطلوب', 'Required')}</label>
          </div>
        );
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
