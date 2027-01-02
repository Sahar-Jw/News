import { describe, expect, it } from 'vitest';
import { mergeInputs, splitInputs } from './window-fields';

const added = [{ key: 'text_1', type: 'text', labelAr: 'إضافي' }];
const dict = { 'tr.trainerNameAr': 'a', 'tr.trainerNameEn': 'b', 'tr.bioAr': 'c', 'tr.bioEn': 'd' };

describe('window inputs', () => {
  it('lists built-in and added inputs together and stores nothing extra when untouched', () => {
    const list = mergeInputs('trainer', added, {}, dict, dict);
    expect(list.map((f) => f.builtin ?? f.key)).toEqual(['tr.trainerNameAr', 'tr.trainerNameEn', 'tr.bioAr', 'tr.bioEn', 'text_1']);
    const out = splitInputs('trainer', list);
    expect(out.fields).toEqual(added);
    expect(Object.values(out.rules).every((r) => !r.order && !r.ar && !r.hidden)).toBe(true);
  });
  it('keeps a new order, name and deletion', () => {
    const list = mergeInputs('trainer', added, {}, dict, dict);
    const [first, ...rest] = list;
    const next = [...rest, { ...first, labelAr: 'الاسم' }];
    next[0] = { ...next[0], hidden: true };
    const { rules } = splitInputs('trainer', next);
    expect(rules['tr.trainerNameAr']).toMatchObject({ order: 5, ar: 'الاسم' });
    expect(rules['tr.trainerNameEn']).toMatchObject({ order: 1, hidden: true });
    expect(mergeInputs('trainer', added, rules, dict, dict).map((f) => f.key)).toEqual(next.map((f) => f.key));
  });
});
