import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

test.describe.configure({ mode: 'serial' });

const result = (page: Page) => page.locator('[data-role="result"]');

/** Loads the app and waits until the service worker controls the page. */
async function installed(page: Page) {
  await page.goto('./');
  await expect(result(page)).toHaveText('66,7');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
    }
  });
}

test('the manifest makes the app installable', async ({ page, request }) => {
  await page.goto('./');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBe('/repmax/manifest.webmanifest');
  const manifest = await (await request.get(href!)).json();
  expect(manifest).toMatchObject({ short_name: 'REPMAX', start_url: './', scope: './', display: 'standalone' });
  for (const icon of manifest.icons) {
    const res = await request.get(new URL(icon.src, new URL(href!, page.url())).href);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('image/png');
  }
  expect(manifest.icons.some((i: { purpose: string }) => i.purpose === 'maskable')).toBe(true);
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  expect((await request.get(apple!)).status()).toBe(200);
});

test('the service worker precaches every file the app needs, under /repmax/ only', async ({ page }) => {
  await installed(page);
  const info = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    const keys = await caches.keys();
    const cache = await caches.open(keys.find((k) => k.startsWith('repmax-'))!);
    const urls = (await cache.keys()).map((r) => new URL(r.url).pathname);
    const used = performance
      .getEntriesByType('resource')
      .map((e) => new URL(e.name).pathname)
      .filter((p) => p.startsWith('/repmax/') && !p.endsWith('sw.js'));
    return { scope: reg!.scope, keys, urls, used };
  });
  expect(info.scope).toMatch(/\/repmax\/$/);
  expect(info.keys.every((k) => k.startsWith('repmax-'))).toBe(true);
  expect(info.urls).toEqual(expect.arrayContaining(['/repmax/', '/repmax/en/', '/repmax/manifest.webmanifest']));
  for (const path of info.used) expect(info.urls).toContain(path);
});

test('works fully offline after the first visit, in both languages', async ({ page, context }) => {
  await installed(page);
  await context.setOffline(true);
  await page.reload();
  await expect(result(page)).toHaveText('66,7');
  await page.locator('.dial--reps').focus();
  await page.keyboard.press('ArrowUp');
  await expect(result(page)).toHaveText('68,3');
  const fontsOk = await page.evaluate(async () => {
    await document.fonts.ready;
    return document.fonts.check('700 46px "Barlow Condensed"') && document.fonts.check('400 16px Geist');
  });
  expect(fontsOk).toBe(true);
  await page.goto('en/?utm=x');
  await expect(page.locator('.result__label')).toHaveText('1RM estimado');
  await expect(result(page)).toHaveText('68,3');
  await context.setOffline(false);
});

test('remembers values offline across reloads', async ({ page, context }) => {
  await installed(page);
  await context.setOffline(true);
  await page.locator('.dial--weight').focus();
  await page.keyboard.press('PageUp');
  await expect(result(page)).toHaveText('70');
  await page.waitForTimeout(400);
  await page.reload();
  await expect(result(page)).toHaveText('70');
  await context.setOffline(false);
});

test('a new deploy is offered, applied only on request, and old caches are removed', async ({ page }) => {
  await installed(page);
  const swPath = 'dist/sw.js';
  const original = readFileSync(swPath, 'utf8');
  const oldVersion = original.match(/const VERSION = '([0-9a-f]+)'/)![1];
  // Same length, different bytes: simulates a new deploy.
  const newVersion = oldVersion.replace(/./, (c) => (c === 'f' ? '0' : 'f'));
  try {
    writeFileSync(swPath, original.replace(`'${oldVersion}'`, `'${newVersion}'`));
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update());
    const toast = page.locator('.toast');
    await expect(toast).toBeVisible({ timeout: 10_000 });
    await expect(toast).toContainText('Nueva versión disponible');
    // Nothing changes until the user asks: the old cache is still in control.
    expect(await page.evaluate(() => caches.keys())).toContain(`repmax-${oldVersion}`);
    await Promise.all([page.waitForEvent('load'), toast.locator('.toast__action').click()]);
    await expect(result(page)).toHaveText('66,7');
    await expect
      .poll(() => page.evaluate(() => caches.keys()))
      .toEqual([`repmax-${newVersion}`]);
    await expect(page.locator('.toast')).toHaveCount(0);
  } finally {
    writeFileSync(swPath, original);
  }
});

test('the update toast can be dismissed', async ({ page }) => {
  await installed(page);
  const swPath = 'dist/sw.js';
  const original = readFileSync(swPath, 'utf8');
  try {
    writeFileSync(swPath, original.replace(/const VERSION = '([0-9a-f])/, (_m, c) => `const VERSION = '${c === 'a' ? 'b' : 'a'}`));
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update());
    await expect(page.locator('.toast')).toBeVisible({ timeout: 10_000 });
    await page.locator('.toast__close').click();
    await expect(page.locator('.toast')).toHaveCount(0);
    await expect(result(page)).toHaveText('66,7');
  } finally {
    writeFileSync(swPath, original);
  }
});
