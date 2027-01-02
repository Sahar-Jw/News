import type { FieldDef } from '@/components/site/dynamic-form';
import type { Rules } from '@/components/admin/window-rules';
import { BUILTIN_FIELDS, builtinId, builtinType, canRequire, isLocked } from '@/lib/builtin-fields';

/** one row of the input editor: an added input, or (`builtin`) one written in the code of a dashboard window */
export type EditorField = FieldDef & { builtin?: string; hidden?: boolean; locked?: boolean; requirable?: boolean; defaultAr?: string; defaultEn?: string };
type Dict = Record<string, string>;

/** built-in and added inputs of a window as one list, in the order the window shows them */
export function mergeInputs(window: string, added: FieldDef[], rules: Rules, ar: Dict, en: Dict): EditorField[] {
  const builtins: EditorField[] = (BUILTIN_FIELDS[window] ?? []).map((b) => {
    const id = builtinId(b);
    const defaultAr = typeof b === 'string' ? ar[b] ?? b : b[0];
    const defaultEn = typeof b === 'string' ? en[b] ?? b : b[1];
    const r = rules[id];
    return { key: `builtin:${id}`, builtin: id, type: builtinType(b), labelAr: r?.ar ?? defaultAr, labelEn: r?.en ?? defaultEn, defaultAr, defaultEn, hidden: !!r?.hidden && !isLocked(b), required: !!r?.required, locked: isLocked(b), requirable: canRequire(b) };
  });
  const all: EditorField[] = [...builtins, ...added];
  const at = (f: EditorField, i: number) => rules[f.builtin ?? f.key]?.order ?? 1000 + i;
  return all.map((f, i) => [f, at(f, i)] as const).sort((a, b) => a[1] - b[1]).map(([f]) => f);
}

/** back to what is stored: the added inputs (in the form) and the rules of the window */
export function splitInputs(window: string, list: EditorField[]): { fields: FieldDef[]; rules: Rules } {
  const fields = list.filter((f) => !f.builtin);
  const defaults = [...(BUILTIN_FIELDS[window] ?? []).map(builtinId), ...fields.map((f) => f.key)];
  const ids = list.map((f) => f.builtin ?? f.key);
  // an untouched order is not stored, so the window keeps its own layout
  const moved = ids.some((id, i) => id !== defaults[i]);
  const rules: Rules = {};
  list.forEach((f, i) => {
    const order = moved ? i + 1 : undefined;
    if (!f.builtin) { if (order) rules[f.key] = { order }; return; }
    const own = (v: string | undefined, d: string | undefined) => (v?.trim() && v.trim() !== d ? v.trim() : undefined);
    rules[f.builtin] = { hidden: f.hidden, required: f.required, order, ar: own(f.labelAr, f.defaultAr), en: own(f.labelEn, f.defaultEn) };
  });
  return { fields, rules };
}
