'use client';
import { WindowRules } from '@/components/admin/window-rules';
import { ExtraFields } from '@/components/admin/extra-fields';
import { TIER_AMOUNT, type ListPart } from '@/lib/list-fields';
import { ListField } from '@/components/ui/list-field';
import Link from 'next/link';
import { UL } from '@/lib/upload-limits';
import { useEffect, useMemo, useState } from 'react';
import { api, fileUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Button, Field, Modal, Spinner, inputCls } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';
import { PageSelect } from '@/components/admin/page-select';
import { Col, DataTable } from '@/components/admin/data-table';
import { RequirePerm } from '@/components/admin/guard';
import { SERVICE_KINDS } from '@/components/site/services-shared';

type Text = 'nameEn' | 'descriptionAr' | 'descriptionEn' | 'audienceAr' | 'audienceEn' | 'documentsAr' | 'documentsEn' | 'stepsAr' | 'stepsEn' | 'locationAr' | 'locationEn' | 'departmentAr' | 'departmentEn' | 'departmentUrl' | 'formUrl' | 'durationAr' | 'durationEn' | 'feeAr' | 'feeEn' | 'feeTiersAr' | 'feeTiersEn' | 'notesAr' | 'notesEn';
type Fields = Record<Text, string>;
interface Row extends Fields { id: number; kind: string; nameAr: string; sortOrder: number; isActive: boolean; imageUrl: string | null; imageUrls?: string[]; formFileUrl: string | null }
interface Draft extends Fields { id?: number; kind: string; nameAr: string; sortOrder: string; isActive: boolean; imageUrl: string | null; imageUrls: string[]; formFileUrl: string | null; removeForm: boolean }

const TEXT: Text[] = ['nameEn', 'descriptionAr', 'descriptionEn', 'audienceAr', 'audienceEn', 'documentsAr', 'documentsEn', 'stepsAr', 'stepsEn', 'locationAr', 'locationEn', 'departmentAr', 'departmentEn', 'departmentUrl', 'formUrl', 'durationAr', 'durationEn', 'feeAr', 'feeEn', 'feeTiersAr', 'feeTiersEn', 'notesAr', 'notesEn'];
const blank = (): Fields => Object.fromEntries(TEXT.map((k) => [k, ''])) as Fields;
const EMPTY: Draft = { ...blank(), kind: 'other', nameAr: '', sortOrder: '0', isActive: true, imageUrl: null, imageUrls: [], formFileUrl: null, removeForm: false };

/** The values of a saved service, as the form shows them. */
export type ServiceValues = Partial<Fields> & { kind?: string; nameAr?: string; sortOrder?: string; isActive?: boolean; imageUrl?: string | null; imageUrls?: string[]; formFileUrl?: string | null };
/** Lets another page use this very form with its own storage (the Women Business Committee). `initial` = editing an existing service. */
export interface ServiceStore { title: string; initial?: ServiceValues; save: (form: FormData) => Promise<void> }
const draftOf = (v: ServiceValues): Draft => {
  const imageUrls = v.imageUrls ?? (v.imageUrl ? [v.imageUrl] : []);
  return { ...EMPTY, ...(Object.fromEntries(TEXT.map((k) => [k, v[k] ?? ''])) as Fields), kind: v.kind || EMPTY.kind, nameAr: v.nameAr ?? '', sortOrder: v.sortOrder || '0', isActive: v.isActive ?? true, imageUrl: v.imageUrl ?? imageUrls[0] ?? null, imageUrls, formFileUrl: v.formFileUrl ?? null };
};

/**
 * The add / edit window of one service. Used by the Settings table and by the public One-Stop page (so a manager does not have
 * to leave the page). Give `id` to edit (loaded here); without it a new service is added. Errors show under each field.
 */
export function ServiceDialog({ id, defaultKind, hideKind, store, onClose, onSaved }: { store?: ServiceStore; id?: number; /** the type a NEW service starts with (e.g. "membership" when added from the Membership page) */ defaultKind?: string; /** omit the kind selector when only one kind applies (e.g. Women Membership) */ hideKind?: boolean; onClose: () => void; onSaved: () => void }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const initialDraft = id ? null : store?.initial ? draftOf({ ...store.initial, kind: hideKind ? (defaultKind ?? 'membership') : store.initial.kind }) : { ...EMPTY, kind: defaultKind ?? EMPTY.kind };
  const [draft, setDraft] = useState<Draft | null>(initialDraft);
  const editing = !!id || !!store?.initial;
  const [savedImages, setSavedImages] = useState<string[]>(initialDraft?.imageUrls ?? []);
  const [images, setImages] = useState<File[]>([]);
  const previews = useMemo(() => images.map((f) => URL.createObjectURL(f)), [images]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);
  const [formFile, setFormFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Partial<Record<'nameAr' | 'sortOrder' | 'image' | 'feeTiersAr' | 'feeTiersEn', string>>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    api<Row>(`/admin/services/${id}`)
      .then((r) => {
        const imageUrls = r.imageUrls ?? (r.imageUrl ? [r.imageUrl] : []);
        setSavedImages(imageUrls);
        setDraft({ ...(Object.fromEntries(TEXT.map((k) => [k, r[k] ?? ''])) as Fields), id: r.id, kind: r.kind, nameAr: r.nameAr, sortOrder: String(r.sortOrder), isActive: r.isActive, imageUrl: r.imageUrl, imageUrls, formFileUrl: r.formFileUrl ?? null, removeForm: false });
      })
      .catch((e) => { toast(e.message, 'err'); onClose(); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const hasFile = !!draft && (!!formFile || (!!draft.formFileUrl && !draft.removeForm));
  const up = (patch: Partial<Draft>) => draft && setDraft({ ...draft, ...patch });

  const pickImages = (files: FileList | null) => {
    if (!files || !draft) return;
    const picked = Array.from(files);
    if (picked.some((f) => !/^image\/(jpeg|png|webp)$/.test(f.type))) return setErrors((e) => ({ ...e, image: t('svc.imageType') }));
    if (picked.some((f) => f.size > UL.imageBytes)) return setErrors((e) => ({ ...e, image: t('ul.imageBig') }));
    if (!store && draft.imageUrls.length + images.length + picked.length > UL.maxImages) {
      const message = lang === 'ar' ? `الحد الأقصى ${UL.maxImages} صورة لكل خدمة.` : `Maximum ${UL.maxImages} images per service.`;
      return setErrors((e) => ({ ...e, image: message }));
    }
    setErrors((e) => ({ ...e, image: undefined }));
    setImages((current) => store ? [picked[0]] : [...current, ...picked]);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const err: typeof errors = {};
    if (draft.nameAr.trim().length < 2) err.nameAr = t('svc.nameRequired');
    const order = Number(draft.sortOrder);
    if (draft.sortOrder.trim() === '' || !Number.isInteger(order) || order < 0 || order > 100000) err.sortOrder = t('svc.orderInvalid');
    // price levels: every filled line must be "level name | amount"
    for (const k of ['feeTiersAr', 'feeTiersEn'] as const) {
      if (draft[k].split(/\r?\n/).some((l) => l.trim() && !/^[^|]+\|[^|]+$/.test(l.trim()))) err[k] = t('svc.tiersInvalid');
    }
    setErrors(err);
    if (Object.keys(err).length) return;
    const fd = new FormData();
    fd.set('kind', hideKind ? (defaultKind ?? 'membership') : draft.kind); fd.set('nameAr', draft.nameAr.trim()); fd.set('sortOrder', String(order)); fd.set('isActive', String(draft.isActive));
    for (const k of TEXT) fd.set(k, draft[k].trim());
    if (editing && store) fd.set('removeImage', String(savedImages.length > 0 && draft.imageUrls.length === 0));
    if (store) {
      if (images[0]) fd.set('image', images[0]);
    } else {
      images.forEach((image) => fd.append('images', image));
      if (editing) {
        const indexes = draft.imageUrls.map((url) => savedImages.indexOf(url)).filter((index) => index >= 0);
        fd.set('keepImageIndexes', indexes.join(','));
      }
    }
    if (formFile) fd.set('form', formFile);
    if (editing) fd.set('removeForm', String(draft.removeForm));
    setBusy(true);
    try {
      if (store) await store.save(fd);
      else await api(draft.id ? `/admin/services/${draft.id}` : '/admin/services', { method: draft.id ? 'PATCH' : 'POST', form: fd });
      toast(t('app.saved'));
      onSaved();
      onClose();
    } catch (e2: any) { toast(e2.message, 'err'); }
    finally { setBusy(false); }
  };

  const pair = (label: string, a: Text, b: Text, opts: { area?: boolean; max: number; hint?: string; errors?: [string | undefined, string | undefined]; list?: boolean; parts?: ListPart[] }) => draft && (
    <>
      <Field plain={opts.list} label={t(label + 'Ar')} hint={opts.hint} error={opts.errors?.[0]}>
        {opts.list ? <ListField key={`${draft.id}-${a}`} label={t(label + 'Ar')} dir="rtl" parts={opts.parts} maxLength={opts.max} value={draft[a]} onChange={(v) => up({ [a]: v })} />
          : opts.area ? <textarea rows={4} maxLength={opts.max} dir="rtl" className={inputCls} value={draft[a]} onChange={(e) => up({ [a]: e.target.value })} /> : <input maxLength={opts.max} dir="rtl" className={inputCls} value={draft[a]} onChange={(e) => up({ [a]: e.target.value })} />}
      </Field>
      <Field plain={opts.list} label={t(label + 'En')} hint={opts.hint} error={opts.errors?.[1]}>
        {opts.list ? <ListField key={`${draft.id}-${b}`} label={t(label + 'En')} dir="ltr" parts={opts.parts} maxLength={opts.max} value={draft[b]} onChange={(v) => up({ [b]: v })} />
          : opts.area ? <textarea rows={4} maxLength={opts.max} dir="ltr" className={inputCls} value={draft[b]} onChange={(e) => up({ [b]: e.target.value })} /> : <input maxLength={opts.max} dir="ltr" className={inputCls} value={draft[b]} onChange={(e) => up({ [b]: e.target.value })} />}
      </Field>
    </>
  );


  return (
    <Modal open onClose={onClose} title={store?.title ?? (editing ? t('svc.edit') : t('svc.add'))} wide brand={!!store}>
      {!draft ? <div className="flex justify-center py-10"><Spinner /></div> : (
          <WindowRules form="service"><form onSubmit={save} noValidate className="space-y-3">
            <div className="grid gap-3 md:grid-cols-2">
              {!hideKind && (
                <Field label={t('svc.kind')}>
                  <select className={inputCls} value={draft.kind} onChange={(e) => up({ kind: e.target.value })}>{SERVICE_KINDS.map((k) => <option key={k} value={k}>{t(`svc.kind.${k}`)}</option>)}</select>
                </Field>
              )}
              <label className={`flex items-center gap-2 self-end pb-2 text-sm ${hideKind ? 'md:col-span-2' : ''}`}><input type="checkbox" checked={draft.isActive} onChange={(e) => up({ isActive: e.target.checked })} />{t('faq.active')}</label>
              <Field label={t('svc.nameAr')} error={errors.nameAr}><input maxLength={255} dir="rtl" aria-invalid={!!errors.nameAr} className={`${inputCls} ${errors.nameAr ? 'border-red-500' : ''}`} value={draft.nameAr} onChange={(e) => up({ nameAr: e.target.value })} /></Field>
              <Field label={t('svc.nameEn')} hint={t('faq.hint')}><input maxLength={255} dir="ltr" className={inputCls} value={draft.nameEn} onChange={(e) => up({ nameEn: e.target.value })} /></Field>
              {pair('svc.desc', 'descriptionAr', 'descriptionEn', { area: true, max: 5000 })}
              {pair('svc.audience', 'audienceAr', 'audienceEn', { max: 500 })}
              {pair('svc.documents', 'documentsAr', 'documentsEn', { list: true, max: 3000 })}
              {pair('svc.steps', 'stepsAr', 'stepsEn', { list: true, max: 3000 })}
              {pair('svc.location', 'locationAr', 'locationEn', { max: 255 })}
              {pair('svc.department', 'departmentAr', 'departmentEn', { max: 150 })}
              <Field label={t('svc.deptUrl')} hint={t('svc.deptUrlHint')}><PageSelect label={t('svc.deptUrl')} value={draft.departmentUrl} onChange={(v) => up({ departmentUrl: v })} /></Field>
              <Field label={t('svc.link')} hint={hasFile ? undefined : t('svc.linkHint')}>
                {hasFile ? <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">{t('svc.linkFileNote')}</p> : <PageSelect label={t('svc.link')} value={draft.formUrl} onChange={(v) => up({ formUrl: v })} />}
              </Field>
              {pair('svc.duration', 'durationAr', 'durationEn', { max: 100 })}
              {pair('svc.fee', 'feeAr', 'feeEn', { max: 150, hint: t('svc.feeHint') })}
              {pair('svc.feeTiers', 'feeTiersAr', 'feeTiersEn', { list: true, parts: TIER_AMOUNT, max: 1500, errors: [errors.feeTiersAr, errors.feeTiersEn] })}
              {pair('svc.notes', 'notesAr', 'notesEn', { list: true, max: 2000 })}
              <div className="md:col-span-2">
                <Field label={t('svc.formFile')} hint={t('svc.formFileHint')}>
                  <input type="file" accept=".pdf,.doc,.docx,application/pdf" className={inputCls} onChange={(e) => { setFormFile(e.target.files?.[0] ?? null); e.target.value = ''; }} />
                </Field>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-sm">
                  {formFile && <span className="rounded bg-emerald-50 px-2 py-1 text-emerald-700">{formFile.name}</span>}
                  {!formFile && draft.formFileUrl && !draft.removeForm && <a href={fileUrl(draft.formFileUrl)} target="_blank" rel="noreferrer" className="text-primary underline">{t('svc.formFileCurrent')}</a>}
                  {!formFile && draft.formFileUrl && <label className="flex items-center gap-2"><input type="checkbox" checked={draft.removeForm} onChange={(e) => up({ removeForm: e.target.checked })} />{t('svc.removeForm')}</label>}
                </div>
              </div>
              <Field label={t('svc.order')} error={errors.sortOrder}><input inputMode="numeric" dir="ltr" aria-invalid={!!errors.sortOrder} className={`${inputCls} ${errors.sortOrder ? 'border-red-500' : ''}`} value={draft.sortOrder} onChange={(e) => up({ sortOrder: e.target.value })} /></Field>
            </div>
            <Field label={t('svc.image')} error={errors.image}>
              <input type="file" multiple={!store} accept="image/jpeg,image/png,image/webp" className={inputCls} onChange={(e) => { pickImages(e.target.files); e.target.value = ''; }} />
            </Field>
            {(() => {
              // a single-picture store shows the new pick in place of the saved one
              const kept = store && images.length ? [] : draft.imageUrls;
              const tiles = [
                ...kept.map((url) => ({ key: url, src: fileUrl(url, 320), remove: () => { const next = draft.imageUrls.filter((x) => x !== url); up({ imageUrls: next, imageUrl: next[0] ?? null }); } })),
                ...images.map((f, i) => ({ key: `${f.name}-${i}`, src: previews[i], remove: () => setImages((c) => c.filter((_, n) => n !== i)) })),
              ];
              return tiles.length > 0 && (
                <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {tiles.map((x, i) => (
                    <li key={x.key} className="relative overflow-hidden rounded-xl border border-line bg-gray-50">
                      <img src={x.src} alt="" className="aspect-[4/3] w-full object-contain" />
                      {i === 0 && tiles.length > 1 && <span className="absolute bottom-1 start-1 rounded bg-secondary/80 px-1.5 text-[11px] font-bold text-white">{lang === 'ar' ? 'الغلاف' : 'Cover'}</span>}
                      <button type="button" onClick={x.remove} aria-label={t('svc.removeImage')} title={t('svc.removeImage')} className="absolute end-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-white text-base font-bold text-red-600 shadow ring-1 ring-line hover:bg-red-50">×</button>
                    </li>
                  ))}
                </ul>
              );
            })()}
            {!store && <ExtraFields form="service" id={draft.id} />}
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>{t('app.cancel')}</Button><Button disabled={busy}>{t('app.save')}</Button></div>
          </form></WindowRules>
      )}
    </Modal>
  );
}

const MEMBERSHIP_ONLY = { kind: 'membership' }; // one fixed object: a new one on every render would reload the table endlessly

/** Chamber services (feeds the One-Stop page and, later, the Services page). With `kind` (the Membership page) only the membership services are listed and added. */
export function ServicesAdmin({ kind }: { kind?: 'membership' }) {
  const { t, lang, href } = useI18n();
  const { can } = useAuth();
  const toast = useToast();
  const [dialog, setDialog] = useState<{ id?: number } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ row: Row; reload: () => void } | null>(null);
  const [key, setKey] = useState(0);

  const yn = (on: boolean) => <span className={`rounded px-1.5 py-0.5 text-[10px] ${on ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>{t(on ? 'sub.yes' : 'sub.no')}</span>;
  const inLang = (ar?: string | null, en?: string | null) => (lang === 'en' ? en || ar : ar || en) ?? '';
  const cols: Col<Row>[] = [
    { key: 'nameAr', label: t('svc.nameAr') },
    { key: 'nameEn', label: t('svc.nameEn') },
    ...(kind ? [] : [{ key: 'kind', searchable: false, label: t('svc.kind'), render: (r: Row) => t(`svc.kind.${r.kind}`), text: (r: Row) => t(`svc.kind.${r.kind}`) }]),
    { key: 'departmentAr', label: t('svc.department'), render: (r: Row) => inLang(r.departmentAr, r.departmentEn), text: (r: Row) => inLang(r.departmentAr, r.departmentEn) },
    { key: 'feeAr', label: t('svc.fee'), render: (r: Row) => inLang(r.feeAr, r.feeEn), text: (r: Row) => inLang(r.feeAr, r.feeEn) },
    { key: 'isActive', searchable: false, label: t('faq.active'), render: (r) => yn(r.isActive), text: (r) => t(r.isActive ? 'sub.yes' : 'sub.no') },
  ];

  const remove = async () => {
    if (!deleteTarget) return;
    try {
      await api(`/admin/services/${deleteTarget.row.id}`, { method: 'DELETE' });
      toast(t('app.deleted'));
      deleteTarget.reload();
      setDeleteTarget(null);
    } catch (e2: any) { toast(e2.message, 'err'); }
  };

  return (
    <RequirePerm any={['services.read']}>
      <h1 className="mb-4 text-2xl font-bold">{t('adm.services')}</h1>
      <DataTable<Row>
        endpoint="/admin/services" extras={['service']}
        baseParams={kind ? MEMBERSHIP_ONLY : undefined}
        columns={cols}
        filters={[
          { key: 'status', label: t('svc.f.status'), options: [{ value: 'active', label: t('svc.f.active') }, { value: 'hidden', label: t('svc.f.hidden') }] },
        ]}
        refreshKey={key}
        exportable={false}
        bulkDelete={{ path: '/admin/services/bulk-delete', can: can('services.delete') }}
        toolbar={can('services.create') && <Button onClick={() => setDialog({})}>＋ {t('svc.add')}</Button>}
        rowActions={(r, reload) => (
          <div className="flex gap-1">
            <Link href={href(`/services/${r.id}`)} target="_blank" className="rounded-lg border px-2.5 py-1 text-xs hover:bg-gray-50">{t('pg.view')}</Link>
            {can('services.update') && <Button size="sm" variant="outline" onClick={() => setDialog({ id: r.id })}>{t('app.edit')}</Button>}
            {can('services.delete') && <Button size="sm" variant="ghost" className="text-red-600" aria-label={t('app.delete')} onClick={() => setDeleteTarget({ row: r, reload })}>✕</Button>}
          </div>
        )}
      />
      {dialog && <ServiceDialog key={dialog.id ?? 'new'} id={dialog.id} defaultKind={kind} hideKind={!!kind} onClose={() => setDialog(null)} onSaved={() => setKey((k) => k + 1)} />}
      <Modal open={!!deleteTarget} onClose={() => setDeleteTarget(null)} title={t('app.confirm')}>
        <p className="mb-5">{t('tbl.confirmDelete')}</p>
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>{t('app.cancel')}</Button><Button type="button" variant="danger" onClick={remove}>{t('app.delete')}</Button></div>
      </Modal>
    </RequirePerm>
  );
}
