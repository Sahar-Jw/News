import { expect, test } from '@playwright/test';

const EMAIL = process.env.SEED_ADMIN_EMAIL;
const PASSWORD = process.env.SEED_ADMIN_PASSWORD;
const API = process.env.API_URL || 'http://localhost:3001/api';
const slug = `e2e-form-${Date.now()}`;
const title = `E2E form ${Date.now()}`;
let cookie = '';
let session = [];
let formId;

// the form of this test is made and removed through the API; everything about it is then done in the browser
test.beforeAll(async () => {
  const login = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: EMAIL, password: PASSWORD }) });
  const pairs = login.headers.getSetCookie().map((c) => c.split(';')[0]);
  cookie = pairs.join('; ');
  session = pairs.map((p) => ({ name: p.slice(0, p.indexOf('=')), value: p.slice(p.indexOf('=') + 1), domain: new URL(API).hostname, path: '/' }));
  const made = await fetch(`${API}/admin/forms`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify({ slug, titleAr: title, titleEn: title, fields: [{ key: 'full_name', type: 'text', labelAr: 'الاسم', labelEn: 'Full name', required: true, role: 'name' }] }) });
  if (!made.ok) throw new Error(`could not create the test form: ${made.status}`);
  formId = (await made.json()).id;
});
test.afterAll(async () => {
  if (formId) await fetch(`${API}/admin/forms/${formId}?deleteSubmissions=true`, { method: 'DELETE', headers: { Cookie: cookie } });
});
test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });

// signing in is limited to 5 a minute, so these tests reuse the one session made above (the sign-in screen is covered by site.spec)
const signIn = (page) => page.context().addCookies(session);

test('forms screen: add an input, be stopped without a label, save and preview', async ({ page }) => {
  await signIn(page);
  await page.goto('/en/admin/settings/?page=forms');
  await page.getByRole('searchbox', { name: 'Search' }).fill(title);
  await page.getByRole('button', { name: 'Edit' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: '+ Long text' }).click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog.getByText(/need fixing before saving/)).toBeVisible();
  const card = dialog.locator('[data-input-card="textarea_2"]');
  await card.getByPlaceholder('Label (Arabic)').fill('رسالتك');
  await card.getByPlaceholder('Label (English)').fill('Your message');
  await dialog.getByRole('button', { name: 'The form as visitors see it' }).click();
  await expect(dialog.getByText('Your message')).toBeVisible();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
});

test('a visitor message shows in the requests table and can be handled', async ({ page }) => {
  const name = `Browser Visitor ${Date.now()}`;
  const body = new FormData();
  body.append('data', JSON.stringify({ name, email: `v${Date.now()}@example.com`, subject: 'Hello', message: 'A message from the browser test' }));
  body.append('consent', 'true');
  const sent = await fetch(`${API}/public/forms/contact/submit`, { method: 'POST', body });
  expect(sent.ok).toBeTruthy();
  const { id } = await sent.json();
  try {
    await signIn(page);
    await page.goto('/en/admin/messages/');
    await page.getByRole('row').filter({ hasText: name }).getByRole('button', { name: 'Open' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('textbox', { name: /message/i }).first()).toBeVisible();
    await dialog.getByLabel('Internal notes').fill('handled by the browser test');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('Saved').first()).toBeVisible();
    await expect(dialog.getByLabel('Internal notes')).toHaveValue('handled by the browser test');
  } finally {
    await fetch(`${API}/admin/forms/submissions/${id}`, { method: 'DELETE', headers: { Cookie: cookie } });
  }
});

test('backups screen opens', async ({ page }) => {
  await signIn(page);
  await page.goto('/en/admin/settings/?page=backups');
  await expect(page.getByRole('button', { name: 'Back up now' })).toBeVisible();
});
