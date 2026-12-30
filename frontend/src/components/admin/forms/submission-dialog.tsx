'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, download } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { mayOnForms, type SubAction } from '@/lib/form-pages';
import { useI18n } from '@/lib/i18n';
import { fmtDate } from '@/lib/utils';
import { Button, Center, Field, Modal, Spinner, inputCls } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';
import { useConfirm } from '@/components/ui/confirm';
import { FieldDef, isShown } from '@/components/site/dynamic-form';
import { FilePreviewModal, FileThumb, fileSize, type SubFile } from '@/components/admin/submission-files';
import { type Status, type Cat, ctxText, useL } from '@/components/admin/forms/shared';

export interface SubRow { cells?: Record<string, string>; files?: SubFile[]; filesHidden?: boolean; context: Record<string, any> | null; id: number; reference: string; formId: number; applicantName: string | null; applicantEmail: string | null; applicantPhone: string | null; status: string; category: string | null; isRead: boolean; createdAt: string; anonymizedAt: string | null; form: { id: number; titleAr: string; titleEn: string | null } | null }
export interface SubFull extends SubRow {
  fields: FieldDef[]; answers: Record<string, any>; statuses: Status[]; categories: Cat[]; staffNotes: string | null; filesHidden: boolean;
  files: { id: number; fieldKey: string; name: string; size: number; path: string }[];
  messages: { id: number; subject: string; body: string; delivered: boolean; createdAt: string; sentByName: string | null }[];
}

export function SubmissionDialog({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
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
