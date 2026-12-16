import { asCoverLayout, coverFirst, nextCoverLayout, pickCover } from './cover';

describe('cover helpers', () => {
  it('accepts only wide / normal', () => {
    expect(asCoverLayout('wide')).toBe('wide');
    expect(asCoverLayout('normal')).toBe('normal');
    expect(asCoverLayout('tall')).toBeNull();
    expect(asCoverLayout(undefined)).toBeNull();
  });

  it('picks a kept path or the n-th new file, nothing else', () => {
    expect(pickCover('a.jpg', ['a.jpg', 'b.jpg'], [])).toBe('a.jpg');
    expect(pickCover('x.jpg', ['a.jpg'], [])).toBeNull();
    expect(pickCover('new:1', [], ['n0.jpg', 'n1.jpg'])).toBe('n1.jpg');
    expect(pickCover('new:5', [], ['n0.jpg'])).toBeNull();
    expect(pickCover('', ['a.jpg'], [])).toBeNull();
    expect(pickCover(null, ['a.jpg'], [])).toBeNull();
  });

  it('moves the cover to the front and keeps the order of the rest', () => {
    expect(coverFirst(['a', 'b', 'c'], 'c')).toEqual(['c', 'a', 'b']);
    expect(coverFirst(['a', 'b', 'c'], 'a')).toEqual(['a', 'b', 'c']);
    expect(coverFirst(['a', 'b'], null)).toEqual(['a', 'b']);
    expect(coverFirst(['a', 'b'], 'zzz')).toEqual(['a', 'b']);
  });

  it('keeps the old style only while the first picture is unchanged', () => {
    expect(nextCoverLayout('wide', 'normal', 'a', 'b')).toBe('wide'); // the form said so
    expect(nextCoverLayout(null, 'wide', 'a', 'a')).toBeNull(); // the form cleared it
    expect(nextCoverLayout(undefined, 'wide', 'a', 'a')).toBe('wide'); // same cover, nothing sent
    expect(nextCoverLayout(undefined, 'wide', 'a', 'b')).toBeNull(); // another cover: measure again
    expect(nextCoverLayout(undefined, 'wide', undefined, undefined)).toBeNull();
  });
});
