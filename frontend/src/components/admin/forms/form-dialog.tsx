'use client';
import { useMemo, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Button, Modal } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';
import { DynamicForm, FieldDef, PublicForm } from '@/components/site/dynamic-form';
import { type FormDef, useL } from '@/components/admin/forms/shared';
import { problems } from '@/components/admin/forms/field-rules';
import { FieldEditor } from '@/components/admin/forms/field-editor';

// ============================================================================================ edit dialog: inputs + live form
/** The two things a manager does with a form: change its inputs, and try it (fill it in and send it) exactly as a visitor sees it. */
export function FormDialog({ initial, onClose, onSaved }: { initial: FormDef; onClose: () => void; onSaved: () => void }) {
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
