import { expect, test, type Page } from '@playwright/test';

async function fresh(page: Page, width: number, height: number, theme: 'dark' | 'light' = 'dark') {
  await page.setViewportSize({ width, height });
  await page.goto('./');
  await page.evaluate((t) => {
    localStorage.clear();
    if (t === 'light') localStorage.setItem('repmax:v1', JSON.stringify({ theme: 'light' }));
  }, theme);
  await page.reload();
  await expect(page.locator('[data-role="result"]')).toHaveText('66,7');
}

const bottom = async (page: Page, selector: string) => {
  const box = (await page.locator(selector).boundingBox())!;
  return box.y + box.height;
};

test.describe('responsive layout', () => {
  // One engine is enough for geometry; fonts are checked per engine below.
  test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || !isMobile, 'geometry checked once');

  const sizes: [number, number][] = [
    [320, 568],
    [360, 640],
    [390, 844],
    [430, 932],
    [844, 390],
    [768, 1024],
    [1024, 768],
    [1440, 900],
  ];
  for (const [w, h] of sizes) {
    for (const theme of ['dark', 'light'] as const) {
      test(`no horizontal overflow at ${w}×${h} (${theme})`, async ({ page }) => {
        await fresh(page, w, h, theme);
        for (const panel of ['equiv', 'percent']) {
          const button = page.locator(`.panel--${panel} .panel__toggle`);
          if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
        }
        await page.locator('[data-role="info-toggle"]').click();
        await page.waitForTimeout(250);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        expect(overflow).toBeLessThanOrEqual(0);
      });
    }
  }

  test('the whole calculator fits the first screen on small phones, with the reps table starting below', async ({ page }) => {
    for (const [w, h] of [
      [320, 568],
      [360, 640],
    ]) {
      await fresh(page, w, h);
      expect(await bottom(page, '.result')).toBeLessThanOrEqual(h);
      const table = (await page.locator('.data--reps').boundingBox())!;
      expect(table.y).toBeLessThan(h);
    }
  });

  test('landscape phones show inputs and result side by side within the screen', async ({ page }) => {
    await fresh(page, 844, 390);
    const inputs = (await page.locator('.inputs').boundingBox())!;
    const result = (await page.locator('.result').boundingBox())!;
    expect(result.x).toBeGreaterThan(inputs.x + inputs.width - 1);
    expect(inputs.y + inputs.height).toBeLessThanOrEqual(390);
    expect(Math.abs(result.y - inputs.y)).toBeLessThan(2);
  });

  test('desktop keeps the calculator in view while the tables scroll', async ({ page }) => {
    await fresh(page, 1440, 900);
    const calc = (await page.locator('.calc').boundingBox())!;
    const tables = (await page.locator('.tables').boundingBox())!;
    expect(tables.x).toBeGreaterThan(calc.x + calc.width);
    await page.mouse.move(tables.x + 20, tables.y + 20);
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
    expect((await page.locator('.calc').boundingBox())!.y).toBeGreaterThanOrEqual(0);
    expect(await bottom(page, '.result')).toBeLessThanOrEqual(900);
  });

  test('current phones show the header, inputs, result and the whole reps table without scrolling', async ({ page }) => {
    // Pixel 7 in Chrome, and a recent iPhone in Safari (visible area with its toolbars).
    for (const [w, h] of [
      [412, 780],
      [402, 760],
      [390, 700],
    ]) {
      await fresh(page, w, h);
      expect(await bottom(page, '.table-card')).toBeLessThanOrEqual(h);
    }
  });

  test('the phone header stays pinned while scrolling', async ({ page }) => {
    await fresh(page, 390, 700);
    await expect(page.locator('.topbar')).not.toHaveClass(/is-scrolled/);
    await page.evaluate(() => window.scrollTo(0, 300));
    await expect(page.locator('.topbar')).toHaveClass(/is-scrolled/);
    expect((await page.locator('.topbar').boundingBox())!.y).toBe(0);
    // A gap separates it from the cards below.
    await page.evaluate(() => window.scrollTo(0, 0));
    const gap = (await page.locator('.inputs').boundingBox())!.y - (await bottom(page, '.topbar'));
    expect(gap).toBeGreaterThanOrEqual(6);
  });

  test('desktop: a calculator taller than the window scrolls until its bottom is visible', async ({ page }) => {
    await fresh(page, 1280, 720);
    await page.locator('[data-role="compare"]').click();
    await page.locator('[data-role="info-toggle"]').click();
    await page.waitForTimeout(300);
    const calcHeight = (await page.locator('.calc').boundingBox())!.height;
    expect(calcHeight).toBeGreaterThan(720);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(100);
    expect(await bottom(page, '.calc')).toBeLessThanOrEqual(720);
  });

  test('typing does not change the layout height', async ({ page }) => {
    await fresh(page, 375, 812);
    const height = async () => page.evaluate(() => document.documentElement.scrollHeight);
    const before = await height();
    await page.locator('.dial--weight').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.dial__input')).toBeFocused();
    expect(await height()).toBe(before);
  });
});

test('self-hosted fonts load and are used for numbers and text', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => document.fonts.ready);
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    const faces = [...document.fonts].map((f) => `${f.family.replace(/"/g, '')} ${f.weight} ${f.status}`);
    const family = (sel: string) => getComputedStyle(document.querySelector(sel)!).fontFamily;
    return {
      faces,
      value: family('.dial__value'),
      body: family('body'),
      barlow700: document.fonts.check('700 46px "Barlow Condensed"'),
      barlow600: document.fonts.check('600 17px "Barlow Condensed"'),
      geist: document.fonts.check('400 16px Geist'),
      // Tabular figures: "111" and "888" must be the same width.
      tabular: (() => {
        const span = document.createElement('span');
        span.className = 'dial__value';
        span.style.position = 'absolute';
        document.body.append(span);
        span.textContent = '111';
        const a = span.getBoundingClientRect().width;
        span.textContent = '888';
        const b = span.getBoundingClientRect().width;
        span.remove();
        return Math.abs(a - b) < 0.5;
      })(),
    };
  });
  expect(fonts.value).toMatch(/^"?Barlow Condensed/);
  expect(fonts.body).toMatch(/^"?Geist/);
  expect(fonts.faces).toContain('Barlow Condensed 700 loaded');
  expect(fonts.faces).toContain('Barlow Condensed 600 loaded');
  expect(fonts.barlow700 && fonts.barlow600 && fonts.geist).toBe(true);
  expect(fonts.tabular).toBe(true);
});

test('a click or tap leaves no focus ring; the keyboard still shows one', async ({ page }) => {
  await page.goto('./');
  const outline = (selector: string) =>
    page.locator(selector).evaluate((el) => getComputedStyle(el).outlineStyle);
  await page.locator('[data-step="a:reps:1"]').click();
  expect(await outline('[data-step="a:reps:1"]')).toBe('none');
  // Dragging the dial focuses it (for its arrow keys) without a ring.
  const box = (await page.locator('.dial--reps').boundingBox())!;
  await page.mouse.move(box.x + 30, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + 30, box.y + 20, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator('.dial--reps')).toBeFocused();
  expect(await outline('.dial--reps')).toBe('none');
  await page.keyboard.press('ArrowUp');
  expect(await outline('.dial--reps')).toBe('solid');
});

test('a tap on the knob does not open typed entry; a tap on the numbers does', async ({ page }) => {
  await page.goto('./');
  await page.locator('.dial--weight .dial__knob').click();
  await expect(page.locator('.dial__input')).toHaveCount(0);
  await page.locator('.dial--weight').click({ position: { x: 30, y: 60 } });
  await expect(page.locator('.dial__input')).toBeFocused();
});

test('the footer links home on the left and shows the brand on the right', async ({ page }) => {
  await page.goto('./');
  const link = page.locator('.footer__link');
  await expect(link).toHaveText('danielalmazan.com');
  await expect(link).toHaveAttribute('href', 'https://danielalmazan.com/');
  const brand = (await page.locator('.footer__brand').boundingBox())!;
  expect(brand.x).toBeGreaterThan((await link.boundingBox())!.x);
  await expect(page.locator('.footer__brand .logo')).toBeVisible();
});

test('makes no requests to other origins', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const external: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(origin) && !r.url().startsWith('data:')) external.push(r.url());
  });
  await page.goto('./');
  await page.waitForLoadState('networkidle');
  expect(external).toEqual([]);
});
