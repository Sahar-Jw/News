/**
 * The refusals of the last save, one sentence per input. api() fills it, every <Field> reads its own, so a form needs no code of its own.
 * A Field is matched by the input's name, or by its label against the label the server quotes in the sentence («الاسم (بالعربية)» / "Name (Arabic)").
 */
export type FieldErrorMap = Record<string, string>;
const EMPTY: FieldErrorMap = {};
let current: FieldErrorMap = EMPTY;
const listeners = new Set<() => void>();

export const fieldErrorStore = {
  get: () => current,
  empty: () => EMPTY,
  set(next?: FieldErrorMap) {
    const value = next && Object.keys(next).length ? next : EMPTY;
    if (value === current) return;
    current = value;
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
};

const plain = (s: string) => s.replace(/[()«»"*:]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

export function errorForLabel(errors: FieldErrorMap, label?: string): string | undefined {
  if (!label) return undefined;
  const wanted = plain(label);
  return Object.values(errors).find((m) => { const q = /«([^»]+)»|"([^"]+)"/.exec(m); return !!q && plain(q[1] ?? q[2]) === wanted; });
}
