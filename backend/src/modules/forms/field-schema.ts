import { BadRequestException } from '@nestjs/common';

/** Every field type the builder offers. Adding a type = one entry here + one case in validateValue() + one renderer in the frontend. */
export const FIELD_TYPES = ['text', 'textarea', 'number', 'email', 'phone', 'url', 'date', 'select', 'radio', 'checkbox', 'multiselect', 'file', 'heading', 'note'] as const;
export type FieldType = (typeof FIELD_TYPES)[number];
/** shown only: no value is collected */
export const DISPLAY_TYPES: FieldType[] = ['heading', 'note'];
export const FILE_KINDS = ['image', 'pdf', 'doc'] as const;
export type FileKind = (typeof FILE_KINDS)[number];
export const FIELD_ROLES = ['name', 'email', 'phone'] as const;

export interface FieldOption { value: string; ar: string; en?: string }
export interface FieldDef {
  /** stable id of the field (a-z, 0-9, _): answers are stored under it, so it never changes once submissions exist */
  key: string;
  type: FieldType;
  labelAr: string;
  labelEn?: string;
  helpAr?: string;
  helpEn?: string;
  required?: boolean;
  options?: FieldOption[];
  min?: number;
  max?: number;
  /** number: whole numbers only */
  integer?: boolean;
  minLength?: number;
  maxLength?: number;
  /** personal / confidential: hidden from staff without forms.submissions.sensitive, encrypted at rest when FORMS_ENCRYPTION_KEY is set */
  sensitive?: boolean;
  /** which value identifies the applicant (list, search, contact) */
  role?: (typeof FIELD_ROLES)[number];
  /** type "file" */
  fileKinds?: FileKind[];
  maxFiles?: number;
  maxSizeMb?: number;
  /** show this field only when another field has this value */
  showIf?: { key: string; equals: string };
  /** text: at least three words (first, father, family name) */
  threeParts?: boolean;
  /** date: today or later */
  notPast?: boolean;
  /** select / radio: the options come from the chamber's own records (e.g. the Get2Trade spaces), filled in when the form is opened and checked when it is sent */
  optionsSource?: OptionsSource;
}
export const OPTIONS_SOURCES = ['g2t_spaces', 'g2t_packages'] as const;
export type OptionsSource = (typeof OPTIONS_SOURCES)[number];
/** a form can be tied to a record of another part of the system (the course being registered for, the space being booked, or the newsletter subscriber list) */
export const CONTEXT_TYPES = ['course', 'g2t', 'newsletter'] as const;
export type ContextType = (typeof CONTEXT_TYPES)[number];
/** what to do when the same e-mail sends the same form again */
export const DEDUPE_MODES = ['open-email', 'context-email', 'recent-email'] as const;
export type DedupeMode = (typeof DEDUPE_MODES)[number];

export interface FormStatus { key: string; ar: string; en?: string; color?: string }
export interface FormCategory { key: string; ar: string; en?: string }
export interface FormIntegration { type: 'webhook'; name: string; url: string; secret?: string; events: ('submitted' | 'status_changed')[]; enabled: boolean }

export const DEFAULT_STATUSES: FormStatus[] = [
  { key: 'new', ar: 'جديد', en: 'New', color: '#2563eb' },
  { key: 'in_review', ar: 'قيد المراجعة', en: 'In review', color: '#d97706' },
  { key: 'accepted', ar: 'مقبول', en: 'Accepted', color: '#059669' },
  { key: 'rejected', ar: 'مرفوض', en: 'Rejected', color: '#dc2626' },
  { key: 'completed', ar: 'مكتمل', en: 'Completed', color: '#475569' },
];

export const MAX_FIELDS = 120;
export const MAX_FILE_MB = 10;
export const MAX_FILES_PER_FIELD = 10;
const KEY_RE = /^[a-z][a-z0-9_]{0,49}$/;
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$/;
const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;
const PHONE_RE = /^[+()\d][\d\s().\-+]{4,29}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const RESERVED_KEYS = ['__proto__', 'constructor', 'prototype', 'consent', 'website'];

/**
 * A 400 that also says WHICH input each message belongs to ({ inputKey: message }). The exception filter sends it as `fields`, so the
 * form can show every message under its own input instead of one line at the top.
 */
export function fieldsFail(fields: Record<string, string>): BadRequestException {
  return new BadRequestException({ statusCode: 400, error: 'Bad Request', message: Object.values(fields), fields });
}
/** the text of a BadRequestException thrown by the checks below */
const textOf = (e: unknown): string => {
  const r: any = (e as any)?.getResponse?.();
  const m = typeof r === 'string' ? r : Array.isArray(r?.message) ? r.message[0] : r?.message;
  return String(m ?? (e as Error)?.message ?? '');
};

const str = (v: unknown, max: number, what: string, required = false): string | undefined => {
  if (v === undefined || v === null || v === '') {
    if (required) throw new BadRequestException(`${what} مطلوب`);
    return undefined;
  }
  if (typeof v !== 'string') throw new BadRequestException(`${what} غير صالح`);
  const s = v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
  if (required && !s) throw new BadRequestException(`${what} مطلوب`);
  if (s.length > max) throw new BadRequestException(`${what} أطول من ${max} حرفاً`);
  return s || undefined;
};
const num = (v: unknown, what: string): number | undefined => {
  if (v === undefined || v === null || v === '') return undefined;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new BadRequestException(`${what} يجب أن يكون رقماً`);
  return n;
};

export const isValidSlug = (s: string) => SLUG_RE.test(s);

/** Cleans and validates the field list sent by the builder: unknown properties are dropped, so nothing unexpected is ever stored. */
export function cleanFields(input: unknown): FieldDef[] {
  if (!Array.isArray(input)) throw new BadRequestException('قائمة الحقول غير صالحة');
  if (input.length > MAX_FIELDS) throw new BadRequestException(`الحد الأقصى ${MAX_FIELDS} حقلاً`);
  const out: FieldDef[] = [];
  const seen = new Set<string>();
  // every problem is collected (not only the first), keyed by the input, so the builder can mark all the inputs that need fixing at once
  const errors: Record<string, string> = {};
  const fail = (key: string, msg: string) => { if (!errors[key]) errors[key] = msg; };
  let at = 0;
  for (const raw of input) {
    at++;
    if (!raw || typeof raw !== 'object') { fail(`#${at}`, `الحقل رقم ${at} غير صالح`); continue; }
    const r = raw as Record<string, any>;
    const key = String(r.key ?? '');
    try {
    if (!KEY_RE.test(key) || RESERVED_KEYS.includes(key)) throw new BadRequestException(`معرّف الحقل "${key}" غير صالح (أحرف إنكليزية صغيرة وأرقام و _ ويبدأ بحرف)`);
    if (seen.has(key)) throw new BadRequestException(`معرّف الحقل "${key}" مكرر`);
    seen.add(key);
    if (!FIELD_TYPES.includes(r.type)) throw new BadRequestException(`نوع الحقل "${r.type}" غير مدعوم`);
    const type = r.type as FieldType;
    const f: FieldDef = { key, type, labelAr: str(r.labelAr, 300, `عنوان الحقل ${key}`, true)! };
    const labelEn = str(r.labelEn, 300, 'العنوان بالإنكليزية');
    if (labelEn) f.labelEn = labelEn;
    const helpAr = str(r.helpAr, 500, 'نص المساعدة');
    if (helpAr) f.helpAr = helpAr;
    const helpEn = str(r.helpEn, 500, 'نص المساعدة بالإنكليزية');
    if (helpEn) f.helpEn = helpEn;
    if (DISPLAY_TYPES.includes(type)) {
      out.push(f);
      continue;
    }
    if (r.required) f.required = true;
    if (r.sensitive) f.sensitive = true;
    if (r.role) {
      if (!FIELD_ROLES.includes(r.role)) throw new BadRequestException('دور الحقل غير صالح');
      if (r.role === 'email' && type !== 'email') throw new BadRequestException('دور البريد يلزمه حقل من نوع بريد إلكتروني');
      if (!['text', 'email', 'phone'].includes(type)) throw new BadRequestException('دور الحقل يلزمه حقل نصي أو بريد أو هاتف');
      f.role = r.role;
    }
    if (['select', 'radio'].includes(type) && r.optionsSource) {
      if (!OPTIONS_SOURCES.includes(r.optionsSource)) throw new BadRequestException(`مصدر الخيارات غير معروف في "${key}"`);
      f.optionsSource = r.optionsSource;
      f.options = []; // filled from the records when the form is shown
    } else if (['select', 'radio', 'multiselect'].includes(type)) {
      if (!Array.isArray(r.options) || r.options.length < 1) throw new BadRequestException(`الحقل "${key}" يحتاج خياراً واحداً على الأقل`);
      if (r.options.length > 100) throw new BadRequestException('الحد الأقصى 100 خيار');
      const vals = new Set<string>();
      f.options = r.options.map((o: any) => {
        const value = str(o?.value, 100, 'قيمة الخيار', true)!;
        if (vals.has(value)) throw new BadRequestException(`قيمة الخيار "${value}" مكررة`);
        vals.add(value);
        const opt: FieldOption = { value, ar: str(o?.ar, 200, 'نص الخيار', true)! };
        const en = str(o?.en, 200, 'نص الخيار بالإنكليزية');
        if (en) opt.en = en;
        return opt;
      });
    }
    if (type === 'number') {
      const min = num(r.min, 'الحد الأدنى');
      const max = num(r.max, 'الحد الأعلى');
      if (min !== undefined) f.min = min;
      if (max !== undefined) f.max = max;
      if (min !== undefined && max !== undefined && min > max) throw new BadRequestException(`الحد الأدنى أكبر من الأعلى في \"${key}\"`);
      if (r.integer) f.integer = true;
    }
    if (['text', 'textarea'].includes(type)) {
      const minLength = num(r.minLength, 'الحد الأدنى للطول');
      const maxLength = num(r.maxLength, 'الحد الأعلى للطول');
      if (minLength !== undefined) f.minLength = Math.max(0, Math.floor(minLength));
      if (maxLength !== undefined) f.maxLength = Math.min(20000, Math.max(1, Math.floor(maxLength)));
      if (f.minLength !== undefined && f.maxLength !== undefined && f.minLength > f.maxLength) throw new BadRequestException(`الحد الأدنى للطول أكبر من الأعلى في \"${key}\"`);
      if (type === 'text' && r.threeParts) f.threeParts = true;
    }
    if (type === 'date' && r.notPast) f.notPast = true;
    if (type === 'file') {
      const kinds: FileKind[] = Array.isArray(r.fileKinds) ? r.fileKinds.filter((k: any) => FILE_KINDS.includes(k)) : [];
      f.fileKinds = kinds.length ? [...new Set(kinds)] : ['image', 'pdf', 'doc'];
      f.maxFiles = Math.min(MAX_FILES_PER_FIELD, Math.max(1, Math.floor(num(r.maxFiles, 'عدد الملفات') ?? 1)));
      f.maxSizeMb = Math.min(MAX_FILE_MB, Math.max(1, Math.floor(num(r.maxSizeMb, 'حجم الملف') ?? 5)));
      f.sensitive = true; // uploaded documents are always treated as personal data
    }
    if (r.showIf) {
      const k = String(r.showIf.key ?? '');
      if (!KEY_RE.test(k) || k === key) throw new BadRequestException('شرط الإظهار غير صالح');
      f.showIf = { key: k, equals: str(String(r.showIf.equals ?? ''), 100, 'قيمة شرط الإظهار') ?? '' };
    }
    out.push(f);
    } catch (e) {
      if (!(e instanceof BadRequestException)) throw e;
      fail(KEY_RE.test(key) ? key : `#${at}`, textOf(e));
    }
  }
  if (Object.keys(errors).length) throw fieldsFail(errors);
  // a condition may only look at an earlier field that exists (no loops, no dangling references)
  const index = new Map(out.map((f, i) => [f.key, i]));
  out.forEach((f, i) => {
    if (f.showIf) {
      const at = index.get(f.showIf.key);
      if (at === undefined || at >= i || DISPLAY_TYPES.includes(out[at].type)) throw new BadRequestException(`شرط الإظهار في "${f.key}" يجب أن يشير إلى حقل سابق`);
    }
  });
  const mails = out.filter((f) => f.role === 'email');
  if (mails.length > 1) throw fieldsFail({ [mails[1].key]: 'حقل واحد فقط بدور البريد الإلكتروني' });
  return out;
}

export function cleanStatuses(input: unknown): FormStatus[] {
  if (input === undefined || input === null) return DEFAULT_STATUSES;
  if (!Array.isArray(input) || input.length < 1 || input.length > 20) throw new BadRequestException('قائمة الحالات غير صالحة (1 إلى 20)');
  const seen = new Set<string>();
  return input.map((s: any) => {
    const key = String(s?.key ?? '');
    if (!/^[a-z][a-z0-9_]{0,39}$/.test(key) || seen.has(key)) throw new BadRequestException(`مفتاح الحالة "${key}" غير صالح أو مكرر`);
    seen.add(key);
    const o: FormStatus = { key, ar: str(s.ar, 80, 'اسم الحالة', true)! };
    const en = str(s.en, 80, 'اسم الحالة بالإنكليزية');
    if (en) o.en = en;
    if (typeof s.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(s.color)) o.color = s.color;
    return o;
  });
}

export function cleanCategories(input: unknown): FormCategory[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input) || input.length > 50) throw new BadRequestException('قائمة التصنيفات غير صالحة');
  const seen = new Set<string>();
  return input.map((s: any) => {
    const key = String(s?.key ?? '');
    if (!/^[a-z][a-z0-9_]{0,39}$/.test(key) || seen.has(key)) throw new BadRequestException(`مفتاح التصنيف "${key}" غير صالح أو مكرر`);
    seen.add(key);
    const o: FormCategory = { key, ar: str(s.ar, 80, 'اسم التصنيف', true)! };
    const en = str(s.en, 80, 'اسم التصنيف بالإنكليزية');
    if (en) o.en = en;
    return o;
  });
}

export function cleanIntegrations(input: unknown): FormIntegration[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input) || input.length > 10) throw new BadRequestException('قائمة الربط غير صالحة');
  return input.map((i: any) => {
    const url = str(i?.url, 500, 'عنوان الربط', true)!;
    let u: URL;
    try { u = new URL(url); } catch { throw new BadRequestException('عنوان الربط غير صالح'); }
    if (u.protocol !== 'https:') throw new BadRequestException('عنوان الربط يجب أن يكون https');
    const events = (Array.isArray(i.events) ? i.events : ['submitted']).filter((e: any) => e === 'submitted' || e === 'status_changed');
    return { type: 'webhook' as const, name: str(i.name, 100, 'اسم الربط', true)!, url, secret: str(i.secret, 200, 'المفتاح السري'), events: events.length ? events : ['submitted'], enabled: i.enabled !== false };
  });
}

// ------------------------------------------------------------------------------------------------ answers

export interface CleanAnswers { answers: Record<string, any>; fileFields: FieldDef[] }

/** is this field shown, given the answers so far? (a hidden field is neither required nor stored) */
export function isVisible(f: FieldDef, answers: Record<string, any>): boolean {
  if (!f.showIf) return true;
  const v = answers[f.showIf.key];
  return Array.isArray(v) ? v.includes(f.showIf.equals) : String(v ?? '') === f.showIf.equals;
}

/** Validates one value against its field; returns the cleaned value (undefined = empty). Throws a message naming the field, in the visitor's language. */
function validateValue(f: FieldDef, raw: unknown, lang: 'ar' | 'en' = 'ar'): any {
  const en = lang === 'en';
  const t = (ar: string, e: string) => (en ? e : ar);
  const name = en && f.labelEn ? f.labelEn : f.labelAr; // the error names the field in the visitor's language
  const bad = (ar: string, e: string) => new BadRequestException(t(ar, e));
  const empty = raw === undefined || raw === null || raw === '' || (Array.isArray(raw) && raw.length === 0) || (typeof raw === 'string' && !raw.trim());
  if (empty) {
    if (f.required && f.type !== 'checkbox') throw bad(`الحقل "${name}" مطلوب`, `"${name}" is required`);
    if (f.type === 'checkbox') {
      if (f.required) throw bad(`الحقل "${name}" مطلوب`, `"${name}" is required`);
      return false;
    }
    return undefined;
  }
  switch (f.type) {
    case 'text':
    case 'textarea': {
      if (typeof raw !== 'string') throw bad(`قيمة "${name}" غير صالحة`, `The value of "${name}" is not valid`);
      const s = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
      const max = f.maxLength ?? (f.type === 'text' ? 300 : 5000);
      if (s.length > max) throw bad(`"${name}" أطول من ${max} حرفاً`, `"${name}" is longer than ${max} characters`);
      if (f.minLength && s.length < f.minLength) throw bad(`"${name}" أقصر من ${f.minLength} أحرف`, `"${name}" is shorter than ${f.minLength} characters`);
      if (f.threeParts && (s.match(/\S+/g) ?? []).length < 3) throw bad(`اكتب الاسم الثلاثي في "${name}"`, `Enter the three-part name in "${name}"`);
      return s;
    }
    case 'number': {
      const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
      if (!Number.isFinite(n)) throw bad(`"${name}" يجب أن يكون رقماً`, `"${name}" must be a number`);
      if (f.integer && !Number.isInteger(n)) throw bad(`"${name}" يجب أن يكون رقماً صحيحاً بلا كسور`, `"${name}" must be a whole number`);
      if (f.min !== undefined && n < f.min) throw bad(`"${name}" أقل من ${f.min}`, `"${name}" is less than ${f.min}`);
      if (f.max !== undefined && n > f.max) throw bad(`"${name}" أكبر من ${f.max}`, `"${name}" is greater than ${f.max}`);
      return n;
    }
    case 'email': {
      const s = String(raw).trim();
      if (s.length > 190 || !EMAIL_RE.test(s)) throw bad(`البريد في "${name}" غير صالح`, `The e-mail in "${name}" is not valid`);
      return s.toLowerCase();
    }
    case 'phone': {
      const s = String(raw).trim();
      if (!PHONE_RE.test(s) || (s.match(/\d/g) ?? []).length < 6) throw bad(`رقم الهاتف في "${name}" غير صالح`, `The phone number in "${name}" is not valid`);
      return s;
    }
    case 'url': {
      const s = String(raw).trim();
      let u: URL;
      try { u = new URL(s); } catch { throw bad(`الرابط في "${name}" غير صالح`, `The link in "${name}" is not valid`); }
      if (!['http:', 'https:'].includes(u.protocol) || s.length > 500) throw bad(`الرابط في "${name}" غير صالح`, `The link in "${name}" is not valid`);
      return s;
    }
    case 'date': {
      const s = String(raw).trim();
      if (!DATE_RE.test(s) || Number.isNaN(new Date(s).getTime())) throw bad(`التاريخ في "${name}" غير صالح`, `The date in "${name}" is not valid`);
      if (f.notPast && s < new Date().toISOString().slice(0, 10)) throw bad(`التاريخ في "${name}" لا يمكن أن يكون في الماضي`, `The date in "${name}" cannot be in the past`);
      return s;
    }
    case 'select':
    case 'radio': {
      const s = String(raw);
      if (!f.options?.some((o) => o.value === s)) throw bad(`خيار غير صالح في "${name}"`, `Invalid choice in "${name}"`);
      return s;
    }
    case 'multiselect': {
      const arr = Array.isArray(raw) ? raw.map(String) : [String(raw)];
      if (new Set(arr).size !== arr.length || arr.some((v) => !f.options?.some((o) => o.value === v))) throw bad(`خيار غير صالح في "${name}"`, `Invalid choice in "${name}"`);
      return arr;
    }
    case 'checkbox': {
      const on = raw === true || raw === 'true' || raw === 'on' || raw === '1' || raw === 1;
      if (f.required && !on) throw bad(`الحقل "${name}" مطلوب`, `"${name}" is required`);
      return on;
    }
    default:
      return undefined;
  }
}

/**
 * Walks the form's fields (never the submitted keys): unknown keys are ignored, hidden fields are skipped, every value is checked.
 * File fields are checked by the caller. ALL the problems are reported together, each one under its input key (see fieldsFail).
 */
export function cleanAnswers(fields: FieldDef[], input: Record<string, any>, lang: 'ar' | 'en' = 'ar'): CleanAnswers {
  const r = checkAnswers(fields, input, lang);
  if (Object.keys(r.errors).length) throw fieldsFail(r.errors);
  return { answers: r.answers, fileFields: r.fileFields };
}

/** Same walk, but the problems are returned instead of thrown, so the caller can add its own (the files) before answering. */
export function checkAnswers(fields: FieldDef[], input: Record<string, any>, lang: 'ar' | 'en' = 'ar'): CleanAnswers & { errors: Record<string, string> } {
  const answers: Record<string, any> = {};
  const fileFields: FieldDef[] = [];
  const errors: Record<string, string> = {};
  for (const f of fields) {
    if (DISPLAY_TYPES.includes(f.type)) continue;
    if (!isVisible(f, answers)) continue;
    if (f.type === 'file') {
      fileFields.push(f);
      continue;
    }
    try {
      const v = validateValue(f, Object.prototype.hasOwnProperty.call(input, f.key) ? input[f.key] : undefined, lang);
      if (v !== undefined) answers[f.key] = v;
    } catch (e) {
      if (!(e instanceof BadRequestException)) throw e;
      errors[f.key] = textOf(e);
    }
  }
  return { answers, fileFields, errors };
}

/** Readable text of one value, for the e-mails and the Excel export */
export function displayValue(f: FieldDef, v: any, lang: 'ar' | 'en' = 'ar'): string {
  if (v === undefined || v === null) return '';
  const label = (value: string) => {
    const o = f.options?.find((x) => x.value === value);
    return o ? (lang === 'en' && o.en ? o.en : o.ar) : value;
  };
  if (Array.isArray(v)) return v.map((x) => label(String(x))).join('، ');
  if (typeof v === 'boolean') return v ? (lang === 'en' ? 'Yes' : 'نعم') : lang === 'en' ? 'No' : 'لا';
  if (f.type === 'select' || f.type === 'radio') return label(String(v));
  return String(v);
}
