import { afterEach, describe, expect, it, vi } from 'vitest';
import { clip, jsonLd, siteUrl, stripHtml } from './seo';

describe('stripHtml', () => {
  it('removes tags and scripts and collapses white space', () => {
    expect(stripHtml('<p>Hello&nbsp;<b>world</b></p>\n<script>alert(1)</script><style>p{}</style><p>again</p>')).toBe('Hello world again');
  });
  it('decodes the common entities once', () => {
    expect(stripHtml('Tom &amp; Jerry &lt;3 &quot;x&quot; &#39;y&#39;')).toBe('Tom & Jerry <3 "x" \'y\'');
  });
  it('handles empty input', () => {
    expect(stripHtml(null)).toBe('');
    expect(stripHtml(undefined)).toBe('');
  });
});

describe('clip', () => {
  it('leaves a short text alone', () => expect(clip('short', 160)).toBe('short'));
  it('cuts at a word boundary and adds an ellipsis', () => {
    const out = clip('alpha beta gamma delta epsilon', 18);
    expect(out.endsWith('…')).toBe(true);
    expect(out.length).toBeLessThanOrEqual(18);
    expect(out).toBe('alpha beta gamma…');
  });
  it('cuts a long word without spaces', () => {
    expect(clip('x'.repeat(50), 10)).toBe(`${'x'.repeat(9)}…`);
  });
});

describe('siteUrl', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('is empty when nothing is configured', () => {
    vi.stubEnv('SITE_URL', ''); vi.stubEnv('FRONTEND_URL', '');
    expect(siteUrl()).toBe('');
  });
  it('prefers SITE_URL, falls back to FRONTEND_URL and drops trailing slashes', () => {
    vi.stubEnv('SITE_URL', 'https://example.org//'); vi.stubEnv('FRONTEND_URL', 'https://other.test');
    expect(siteUrl()).toBe('https://example.org');
    vi.stubEnv('SITE_URL', '');
    expect(siteUrl()).toBe('https://other.test');
  });
  it('ignores a value that is not an http(s) address', () => {
    vi.stubEnv('SITE_URL', 'example.org');
    expect(siteUrl()).toBe('');
  });
});

describe('jsonLd', () => {
  it('can never close the script tag it is placed in', () => {
    const out = jsonLd({ headline: '</script><script>alert(1)</script>' });
    expect(out).not.toContain('<');
    expect(JSON.parse(out).headline).toBe('</script><script>alert(1)</script>');
  });
});
