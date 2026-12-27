// End-to-end check of the flows that have broken before, against a RUNNING API with a disposable database (CI does this).
// Run: SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=... npm run test:smoke
// It creates records, so it refuses an address that is not this machine.
import ExcelJS from 'exceljs';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

const API = process.env.SMOKE_API_URL ?? 'http://127.0.0.1:3001/api';
assert.match(new URL(API).hostname, /^(localhost|127\.0\.0\.1)$/, 'the smoke test writes data: run it against a local test API only');
const email = process.env.SEED_ADMIN_EMAIL;
const password = process.env.SEED_ADMIN_PASSWORD;

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWPgirHFihiGlgQA3+kowQSwP6AAAAAASUVORK5CYII=', 'base64');
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
let cookie = '';
let newsId;
let formId;

async function call(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'X-Lang': 'ar', ...(auth && cookie ? { Cookie: cookie } : {}) };
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const res = await fetch(API + path, { method, headers, body: body instanceof FormData ? body : body && JSON.stringify(body) });
  const text = await res.text();
  let data = text;
  try { data = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, data, cookies: res.headers.getSetCookie() };
}
const multipart = (fields, files = []) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  for (const [field, bytes, name, type] of files) f.append(field, new Blob([bytes], { type }), name);
  return f;
};
const ok = (r, what) => assert.ok(r.status >= 200 && r.status < 300, `${what}: ${r.status} ${JSON.stringify(r.data)}`);

describe('API smoke test', { concurrency: false }, () => {
  before(() => assert.ok(email && password, 'set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD'));
  after(async () => {
    if (newsId) await call(`/admin/news/${newsId}`, { method: 'DELETE' });
    if (formId) await call(`/admin/forms/${formId}`, { method: 'DELETE' });
  });

  it('refuses a wrong password and an anonymous admin request', async () => {
    const bad = await call('/auth/login', { method: 'POST', body: { email, password: `${password}x` } });
    assert.equal(bad.status, 401);
    assert.equal((await call('/admin/news', { auth: false })).status, 401);
  });

  it('signs in and receives the session cookies', async () => {
    const r = await call('/auth/login', { method: 'POST', body: { email, password } });
    ok(r, 'login');
    cookie = r.cookies.map((c) => c.split(';')[0]).join('; ');
    assert.match(cookie, /access_token=/);
    assert.match(cookie, /refresh_token=/);
  });

  it('adds news with a picture and a PDF', async () => {
    const r = await call('/admin/news', {
      method: 'POST',
      body: multipart(
        { title: 'خبر للاختبار الآلي', mainCategory: 'اختبار', status: 'published', language: 'ar' },
        [['images', PNG, 'صورة.png', 'image/png'], ['pdf', PDF, 'ملف.pdf', 'application/pdf']],
      ),
    });
    ok(r, 'create news');
    newsId = r.data.id;
    assert.ok(newsId, 'the new record has an id');
  });

  it('adds another PDF while editing a news item that already has pictures', async () => {
    const r = await call(`/admin/news/${newsId}`, { method: 'PATCH', body: multipart({ title: 'خبر معدّل' }, [['pdf', PDF, 'second.pdf', 'application/pdf']]) });
    ok(r, 'edit news');
    const seen = await call(`/public/news/${newsId}`, { auth: false });
    ok(seen, 'read the news as a visitor');
    assert.equal(seen.data.title, 'خبر معدّل');
  });

  it('exports the news to a readable Excel file', async () => {
    const res = await fetch(`${API}/admin/news/export?format=xlsx&columns=id,title`, { headers: { Cookie: cookie } });
    assert.equal(res.status, 200);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(Buffer.from(await res.arrayBuffer()));
    assert.ok(book.worksheets[0].rowCount >= 2, 'a header row and at least one record');
  });

  it('answers bad input with 400, never with a server error', async () => {
    assert.equal((await call('/public/news?q=%00', { auth: false })).status, 400);
    assert.equal((await call('/public/forms/%00', { auth: false })).status, 400);
    assert.equal((await call(`/admin/news/${newsId}`, { method: 'PATCH', body: { title: null } })).status, 400);
  });

  it('creates a form, rejects an incomplete request and stores a complete one', async () => {
    const slug = `smoke-${Date.now()}`;
    const made = await call('/admin/forms', {
      method: 'POST',
      body: { slug, titleAr: 'نموذج اختبار', isOpen: true, fields: [{ key: 'full_name', type: 'text', labelAr: 'الاسم', required: true }] },
    });
    ok(made, 'create form');
    formId = made.data.id;
    const send = (data) => call(`/public/forms/${slug}/submit`, { method: 'POST', auth: false, body: multipart({ data: JSON.stringify(data), consent: 'true' }) });
    const empty = await send({});
    assert.equal(empty.status, 400);
    assert.match(JSON.stringify(empty.data), /full_name/, 'the error names the field, so it can be shown under it');
    const full = await send({ full_name: 'زائر' });
    ok(full, 'submit form');
    assert.ok(full.data.reference, 'the sender gets a reference number');
  });
});
