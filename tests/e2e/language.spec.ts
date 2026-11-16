import { expect, test, type Page } from '@playwright/test';

// The interface follows the device language until the user picks one.
// Projects run on a Spanish device (es-ES) by default.

async function fresh(page: Page, path: string) {
  await page.goto(path);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}

test('a Spanish device starts in Spanish on both entries', async ({ page }) => {
  for (const path of ['./', 'en/']) {
    await fresh(page, path);
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.locator('.result__label')).toHaveText('1RM estimado');
    await expect(page.locator('[data-role="result"]')).toHaveText('66,7');
  }
});

test.describe('on an English device', () => {
  test.use({ locale: 'en-GB' });

  test('starts in English on both entries, until a language is chosen', async ({ page }) => {
    for (const path of ['./', 'en/']) {
      await fresh(page, path);
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.locator('.result__label')).toHaveText('Estimated 1RM');
      await expect(page.locator('[data-role="result"]')).toHaveText('66.7');
      await expect(page.locator('[data-method="average"]')).toHaveText('Avg. E-B');
    }
    await page.locator('[data-role="lang"]').click();
    await page.waitForTimeout(400);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.locator('.result__label')).toHaveText('1RM estimado');
    await expect(page.locator('[data-method="average"]')).toHaveText('Media E-B');
  });
});

test.describe('on a French device', () => {
  test.use({ locale: 'fr-FR' });

  test('falls back to English', async ({ page }) => {
    await fresh(page, './');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});
