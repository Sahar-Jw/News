import { describe, expect, it } from 'vitest';
import { joinRows, listSpec, splitRows } from './list-fields';

describe('list fields', () => {
  it('keeps the stored format', () => {
    const v = 'الأحد | 9:00 - 11:00\nالاثنين';
    expect(joinRows(splitRows(v, 2))).toBe(v);
    expect(joinRows(splitRows('a\n\n b \r\n', 1))).toBe('a\nb');
  });
  it('keeps an empty middle column', () => {
    const v = 'Ali |  | 0999';
    expect(joinRows(splitRows(v, 4))).toBe(v);
  });
  it('gives one empty row to type into', () => {
    expect(splitRows('', 2)).toEqual([['', '']]);
  });
  it('knows which settings are lists', () => {
    expect(listSpec('women', 'goals_ar')).toBeTruthy();
    expect(listSpec('women', 'vision_ar')).toBeNull();
    expect(listSpec('expo', 'team')?.parts).toHaveLength(4);
  });
});
