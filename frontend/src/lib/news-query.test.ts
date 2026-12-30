import { describe, expect, it } from 'vitest';
import { newsQuery } from './news-query';

describe('newsQuery', () => {
  it('reads the address, with safe defaults', () => {
    const q = newsQuery('ar', (n) => ({ q: 'x', page: 'abc' })[n as 'q' | 'page']);
    expect(q).toMatchObject({ lang: 'ar', q: 'x', category: '', page: 1, limit: 12 });
  });
});
