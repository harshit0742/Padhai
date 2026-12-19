import { test, expect, seed } from './fixtures.js';

const MAIN_PAGES = [
  ['subjects', 'Subjects'],
  ['exams', 'Exams & Grades'],
  ['tasks', 'Tasks'],
  ['goals', 'Goals'],
  ['calendar', 'Calendar'],
  ['friends', 'Friends'],
  ['groups', 'Groups'],
  ['settings', 'Settings'],
  ['help', 'Help'],
  // Home's heading is a greeting
  ['home', /^Good (morning|afternoon|evening)$/],
];

test('opens on Home with the sidebar and top bar', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.page')).toHaveAttribute('data-page', 'home');
  await expect(page).toHaveTitle('Padhai');
  await expect(page.locator('#sidebar')).toBeVisible();
  await expect(page.locator('#sidebar-nav [data-route=home]')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#save-status')).toHaveText('Saved');
  await expect(page.locator('h1')).toHaveText(/^Good (morning|afternoon|evening)/);
  await expect(page.locator('.bottombar')).toBeHidden();
});

test('every sidebar link opens its page and is marked as current', async ({ page }) => {
  await page.goto('/');
  for (const [route, title] of MAIN_PAGES) {
    await page.locator(`.sidebar [data-route=${route}]`).click();
    await expect(page).toHaveURL(new RegExp(`#${route}$`));
    await expect(page.locator('h1')).toHaveText(title);
    await expect(page.locator(`.sidebar [data-route=${route}]`)).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('.sidebar [aria-current=page]')).toHaveCount(1);
  }
});

test('More opens to show the study pages', async ({ page }) => {
  await page.goto('/');
  const timetable = page.locator('.sidebar [data-route=timetable]');
  await expect(timetable).toBeHidden();
  await page.locator('#nav-more summary').click();
  await timetable.click();
  await expect(page.locator('h1')).toHaveText('Timetable');
});

test('a page under More opens More when you land on it directly', async ({ page }) => {
  await page.goto('/#journal');
  await expect(page.locator('h1')).toHaveText('Journal');
  await expect(page.locator('.sidebar [data-route=journal]')).toBeVisible();
});

test('back and forward buttons move between pages', async ({ page }) => {
  await page.goto('/#home');
  await page.locator('.sidebar [data-route=tasks]').click();
  await page.locator('.sidebar [data-route=goals]').click();
  await page.goBack();
  await expect(page.locator('h1')).toHaveText('Tasks');
  await page.goBack();
  await expect(page.locator('.page')).toHaveAttribute('data-page', 'home');
  await page.goForward();
  await expect(page.locator('h1')).toHaveText('Tasks');
});

test('moving to a page puts keyboard focus on its title', async ({ page }) => {
  await page.goto('/');
  await page.locator('.sidebar [data-route=goals]').click();
  await expect(page.locator('h1')).toBeFocused();
});

test('an unknown address shows Page not found with a way home', async ({ page }) => {
  await page.goto('/#nowhere');
  await expect(page.locator('h1')).toHaveText('Page not found');
  await expect(page.locator('.sidebar [aria-current=page]')).toHaveCount(0);
  await page.locator('#go-home').click();
  await expect(page.locator('.page')).toHaveAttribute('data-page', 'home');
});

test('a malformed address does not break the app', async ({ page }) => {
  await page.goto('/#%E0%A4');
  await expect(page.locator('h1')).toHaveText('Page not found');
});

test('buttons for later phases say when they arrive', async ({ page }) => {
  await page.goto('/');
  await page.locator('#sign-in').click();
  await expect(page.locator('.toast')).toContainText('Phase 6');
  await page.locator('#bell').click();
  await expect(page.locator('.toast').last()).toContainText('Phase 3');
  await page.keyboard.press('Control+k');
  await expect(page.locator('.toast').last()).toContainText('Search arrives');
  // Pressing the same button again doesn't stack a second copy
  await page.locator('#sign-in').click();
  await page.locator('#sign-in').click();
  await expect(page.locator('.toast', { hasText: 'Phase 6' })).toHaveCount(1);
});

test('a damaged save does not stop the app, and is kept aside', async ({ page }) => {
  await seed(page, '{this is not json');
  await page.goto('/');
  await expect(page.locator('.page')).toHaveAttribute('data-page', 'home');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dusk');
  expect(await page.evaluate(() => localStorage.getItem('padhai-v2-broken'))).toBe('{this is not json');
});
