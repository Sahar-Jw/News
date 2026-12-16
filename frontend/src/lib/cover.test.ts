import { describe, expect, it } from 'vitest';
import { WIDE_RATIO, asCoverLayout, coverFormValue, layoutOfSize } from './cover';

describe('cover style', () => {
  it('landscape pictures are wide, everything else is normal', () => {
    expect(layoutOfSize(1600, 900)).toBe('wide'); // 16:9
    expect(layoutOfSize(800, 600)).toBe('wide'); // 4:3
    expect(layoutOfSize(1000, 1000)).toBe('normal'); // square
    expect(layoutOfSize(600, 800)).toBe('normal'); // portrait
    expect(layoutOfSize(WIDE_RATIO * 100, 100)).toBe('wide'); // the threshold itself
    expect(layoutOfSize(0, 0)).toBeNull(); // not loaded
  });

  it('only wide / normal are accepted from the API', () => {
    expect(asCoverLayout('wide')).toBe('wide');
    expect(asCoverLayout('normal')).toBe('normal');
    expect(asCoverLayout('')).toBeNull();
    expect(asCoverLayout(undefined)).toBeNull();
  });

  it('names a new file by its position, a saved one by its path', () => {
    expect(coverFormValue('blob:b', ['blob:a', 'blob:b'])).toBe('new:1');
    expect(coverFormValue('news/x.jpg', ['blob:a'])).toBe('news/x.jpg');
    expect(coverFormValue(null, [])).toBe('');
  });
});
