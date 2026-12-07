/** Progress of the files being uploaded (api() reports it, <UploadProgress /> shows it). */
export interface UploadState { active: number; loaded: number; total: number }
const uploads = new Map<number, { loaded: number; total: number }>();
const aborters = new Map<number, () => void>();
const cancelled = new Set<number>();
const listeners = new Set<(s: UploadState) => void>();
let next = 1;

const snapshot = (): UploadState => {
  let loaded = 0, total = 0;
  uploads.forEach((u) => { loaded += u.loaded; total += u.total; });
  return { active: uploads.size, loaded, total };
};
const emit = () => { const s = snapshot(); listeners.forEach((l) => l(s)); };

/** Thrown by api() when an upload was cancelled by the user (the Cancel button of the progress bar, or a dialog closed while its file was still being sent). */
export class UploadCancelled extends Error { constructor() { super('upload cancelled'); } }

/** `abort` stops the request itself (xhr.abort()); the upload can then be cancelled with cancelUploads(). */
export function startUpload(total: number, abort?: () => void): number {
  const id = next++;
  if (abort) aborters.set(id, abort);
  uploads.set(id, { loaded: 0, total: Math.max(1, total) });
  emit();
  return id;
}
export function updateUpload(id: number, loaded: number) {
  const u = uploads.get(id);
  if (u) { u.loaded = Math.min(loaded, u.total); emit(); }
}
export function endUpload(id: number) { aborters.delete(id); if (uploads.delete(id)) emit(); }
/** A mark for cancelUploads(): uploads that start from now on are newer than it. */
export const uploadMark = () => next;
/** Stops every upload still being sent that started at or after `since` (default: all). Returns how many were stopped. */
export function cancelUploads(since = 0): number {
  let n = 0;
  for (const [id, abort] of [...aborters]) if (id >= since) { cancelled.add(id); abort(); n++; }
  return n;
}
/** True (once) when that upload ended because it was cancelled. */
export const wasCancelled = (id: number) => cancelled.delete(id);
export function subscribeToUploads(cb: (s: UploadState) => void) {
  listeners.add(cb);
  cb(snapshot());
  return () => { listeners.delete(cb); };
};
