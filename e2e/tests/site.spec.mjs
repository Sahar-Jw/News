import { expect, test } from '@playwright/test';

const EMAIL = process.env.SEED_ADMIN_EMAIL;
const PASSWORD = process.env.SEED_ADMIN_PASSWORD;

/** every test also fails on a script error in the page */
test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });

for (const lang of ['ar', 'en']) {
  test(`home and news list open (${lang})`, async ({ page }) => {
    await page.goto(`/${lang}/`);
    await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
    await page.goto(`/${lang}/media/`);
    const article = page.locator(`main a[href*="/${lang}/news/"], a[href*="/${lang}/news/"]`).first();
    await expect(article).toBeVisible();
    await article.click();
    await expect(page).toHaveURL(new RegExp(`/${lang}/news/\\d+`));
    await expect(page.locator('h1').first()).toBeVisible();
  });
}

test('a wrong password is refused with a message', async ({ page }) => {
  await page.goto('/en/login/');
  await page.locator('input[type=email]').fill(EMAIL);
  await page.locator('input[type=password]').fill('not-the-password-1');
  await page.locator('input[type=password]').press('Enter');
  await expect(page.getByText(/incorrect|wrong|not correct/i).first()).toBeVisible();
  await expect(page).toHaveURL(/login/);
});

test('the administrator signs in and reaches the dashboard', async ({ page }) => {
  await page.goto('/en/login/');
  await page.locator('input[type=email]').fill(EMAIL);
  await page.locator('input[type=password]').fill(PASSWORD);
  await page.locator('input[type=password]').press('Enter');
  await expect(page).not.toHaveURL(/login/);
  await page.goto('/en/admin/news/');
  await expect(page.locator('table').first()).toBeVisible();
});
