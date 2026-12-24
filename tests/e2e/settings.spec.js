import { test, expect, saved } from './fixtures.js';

// Settings, laid out like v1's: Your account, You, Reminders, Grading system, Focus timer,
// Recently deleted, Your data
const NOW = new Date('2026-12-16T10:00:00');
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

test('Settings has v1’s sections in v1’s order', async ({ page }) => {
  await page.goto('/#settings');
  await expect(page.locator('.settings-section > .section-label, .settings-section .sec-bar .section-label, .settings-section > h2')).toHaveText(
    ['Your account', 'You', 'Reminders', 'Grading system', 'Focus timer', 'Recently deleted', 'Your data'],
  );
  await expect(page.locator('.page-icon svg path')).toHaveAttribute('d', /^M2 9l10-5/);
});

test('You: switches for Hide scores and the banner light, and the text size', async ({ page }) => {
  await page.goto('/#settings');
  const hide = page.getByRole('switch', { name: 'Hide scores' });
  await hide.check();
  await expect(page.locator('body')).toHaveClass(/hide-scores/);
  await expect(page.getByRole('switch', { name: 'Hide scores' })).toBeChecked();
  await page.getByRole('switch', { name: 'Slow light across the banner' }).check();
  expect((await saved(page)).prefs).toMatchObject({ hideScores: true, ambient: true });
  await page.getByLabel('Text size').selectOption('l');
  await expect(page.locator('html')).toHaveAttribute('data-text', 'l');
  await expect(page.getByRole('link', { name: 'Sharing and account' })).toHaveAttribute('href', '#sharing');
});

test('Reminders: Show reminders now opens the card, and switching off hides the choices', async ({ page }) => {
  await page.goto('/#settings');
  await page.locator('#show-reminders').click();
  await expect(page.getByTestId('reminder-card')).toBeVisible();
  await page.getByRole('switch', { name: 'Pop-up reminders' }).uncheck();
  await expect(page.locator('#reminder-days')).toBeHidden();
  expect((await saved(page)).prefs.reminders.on).toBe(false);
});

test('Reminders: Add to my calendar downloads the exams as a calendar file', async ({ page }) => {
  await page.goto('/#settings');
  const download = page.waitForEvent('download');
  await page.locator('#reminders-calendar').click();
  expect((await download).suggestedFilename()).toBe('padhai-exams.ics');
});

test('Grading system lists every scheme, and Add a scheme opens the editor', async ({ page }) => {
  await page.goto('/#settings');
  await expect(page.locator('.scheme-item').first()).toContainText('Coursework, midterm and final');
  // The example brings only general schemes; the college and exam ones wait in the library
  await expect(page.locator('.scheme-item')).toHaveCount(3);
  await page.locator('#new-scheme').click();
  await expect(page.locator('dialog[open]')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('.scheme-item button').first().click();
  await expect(page.locator('dialog[open]')).toBeVisible();
});

test('the example strip has v1’s words and a Sign in link', async ({ page }) => {
  await page.goto('/#settings');
  const strip = page.getByTestId('example-strip');
  await expect(strip).toContainText('These are example subjects and marks. Try anything.');
  // It does what the top bar's Sign in does; accounts are off in tests, so it says so
  await strip.locator('#example-sign-in').click();
  await expect(page.locator('.toast').first()).toContainText('Accounts aren’t set up on this copy of Padhai yet.');
});
