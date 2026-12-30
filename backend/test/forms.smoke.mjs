// Behaviour of the forms feature (definitions, public submit, requests, export, erasure) against a RUNNING API with a disposable database.
// Run: SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=... DEMO_USERS_PASSWORD=... npm run test:smoke
// It creates records, so it refuses an address that is not this machine.
import ExcelJS from 'exceljs';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

const API = process.env.SMOKE_API_URL ?? 'http://127.0.0.1:3001/api';
assert.match(new URL(API).hostname, /^(localhost|127\.0\.0\.1)$/, 'the smoke test writes data: run it against a local test API only');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWPgirHFihiGlgQA3+kowQSwP6AAAAAASUVORK5CYII=', 'base64');
const slug = `forms-smoke-${Date.now()}`;

async function signIn(email, password) {
  const res = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  assert.equal(res.status, 200, `sign in as ${email}`);
  return res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
}
let cookie = '';
async function call(path, { method = 'GET', body, as = cookie } = {}) {
  const headers = { 'X-Lang': 'ar', ...(as ? { Cookie: as } : {}) };
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const res = await fetch(API + path, { method, headers, body: body instanceof FormData ? body : body && JSON.stringify(body) });
  const text = await res.text();
  let data = text;
  try { data = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, data };
}
const ok = (r, what) => { assert.ok(r.status >= 200 && r.status < 300, `${what}: ${r.status} ${JSON.stringify(r.data)}`); return r.data; };
function send(data, { file, extra = {} } = {}) {
  const f = new FormData();
  for (const [k, v] of Object.entries({ data: JSON.stringify(data), consent: 'true', ...extra })) f.append(k, v);
  if (file) f.append('f_cv', new Blob([file], { type: 'image/png' }), 'cv.png');
  return call(`/public/forms/${slug}/submit`, { method: 'POST', body: f, as: '' });
}

const fields = [
  { key: 'full_name', type: 'text', labelAr: 'الاسم', labelEn: 'Name', required: true, role: 'name' },
  { key: 'mail', type: 'email', labelAr: 'البريد', labelEn: 'Email', required: true, role: 'email' },
  { key: 'city', type: 'select', labelAr: 'المدينة', labelEn: 'City', options: [{ value: 'a', ar: 'دمشق', en: 'Damascus' }] },
  { key: 'secret', type: 'text', labelAr: 'رقم الهوية', labelEn: 'ID number', sensitive: true },
  { key: 'cv', type: 'file', labelAr: 'مرفق', labelEn: 'CV', fileKinds: ['image'], maxFiles: 1 },
];

let formId;
let copyId;
let first;

describe('forms', { concurrency: false }, () => {
  before(async () => { cookie = await signIn(process.env.SEED_ADMIN_EMAIL, process.env.SEED_ADMIN_PASSWORD); });
  after(async () => {
    for (const id of [copyId, formId]) if (id) await call(`/admin/forms/${id}?deleteSubmissions=true`, { method: 'DELETE' });
  });

  it('creates, reads and lists a form; a slug is used once', async () => {
    const made = ok(await call('/admin/forms', { method: 'POST', body: { slug, titleAr: 'نموذج', titleEn: 'Smoke form', fields, dedupe: 'recent-email' } }), 'create');
    formId = made.id;
    assert.equal(made.version, 1);
    assert.equal((await call('/admin/forms', { method: 'POST', body: { slug, titleAr: 'نموذج' } })).status, 409);
    assert.ok(ok(await call('/admin/forms'), 'list').some((f) => f.id === formId && f.submissionsTotal === 0));
    assert.equal(ok(await call(`/admin/forms/${formId}`), 'one').fields.length, fields.length);
  });

  it('bumps the version only when the inputs change, and never returns a webhook secret', async () => {
    const titled = ok(await call(`/admin/forms/${formId}`, { method: 'PATCH', body: { titleEn: 'Renamed' } }), 'rename');
    assert.equal(titled.version, 1);
    const hooked = ok(await call(`/admin/forms/${formId}`, { method: 'PATCH', body: { fields: [...fields, { key: 'note_1', type: 'note', labelAr: 'ملاحظة' }], integrations: [{ name: 'crm', url: 'https://example.com/h', secret: 's3cret', events: ['submitted'], enabled: false }] } }), 'fields');
    assert.equal(hooked.version, 2);
    assert.equal(hooked.integrations[0].hasSecret, true);
    assert.equal(hooked.integrations[0].secret, undefined);
  });

  it('shows visitors the form without staff settings', async () => {
    const seen = ok(await call(`/public/forms/${slug}`, { as: '' }), 'public one');
    assert.equal(seen.integrations, undefined);
    assert.equal(seen.notifyEmails, undefined);
    assert.ok(ok(await call('/public/forms?lang=en', { as: '' }), 'public list').some((f) => f.slug === slug && f.title === 'Renamed'));
  });

  it('refuses bad requests and stores a complete one with its file', async () => {
    assert.equal((await send({})).status, 400);
    assert.equal((await send({ full_name: 'x y', mail: 'a@example.com' }, { extra: { consent: 'false' } })).status, 400);
    assert.equal((await send({ full_name: 'bot' }, { extra: { website: 'spam' } })).data.id, 0);
    first = ok(await send({ full_name: 'زائر', mail: 'V@Example.com', city: 'a', secret: '12345' }, { file: PNG }), 'submit');
    assert.match(first.reference, /^FRM-\d{4}-\d{5,}$/);
    const again = ok(await send({ full_name: 'زائر', mail: 'v@example.com' }), 'repeat');
    assert.equal(again.id, 0, 'the same e-mail straight away is not stored twice');
  });

  it('lists requests with masked sensitive answers, then opens one', async () => {
    const list = ok(await call(`/admin/forms/submissions?formId=${formId}&lang=en`), 'list');
    assert.equal(list.data.length, 1);
    const row = list.data[0];
    assert.equal(row.applicantEmail, 'v@example.com');
    assert.equal(row.cells.city, 'Damascus');
    assert.equal(row.cells.secret, '••••••');
    assert.equal(row.files.length, 1);
    assert.equal(row.answers, undefined);
    const full = ok(await call(`/admin/forms/submissions/${first.id}`), 'detail');
    assert.equal(full.answers.secret, '12345', 'the administrator holds the sensitive permission');
    assert.equal(full.isRead, true);
    ok(await call('/admin/forms/unread'), 'unread');
    assert.ok(ok(await call('/admin/forms/for-requests'), 'for requests').some((f) => f.id === formId));
  });

  it('updates, bulk updates and protects a status that is in use', async () => {
    assert.equal(ok(await call(`/admin/forms/submissions/${first.id}`, { method: 'PATCH', body: { status: 'in_review', staffNotes: 'n' } }), 'update').status, 'in_review');
    assert.equal((await call(`/admin/forms/submissions/${first.id}`, { method: 'PATCH', body: { status: 'nope' } })).status, 400);
    assert.equal(ok(await call('/admin/forms/submissions/bulk-update', { method: 'POST', body: { ids: [first.id], status: 'new' } }), 'bulk').updated, 1);
    assert.equal((await call(`/admin/forms/${formId}`, { method: 'PATCH', body: { statuses: [{ key: 'other', ar: 'أخرى' }] } })).status, 400);
    // mail is not configured on a test machine: the message is refused but recorded
    await call(`/admin/forms/submissions/${first.id}/contact`, { method: 'POST', body: { subject: 'hi', body: 'hello' } });
    assert.equal(ok(await call(`/admin/forms/submissions/${first.id}`), 'detail').messages.length, 1);
  });

  it('exports, erases personal data and deletes', async () => {
    const res = await fetch(`${API}/admin/forms/submissions/export?format=xlsx&formId=${formId}&lang=en`, { headers: { Cookie: cookie } });
    assert.equal(res.status, 200);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(Buffer.from(await res.arrayBuffer()));
    assert.equal(book.worksheets[0].rowCount, 2);
    ok(await call(`/admin/forms/submissions/${first.id}/anonymize`, { method: 'POST' }), 'anonymize');
    const gone = ok(await call(`/admin/forms/submissions/${first.id}`), 'detail');
    assert.deepEqual([gone.applicantEmail, gone.answers, gone.files, gone.messages], [null, {}, [], []]);
    assert.equal((await call(`/admin/forms/${formId}`, { method: 'DELETE' })).status, 409, 'a form with requests needs a confirmation');
    assert.equal(ok(await call('/admin/forms/submissions/bulk-delete', { method: 'POST', body: { ids: [first.id] } }), 'bulk delete').deleted, 1);
  });

  it('duplicates a form closed, without its integrations', async () => {
    const copy = ok(await call(`/admin/forms/${formId}/duplicate`, { method: 'POST', body: { slug: `${slug}-copy` } }), 'duplicate');
    copyId = copy.id;
    assert.deepEqual([copy.isOpen, copy.integrations, copy.version], [false, [], 1]);
  });

  it('keeps people without the permission out', async () => {
    assert.equal((await call('/admin/forms', { as: '' })).status, 401);
    const reader = await signIn('reader@example.test', process.env.DEMO_USERS_PASSWORD);
    for (const path of ['/admin/forms', '/admin/forms/submissions', `/admin/forms/${formId}`]) assert.equal((await call(path, { as: reader })).status, 403, path);
  });
});
