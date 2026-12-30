import { describe, expect, it } from 'vitest';
import type { FieldDef } from '../../site/dynamic-form';
import { move, problems, tidy } from './field-rules';

const en = (_ar: string, e: string) => e;
const text = (key: string, more: Partial<FieldDef> = {}): FieldDef => ({ key, type: 'text', labelAr: 'x', ...more });

describe('rules of the form builder', () => {
  it('drops a condition that no longer points at an earlier input', () => {
    const kept = tidy([text('a'), text('b', { showIf: { key: 'a', equals: '1' } })]);
    expect(kept[1].showIf).toBeDefined();
    expect(tidy(move(kept, 1, -1))[0].showIf).toBeUndefined();
  });
  it('finds unfinished inputs', () => {
    const out = problems([text('a', { labelAr: ' ' }), { key: 'b', type: 'select', labelAr: 'x', options: [] }, text('c', { minLength: 5, maxLength: 2 }), text('d')], en);
    expect(Object.keys(out)).toEqual(['a', 'b', 'c']);
  });
  it('does not move past the ends', () => {
    expect(move([1, 2], 0, -1)).toEqual([1, 2]);
  });
});
