import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('api helpers (file addresses and query strings)', () => {
  beforeEach(() => { vi.resetModules(); vi.stubEnv('API_URL', 'https://api.example.org/api'); });
  afterEach(() => vi.unstubAllEnvs());

  it('qs drops empty values and encodes the rest', async () => {
    const { qs } = await import('./api');
    expect(qs({ a: 1, b: '', c: null, d: undefined, e: 'x y', f: false })).toBe('?a=1&e=x+y&f=false');
    expect(qs()).toBe('');
    expect(qs({ a: '' })).toBe('');
  });

  it('fileUrl rebases stored paths on the API address', async () => {
    const { fileUrl } = await import('./api');
    expect(fileUrl('/api/files/news/a.jpg')).toBe('https://api.example.org/api/files/news/a.jpg');
    expect(fileUrl('https://cdn.test/a.png')).toBe('https://cdn.test/a.png');
    expect(fileUrl('')).toBe('');
    expect(fileUrl(null)).toBe('');
  });

  it('fileUrl asks for a smaller copy only for stored pictures', async () => {
    const { fileUrl } = await import('./api');
    expect(fileUrl('/api/files/news/a.jpg', 480)).toBe('https://api.example.org/api/files/news/a.jpg?w=480');
    expect(fileUrl('/api/files/news/a.pdf', 480)).toBe('https://api.example.org/api/files/news/a.pdf');
  });

  it('fileUrl keeps the last complete address when two were glued together', async () => {
    const { fileUrl } = await import('./api');
    expect(fileUrl('https://old.test/a.jpg https://new.test/a.jpg')).toBe('https://new.test/a.jpg');
  });

  it('fileSrcSet offers several widths for stored pictures only', async () => {
    const { fileSrcSet } = await import('./api');
    expect(fileSrcSet('/api/files/news/a.webp')).toBe(
      'https://api.example.org/api/files/news/a.webp?w=480 480w, https://api.example.org/api/files/news/a.webp?w=960 960w, https://api.example.org/api/files/news/a.webp?w=1280 1280w',
    );
    expect(fileSrcSet('https://cdn.test/a.png')).toBeUndefined();
  });

  it('withDownload only touches files served by our own API', async () => {
    const { withDownload } = await import('./api');
    expect(withDownload('https://api.example.org/api/files/x.pdf', 'a b.pdf')).toBe('https://api.example.org/api/files/x.pdf?download=1&name=a%20b.pdf');
    expect(withDownload('https://other.test/x.pdf')).toBe('https://other.test/x.pdf');
  });
});
