import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// React's request memo is not available outside a render; a plain function keeps the tests independent of each other.
vi.mock('react', async (orig) => ({ ...(await orig<typeof import('react')>()), cache: <T,>(fn: T) => fn }));
const incoming = new Headers();
vi.mock('next/headers', () => ({ headers: async () => incoming }));

import { serverApiUrl, serverData, serverGet } from './server-api';

const json = (body: unknown, init: ResponseInit = {}) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' }, ...init });

describe('server-api', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('API_URL', 'https://api.example.org/api');
    vi.stubEnv('INTERNAL_API_URL', '');
    incoming.delete('x-forwarded-for'); incoming.delete('user-agent'); incoming.delete('x-real-ip');
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it('reads JSON and returns it', async () => {
    fetchMock.mockResolvedValue(json({ id: 1 }));
    expect(await serverGet('/public/news/1', 'ar')).toEqual({ ok: true, data: { id: 1 } });
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.example.org/api/public/news/1');
  });

  it('asks for the right language, never lets Next cache the answer and sets a time limit', async () => {
    fetchMock.mockResolvedValue(json({}));
    await serverGet('/public/home', 'en');
    const init = fetchMock.mock.calls[0][1];
    expect(init.headers['X-Lang']).toBe('en');
    expect(init.cache).toBe('no-store');
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('forwards the visitor\'s address and browser so the API\'s view counter sees the real visitor', async () => {
    incoming.set('x-forwarded-for', '203.0.113.9'); incoming.set('user-agent', 'Mozilla/5.0 test');
    fetchMock.mockResolvedValue(json({}));
    await serverGet('/public/news/1');
    const h = fetchMock.mock.calls[0][1].headers;
    expect(h['X-Forwarded-For']).toBe('203.0.113.9');
    expect(h['User-Agent']).toBe('Mozilla/5.0 test');
  });

  it('prefers INTERNAL_API_URL (an address only the server can reach)', () => {
    vi.stubEnv('INTERNAL_API_URL', 'http://backend:3001/api/');
    expect(serverApiUrl()).toBe('http://backend:3001/api');
  });

  it('survives a doubled or spaced value in the environment variable', () => {
    vi.stubEnv('INTERNAL_API_URL', '');
    vi.stubEnv('API_URL', '  https://x.test/api   https://x.test/api ');
    expect(serverApiUrl()).toBe('https://x.test/api');
  });

  it('reports an HTTP error status instead of throwing', async () => {
    fetchMock.mockResolvedValue(new Response('nope', { status: 404 }));
    expect(await serverGet('/public/news/9')).toEqual({ ok: false, status: 404 });
  });

  it('treats a non-JSON answer (a proxy or maintenance page) as a failure', async () => {
    fetchMock.mockResolvedValue(new Response('<html>maintenance</html>', { status: 200, headers: { 'content-type': 'text/html' } }));
    expect(await serverGet('/public/news/1')).toEqual({ ok: false, status: 502 });
  });

  it('turns a network error or timeout into status 0 so the page falls back to the browser', async () => {
    fetchMock.mockRejectedValue(new Error('ECONNREFUSED'));
    expect(await serverGet('/public/news/1')).toEqual({ ok: false, status: 0 });
  });

  it('serverData returns the data or null', async () => {
    fetchMock.mockResolvedValueOnce(json({ a: 1 }));
    expect(await serverData('/x')).toEqual({ a: 1 });
    fetchMock.mockResolvedValueOnce(new Response('', { status: 500 }));
    expect(await serverData('/x')).toBeNull();
  });
});
