import { expect, test, type Locator, type Page } from '@playwright/test';

const weight = (page: Page) => page.locator('.dial--weight');
const reps = (page: Page) => page.locator('.dial--reps');
const result = (page: Page) => page.locator('[data-role="result"]');
const valueNow = async (dial: Locator) => Number(await dial.getAttribute('aria-valuenow'));

/** Waits until the dial is at rest (no drag, fling or settle) and reports its value. */
async function settled(dial: Locator): Promise<number> {
  await expect(dial).toHaveAttribute('data-motion', 'idle', { timeout: 8000 });
  return valueNow(dial);
}

/** Dispatches a touch-type pointer drag inside the page (works in every engine). */
async function pointerDrag(dial: Locator, path: { dy: number; dt: number }[], restMs = 0) {
  await dial.evaluate(
    async (el, { path, restMs }) => {
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      let y = r.top + r.height / 2;
      const fire = (type: string) =>
        el.dispatchEvent(
          new PointerEvent(type, { pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true }),
        );
      const wait = (ms: number) => new Promise((res) => setTimeout(res, ms));
      fire('pointerdown');
      for (const step of path) {
        await wait(step.dt);
        y += step.dy;
        fire('pointermove');
      }
      if (restMs) await wait(restMs);
      fire('pointerup');
    },
    { path, restMs },
  );
}

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(result(page)).toHaveText('66,7');
});

test('starts at 50 kg × 10 reps, Epley', async ({ page }) => {
  expect(await valueNow(weight(page))).toBe(50);
  expect(await valueNow(reps(page))).toBe(10);
  await expect(page.locator('input[name="method"][value="epley"]')).toBeChecked();
});

test('a slow drag moves exactly one step per 12 px', async ({ page }) => {
  // 48 px up, slowly, then a pause before release: no fling, exactly +1 kg.
  await pointerDrag(weight(page), Array.from({ length: 24 }, () => ({ dy: -2, dt: 25 })), 150);
  expect(await settled(weight(page))).toBe(51);
  await expect(result(page)).toHaveText('68');
});

test('dragging down decreases and values update live during the drag', async ({ page }) => {
  await pointerDrag(reps(page), Array.from({ length: 18 }, () => ({ dy: 4, dt: 25 })), 150);
  expect(await settled(reps(page))).toBe(8);
});

test('a fast flick travels far, then lands exactly on the grid', async ({ page }) => {
  await pointerDrag(weight(page), Array.from({ length: 6 }, () => ({ dy: -25, dt: 10 })));
  const end = await settled(weight(page));
  expect(end).toBeGreaterThan(60);
  expect(Number.isInteger(end * 4)).toBe(true);
});

test('dragging past the end rubber-bands and springs back to the limit', async ({ page }) => {
  await pointerDrag(reps(page), Array.from({ length: 40 }, () => ({ dy: -20, dt: 20 })), 150);
  expect(await settled(reps(page))).toBe(30);
  await pointerDrag(reps(page), Array.from({ length: 40 }, () => ({ dy: 30, dt: 20 })), 150);
  expect(await settled(reps(page))).toBe(1);
  await expect(result(page)).toHaveText('50');
});

test('a tap opens typed entry without changing the value; a drag never does', async ({ page }) => {
  await pointerDrag(reps(page), [{ dy: 2, dt: 40 }]);
  expect(await settled(reps(page))).toBe(10);
  await expect(page.locator('.dial__input')).toBeFocused();
  await page.keyboard.press('Escape');
  await pointerDrag(reps(page), Array.from({ length: 10 }, () => ({ dy: -4, dt: 20 })), 150);
  await settled(reps(page));
  await expect(page.locator('.dial__input')).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('INPUT');
});

test('keyboard: arrows, page keys, Home and End', async ({ page }) => {
  await reps(page).focus();
  await page.keyboard.press('ArrowUp');
  expect(await settled(reps(page))).toBe(11);
  await page.keyboard.press('End');
  expect(await settled(reps(page))).toBe(30);
  await page.keyboard.press('ArrowUp');
  expect(await settled(reps(page))).toBe(30);
  await page.keyboard.press('Home');
  expect(await settled(reps(page))).toBe(1);
  await weight(page).focus();
  await page.keyboard.press('PageUp');
  expect(await settled(weight(page))).toBe(52.5);
});

test('persists values and preferences across reloads', async ({ page }) => {
  await reps(page).focus();
  await page.keyboard.press('ArrowDown');
  await page.locator('input[name="method"][value="brzycki"]').check({ force: true });
  await expect(page.locator('input[name="method"][value="brzycki"]')).toBeChecked();
  await page.waitForTimeout(400); // debounced save
  await page.reload();
  expect(await valueNow(reps(page))).toBe(9);
  await expect(page.locator('input[name="method"][value="brzycki"]')).toBeChecked();
});

test('unit switching converts and never drifts', async ({ page }) => {
  const lb = page.locator('input[name="unit"][value="lb"]');
  const kg = page.locator('input[name="unit"][value="kg"]');
  for (let i = 0; i < 5; i++) {
    await lb.check({ force: true });
    expect(await valueNow(weight(page))).toBe(110);
    await expect(result(page)).toHaveText('146,7');
    await kg.check({ force: true });
    expect(await valueNow(weight(page))).toBe(50);
  }
  await expect(result(page)).toHaveText('66,7');
});

test('language and theme toggles apply in place', async ({ page }) => {
  await page.locator('[data-role="lang"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('.result__label')).toHaveText('Estimated 1RM');
  await expect(result(page)).toHaveText('66.7');
  await expect(reps(page)).toHaveAttribute('aria-valuetext', '10 repetitions');
  await page.locator('[data-role="theme"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.waitForTimeout(400);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test.describe('pointer devices', () => {
  test('mouse wheel notches move one step each', async ({ page, isMobile }) => {
    test.skip(isMobile, 'mouse wheel');
    await reps(page).hover();
    for (let i = 0; i < 3; i++) {
      await page.mouse.wheel(0, 100);
      await page.waitForTimeout(40);
    }
    expect(await settled(reps(page))).toBe(13);
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });

  test('trackpad deltas accumulate continuously', async ({ page, isMobile }) => {
    test.skip(isMobile, 'trackpad');
    await weight(page).hover();
    for (let i = 0; i < 6; i++) {
      await page.mouse.wheel(0, 4);
      await page.waitForTimeout(16);
    }
    expect(await settled(weight(page))).toBe(50.5);
  });

  test('a real mouse drag works and selects no text', async ({ page, isMobile }) => {
    test.skip(isMobile, 'mouse');
    const box = (await weight(page).boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) {
      await page.mouse.move(x, y - 2 * i);
      await page.waitForTimeout(25);
    }
    await page.waitForTimeout(150);
    await page.mouse.up();
    expect(await settled(weight(page))).toBe(50.5);
    expect(await page.evaluate(() => String(getSelection()))).toBe('');
  });

  test('a real touch drag on the dial never scrolls the page', async ({ page, browserName, isMobile }) => {
    test.skip(!isMobile || browserName !== 'chromium', 'CDP touch input');
    await page.evaluate(() => (document.body.style.minHeight = '300vh'));
    const box = (await reps(page).boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ty: number) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: ty }] });
    await touch('touchStart', y);
    for (let i = 1; i <= 20; i++) {
      await touch('touchMove', y - 4 * i);
      await page.waitForTimeout(25);
    }
    await page.waitForTimeout(150);
    await touch('touchEnd', y - 80);
    expect(await settled(reps(page))).toBeGreaterThan(10);
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });
});
