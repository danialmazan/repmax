import { expect, test, type Page } from '@playwright/test';

const result = (page: Page) => page.locator('[data-role="result"]');
const resultB = (page: Page) => page.locator('[data-role="result-b"]');
const compareButton = (page: Page) => page.locator('[data-role="compare"]');
const repsRows = (page: Page) => page.locator('.data--reps tbody tr');

async function press(page: Page, selector: string, key: string, times = 1) {
  const dial = page.locator(selector);
  await dial.focus();
  for (let i = 0; i < times; i++) await page.keyboard.press(key);
  await expect(dial).toHaveAttribute('data-motion', 'idle');
}

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(result(page)).toHaveText('66,7');
});

test('comparison is off by default and set B starts as a copy of set A', async ({ page }) => {
  await expect(page.locator('.dial--weight-b')).toBeHidden();
  await expect(resultB(page)).toBeHidden();
  await expect(page.locator('.data--reps thead th').nth(2)).toBeHidden();
  await compareButton(page).click();
  await expect(compareButton(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.dial--weight-b')).toBeVisible();
  await expect(page.locator('.dial--weight-b')).toHaveAttribute('aria-valuenow', '50');
  await expect(page.locator('.dial--reps-b')).toHaveAttribute('aria-valuenow', '10');
  await expect(resultB(page)).toHaveText('66,7');
  await expect(page.locator('[data-role="diff"]')).toHaveText('B frente a A: ±0 kg (±0 %)');
});

test('set B has its own dials and buttons, results, difference and table column', async ({ page }) => {
  await compareButton(page).click();
  await press(page, '.dial--weight-b', 'PageUp'); // +2,5 kg → 52,5
  await press(page, '.dial--reps-b', 'ArrowDown', 4); // 6 reps
  await page.locator('[data-step="b:reps:-1"]').click(); // 5 reps
  await expect(page.locator('.dial--reps-b')).toHaveAttribute('aria-valuenow', '5');
  // Set A is untouched.
  await expect(result(page)).toHaveText('66,7');
  await expect(page.locator('.dial--weight')).toHaveAttribute('aria-valuenow', '50');
  // 52,5 × (1 + 5/30) = 61,25 → 61,3; difference −5,4 kg (−8,1 %).
  await expect(resultB(page)).toHaveText('61,3');
  await expect(page.locator('[data-role="diff"]')).toHaveText('B frente a A: −5,4 kg (−8,1 %)');
  // One window covers both 5 and 10 reps; each set's row is marked.
  await expect(repsRows(page).locator('th')).toHaveText(['5', '6', '7', '8', '9', '10', '11']);
  await expect(repsRows(page).locator('td:nth-child(3)')).toHaveText(['61,3', '63,0', '64,8', '66,5', '68,3', '70,0', '71,8']);
  await expect(page.locator('.data--reps tr.is-current-b th')).toHaveText('5');
  await expect(page.locator('.data--reps tr[aria-current="true"] th')).toHaveText('10');
});

test('far-apart rep counts split the table without changing its height', async ({ page }) => {
  await compareButton(page).click();
  const height = (await page.locator('.data--reps').boundingBox())!.height;
  await press(page, '.dial--reps-b', 'End');
  await expect(repsRows(page).locator('th')).toHaveText(['9', '10', '11', '⋯', '28', '29', '30']);
  expect((await page.locator('.data--reps').boundingBox())!.height).toBe(height);
});

test('comparison and set B are remembered, and switching it off hides set B', async ({ page }) => {
  await compareButton(page).click();
  await press(page, '.dial--reps-b', 'ArrowUp', 2);
  await page.waitForTimeout(400);
  await page.reload();
  await expect(compareButton(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.dial--reps-b')).toHaveAttribute('aria-valuenow', '12');
  await compareButton(page).click();
  await expect(page.locator('.dial--weight-b')).toBeHidden();
  await expect(resultB(page)).toBeHidden();
  await expect(repsRows(page).locator('th')).toHaveText(['7', '8', '9', '10', '11', '12', '13']);
  // Switching back on brings set B back as it was.
  await compareButton(page).click();
  await expect(page.locator('.dial--reps-b')).toHaveAttribute('aria-valuenow', '12');
});

test('both sets follow a unit switch', async ({ page }) => {
  await compareButton(page).click();
  await press(page, '.dial--weight-b', 'PageUp', 2); // 55 kg
  await page.locator('input[name="unit"][value="lb"]').check({ force: true });
  await expect(page.locator('.dial--weight')).toHaveAttribute('aria-valuenow', '110');
  await expect(page.locator('.dial--weight-b')).toHaveAttribute('aria-valuenow', '121.5');
  await expect(page.locator('[data-role="result-unit-b"]')).toHaveText('lb');
});
