import { expect, test, type Locator, type Page } from '@playwright/test';

const weight = (page: Page) => page.locator('.dial--weight');
const reps = (page: Page) => page.locator('.dial--reps');
const result = (page: Page) => page.locator('[data-role="result"]');
const editor = (page: Page) => page.locator('.dial__input');
const button = (page: Page, step: string) => page.locator(`[data-step="a:${step}"]`);

async function settled(dial: Locator): Promise<number> {
  await expect(dial).toHaveAttribute('data-motion', 'idle', { timeout: 8000 });
  return Number(await dial.getAttribute('aria-valuenow'));
}

/** A short touch-type tap (pointerdown → pointerup) dispatched in the page. */
async function tap(dial: Locator) {
  await dial.evaluate(async (el) => {
    const r = el.getBoundingClientRect();
    const init = { pointerId: 3, pointerType: 'touch', isPrimary: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true };
    el.dispatchEvent(new PointerEvent('pointerdown', init));
    await new Promise((res) => setTimeout(res, 40));
    el.dispatchEvent(new PointerEvent('pointerup', init));
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(result(page)).toHaveText('66,7');
});

test.describe('± buttons', () => {
  test('step weight by 0.25 kg and reps by 1, keeping the dial in sync', async ({ page }) => {
    await button(page, 'weight:1').click();
    expect(await settled(weight(page))).toBe(50.25);
    await button(page, 'weight:-1').click();
    await button(page, 'weight:-1').click();
    expect(await settled(weight(page))).toBe(49.75);
    await button(page, 'reps:1').click();
    expect(await settled(reps(page))).toBe(11);
    await expect(weight(page).locator('.dial__value')).toHaveText('49,75');
    await expect(result(page)).toHaveText('68'); // 49.75 × (1 + 11/30) = 67.99
  });

  test('step in 0.5 lb in pounds mode', async ({ page }) => {
    await page.locator('input[name="unit"][value="lb"]').check({ force: true });
    await button(page, 'weight:1').click();
    expect(await settled(weight(page))).toBe(110.5);
  });

  test('holding repeats and speeds up; releasing stops', async ({ page }) => {
    const box = (await button(page, 'reps:1').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(1000); // 1 + repeats after 400 ms at 120 ms ≈ 6
    await page.mouse.up();
    const afterHold = await settled(reps(page));
    expect(afterHold).toBeGreaterThanOrEqual(14);
    expect(afterHold).toBeLessThanOrEqual(18);
    await page.waitForTimeout(400);
    expect(await settled(reps(page))).toBe(afterHold);
  });

  test('stop at the limits', async ({ page }) => {
    await reps(page).focus();
    await page.keyboard.press('End');
    await button(page, 'reps:1').click();
    expect(await settled(reps(page))).toBe(30);
    await expect(button(page, 'reps:1')).toHaveClass(/is-limit/);
  });

  test('work from the keyboard and never focus a text field', async ({ page }) => {
    await button(page, 'reps:1').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    expect(await settled(reps(page))).toBe(12);
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BUTTON');
  });

  test('have translated accessible names', async ({ page }) => {
    await expect(button(page, 'weight:1')).toHaveAttribute('aria-label', 'Sumar');
    await page.locator('[data-role="lang"]').click();
    await expect(button(page, 'weight:1')).toHaveAttribute('aria-label', 'Increase');
  });
});

test.describe('typed entry', () => {
  test('a tap opens a pre-selected numeric field', async ({ page }) => {
    await tap(weight(page));
    await expect(editor(page)).toBeFocused();
    await expect(editor(page)).toHaveValue('50');
    await expect(editor(page)).toHaveAttribute('inputmode', 'decimal');
    expect(await editor(page).evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd])).toEqual([0, 2]);
  });

  test('Enter commits a comma decimal, snapped to the grid', async ({ page }) => {
    await tap(weight(page));
    await page.keyboard.type('62,6');
    await page.keyboard.press('Enter');
    await expect(editor(page)).toHaveCount(0);
    expect(await settled(weight(page))).toBe(62.5);
    await expect(weight(page)).toBeFocused();
    await expect(result(page)).toHaveText('83,3');
  });

  test('reps are rounded and clamped', async ({ page }) => {
    await tap(reps(page));
    await expect(editor(page)).toHaveAttribute('inputmode', 'numeric');
    await page.keyboard.type('45');
    await page.keyboard.press('Enter');
    expect(await settled(reps(page))).toBe(30);
  });

  test('Escape cancels', async ({ page }) => {
    await tap(weight(page));
    await page.keyboard.type('99');
    await page.keyboard.press('Escape');
    await expect(editor(page)).toHaveCount(0);
    expect(await settled(weight(page))).toBe(50);
  });

  test('invalid text reverts with a shake', async ({ page }) => {
    await tap(weight(page));
    await page.keyboard.type('abc');
    await page.keyboard.press('Enter');
    await expect(editor(page)).toHaveCount(0);
    expect(await settled(weight(page))).toBe(50);
    await expect(weight(page)).toHaveClass(/is-invalid/);
    await expect(weight(page)).not.toHaveClass(/is-invalid/);
  });

  test('tapping elsewhere commits', async ({ page }) => {
    await tap(reps(page));
    await page.keyboard.type('5');
    await page.locator('.result__label').click();
    await expect(editor(page)).toHaveCount(0);
    expect(await settled(reps(page))).toBe(5);
  });

  test('a ± press while typing commits first, then steps', async ({ page }) => {
    await tap(reps(page));
    await page.keyboard.type('5');
    await button(page, 'reps:1').click();
    await expect(editor(page)).toHaveCount(0);
    expect(await settled(reps(page))).toBe(6);
  });

  test('Enter on a focused dial opens the field (keyboard users)', async ({ page }) => {
    await reps(page).focus();
    await page.keyboard.press('Enter');
    await expect(editor(page)).toBeFocused();
    await page.keyboard.type('8');
    await page.keyboard.press('Enter');
    expect(await settled(reps(page))).toBe(8);
  });

  test('dial gestures and arrow keys are ignored while typing', async ({ page }) => {
    await tap(reps(page));
    await page.keyboard.press('ArrowUp');
    await reps(page).dispatchEvent('wheel', { deltaY: 100, deltaMode: 0 });
    await expect(editor(page)).toBeFocused();
    await page.keyboard.press('Escape');
    expect(await settled(reps(page))).toBe(10);
  });

  test('the field follows the language for decimals', async ({ page }) => {
    await page.locator('[data-role="lang"]').click();
    await button(page, 'weight:1').click();
    await settled(weight(page));
    await tap(weight(page));
    await expect(editor(page)).toHaveValue('50.25');
    await page.keyboard.type('70.5');
    await page.keyboard.press('Enter');
    expect(await settled(weight(page))).toBe(70.5);
  });
});
