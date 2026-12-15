import { EventEmitter } from 'events';
import { createPublicCache } from './public-cache';

function makeRes() {
  const res: any = new EventEmitter();
  res.statusCode = 200;
  res.headers = {} as Record<string, any>;
  res.setHeader = (k: string, v: any) => { res.headers[k] = v; };
  res.getHeader = (k: string) => res.headers[k];
  res.type = (t: string) => { res.headers['Content-Type'] = t; return res; };
  res.send = jest.fn((b: any) => b);
  return res;
}

/** One request through the middleware. `answer` plays the controller: it runs only when the middleware let the request through. */
function call(mw: any, o: { method?: string; url?: string; headers?: Record<string, string>; cookies?: Record<string, string>; status?: number; body?: string } = {}) {
  const url = o.url ?? '/api/public/news?lang=ar';
  const req: any = { method: o.method ?? 'GET', originalUrl: url, path: url.split('?')[0], headers: o.headers ?? {}, cookies: o.cookies ?? {} };
  const res = makeRes();
  const next = jest.fn(() => {
    res.statusCode = o.status ?? 200;
    res.setHeader('Content-Type', 'application/json');
    res.send(o.body ?? '{"ok":true}');
  });
  mw(req, res, next);
  return { res, next, hit: res.headers['X-Cache'] === 'HIT' };
}

describe('public micro-cache', () => {
  it('serves the second identical anonymous GET from memory', () => {
    const mw = createPublicCache(60_000);
    const first = call(mw);
    expect(first.next).toHaveBeenCalled();
    expect(first.res.headers['X-Cache']).toBe('MISS');
    const second = call(mw);
    expect(second.next).not.toHaveBeenCalled();
    expect(second.hit).toBe(true);
    expect(second.res.send).toHaveBeenCalledWith('{"ok":true}');
  });

  it('keeps Arabic and English answers apart', () => {
    const mw = createPublicCache(60_000);
    call(mw, { headers: { 'x-lang': 'ar' }, body: '{"l":"ar"}' });
    const en = call(mw, { headers: { 'x-lang': 'en' }, body: '{"l":"en"}' });
    expect(en.next).toHaveBeenCalled();
    expect(en.hit).toBe(false);
  });

  it('never caches the article page (it counts views) or routes outside the list', () => {
    const mw = createPublicCache(60_000);
    call(mw, { url: '/api/public/news/5' });
    expect(call(mw, { url: '/api/public/news/5' }).next).toHaveBeenCalled();
    call(mw, { url: '/api/admin/users' });
    expect(call(mw, { url: '/api/admin/users' }).next).toHaveBeenCalled();
  });

  it('never serves or stores a signed-in visitor\'s lists (members-only records), but shares shell endpoints', () => {
    const mw = createPublicCache(60_000);
    call(mw, { cookies: { access_token: 'jwt' } });
    expect(call(mw, { cookies: { access_token: 'jwt' } }).next).toHaveBeenCalled(); // list: bypass
    call(mw, { url: '/api/public/settings', cookies: { access_token: 'jwt' } });
    expect(call(mw, { url: '/api/public/settings', cookies: { access_token: 'jwt' } }).hit).toBe(true); // shell: shared
    expect(call(mw, { url: '/api/public/news?lang=ar', headers: { authorization: 'Bearer x' } }).next).toHaveBeenCalled();
  });

  it('stores only successful answers', () => {
    const mw = createPublicCache(60_000);
    call(mw, { status: 500, body: 'boom' });
    expect(call(mw, { status: 200 }).next).toHaveBeenCalled();
  });

  it('forgets everything after a successful write, so admin edits show at once', () => {
    const mw = createPublicCache(60_000);
    call(mw);
    expect(call(mw).hit).toBe(true);
    const write = call(mw, { method: 'PATCH', url: '/api/admin/news/1' });
    write.res.emit('finish');
    expect(call(mw).hit).toBe(false);
  });

  it('keeps the cache when a write fails', () => {
    const mw = createPublicCache(60_000);
    call(mw);
    const write = call(mw, { method: 'POST', url: '/api/admin/news', status: 400 });
    write.res.statusCode = 400;
    write.res.emit('finish');
    expect(call(mw).hit).toBe(true);
  });

  it('expires entries after the time to live and can be switched off with 0', () => {
    const now = jest.spyOn(Date, 'now');
    const mw = createPublicCache(1000);
    now.mockReturnValue(0);
    call(mw);
    now.mockReturnValue(1500);
    expect(call(mw).hit).toBe(false);
    now.mockRestore();
    const off = createPublicCache(0);
    call(off);
    expect(call(off).next).toHaveBeenCalled();
  });
});
