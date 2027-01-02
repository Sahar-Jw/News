/** Backend URL, read at RUNTIME: in the browser from /runtime-config.js (window.__ENV), on the server from process.env.API_URL. */
const RAW_API_URL =
  (typeof window !== 'undefined' ? (window as unknown as { __ENV?: { API_URL?: string } }).__ENV?.API_URL : undefined) ??
  process.env.API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  'http://localhost:3001/api';
// a stray space or a doubled value in the environment variable ("https://x/api   https://x/api") must not break every file link: use the first address
export const API_URL = (RAW_API_URL.match(/https?:\/\/\S+/)?.[0] ?? RAW_API_URL.trim()).replace(/\/$/, '');

/**
 * The same file address, asking the server to send it as a DOWNLOAD (Content-Disposition: attachment) with a readable file name.
 * The HTML `download` attribute is ignored by browsers when the file is on another domain than the page, so the file would just open.
 */
export function withDownload(url: string, name?: string): string {
  if (!url || !url.startsWith(API_URL)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}download=1${name ? `&name=${encodeURIComponent(name)}` : ''}`;
}
export const downloadUrl = (p?: string | null, name?: string) => withDownload(fileUrl(p), name);

/** Backend returns file URLs like /api/files/news/x.jpg – rebase them on the configured API URL. */
export function fileUrl(p?: string | null, w?: number): string {
  if (!p) return '';
  p = p.trim();
  // an address that got another address glued in front of it (separated by spaces): keep the last, complete one
  if (/\s/.test(p)) { const all = p.match(/https?:\/\/\S+/g); if (all) p = all[all.length - 1]; }
  const url = /^https?:\/\//.test(p) ? p : API_URL + p.replace(/^\/api/, '');
  // ?w=480 asks the API for a smaller copy of a stored picture (made once, then cached): thumbnails and cards must not download the full-size file
  return w && /\/files\/.+\.(jpe?g|png|webp)$/i.test(url) ? `${url}?w=${w}` : url;
}

/** srcset of a stored picture in a few widths, so each screen downloads only the size it needs (other addresses: the plain url). */
export function fileSrcSet(p?: string | null, widths: number[] = [480, 960, 1280]): string | undefined {
  const plain = fileUrl(p);
  const first = fileUrl(p, widths[0]);
  return plain && first !== plain ? widths.map((w) => `${fileUrl(p, w)} ${w}w`).join(', ') : undefined;
}

import { fillLimits } from './upload-limits';
import { fieldErrorStore } from './field-errors';
import { UploadCancelled, endUpload, startUpload, updateUpload, wasCancelled } from './upload-progress';
import { hasEditorImages, resolveEditorImages } from './editor-images';
import { shrinkFormImages } from './image-prepare';

/** Fired after any successful change made through /admin/*: the site shell (settings, categories) reloads itself. */
export const SITE_CHANGED = 'site-data-changed';
const SITE_CHANNEL = 'site-data';
function announceSiteChange() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(SITE_CHANGED));
  try { // other tabs of the same browser (e.g. the public site open next to the admin)
    const bc = new BroadcastChannel(SITE_CHANNEL);
    bc.postMessage('changed');
    bc.close();
  } catch { /* old browsers: the tab refreshes when it regains focus */ }
}
// ---------------------------------------------------------------------------------------------------------------------------
// Public reads are remembered for a few seconds (and shared while they are on their way): going back to a page, opening the same
// list from two places, or the header and the page asking for the same settings costs ONE request, and the page appears at once
// instead of behind a loader. Only anonymous visitors (a signed-in person may see members-only records), only GET /public/*.
// Everything is forgotten when anything is changed (this tab, another tab, or any write) so edits show up immediately.
// ---------------------------------------------------------------------------------------------------------------------------
const SERVER_413 = { ar: 'حجم الملف يتجاوز الحد المسموح (الصور حتى {imageMb} ميغابايت، وملفات PDF حتى {pdfMb} ميغابايت)', en: 'The file exceeds the allowed size (pictures up to {imageMb} MB, PDF up to {pdfMb} MB)' };
const READ_TTL_MS = 60_000;
const readCache = new Map<string, { at: number; data: unknown }>();
const readInflight = new Map<string, Promise<unknown>>();
const MAX_CACHED_READS = 120;
const ADMIN_CACHEABLE = /^\/admin\/(settings(\/(categories|shortcuts|hero-buttons))?|pages|board|nav|footer|member-roles)\/?$/;
const SNAP_PREFIX = 'dcc_snap:';
const SHARED_PUBLIC_PATHS = new Set([
  '/public/settings', '/public/categories', '/public/nav', '/public/footer',
  '/public/ads', '/public/cities', '/public/countries', '/public/member-roles',
  '/public/statistics', '/public/faqs',
]);

export function readSnap<T>(key: string, maxAgeMs = 5 * 60_000): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SNAP_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at?: number; data?: T };
    if (!parsed || typeof parsed.at !== 'number' || Date.now() - parsed.at > maxAgeMs) return null;
    return parsed.data ?? null;
  } catch { return null; }
}

export function writeSnap(key: string, data: unknown) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SNAP_PREFIX + key, JSON.stringify({ at: Date.now(), data }));
  } catch { /* storage full or blocked */ }
}

export function clearSnaps() {
  if (typeof window === 'undefined') return;
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(SNAP_PREFIX)) localStorage.removeItem(k);
    }
  } catch { /* storage blocked */ }
}

export function clearReadCache() { readCache.clear(); readInflight.clear(); clearSnaps(); }
if (typeof window !== 'undefined') {
  // registered when this file loads, i.e. BEFORE any page registers its own listener, so a page that reloads after a change gets fresh data
  window.addEventListener(SITE_CHANGED, clearReadCache);
  try { const bc = new BroadcastChannel(SITE_CHANNEL); bc.onmessage = clearReadCache; } catch { /* unsupported */ }
}
const clone = <T,>(v: T): T => (typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v)));

export function onSiteChange(cb: () => void) {
  window.addEventListener(SITE_CHANGED, cb);
  let bc: BroadcastChannel | null = null;
  try { bc = new BroadcastChannel(SITE_CHANNEL); bc.onmessage = cb; } catch { /* unsupported */ }
  return () => { window.removeEventListener(SITE_CHANGED, cb); bc?.close(); };
}

export { currentLang } from './lang';
import { currentLang } from './lang';

/** Fired when content of a public page could not be loaded (no connection or a server failure), so the page can say so instead of looking empty. */
export const LOAD_FAILED_EVENT = 'public-load-failed';

/** Fired when a call that needs the signed-in account is refused with 401 (the session cookie ran out): the auth context re-checks the session. */
export const SESSION_EXPIRED_EVENT = 'auth:expired';

/**
 * "Was someone signed in on this browser?" (a flag only, no secret). The sign-in cookie itself is HttpOnly, so the page cannot see it; this flag
 * lets the page try a silent renewal only for people who were signed in, and not for every anonymous visitor.
 */
const SESSION_HINT = 'dcc_session';
export const sessionHint = {
  set() { try { localStorage.setItem(SESSION_HINT, '1'); } catch { /* storage blocked */ } },
  clear() { try { localStorage.removeItem(SESSION_HINT); } catch { /* storage blocked */ } },
  has() { try { return localStorage.getItem(SESSION_HINT) === '1'; } catch { return false; } },
};

/** 'ok' = renewed; 'ended' = the server says the sign-in is over; 'unavailable' = no answer (offline, server restarting, 5xx): the sign-in may be fine */
type Renewal = 'ok' | 'ended' | 'unavailable';
let renewing: Promise<Renewal> | null = null;
/** Asks the server for a fresh short sign-in cookie using the refresh cookie. Calls made at the same moment share one request. */
function renewSession(): Promise<Renewal> {
  if (!renewing) {
    const once = (): Promise<Renewal> => fetch(API_URL + '/auth/refresh', { method: 'POST', credentials: 'include', headers: { 'X-Lang': currentLang() } })
      .then((r): Renewal => (r.ok ? 'ok' : r.status === 401 || r.status === 403 ? 'ended' : 'unavailable'))
      .catch((): Renewal => 'unavailable');
    // a server that is restarting (a deploy) or a dropped connection must not end the sign-in: try once more a moment later
    renewing = once()
      .then((r) => (r === 'unavailable' ? new Promise<Renewal>((res) => setTimeout(() => once().then(res), 1500)) : r))
      .finally(() => { renewing = null; });
  }
  return renewing;
}

export class ApiError extends Error {
  status: number;
  /** { inputKey: message }: when the server says which input of a form each problem belongs to, so it can be shown under that input */
  fields?: Record<string, string>;
  constructor(status: number, message: string, fields?: Record<string, string>) {
    super(message);
    this.status = status;
    if (fields && Object.keys(fields).length) this.fields = fields;
  }
}

type Q = Record<string, string | number | boolean | null | undefined>;

export function qs(params?: Q): string {
  if (!params) return '';
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') s.set(k, String(v));
  const out = s.toString();
  return out ? `?${out}` : '';
}

const isAr = () => currentLang() === 'ar';
const pick = (ar: string, en: string) => (isAr() ? ar : en);

/** What a status means and what to do next, for answers that carry no readable message of their own (a proxy page, an empty body). */
function statusMessage(status: number): string {
  switch (status) {
    case 400: return pick('الطلب غير صالح، راجع البيانات المدخلة وأعد المحاولة', 'The request is not valid, check the data you entered and try again');
    case 401: return pick('انتهت جلسة الدخول، سجّل الدخول من جديد', 'Your session has ended, please sign in again');
    case 403: return pick('ليست لديك صلاحية لتنفيذ هذا الإجراء', 'You do not have permission to do this');
    case 404: return pick('العنصر المطلوب غير موجود، ربما حُذف أو تغيّر رابطه', 'The item you asked for does not exist, it may have been deleted or moved');
    case 408: return pick('استغرق الطلب وقتاً أطول من المسموح، أعد المحاولة', 'The request took too long, please try again');
    case 409: return pick('تعارض مع بيانات موجودة، حدّث الصفحة وراجع القيم المدخلة', 'This conflicts with existing data, reload the page and check what you entered');
    case 415: return pick('نوع الملف غير مدعوم، استخدم صيغة مسموحة', 'This file type is not supported, use an allowed format');
    case 422: return pick('تعذّرت معالجة البيانات، راجع الحقول وأعد المحاولة', 'The data could not be processed, check the fields and try again');
    case 413: return pick('حجم الملف أكبر مما يسمح به الخادم، صغّره وأعد المحاولة', 'The file is larger than the server allows, make it smaller and try again');
    case 429: return pick('أرسلت طلبات كثيرة خلال وقت قصير، انتظر دقيقة ثم أعد المحاولة', 'Too many requests in a short time, wait a minute and try again');
    case 502: case 503: return pick('الخادم غير متاح مؤقتاً (قد يكون قيد التحديث)، حاول بعد قليل', 'The server is temporarily unavailable (it may be updating), try again shortly');
    case 504: return pick('انتهت مهلة انتظار الخادم، أعد المحاولة', 'The server took too long to answer, please try again');
    default: return status >= 500
      ? pick('حدث خطأ في الخادم ولم يكتمل الطلب، حاول بعد قليل', 'A server error stopped the request, try again in a moment')
      : pick('حدث خطأ غير متوقع، حاول مرة أخرى', 'An unexpected error occurred, please try again');
  }
}

const HTML_PAGE = /^\s*<(!doctype|html)/i;

async function parse(res: Response) {
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  // a web page where the API's JSON should be (a proxy / hosting error or maintenance page that answered 200): never show it as data
  if (res.ok && typeof data === 'string' && HTML_PAGE.test(data)) throw new ApiError(502, statusMessage(502));
  if (!res.ok) {
    const m = data?.message;
    if (typeof m === 'string' && /^File too large$/i.test(m)) throw new ApiError(res.status, fillLimits(SERVER_413[currentLang()]));
    // not a JSON answer from the API (HTML page / empty body): the web server or proxy in front of it refused or failed
    const fromProxy = typeof data === 'string' || data === null;
    const readable = Array.isArray(m) ? m.filter((x) => typeof x === 'string').join(' • ') : typeof m === 'string' ? m : '';
    const fe = !fromProxy && data?.fields && typeof data.fields === 'object' && !Array.isArray(data.fields)
      ? Object.fromEntries(Object.entries(data.fields as Record<string, unknown>).filter(([, v]) => typeof v === 'string' && v)) as Record<string, string>
      : undefined;
    throw new ApiError(res.status, (!fromProxy && readable) || statusMessage(res.status), fe);
  }
  return data;
}

/** The bytes of the files inside a form (0 = nothing to upload, a plain form). */
function filesSize(form: FormData): number {
  let n = 0;
  form.forEach((v) => { if (typeof v !== 'string') n += (v as File).size; });
  return n;
}

/** Why a request never got an answer: the browser is offline, our own time limit ran out, an upload went silent, or the connection failed. */
type NetKind = 'offline' | 'timeout' | 'stalled' | 'network';
class NetFail extends Error { constructor(public kind: NetKind) { super(kind); } }

/** One honest sentence per cause. File size is never blamed here: a file the server refuses for size comes back as a real answer (413) with the limits. */
function netMessage(kind: NetKind, write: boolean, upload: boolean): string {
  switch (kind) {
    case 'offline': return write
      ? pick('لا يوجد اتصال بالإنترنت، لم يتم حفظ شيء. اتصل بالشبكة ثم أعد المحاولة', 'You are offline, nothing was saved. Reconnect and try again')
      : pick('لا يوجد اتصال بالإنترنت. اتصل بالشبكة ثم أعد المحاولة', 'You are offline. Reconnect and try again');
    case 'timeout': return write
      ? pick('الخادم تأخر في الرد لأن الاتصال بطيء، ولم يصلنا تأكيد الحفظ. أعد المحاولة (لن يُسجَّل الطلب مرتين)', 'The server was too slow to answer because the connection is slow, so there is no confirmation. Try again (it will not be saved twice)')
      : pick('الاتصال بطيء والخادم تأخر في الرد، أعد المحاولة بعد قليل', 'The connection is slow and the server took too long to answer, try again in a moment');
    case 'stalled': return pick('توقف رفع الملف لأن الاتصال انقطع أو أصبح بطيئاً جداً. تحقق من الإنترنت وأعد المحاولة', 'The upload stopped because the connection dropped or became too slow. Check your internet and try again');
    default: return upload
      ? pick('انقطع الاتصال أثناء رفع الملف. تحقق من الإنترنت وأعد المحاولة', 'The connection was lost while uploading the file. Check your internet and try again')
      : write
        ? pick('انقطع الاتصال ولم يصلنا تأكيد الحفظ. تحقق من الإنترنت ثم أعد المحاولة (لن يُسجَّل الطلب مرتين)', 'The connection was lost and there is no confirmation. Check your internet and try again (it will not be saved twice)')
        : pick('تعذّر الوصول إلى الخادم، قد يكون مشغولاً أو قيد التحديث. أعد المحاولة بعد قليل', 'Could not reach the server, it may be busy or updating. Try again in a moment');
  }
}

/** fetch() cannot report how much of a request body was sent, so a form with files goes through XMLHttpRequest, which can. The answer is the same Response. */
function sendWithProgress(url: string, init: { method: string; headers: Record<string, string>; body: FormData }, bytes: number): Promise<Response> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const id = startUpload(bytes, () => xhr.abort());
    xhr.open(init.method, url);
    xhr.withCredentials = true;
    // A big file may take as long as it needs: there is NO limit on the whole upload. Only a connection that goes completely silent ends it:
    // no byte sent for 3 minutes while uploading, no answer for 10 minutes after the last byte (the server is still processing the pictures).
    let silence: ReturnType<typeof setTimeout> | undefined;
    let stalled = false;
    const watch = (ms: number) => { clearTimeout(silence); silence = setTimeout(() => { stalled = true; xhr.abort(); }, ms); };
    for (const [k, v] of Object.entries(init.headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => { watch(3 * 60 * 1000); if (e.lengthComputable) updateUpload(id, (e.loaded / e.total) * bytes); };
    xhr.upload.onload = () => watch(10 * 60 * 1000);
    xhr.onloadend = () => clearTimeout(silence);
    watch(3 * 60 * 1000);
    xhr.onload = () => { endUpload(id); resolve(new Response(xhr.status === 204 || xhr.status === 205 ? null : xhr.responseText, { status: xhr.status || 200, statusText: xhr.statusText })); };
    xhr.onerror = () => { endUpload(id); reject(new NetFail('network')); };
    xhr.onabort = () => { const byUser = wasCancelled(id); endUpload(id); reject(byUser ? new UploadCancelled() : new NetFail(stalled ? 'stalled' : 'network')); };
    xhr.send(init.body);
  });
}

type ApiOpts = { method?: string; params?: Q; body?: any; form?: FormData; cache?: RequestCache; _retried?: boolean; _key?: string; /** a background call (a refresh nobody asked for); kept for the callers that pass it */ quiet?: boolean; /** skip the short memory cache of public reads (the answer must be the latest) */ fresh?: boolean };

// ---------------------------------------------------------------------------------------------------------------------------
// Safe "add": one press of a button must never create two records, even on a slow or dropped connection.
//  - the same add (same address and same content) that is still on its way is not sent again: the second call gets the first one's answer;
//  - every add carries an Idempotency-Key. When the connection fails and nobody knows whether the server got the request, pressing the
//    button again reuses the SAME key for a few minutes, and the server (which remembers the answer) does not run it a second time;
//  - while any change is being saved, every submit button of the page is switched off (see globals.css, html[data-saving]).
// ---------------------------------------------------------------------------------------------------------------------------
const inflight = new Map<string, Promise<unknown>>();
const pendingKeys = new Map<string, { key: string; at: number }>();
const KEY_TTL_MS = 5 * 60 * 1000;
let saving = 0;

function setSaving(change: number) {
  saving = Math.max(0, saving + change);
  if (typeof document === 'undefined') return;
  if (saving > 0) document.documentElement.setAttribute('data-saving', '1');
  else document.documentElement.removeAttribute('data-saving');
}

function newKey(): string {
  const c = typeof crypto !== 'undefined' ? crypto : undefined;
  const raw = c?.randomUUID ? c.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  return raw.replace(/[^A-Za-z0-9_-]/g, '');
}

/** What makes two calls "the same add": the address plus the content (for files: name, size and date, not the bytes). */
function signature(path: string, opts: ApiOpts): string {
  let content = '';
  if (opts.form) {
    const parts: string[] = [];
    opts.form.forEach((v, k) => parts.push(typeof v === 'string' ? `${k}=${v}` : `${k}=file:${(v as File).name}:${(v as File).size}:${(v as File).lastModified}`));
    content = parts.join('&');
  } else if (opts.body !== undefined) content = JSON.stringify(opts.body);
  return `${path}${qs(opts.params)}|${content}`;
}

/** lets a part of the screen save something next to a record: `check` runs before the request, `done` after it succeeded */
export interface SaveHook { matches: (method: string, path: string) => boolean; check: () => Promise<void>; done: (result: any) => Promise<void> }
export const saveHooks = new Set<SaveHook>();

export function api<T = any>(path: string, opts: ApiOpts = {}): Promise<T> {
  const method = (opts.method ?? 'GET').toUpperCase();
  const hooks = method === 'GET' ? [] : [...saveHooks].filter((h) => h.matches(method, path));
  if (!hooks.length) return send<T>(path, opts);
  return Promise.all(hooks.map((h) => h.check())).then(() => send<T>(path, opts)).then(async (result) => { for (const h of hooks) await h.done(result); return result; });
}

function send<T>(path: string, opts: ApiOpts): Promise<T> {
  const method = (opts.method ?? 'GET').toUpperCase();
  if (method === 'GET') return readPublic<T>(path, opts);
  const track = <R,>(p: Promise<R>): Promise<R> => { setSaving(1); return p.finally(() => setSaving(-1)); };
  // sign-in has its own rules (cookies), and the call repeated after a silent renewal is the same call, not a new one
  if (method !== 'POST' || opts._retried || path.startsWith('/auth/')) return track(request<T>(path, opts));

  const sig = signature(path, opts);
  const running = inflight.get(sig);
  if (running) return running as Promise<T>;
  const prev = pendingKeys.get(sig);
  const key = prev && Date.now() - prev.at < KEY_TTL_MS ? prev.key : newKey();
  pendingKeys.set(sig, { key, at: Date.now() });
  const p = track(request<T>(path, { ...opts, _key: key }))
    .then((v) => { pendingKeys.delete(sig); return v; }, (e) => {
      // the server answered (a validation error, a refusal): that attempt is over, the next one is new. No answer (status 0): keep the key.
      if (e instanceof ApiError && e.status !== 0) pendingKeys.delete(sig);
      throw e;
    })
    .finally(() => { inflight.delete(sig); });
  inflight.set(sig, p);
  return p;
}

/** Pictures that were put into a rich text are uploaded now (at submit), and their temporary browser addresses are replaced by the real ones. */
async function withEditorImages(opts: ApiOpts): Promise<ApiOpts> {
  if (!hasEditorImages() || (opts.method ?? 'GET') === 'GET') return opts;
  const send = async (file: File) => {
    const form = new FormData();
    form.set('upload', file);
    const r = await request<{ url: string }>('/admin/editor-images', { method: 'POST', form });
    return fileUrl(r.url);
  };
  if (opts.form) {
    let changed = false;
    const next = new FormData();
    for (const [k, v] of opts.form.entries()) {
      if (typeof v === 'string' && v.includes('blob:')) { const r = await resolveEditorImages(v, send); changed ||= r !== v; next.append(k, r); } else next.append(k, v);
    }
    return changed ? { ...opts, form: next } : opts;
  }
  if (opts.body !== undefined) {
    const text = JSON.stringify(opts.body);
    if (!text.includes('blob:')) return opts;
    const r = await resolveEditorImages(text, send);
    return r === text ? opts : { ...opts, body: JSON.parse(r) };
  }
  return opts;
}

/** GET: public reads of an anonymous visitor go through the short memory cache above; everything else is asked every time. */
function readPublic<T>(path: string, opts: ApiOpts): Promise<T> {
  // the dashboard's big, slow-changing lists (site settings and the like) are cached for a minute too: switching between its tabs must not ask the server again.
  // Every save (any non-GET call) and every change announced by another tab empties this cache, so an edit is always visible straight away.
  const adminRead = sessionHint.has() && ADMIN_CACHEABLE.test(path);
  if (typeof window === 'undefined' || (!path.startsWith('/public/') && !adminRead) || opts.fresh) return request<T>(path, opts);
  const canCache = adminRead || !sessionHint.has() || SHARED_PUBLIC_PATHS.has(path);
  const key = `${sessionHint.has() ? 'u' : 'a'}|${currentLang()}|${path}${qs(opts.params)}`;
  if (canCache) {
    const hit = readCache.get(key);
    if (hit && Date.now() - hit.at < READ_TTL_MS) return Promise.resolve(clone(hit.data as T));
  }
  const running = readInflight.get(key);
  if (running) return (running as Promise<T>).then(clone);
  const p = request<T>(path, opts).then((data) => {
    if (canCache && readInflight.get(key) === p) { // not cleared by a change while it was on its way
      if (readCache.size >= MAX_CACHED_READS) readCache.delete(readCache.keys().next().value as string);
      readCache.set(key, { at: Date.now(), data });
    }
    return data;
  }).finally(() => { if (readInflight.get(key) === p) readInflight.delete(key); });
  readInflight.set(key, p);
  return p.then(clone);
}

async function request<T = any>(path: string, opts: ApiOpts = {}): Promise<T> {
  const method = (opts.method ?? 'GET').toUpperCase();
  // Sending X-Lang on cross-origin GETs triggers a CORS OPTIONS preflight before every request; pass ?lang= on GET instead.
  const headers: Record<string, string> = method === 'GET' ? {} : { 'X-Lang': currentLang() };
  const params = method === 'GET' && opts.params?.lang == null ? { ...opts.params, lang: currentLang() } : opts.params;
  if (opts._key) headers['Idempotency-Key'] = opts._key;
  let body: BodyInit | undefined;
  if (opts.form || opts.body !== undefined) opts = await withEditorImages(opts); // before the loader / timers: uploading the pictures of a text is part of the save
  if (opts.form) { opts = { ...opts, form: await shrinkFormImages(opts.form) }; body = opts.form; } // oversized phone photos are scaled down before they travel
  else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  if (method !== 'GET') fieldErrorStore.set(); // a new attempt: the last refusals no longer apply
  try {
    const url = API_URL + path + qs(params);
    const bytes = opts.form ? filesSize(opts.form) : 0;
    // a connection that went silent ends after a while instead of leaving the button disabled for ever
    const ctrl = new AbortController();
    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new NetFail('offline');
    let timedOut = false;
    timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, 90_000);
    let res: Response;
    try {
      res = bytes > 0 && typeof XMLHttpRequest !== 'undefined'
        ? await sendWithProgress(url, { method: opts.method ?? 'POST', headers, body: opts.form as FormData }, bytes)
        : await fetch(url, { method: opts.method ?? 'GET', headers, body, credentials: 'include', cache: opts.cache ?? 'no-store', signal: ctrl.signal }); // never serve a stale list after an add / edit
    } catch (e) {
      if (e instanceof UploadCancelled || e instanceof NetFail) throw e;
      if (e instanceof TypeError || (e as { name?: string })?.name === 'AbortError') throw new NetFail(timedOut ? 'timeout' : typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'network');
      throw e;
    }
    const out = await parse(res);
    if ((opts.method ?? 'GET') !== 'GET') { clearReadCache(); if (path.startsWith('/admin/')) announceSiteChange(); }
    return out;
  } catch (e) {
    if (e instanceof ApiError && e.status === 401 && typeof window !== 'undefined') {
      // the short sign-in cookie ran out: renew it silently from the refresh cookie and repeat this call once
      const own = /^\/auth\/(login|refresh|logout)/.test(path);
      if (!own && !opts._retried && sessionHint.has()) {
        const renewed = await renewSession();
        if (renewed === 'ok') return api<T>(path, { ...opts, _retried: true });
        // the server could not be reached: keep the sign-in (the flag, and what the page shows) and let this one call fail
        if (renewed === 'unavailable') throw new ApiError(0, netMessage('network', false, false));
        sessionHint.clear(); // the sign-in is really over
      }
      // /auth/* answers 401 by itself (wrong password, nobody signed in): only the other calls mean "your session ended"
      if (!path.startsWith('/auth/')) window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
    if (e instanceof UploadCancelled) throw new ApiError(499, pick('تم إلغاء رفع الملف', 'The file upload was cancelled')); // 499: not a lost connection, so the next try is a new one
    if (method !== 'GET' && e instanceof ApiError) fieldErrorStore.set(e.fields);
    const lost = e instanceof NetFail || (e instanceof ApiError && e.status >= 500);
    if (lost && method === 'GET' && path.startsWith('/public/') && typeof window !== 'undefined') window.dispatchEvent(new Event(LOAD_FAILED_EVENT));
    if (e instanceof NetFail) throw new ApiError(0, netMessage(e.kind, (opts.method ?? 'GET').toUpperCase() !== 'GET', !!opts.form && filesSize(opts.form) > 0));
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/** fetch() for a download: a dropped connection becomes a sentence a person understands instead of the browser's "Failed to fetch". */
async function fetchDownload(url: string): Promise<Response> {
  try {
    return await fetch(url, { credentials: 'include', headers: { 'X-Lang': currentLang() } });
  } catch {
    throw new ApiError(0, netMessage(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'network', false, false));
  }
}

/** Download an export (csv/xlsx) – sends the same filters as the table. */
/**
 * Saves a (possibly huge) file straight to disk without holding it in memory, so there is no size limit.
 *  - Chrome / Edge: asks where to save, then streams the response into that file and reports the bytes received (onProgress).
 *  - Other browsers: a native download (the browser streams it itself and shows its own progress).
 * Returns "saved" (finished), "started" (handed to the browser) or "cancelled" (the person closed the save dialog). Errors throw with the server's message.
 */
export async function downloadStream(path: string, params: Q, fileName: string, onProgress?: (bytes: number) => void): Promise<'saved' | 'started' | 'cancelled'> {
  const url = API_URL + path + qs(params);
  type Picker = (o: { suggestedName: string }) => Promise<{ createWritable: () => Promise<{ write: (c: Uint8Array) => Promise<void>; close: () => Promise<void>; abort: () => Promise<void> }>; remove?: () => Promise<void> }>;
  const pick = (window as unknown as { showSaveFilePicker?: Picker }).showSaveFilePicker;
  if (pick) {
    let handle: Awaited<ReturnType<Picker>> | null = null;
    try { handle = await pick({ suggestedName: fileName }); } catch (e) { if ((e as Error)?.name === 'AbortError') return 'cancelled'; handle = null; } // blocked: use the native download below
    if (handle) {
      let writable: Awaited<ReturnType<Awaited<ReturnType<Picker>>['createWritable']>> | null = null;
      try {
        const res = await fetchDownload(url);
        if (!res.ok) await parse(res);
        if (!res.body) throw new ApiError(500, currentLang() === 'ar' ? 'تعذّر على المتصفح قراءة الملف المنزَّل، أعد المحاولة' : 'The browser could not read the download, please try again');
        writable = await handle.createWritable();
        const reader = res.body.getReader();
        let bytes = 0; let last = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          await writable.write(value);
          bytes += value.length;
          const now = Date.now();
          if (onProgress && now - last > 250) { last = now; onProgress(bytes); }
        }
        onProgress?.(bytes);
        await writable.close();
        return 'saved';
      } catch (e) {
        await writable?.abort().catch(() => undefined);
        await handle.remove?.().catch(() => undefined); // do not leave an empty / cut file behind
        throw e;
      }
    }
  }
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return 'started';
}

export async function download(path: string, params: Q, fallbackName: string) {
  const res = await fetchDownload(API_URL + path + qs(params));
  if (!res.ok) await parse(res);
  const blob = await res.blob();
  const cd = res.headers.get('Content-Disposition') ?? '';
  const name = /filename="?([^";]+)"?/.exec(cd)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
