'use client';
import { useEffect, useRef, useState } from 'react';
import { API_URL, currentLang, download } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { Button, Modal } from '@/components/ui/ui';
import { PdfViewer } from '@/components/site/pdf-viewer';

/** one attachment of a request, as the API lists it (the file itself is private: it is fetched with the staff member's sign-in) */
export interface SubFile { id: number; fieldKey: string; name: string; size: number; path: string }

export type FileKind = 'image' | 'pdf' | 'video' | 'audio' | 'text' | 'other';
const EXT: Record<string, FileKind> = {
  jpg: 'image', jpeg: 'image', png: 'image', gif: 'image', webp: 'image', avif: 'image', bmp: 'image', svg: 'image',
  pdf: 'pdf', mp4: 'video', webm: 'video', mov: 'video', mp3: 'audio', wav: 'audio', ogg: 'audio', m4a: 'audio', txt: 'text', csv: 'text', json: 'text',
};
export const extOf = (name: string) => (/\.([a-z0-9]{1,6})$/i.exec(name)?.[1] ?? '').toLowerCase();
export const kindOf = (f: { name: string; path: string }): FileKind => EXT[extOf(f.name)] ?? EXT[extOf(f.path)] ?? 'other';
export const fileSize = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${Math.max(0, Math.round(n))} B`);
const label = (k: FileKind, ext: string) => (k === 'other' ? ext.toUpperCase() || 'FILE' : k === 'pdf' ? 'PDF' : k.toUpperCase());

// ---------------------------------------------------------------- authenticated fetch of a private file, kept in a small cache
const cache = new Map<string, Promise<string>>();
const MAX_CACHED = 40;
function blobUrl(path: string): Promise<string> {
  const hit = cache.get(path);
  if (hit) return hit;
  const p = fetch(`${API_URL}/files/${path}`, { credentials: 'include', headers: { 'X-Lang': currentLang() } }).then(async (res) => {
    if (!res.ok) throw new Error(currentLang() === 'ar'
      ? (res.status === 404 ? 'الملف غير موجود، ربما حُذف' : res.status === 401 || res.status === 403 ? 'لا يمكنك فتح هذا الملف: سجّل الدخول بحساب يملك الصلاحية' : `تعذّر فتح الملف (رمز ${res.status})، أعد المحاولة`)
      : (res.status === 404 ? 'The file does not exist, it may have been deleted' : res.status === 401 || res.status === 403 ? 'You cannot open this file: sign in with an account that has permission' : `The file could not be opened (code ${res.status}), please try again`));
    return URL.createObjectURL(await res.blob());
  });
  p.catch(() => cache.delete(path)); // a failure is not remembered: the next try asks again
  cache.set(path, p);
  if (cache.size > MAX_CACHED) {
    const oldest = cache.keys().next().value as string;
    const gone = cache.get(oldest);
    cache.delete(oldest);
    void gone?.then((u) => URL.revokeObjectURL(u)).catch(() => undefined);
  }
  return p;
}

/** loads a private file only once it is near the screen (a table of 50 requests must not download 50 pictures at once) */
function useBlob(path: string, enabled = true) {
  const holder = useRef<HTMLElement | null>(null);
  const [near, setNear] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const el = holder.current;
    if (!enabled || !el || near) return;
    if (typeof IntersectionObserver === 'undefined') { setNear(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, [enabled, near]);
  useEffect(() => {
    if (!enabled || !near) return;
    let dead = false;
    setFailed(false);
    blobUrl(path).then((u) => { if (!dead) setUrl(u); }).catch(() => { if (!dead) setFailed(true); });
    return () => { dead = true; };
  }, [enabled, near, path]);
  return { holder, url, failed };
}

const FileGlyph = ({ kind, className = 'h-5 w-5' }: { kind: FileKind; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7z" /><path d="M14 2v5h5" />
    {kind === 'pdf' && <path d="M8 15h1.5a1.2 1.2 0 0 0 0-2.4H8V17M13 12.6V17h1a2 2 0 0 0 0-4.4" />}
    {kind === 'image' && <><circle cx="10" cy="13" r="1.3" /><path d="m7 18 3.5-3.5L13 17l2-2 2 2" /></>}
    {(kind === 'other' || kind === 'text') && <path d="M8 13h8M8 17h5" />}
    {(kind === 'video' || kind === 'audio') && <path d="m10 12 4 2.5-4 2.5z" />}
  </svg>
);

/** a small square for a table cell / list: the picture itself for an image, an icon with the type for anything else */
export function FileThumb({ f, size = 'h-12 w-12', onOpen }: { f: SubFile; size?: string; onOpen: (f: SubFile) => void }) {
  const { lang } = useI18n();
  const kind = kindOf(f);
  const { holder, url, failed } = useBlob(f.path, kind === 'image');
  return (
    <button ref={(el) => { holder.current = el; }} type="button" onClick={() => onOpen(f)} title={`${f.name} (${fileSize(f.size)})`} aria-label={`${lang === 'ar' ? 'معاينة' : 'Preview'}: ${f.name}`}
      className={`group relative flex ${size} shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-gray-50 text-gray-500 transition hover:border-accent hover:ring-2 hover:ring-accent/40`}>
      {kind === 'image' && url ? <img src={url} alt={f.name} loading="lazy" className="h-full w-full object-cover" />
        : kind === 'image' && !failed ? <span className="h-4 w-4 animate-pulse rounded-full bg-gray-300" aria-hidden="true" />
        : <span className="flex flex-col items-center gap-0.5"><FileGlyph kind={failed ? 'other' : kind} className="h-5 w-5" /><span className="text-[9px] font-bold leading-none">{failed ? '!' : label(kind, extOf(f.name))}</span></span>}
    </button>
  );
}

/** the attachments of one question in a table cell: up to three previews, "+n" for the rest; clicking any opens the full preview */
export function FileCell({ files, onOpen, hidden }: { files: SubFile[]; onOpen: (f: SubFile, all: SubFile[]) => void; hidden?: boolean }) {
  if (!files.length) return hidden ? <span className="text-xs text-gray-400">🔒</span> : <>—</>;
  const shown = files.slice(0, 3);
  return (
    <span className="flex items-center gap-1">
      {shown.map((f) => <FileThumb key={f.id} f={f} size="h-10 w-10" onOpen={(x) => onOpen(x, files)} />)}
      {files.length > shown.length && <button type="button" onClick={() => onOpen(files[shown.length], files)} className="rounded-full bg-primary/10 px-2 py-1 text-xs font-bold text-primary hover:bg-primary hover:text-white">+{files.length - shown.length}</button>}
    </span>
  );
}

/** the whole preview in a window: the picture / the PDF pages / the player; other kinds get an icon and a download button; ‹ › move between the files of the same question */
export function FilePreviewModal({ files, index, onIndex, onClose }: { files: SubFile[]; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const f = files[index] ?? files[0];
  const kind = kindOf(f);
  const { holder, url, failed } = useBlob(f.path, kind !== 'pdf' && kind !== 'other');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const get = async () => {
    setBusy(true); setErr('');
    try { await download(`/files/${f.path}`, {}, f.name); } catch (e: any) { setErr(e?.message || (ar ? 'تعذّر التنزيل' : 'Download failed')); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={`${f.name} · ${fileSize(f.size)}`} wide>
      <div className="space-y-3">
        <div ref={(el) => { holder.current = el; }} className="flex min-h-[10rem] items-center justify-center rounded-xl bg-gray-100 p-2">
          {kind === 'image' && (url ? <img src={url} alt={f.name} className="max-h-[70vh] max-w-full rounded-lg object-contain" /> : <span className="text-sm text-gray-500">{failed ? (ar ? 'تعذّر تحميل الصورة' : 'The picture could not be loaded') : (ar ? 'جارٍ التحميل…' : 'Loading…')}</span>)}
          {kind === 'video' && (url ? <video src={url} controls className="max-h-[70vh] max-w-full rounded-lg" /> : <span className="text-sm text-gray-500">{failed ? (ar ? 'تعذّر تحميل الفيديو' : 'The video could not be loaded') : (ar ? 'جارٍ التحميل…' : 'Loading…')}</span>)}
          {kind === 'audio' && (url ? <audio src={url} controls className="w-full" /> : <span className="text-sm text-gray-500">{failed ? (ar ? 'تعذّر تحميل الملف' : 'The file could not be loaded') : (ar ? 'جارٍ التحميل…' : 'Loading…')}</span>)}
          {kind === 'pdf' && <div className="w-full"><PdfViewer key={f.path} src={`/files/${f.path}`} title={f.name} /></div>}
          {(kind === 'other' || kind === 'text') && (
            <div className="flex flex-col items-center gap-2 py-8 text-gray-600"><FileGlyph kind={kind} className="h-16 w-16" /><span className="text-sm">{ar ? 'لا تتوفر معاينة لهذا النوع من الملفات، نزّله لفتحه.' : 'No preview for this kind of file: download it to open it.'}</span></div>
          )}
        </div>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm text-gray-600">
            {files.length > 1 && (
              <>
                <Button size="sm" variant="outline" disabled={index <= 0} onClick={() => onIndex(index - 1)}>{ar ? '→' : '←'}</Button>
                <span>{index + 1} / {files.length}</span>
                <Button size="sm" variant="outline" disabled={index >= files.length - 1} onClick={() => onIndex(index + 1)}>{ar ? '←' : '→'}</Button>
              </>
            )}
          </div>
          <Button size="sm" disabled={busy} onClick={get}>{busy ? (ar ? 'جارٍ التنزيل…' : 'Downloading…') : (ar ? 'تنزيل' : 'Download')}</Button>
        </div>
      </div>
    </Modal>
  );
}
