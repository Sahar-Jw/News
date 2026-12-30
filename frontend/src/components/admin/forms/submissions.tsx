'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { mayOnForms } from '@/lib/form-pages';
import { useI18n } from '@/lib/i18n';
import { fmtDate } from '@/lib/utils';
import { Button, Center, Spinner } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';
import { Col, DataTable } from '@/components/admin/data-table';
import { FieldDef } from '@/components/site/dynamic-form';
import { FileCell, FilePreviewModal, type SubFile } from '@/components/admin/submission-files';
import { type Status, type Cat, type FormDef, ctxText, chip, useL } from '@/components/admin/forms/shared';
import { AnswerCell } from '@/components/admin/forms/answer-cell';
import { type SubRow, SubmissionDialog } from '@/components/admin/forms/submission-dialog';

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
