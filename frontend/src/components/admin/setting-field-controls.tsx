'use client';
import { listSpec } from '@/lib/list-fields';
import { ListField } from '@/components/ui/list-field';
import { useEffect, useState } from 'react';
import { fileUrl } from '@/lib/api';
import { HERO_SIZE, heroSizeProblem, readImageSize } from '@/lib/hero-size';
import { UL } from '@/lib/upload-limits';
import { UPLOAD_BOUNDS, type SettingRow } from '@/lib/structured-settings-layout';
import { PageSelect } from '@/components/admin/page-select';
import { Button, inputCls } from '@/components/ui/ui';

export type StagedFiles = Record<number, File | 'remove'>;

export interface AlbumOption {
  id: number;
  titleAr: string;
  titleEn: string | null;
}

const isPdfRow = (r: SettingRow) => (r.category === 'media' && r.key === 'kit_identity_file') || String(r.value ?? '').toLowerCase().endsWith('.pdf');
const isHeroBannerRow = (r: SettingRow) => (r.category === 'hero' && /_image$/.test(r.key)) || (r.category === 'women' && /^hero_/.test(r.key));
const isLinkPickerKey = (r: SettingRow) => r.key === 'link' || /_link$/.test(r.key);
const isDateKey = (r: SettingRow) => /^(notice_from|notice_to)$/.test(r.key) || /_(date|from|to)$/.test(r.key);
const isTextAreaKey = (r: SettingRow) =>
  /(description|desc|summary|word|subtitle|intro|about|vision|mission|goals|structure|how|purpose|entrepreneurs|opportunities|hours|address|notice|services|notes|phones|footer_text)(?:_|$)/.test(r.key)
  || String(r.value ?? '').length > 90
  || String(r.value ?? '').includes('\n');

/** Manages object-URL previews safely and validates image dimensions / file types & sizes before staging. */
export function SettingFileControl({
  row,
  staged,
  disabled,
  ar,
  label,
  onStage,
  onError,
  error,
}: {
  row: SettingRow;
  staged: File | 'remove' | undefined;
  disabled: boolean;
  ar: boolean;
  label: string;
  onStage: (next: File | 'remove' | undefined) => void;
  onError: (msg: string | undefined) => void;
  error?: string;
}) {
  const [objectUrl, setObjectUrl] = useState<string>('');
  useEffect(() => {
    if (!staged || staged === 'remove') { setObjectUrl(''); return; }
    const u = URL.createObjectURL(staged);
    setObjectUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [staged]);

  const pdf = isPdfRow(row);
  const hero = !pdf && isHeroBannerRow(row);
  const favicon = row.key === 'favicon';
  const accept = pdf
    ? 'application/pdf'
    : favicon
      ? 'image/png,image/x-icon,image/vnd.microsoft.icon,image/svg+xml,image/jpeg,image/webp'
      : 'image/png,image/jpeg,image/webp,image/gif';

  const hasSaved = Boolean(row.fileUrl && row.value);
  const savedUrl = hasSaved && staged !== 'remove' ? fileUrl(row.fileUrl!) : '';
  const preview = staged && staged !== 'remove' ? objectUrl : savedUrl;

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (pdf) {
      if (file.type !== 'application/pdf') {
        onError(ar ? 'يجب اختيار ملف PDF فقط' : 'Please select a PDF file only');
        return;
      }
      if (file.size > UL.pdfBytes) {
        onError(ar ? `الحد الأقصى لحجم PDF هو ${UL.pdfMb} MB` : `Maximum PDF size is ${UL.pdfMb} MB`);
        return;
      }
      onError(undefined);
      onStage(file);
      return;
    }

    if (file.size > UL.imageBytes) {
      onError(ar ? `الحد الأقصى لحجم الصورة هو ${UL.imageMb} MB` : `Maximum image size is ${UL.imageMb} MB`);
      return;
    }
    if (hero) {
      const dims = await readImageSize(file);
      const prob = dims ? heroSizeProblem(dims) : null;
      if (prob === 'tooSmall') {
        onError(ar ? `العرض أقل من ${HERO_SIZE.minW}px (الموصى به ${HERO_SIZE.w}×${HERO_SIZE.h})` : `Width is under ${HERO_SIZE.minW}px (recommended ${HERO_SIZE.w}×${HERO_SIZE.h})`);
        return;
      }
      if (prob === 'badRatio') {
        onError(ar ? `نسبة الأبعاد غير مناسبة لشريط العرض (${HERO_SIZE.w}×${HERO_SIZE.h})` : `Aspect ratio does not match the wide banner (${HERO_SIZE.w}×${HERO_SIZE.h})`);
        return;
      }
    }
    onError(undefined);
    onStage(file);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-3">
        {pdf ? (
          preview ? (
            <a href={preview} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-gray-50 px-3 py-2 text-xs font-semibold text-primary hover:underline">
              <span>PDF</span>
              <span>{staged && staged !== 'remove' ? staged.name : String(row.value || (ar ? 'عرض الملف' : 'Open PDF'))}</span>
            </a>
          ) : (
            <span className="text-sm text-gray-400">—</span>
          )
        ) : preview ? (
          <img src={preview} alt="" className="h-16 max-w-44 rounded-lg border border-line bg-white object-contain p-0.5" />
        ) : (
          <span className="text-sm text-gray-400">—</span>
        )}
        {!disabled && (
          <input
            type="file"
            accept={accept}
            aria-label={label}
            onChange={(e) => {
              const f = e.target.files?.[0];
              void pick(f);
            }}
            className="text-xs file:me-2 file:cursor-pointer file:rounded-lg file:border file:border-line file:bg-gray-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold hover:file:bg-gray-100"
          />
        )}
        {!disabled && (preview || staged) && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="text-red-600"
            onClick={() => {
              onError(undefined);
              onStage(hasSaved ? 'remove' : undefined);
            }}
          >
            {pdf ? (ar ? 'إزالة الملف' : 'Remove file') : (ar ? 'حذف الصورة' : 'Remove')}
          </Button>
        )}
      </div>
      {hero && !disabled && (
        <p className="text-[11px] text-gray-500">
          {ar ? `المقاس الموصى به ${HERO_SIZE.w}×${HERO_SIZE.h} بكسل (العرض لا يقل عن ${HERO_SIZE.minW}).` : `Recommended size ${HERO_SIZE.w}×${HERO_SIZE.h}px (minimum width ${HERO_SIZE.minW}px).`}
        </p>
      )}
      {error && <p role="alert" className="text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}

/** Renders the appropriate form input for a setting row based on its schema semantics and valueType. */
export function SettingControl({
  row,
  value,
  stagedFile,
  albums,
  disabled,
  ar,
  dir,
  label,
  error,
  onChange,
  onStageFile,
  onError,
}: {
  row: SettingRow;
  value: unknown;
  stagedFile?: File | 'remove';
  albums?: AlbumOption[] | null;
  disabled: boolean;
  ar: boolean;
  dir?: 'rtl' | 'ltr';
  label: string;
  error?: string;
  onChange: (next: unknown) => void;
  onStageFile: (next: File | 'remove' | undefined) => void;
  onError: (msg: string | undefined) => void;
}) {
  if (row.valueType === 'file') {
    return (
      <SettingFileControl
        row={row}
        staged={stagedFile}
        disabled={disabled}
        ar={ar}
        label={label}
        onStage={onStageFile}
        onError={onError}
        error={error}
      />
    );
  }

  if (row.valueType === 'boolean') {
    const checked = value === true || value === 'true';
    return (
      <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-secondary">
        <input
          type="checkbox"
          className="h-4 w-4 accent-primary"
          disabled={disabled}
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span>{checked ? (ar ? 'مفعّل' : 'Enabled') : (ar ? 'معطّل' : 'Disabled')}</span>
      </label>
    );
  }

  if (row.valueType === 'color') {
    const s = String(value ?? '');
    return (
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="color"
          disabled={disabled}
          aria-label={label}
          value={/^#[0-9a-f]{6}$/i.test(s) ? s : '#000000'}
          onChange={(e) => { onError(undefined); onChange(e.target.value); }}
          className="h-10 w-14 cursor-pointer rounded-lg border border-line bg-white p-0.5"
        />
        <input
          dir="ltr"
          disabled={disabled}
          maxLength={7}
          value={s}
          placeholder="#rrggbb"
          aria-label={label}
          onChange={(e) => {
            const v = e.target.value;
            onChange(v);
            onError(v && !/^#[0-9a-fA-F]{6}$/.test(v) ? (ar ? 'أدخل لوناً بصيغة #rrggbb أو امسح الحقل' : 'Enter a #rrggbb colour or leave empty') : undefined);
          }}
          className={`${inputCls} max-w-36 font-mono ${error ? 'border-red-500' : ''}`}
        />
        {!disabled && s !== '' && (
          <Button type="button" size="sm" variant="outline" onClick={() => { onError(undefined); onChange(''); }}>
            {ar ? 'مسح' : 'Clear'}
          </Button>
        )}
      </div>
    );
  }

  if (row.category === 'media' && row.key === 'kit_hq_album' && albums && albums.length > 0) {
    const cur = String(value ?? '');
    const hasCur = !cur || albums.some((a) => String(a.id) === cur);
    return (
      <select disabled={disabled} value={cur} aria-label={label} onChange={(e) => onChange(e.target.value)} className={inputCls}>
        <option value="">{ar ? '— بلا ألبوم محدد —' : '— None —'}</option>
        {!hasCur && <option value={cur}>#{cur}</option>}
        {albums.map((a) => (
          <option key={a.id} value={String(a.id)}>
            {ar ? a.titleAr : (a.titleEn || a.titleAr)} (#{a.id})
          </option>
        ))}
      </select>
    );
  }

  if (isLinkPickerKey(row)) {
    return <PageSelect label={label} value={String(value ?? '')} onChange={(v) => onChange(v)} />;
  }

  if (isDateKey(row)) {
    return <input type="date" dir="ltr" disabled={disabled} aria-label={label} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} className={inputCls} />;
  }

  if (row.valueType === 'number') {
    const bound = row.category === 'uploads' ? UPLOAD_BOUNDS[row.key] : undefined;
    const raw = value === null || value === undefined ? '' : String(value);
    return (
      <div className="space-y-1">
        <input
          type="number"
          dir="ltr"
          disabled={disabled}
          aria-label={label}
          min={bound?.min}
          max={bound?.max}
          value={raw}
          onChange={(e) => {
            const v = e.target.value;
            onChange(v);
            if (bound && v.trim() !== '') {
              const n = Number(v);
              onError(!Number.isInteger(n) || n < bound.min || n > bound.max ? (ar ? `القيمة المسموحة بين ${bound.min} و ${bound.max}` : `Must be between ${bound.min} and ${bound.max}`) : undefined);
            } else onError(undefined);
          }}
          className={`${inputCls} max-w-44 ${error ? 'border-red-500' : ''}`}
        />
        {bound && <p className="text-[11px] text-gray-500">{ar ? `النطاق المسموح: ${bound.unitAr}` : `Allowed range: ${bound.unitEn}`}</p>}
      </div>
    );
  }

  const list = row.valueType === 'json' ? null : listSpec(row.category, row.key);
  if (list) {
    return <ListField label={label} dir={list.ltr ? 'ltr' : dir} parts={list.parts} disabled={disabled} value={String(value ?? '')} onChange={onChange} />;
  }

  if (isTextAreaKey(row) || row.valueType === 'json') {
    const text = row.valueType === 'json' && typeof value === 'object' && value !== null ? JSON.stringify(value, null, 2) : String(value ?? '');
    const longEssay = /(word|about|vision|mission|goals|structure)/.test(row.key);
    return (
      <textarea
        rows={longEssay ? 5 : 3}
        dir={dir}
        disabled={disabled}
        maxLength={20000}
        aria-label={label}
        value={text}
        onChange={(e) => onChange(e.target.value)}
        className={inputCls}
      />
    );
  }

  const inputDir = dir ?? (row.valueType === 'url' || /(email|phone|fax|map_|facebook|twitter|instagram|youtube|linkedin|telegram|whatsapp|^x$)/.test(row.key) ? 'ltr' : undefined);
  return (
    <input
      type={row.valueType === 'url' ? 'url' : 'text'}
      dir={inputDir}
      disabled={disabled}
      maxLength={row.valueType === 'url' ? 500 : 2000}
      aria-label={label}
      value={String(value ?? '')}
      onChange={(e) => onChange(e.target.value)}
      className={inputCls}
    />
  );
}
