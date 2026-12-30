import { FieldDef } from '@/components/site/dynamic-form';
import { LAYOUT_TYPES } from '@/components/admin/forms/shared';

export const TYPES: [string, string, string][] = [
  ['text', 'نص قصير', 'Short text'], ['textarea', 'نص طويل', 'Long text'], ['number', 'رقم', 'Number'], ['email', 'بريد إلكتروني', 'Email'], ['phone', 'هاتف', 'Phone'], ['url', 'رابط', 'Link'],
  ['date', 'تاريخ', 'Date'], ['select', 'قائمة منسدلة', 'Dropdown'], ['radio', 'اختيار واحد', 'Single choice'], ['multiselect', 'اختيار متعدد', 'Multiple choice'], ['checkbox', 'مربع موافقة', 'Checkbox'],
  ['file', 'مرفق (ملفات)', 'Attachment'], ['heading', 'عنوان قسم', 'Section heading'], ['note', 'نص توضيحي', 'Note'],
];
export const move = <T,>(a: T[], i: number, d: number) => { const b = [...a]; const j = i + d; if (j < 0 || j >= b.length) return b; [b[i], b[j]] = [b[j], b[i]]; return b; };

export const OPTION_TYPES = ['select', 'radio', 'multiselect'];
export const IDENTITY_ROLE_TYPES = ['text', 'email', 'phone'];

/** a condition can only look at an earlier field that still exists: drop the ones a delete / move made invalid, so the server never refuses the list for it */
export function tidy(fields: FieldDef[]): FieldDef[] {
  return fields.map((f, i) => {
    if (!f.showIf) return f;
    const at = fields.findIndex((x) => x.key === f.showIf!.key);
    if (at < 0 || at >= i) { const { showIf: _s, ...rest } = f; return rest; }
    return f;
  });
}
export const optNum = (v: string): number | undefined => (v.trim() === '' || !Number.isFinite(Number(v)) ? undefined : Number(v));
/** a type that is checked by its own format, whatever the manager types */
export const AUTO_CHECKED: Record<string, [string, string]> = {
  email: ['يُتحقَّق تلقائياً من صيغة البريد الإلكتروني', 'The e-mail format is checked automatically'],
  phone: ['يُتحقَّق تلقائياً من صيغة رقم الهاتف', 'The phone number format is checked automatically'],
  url: ['يُتحقَّق تلقائياً من صحة الرابط (http / https)', 'The link is checked automatically (http / https)'],
};

/**
 * Everything that is wrong with the inputs of a form, per input key. Checked in the browser before saving (the server checks again),
 * so a new input can never be saved half-finished: no label, a list without options, a minimum above the maximum ...
 */
export function problems(fields: FieldDef[], L: (ar: string, en: string) => string): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const add = (k: string, m: string) => { (out[k] ??= []).push(m); };
  for (const f of fields) {
    const layout = LAYOUT_TYPES.includes(f.type);
    if (!f.labelAr.trim()) add(f.key, layout ? L('اكتب النص بالعربية', 'Enter the text in Arabic') : L('اكتب عنوان الحقل بالعربية (هذا ما يراه الزائر)', 'Enter the input label in Arabic (what the visitor sees)'));
    if (OPTION_TYPES.includes(f.type) && !f.optionsSource) {
      const opts = f.options ?? [];
      if (!opts.length) add(f.key, L('أضف خياراً واحداً على الأقل', 'Add at least one option'));
      opts.forEach((o, k) => { if (!o.ar.trim()) add(f.key, L(`نص الخيار رقم ${k + 1} فارغ`, `Option ${k + 1} is empty`)); });
      const names = opts.map((o) => o.ar.trim()).filter(Boolean);
      if (new Set(names).size !== names.length) add(f.key, L('يوجد خياران بالنص نفسه', 'Two options have the same text'));
    }
    if (f.type === 'number') {
      if (f.min !== undefined && f.max !== undefined && f.min > f.max) add(f.key, L('الحد الأدنى أكبر من الحد الأعلى', 'The minimum is greater than the maximum'));
    }
    if (f.type === 'text' || f.type === 'textarea') {
      if (f.maxLength !== undefined && f.maxLength < 1) add(f.key, L('الحد الأعلى للأحرف يجب أن يكون 1 أو أكثر', 'The maximum characters must be 1 or more'));
      if (f.minLength !== undefined && f.maxLength !== undefined && f.minLength > f.maxLength) add(f.key, L('الحد الأدنى للأحرف أكبر من الحد الأعلى', 'The minimum characters is greater than the maximum'));
    }
    if (f.type === 'file') {
      if (!f.fileKinds?.length) add(f.key, L('اختر نوع ملف واحد على الأقل (صور / PDF / Word)', 'Choose at least one file type (images / PDF / Word)'));
      if ((f.maxSizeMb ?? 5) < 1 || (f.maxSizeMb ?? 5) > 10) add(f.key, L('حجم الملف بين 1 و 10 ميغابايت', 'File size must be between 1 and 10 MB'));
    }
  }
  return out;
}
