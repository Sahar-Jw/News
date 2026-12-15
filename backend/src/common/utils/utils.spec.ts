import { adminPage, paged, publicPage } from './pagination';
import { parseYoutubeId } from './youtube';
import { escapeLike, sanitizeRichText } from './text';

describe('pagination', () => {
  it('public lists default to 12 and never exceed the maximum', () => {
    expect(publicPage({})).toMatchObject({ page: 1, limit: 12, skip: 0 });
    expect(publicPage({ limit: 500 }).limit).toBe(50);
    expect(publicPage({ limit: 0 }).limit).toBe(12);
    expect(publicPage({ page: -3, limit: 10 })).toMatchObject({ page: 1, skip: 0 });
    expect(publicPage({ page: 3, limit: 10 }).skip).toBe(20);
  });
  it('admin tables accept "all" and otherwise a number', () => {
    expect(adminPage({ limit: 'all' })).toMatchObject({ all: true, page: 1 });
    expect(adminPage({ limit: '20', page: 2 })).toMatchObject({ limit: 20, skip: 20, all: false });
  });
  it('builds the meta block', () => {
    expect(paged([1, 2], 25, publicPage({ page: 2, limit: 10 })).meta).toEqual({ page: 2, limit: 10, total: 25, totalPages: 3, from: 11, to: 12 });
    expect(paged([], 0, publicPage({})).meta).toMatchObject({ total: 0, totalPages: 1, from: 0, to: 0 });
  });
});

describe('parseYoutubeId', () => {
  const id = 'dQw4w9WgXcQ';
  it.each([
    [`https://www.youtube.com/watch?v=${id}`],
    [`https://youtu.be/${id}?t=5`],
    [`https://m.youtube.com/shorts/${id}`],
    [`https://www.youtube-nocookie.com/embed/${id}`],
    [`youtube.com/live/${id}`],
  ])('reads %s', (url) => expect(parseYoutubeId(url)).toBe(id));
  it.each([[null], [''], ['https://vimeo.com/123'], ['https://youtube.com/watch?v=short'], ['javascript:alert(1)'], ['https://evil.com/watch?v=dQw4w9WgXcQ']])('rejects %p', (v) => {
    expect(parseYoutubeId(v as any)).toBeNull();
  });
});

describe('escapeLike', () => {
  it('escapes the LIKE wildcards so a search for "100%" is literal', () => {
    expect(escapeLike('100%_x')).not.toContain('100%_x');
    expect(escapeLike('plain')).toBe('plain');
  });
});

describe('sanitizeRichText (stored XSS guard for every HTML body)', () => {
  it('keeps ordinary formatting', () => {
    expect(sanitizeRichText('<p>Hello <strong>world</strong></p>')).toContain('<strong>world</strong>');
  });
  it('removes scripts, event handlers and javascript: links', () => {
    const out = sanitizeRichText('<p onclick="x()">a</p><script>alert(1)</script><img src="x" onerror="alert(1)"><a href="javascript:alert(1)">l</a>') ?? '';
    expect(out).not.toMatch(/<script/i);
    expect(out).not.toMatch(/onclick|onerror/i);
    expect(out).not.toMatch(/javascript:/i);
  });
  it('removes iframes that are not on the allow-list', () => {
    expect(sanitizeRichText('<iframe src="https://evil.example/x"></iframe>') ?? '').not.toMatch(/evil\.example/);
  });
  it('passes null through and turns an empty string into an empty string', () => {
    expect(sanitizeRichText('')).toBe('');
    expect(sanitizeRichText(null)).toBeNull();
  });
});
