import { expect, test, type Page } from '@playwright/test';

const result = (page: Page) => page.locator('[data-role="result"]');
const repsRows = (page: Page) => page.locator('.data--reps tbody tr');
const equivRows = (page: Page) => page.locator('.data--equiv tbody tr:not([hidden])');
const percentRows = (page: Page) => page.locator('.data--percent tbody tr');
const toggle = (page: Page, panel: string) => page.locator(`.panel--${panel} .panel__toggle`);

/** Clicks a rounding chip's label (scrolls it into view, unlike a forced check). */
async function pickRounding(page: Page, value: string) {
  await page.locator(`.panel--percent .chips label:has(input[value="${value}"])`).click();
  await expect(page.locator(`input[name="rounding"][value="${value}"]`)).toBeChecked();
}

/** Opens a collapsible section (desktop first visits start with them open). */
async function open(page: Page, panel: string) {
  const button = toggle(page, panel);
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
}

async function setReps(page: Page, key: string, times = 1) {
  await page.locator('.dial--reps').focus();
  for (let i = 0; i < times; i++) await page.keyboard.press(key);
  await expect(page.locator('.dial--reps')).toHaveAttribute('data-motion', 'idle');
}

// Sections open instantly here, so clicks never land mid-animation.
test.use({ reducedMotion: 'reduce' });

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(result(page)).toHaveText('66,7');
});

test('reps table shows R−3…R+3 with the current row highlighted', async ({ page }) => {
  await expect(repsRows(page).locator('th')).toHaveText(['7', '8', '9', '10', '11', '12', '13']);
  await expect(repsRows(page).locator('td:nth-child(2)')).toHaveText(['61,7', '63,3', '65,0', '66,7', '68,3', '70,0', '71,7']);
  await expect(page.locator('.data--reps tr[aria-current="true"] th')).toHaveText('10');
  await expect(page.locator('.data--reps thead th').nth(1)).toHaveText('1RM kg');
});

test('reps table updates with inputs and method, and clamps at the limits', async ({ page }) => {
  await setReps(page, 'Home');
  await expect(repsRows(page).locator('th')).toHaveText(['1', '2', '3', '4', '5', '6', '7']);
  await expect(repsRows(page).first().locator('td:nth-child(2)')).toHaveText('50,0');
  await setReps(page, 'End');
  await expect(repsRows(page).locator('th')).toHaveText(['24', '25', '26', '27', '28', '29', '30']);
  await page.locator('input[name="method"][value="brzycki"]').check({ force: true });
  await expect(repsRows(page).last().locator('td:nth-child(2)')).toHaveText('257,1'); // 50 × 36 / 7
  await expect(result(page)).toHaveText('257,1');
});

test('the table never changes height while values change', async ({ page }) => {
  const height = async () => (await page.locator('.data--reps').boundingBox())!.height;
  const before = await height();
  for (const key of ['Home', 'ArrowUp', 'End', 'PageDown']) {
    await setReps(page, key);
    expect(await height()).toBe(before);
  }
});

test('secondary tables start collapsed on phones and open with one tap', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'desktop first visits start expanded');
  await expect(toggle(page, 'equiv')).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle(page, 'percent')).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.data--equiv')).toBeHidden();
  await toggle(page, 'equiv').click();
  await expect(toggle(page, 'equiv')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.data--equiv')).toBeVisible();
  await toggle(page, 'equiv').click();
  await expect(page.locator('.data--equiv')).toBeHidden();
});

test('secondary tables start expanded on a first desktop visit', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop only');
  await expect(toggle(page, 'equiv')).toHaveAttribute('aria-expanded', 'true');
  await expect(toggle(page, 'percent')).toHaveAttribute('aria-expanded', 'true');
  await toggle(page, 'equiv').click();
  await page.waitForTimeout(400);
  await page.reload();
  await expect(toggle(page, 'equiv')).toHaveAttribute('aria-expanded', 'false');
});

test('equivalent weights invert the method and include the current reps', async ({ page }) => {
  await open(page, 'equiv');
  await expect(equivRows(page).locator('th')).toHaveText(['1', '3', '5', '6', '8', '10', '12', '15*']);
  await expect(equivRows(page).locator('td:nth-child(2)')).toHaveText(['66,7', '60,6', '57,1', '55,6', '52,6', '50,0', '47,6', '44,4']);
  await expect(page.locator('.data--equiv tr[aria-current="true"] td').first()).toHaveText('50,0');
  await setReps(page, 'ArrowDown', 3); // 7 reps: not a default target
  await expect(equivRows(page).locator('th')).toHaveText(['1', '3', '5', '6', '7', '8', '10', '12', '15*']);
  await expect(page.locator('.data--equiv tr[aria-current="true"] th')).toHaveText('7');
});

test('percentages round to the chosen increment and show the exact value', async ({ page }) => {
  await open(page, 'percent');
  await expect(percentRows(page).locator('th')).toHaveText(['100%', '95%', '90%', '85%', '80%', '75%', '70%', '65%', '60%', '50%']);
  const eighty = percentRows(page).nth(4);
  await expect(eighty.locator('td').nth(0)).toHaveText('52,5');
  await expect(eighty.locator('td').nth(1)).toHaveText('53,3');
  await pickRounding(page, '1.25');
  await expect(eighty.locator('td').nth(0)).toHaveText('53,75');
  await pickRounding(page, 'off');
  await expect(eighty.locator('td').nth(0)).toHaveText('53,3');
  await expect(eighty.locator('td').nth(1)).toBeHidden();
});

test('the exact column is filled on every row, even when it matches the rounded value', async ({ page }) => {
  await open(page, 'percent');
  await pickRounding(page, '0.5');
  const exact = percentRows(page).locator('td:nth-child(3)');
  await expect(exact).toHaveCount(10);
  for (const text of await exact.allTextContents()) expect(text).toMatch(/^\d+,\d$/);
});

test('rounding options follow the unit and are remembered per unit', async ({ page }) => {
  await open(page, 'percent');
  await page.locator('input[name="unit"][value="lb"]').check({ force: true });
  await expect(page.locator('input[name="rounding"]')).toHaveCount(5);
  await expect(page.locator('input[name="rounding"][value="5"]')).toBeChecked();
  await expect(percentRows(page).nth(4).locator('td').first()).toHaveText('115'); // 80% of 146.7 lb = 117.3 → 115
  await pickRounding(page, '2.5');
  await page.locator('input[name="unit"][value="kg"]').check({ force: true });
  await expect(page.locator('input[name="rounding"][value="2.5"]')).toBeChecked();
  await page.locator('input[name="unit"][value="lb"]').check({ force: true });
  await expect(page.locator('input[name="rounding"][value="2.5"]')).toBeChecked();
  await expect(percentRows(page).nth(4).locator('td').first()).toHaveText('117,5');
});

test('open sections and rounding are remembered across reloads', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'desktop first visits start expanded');
  await toggle(page, 'percent').click();
  await pickRounding(page, '5');
  await page.waitForTimeout(400);
  await page.reload();
  await expect(toggle(page, 'percent')).toHaveAttribute('aria-expanded', 'true');
  await expect(toggle(page, 'equiv')).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('input[name="rounding"][value="5"]')).toBeChecked();
});

test('a reliability hint appears above 12 reps without moving the layout', async ({ page }) => {
  const hint = page.locator('[data-role="hint"]');
  const tableTop = async () => (await page.locator('.data--reps').boundingBox())!.y;
  const before = await tableTop();
  await expect(hint).toBeHidden();
  await setReps(page, 'ArrowUp', 2);
  await expect(hint).toBeHidden();
  await setReps(page, 'ArrowUp');
  await expect(hint).toBeVisible();
  await expect(hint).toHaveText('Menos fiable por encima de 12 reps');
  expect(await tableTop()).toBe(before);
});

test('the formula panel explains methods and limits', async ({ page }) => {
  const button = page.locator('[data-role="info-toggle"]');
  await expect(button).toHaveAttribute('aria-label', 'Fórmulas y límites');
  await expect(page.locator('#info-panel')).toBeHidden();
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#info-panel')).toBeVisible();
  await expect(page.locator('#info-panel')).toContainText('1RM = P × 36 / (37 − R)');
  await expect(page.locator('#info-panel')).toContainText('No es más precisa');
  await page.locator('[data-role="lang"]').click();
  await expect(page.locator('#info-panel')).toContainText('1RM = W × (1 + R / 30)');
  await expect(page.locator('#info-panel')).toContainText('not more accurate');
});

test('tables switch language and decimal separator', async ({ page }) => {
  await page.locator('[data-role="lang"]').click();
  await expect(page.locator('.table-card__title')).toHaveText('1RM by repetitions');
  await expect(repsRows(page).nth(3).locator('td:nth-child(2)')).toHaveText('66.7');
  await expect(toggle(page, 'percent')).toContainText('% of 1RM');
});

// ── Plate calculator ─────────────────────────────────────────────────

const plateChips = (page: Page) => page.locator('.plates__side .plate-chip');
const pick = (page: Page, name: string, value: string) =>
  page.locator(`.panel--plates label:has(input[name="${name}"][value="${value}"])`).click();

test('plate calculator starts collapsed on phones and loads your set', async ({ page, isMobile }) => {
  if (isMobile) await expect(toggle(page, 'plates')).toHaveAttribute('aria-expanded', 'false');
  await open(page, 'plates');
  // 50 kg on a 20 kg bar: 15 per side.
  await expect(page.locator('.plates__total-value')).toHaveText('50 kg');
  await expect(page.locator('.plates__total-diff')).toHaveText('exacto');
  await expect(plateChips(page)).toHaveText(['15']);
  await expect(page.locator('.plates__plate')).toHaveCount(2);
  await expect(page.locator('.plates__svg')).toHaveAttribute('aria-label', '50 kg. Por lado: 15');
});

test('plate calculator follows the dial, the 1RM, the bar and the unit', async ({ page }) => {
  await open(page, 'plates');
  await page.locator('.dial--weight').focus();
  for (let i = 0; i < 37; i++) await page.keyboard.press('PageUp'); // 50 + 37 × 2,5 = 142,5
  await expect(page.locator('.plates__total-value')).toHaveText('142,5 kg');
  await expect(plateChips(page)).toHaveText(['25×2', '10', '1,25']);
  await expect(page.locator('.plates__plate')).toHaveCount(8);

  await pick(page, 'plate-source', 'oneRm');
  // 1RM 142,5 × 10 reps (Epley) = 190 → exact.
  await expect(page.locator('.plates__total-value')).toHaveText('190 kg');
  await pick(page, 'plate-bar', '15');
  await expect(page.locator('.plates__total-value')).toHaveText('190 kg');
  await expect(plateChips(page)).toHaveText(['25×3', '10', '2,5']);

  await page.locator('input[name="unit"][value="lb"]').check({ force: true });
  await expect(page.locator('input[name="plate-bar"][value="45"]')).toBeChecked();
  await expect(page.locator('.plates__total-diff')).toContainText('objetivo');
});

test('plate calculator can load set B while comparing, and remembers its settings', async ({ page }) => {
  await open(page, 'plates');
  await expect(page.locator('input[name="plate-source"][value="b"]')).toHaveCount(0);
  await page.locator('[data-role="compare"]').click();
  await expect(page.locator('[data-role="compare"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.dial--weight-b')).toBeVisible();
  await page.locator('.dial--weight-b').focus();
  await expect(page.locator('.dial--weight-b')).toBeFocused();
  await page.keyboard.press('PageDown'); // 47,5
  await expect(page.locator('.dial--weight-b')).toHaveAttribute('aria-valuenow', '47.5');
  await pick(page, 'plate-source', 'b');
  await expect(page.locator('.plates__total-value')).toHaveText('47,5 kg');
  await expect(plateChips(page)).toHaveText(['10', '2,5', '1,25']);
  await page.waitForTimeout(400);
  await page.reload();
  await expect(page.locator('input[name="plate-source"][value="b"]')).toBeChecked();
  await expect(page.locator('.plates__total-value')).toHaveText('47,5 kg');
});

test('a light set shows the bar only', async ({ page }) => {
  await open(page, 'plates');
  await page.locator('.dial--weight').focus();
  await page.keyboard.press('Home');
  await expect(page.locator('.plates__total-value')).toHaveText('20 kg');
  await expect(plateChips(page)).toHaveText(['Solo la barra']);
  await expect(page.locator('.plates__plate')).toHaveCount(0);
});
