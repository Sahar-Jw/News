'use client';
import { listSpec } from '@/lib/list-fields';
import { useCallback, useEffect, useState } from 'react';
import { api, fileUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { HeroButtonsEditor } from '@/components/admin/hero-buttons-editor';
import { HomeOrderEditor, type OrderRow } from '@/components/admin/home-order-editor';
import { MailCheck } from '@/components/admin/mail-check';
import { ShortcutsEditor } from '@/components/admin/shortcuts-editor';
import { SettingControl, type AlbumOption, type StagedFiles } from '@/components/admin/setting-field-controls';
import { buildSectionLayout, type FieldItem, type SectionCardSpec, type SettingRow, type StructuredTabKey } from '@/lib/structured-settings-layout';
import { Button, Center, Field, Spinner } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';

function SectionCard({
  spec,
  ar,
  children,
}: {
  spec: SectionCardSpec;
  ar: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(spec.collapsible ? !!spec.defaultOpen : true);
  const imgUrl = spec.previewImageRow?.fileUrl && spec.previewImageRow.value ? fileUrl(spec.previewImageRow.fileUrl) : '';
  const previewTitle = String((ar ? spec.previewTitleRows?.ar?.value : spec.previewTitleRows?.en?.value) ?? spec.previewTitleRows?.ar?.value ?? '').trim();

  if (!spec.collapsible) {
    return (
      <section className="space-y-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-line md:p-5">
        <div>
          <h3 className="text-base font-bold text-secondary">{ar ? spec.titleAr : spec.titleEn}</h3>
          {(ar ? spec.hintAr : spec.hintEn) && <p className="mt-0.5 text-xs text-gray-500">{ar ? spec.hintAr : spec.hintEn}</p>}
        </div>
        {children}
      </section>
    );
  }

  return (
    <section className="overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line">
      <button
        type="button"
        onClick={() => setOpen((x) => !x)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-start transition hover:bg-gray-50 md:px-5"
      >
        <div className="flex min-w-0 items-center gap-3">
          {imgUrl && <img src={imgUrl} alt="" className="h-9 w-14 shrink-0 rounded-md border border-line object-cover" />}
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold text-secondary">{ar ? spec.titleAr : spec.titleEn}</h3>
            {previewTitle && <p className="truncate text-xs text-gray-500">{previewTitle}</p>}
          </div>
        </div>
        <span className="shrink-0 text-xs font-semibold text-primary">{open ? (ar ? 'إخفاء' : 'Hide') : (ar ? 'تعديل' : 'Edit')}</span>
      </button>
      {open && (
        <div className="space-y-3 border-t border-line p-4 md:p-5">
          {(ar ? spec.hintAr : spec.hintEn) && <p className="text-xs text-gray-500">{ar ? spec.hintAr : spec.hintEn}</p>}
          {children}
        </div>
      )}
    </section>
  );
}

/**
 * Inline bilingual settings screen: pairs Arabic & English inputs side by side, groups fields by visual section,
 * embeds companion editors (MailCheck, HeroButtonsEditor, ShortcutsEditor, HomeOrderEditor), and saves all edits together.
 */
export function StructuredSettings({ tabKey }: { tabKey: StructuredTabKey }) {
  const { lang } = useI18n();
  const { can } = useAuth();
  const toast = useToast();
  const ar = lang === 'ar';
  const editable = can('settings.update');

  const [rows, setRows] = useState<SettingRow[] | null>(null);
  const [albums, setAlbums] = useState<AlbumOption[] | null>(null);
  const [draft, setDraft] = useState<Record<number, unknown>>({});
  const [files, setFiles] = useState<StagedFiles>({});
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [loadErr, setLoadErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<{ data: SettingRow[] }>('/admin/settings', { params: { limit: 'all' }, cache: 'no-store' })
      .then(({ data }) => { setRows(data); setDraft({}); setFiles({}); setErrors({}); setLoadErr(''); })
      .catch((e: unknown) => setLoadErr(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => { setRows(null); load(); }, [load, tabKey]);

  useEffect(() => {
    if (tabKey !== 'media.kit' || !can('gallery.read')) { setAlbums(null); return; }
    api<{ data: AlbumOption[] }>('/admin/gallery', { params: { limit: 100 }, cache: 'no-store' })
      .then((res) => setAlbums(res.data ?? []))
      .catch(() => setAlbums(null));
  }, [tabKey, can]);

  if (loadErr) return <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{loadErr}</p>;
  if (!rows) return <Center><Spinner /></Center>;

  const rowMap = new Map(rows.map((r) => [r.id, r]));
  const { cards, orderRows } = buildSectionLayout(tabKey, rows);

  const valOf = (r: SettingRow) => (r.id in draft ? draft[r.id] : r.value ?? '');
  const setVal = (id: number, v: unknown) => setDraft((d) => ({ ...d, [id]: v }));
  const stageFile = (id: number, next: File | 'remove' | undefined) =>
    setFiles((x) => {
      if (next === undefined) { const { [id]: _, ...rest } = x; return rest; }
      return { ...x, [id]: next };
    });
  const setErr = (id: number, msg: string | undefined) =>
    setErrors((e) => {
      if (!msg) { const { [id]: _, ...rest } = e; return rest; }
      return { ...e, [id]: msg };
    });

  const dirty = Object.keys(draft).length + Object.keys(files).length > 0;
  const hasErrors = Object.keys(errors).length > 0;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editable || busy || !dirty) return;
    if (hasErrors) {
      toast(Object.values(errors)[0], 'err');
      return;
    }
    setBusy(true);
    try {
      for (const [idStr, v] of Object.entries(draft)) {
        const id = Number(idStr);
        const row = rowMap.get(id);
        if (!row) continue;
        const payload = row.valueType === 'boolean'
          ? v === true || v === 'true'
          : typeof v === 'string' && v.trim() === ''
            ? null
            : v;
        await api(`/admin/settings/${id}`, { method: 'PATCH', body: { value: payload } });
      }
      for (const [idStr, f] of Object.entries(files)) {
        const id = Number(idStr);
        const row = rowMap.get(id);
        if (!row) continue;
        if (f === 'remove') await api(`/admin/settings/${id}`, { method: 'PATCH', body: { value: null } });
        else {
          const fd = new FormData();
          fd.set('file', f);
          await api(`/admin/settings/${id}/file`, { method: 'POST', form: fd });
        }
      }
      toast(ar ? 'تم حفظ التغييرات' : 'Changes saved');
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : String(err), 'err');
    } finally {
      setBusy(false);
    }
  };

  const renderItem = (item: FieldItem) => {
    if (item.kind === 'pair') {
      const label = ar ? item.labelAr : item.labelEn;
      return (
        <div key={item.baseKey} className="space-y-1.5 rounded-xl border border-line/70 bg-gray-50/40 p-3">
          <div className="text-xs font-bold text-secondary">{label}</div>
          <div className="grid gap-3 md:grid-cols-2">
            <Field plain={!!listSpec(item.ar.category, item.ar.key)} label={ar ? 'العربية' : 'Arabic'} error={errors[item.ar.id]}>
              <SettingControl
                row={item.ar}
                value={valOf(item.ar)}
                stagedFile={files[item.ar.id]}
                albums={albums}
                disabled={!editable || busy}
                ar={ar}
                dir="rtl"
                label={`${label} (AR)`}
                error={errors[item.ar.id]}
                onChange={(v) => setVal(item.ar.id, v)}
                onStageFile={(f) => stageFile(item.ar.id, f)}
                onError={(m) => setErr(item.ar.id, m)}
              />
            </Field>
            <Field plain={!!listSpec(item.en.category, item.en.key)} label={ar ? 'الإنجليزية' : 'English'} error={errors[item.en.id]}>
              <SettingControl
                row={item.en}
                value={valOf(item.en)}
                stagedFile={files[item.en.id]}
                albums={albums}
                disabled={!editable || busy}
                ar={ar}
                dir="ltr"
                label={`${label} (EN)`}
                error={errors[item.en.id]}
                onChange={(v) => setVal(item.en.id, v)}
                onStageFile={(f) => stageFile(item.en.id, f)}
                onError={(m) => setErr(item.en.id, m)}
              />
            </Field>
          </div>
        </div>
      );
    }

    const r = item.row;
    const label = ar ? item.labelAr : item.labelEn;
    return (
      <Field key={r.id} plain={!!listSpec(r.category, r.key)} label={label} error={r.valueType !== 'file' && r.valueType !== 'number' ? errors[r.id] : undefined}>
        <SettingControl
          row={r}
          value={valOf(r)}
          stagedFile={files[r.id]}
          albums={albums}
          disabled={!editable || busy}
          ar={ar}
          label={label}
          error={errors[r.id]}
          onChange={(v) => setVal(r.id, v)}
          onStageFile={(f) => stageFile(r.id, f)}
          onError={(m) => setErr(r.id, m)}
        />
      </Field>
    );
  };

  return (
    <div className="space-y-5">
      {tabKey === 'identity.mail' && <MailCheck />}

      {tabKey === 'home.shortcuts' && <ShortcutsEditor />}

      {tabKey === 'home.sections' && orderRows.length > 0 && (
        <section className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-line md:p-5">
          <HomeOrderEditor rows={orderRows as OrderRow[]} onChanged={load} />
        </section>
      )}

      {cards.length > 0 && (
        <form onSubmit={save} className="space-y-4">
          {cards.map((spec) => (
            <SectionCard key={spec.id} spec={spec} ar={ar}>
              {spec.items.map(renderItem)}
            </SectionCard>
          ))}

          {editable ? (
            <div className="sticky bottom-3 z-10 flex items-center justify-end gap-3 rounded-2xl bg-white/95 px-4 py-3 shadow-card ring-1 ring-line backdrop-blur">
              {dirty && <span className="text-xs font-medium text-amber-700">{ar ? 'لديك تعديلات غير محفوظة' : 'You have unsaved changes'}</span>}
              <Button disabled={busy || !dirty}>{busy ? (ar ? 'جارٍ الحفظ…' : 'Saving…') : (ar ? 'حفظ التغييرات' : 'Save changes')}</Button>
            </div>
          ) : (
            <p className="text-xs text-gray-500">{ar ? 'للعرض فقط — تحتاج صلاحية تعديل الإعدادات لحفظ التغييرات.' : 'Read-only view — settings update permission is required to save changes.'}</p>
          )}
        </form>
      )}

      {tabKey === 'home.hero' && <HeroButtonsEditor />}
    </div>
  );
}
