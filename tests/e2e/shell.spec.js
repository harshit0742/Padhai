import { test, expect, seed, saved } from './fixtures.js';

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

test('buttons for later phases say when they arrive, and Sign in explains when accounts aren’t set up', async ({ page }) => {
  await page.goto('/');
  await page.locator('#sign-in').click();
  await expect(page.locator('.toast')).toContainText('Accounts aren’t set up on this copy of Padhai yet.');
  await page.keyboard.press('Control+k');
  await expect(page.locator('.toast').last()).toContainText('Search arrives');
  // Pressing the same button again doesn't stack a second copy
  await page.locator('#sign-in').click();
  await page.locator('#sign-in').click();
  await expect(page.locator('.toast', { hasText: 'Accounts aren’t set up' })).toHaveCount(1);
});

test('a damaged save does not stop the app, and is kept aside', async ({ page }) => {
  await seed(page, '{this is not json');
  await page.goto('/');
  await expect(page.locator('.page')).toHaveAttribute('data-page', 'home');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dusk');
  expect(await page.evaluate(() => localStorage.getItem('padhai-v2-broken'))).toBe('{this is not json');
});

test('Change banner picks a scene, which is saved and shown on every page', async ({ page }) => {
  await page.goto('/#subjects');
  await expect(page.locator('.banner .scene-plain')).toBeVisible();
  await page.locator('#change-banner').click();
  await expect(page.locator('#banner-plain')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#banner-rain').click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.locator('.banner .scene-rain')).toBeVisible();
  expect((await saved(page)).prefs.banner).toBe('rain');
  await page.goto('/#home');
  await expect(page.locator('.banner .scene-rain')).toBeVisible();
  // Home's banner is the tall one
  expect((await page.locator('.banner').boundingBox()).height).toBe(210);
});

test('your own banner photo stays on this device', async ({ page }) => {
  await page.goto('/#home');
  await page.locator('#change-banner').click();
  // A tiny 2 × 2 PNG
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGP8z8Dwn4GBgYGJgQEAH0sCASdTSBkAAAAASUVORK5CYII=', 'base64');
  await page.locator('#banner-photo').setInputFiles({ name: 'desk.png', mimeType: 'image/png', buffer: png });
  await expect(page.locator('.banner img.banner-photo')).toBeVisible();
  expect((await saved(page)).prefs.banner).toBe('own');
  expect(await page.evaluate(() => localStorage.getItem('padhai-v2-banner'))).toMatch(/^data:image\/jpeg;base64,/);
});

test('the brand folds the sidebar to icons and opens it out again', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#home');
  const sidebar = page.locator('#sidebar');
  expect((await sidebar.boundingBox()).width).toBe(236);
  await page.locator('#brand').click();
  await expect(page.locator('#brand')).toHaveAttribute('aria-pressed', 'true');
  expect((await sidebar.boundingBox()).width).toBe(68);
  await expect(page.locator('.sidebar [data-route=tasks] span')).toBeHidden();
  expect((await saved(page)).prefs.slim).toBe(true);
  await page.locator('.sidebar [data-route=tasks]').click();
  await expect(page.locator('h1')).toHaveText('Tasks');
  await page.locator('#brand').click();
  expect((await sidebar.boundingBox()).width).toBe(236);
});

test('the sidebar is folded on its own below 1100 px, until you choose', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 });
  await page.goto('/#home');
  expect((await page.locator('#sidebar').boundingBox()).width).toBe(68);
  await page.locator('#brand').click();
  expect((await page.locator('#sidebar').boundingBox()).width).toBe(236);
});

test('the ? button opens help for the page you are on', async ({ page }) => {
  await page.goto('/#tasks');
  await page.locator('#help-btn').click();
  await expect(page.locator('#help-panel')).toBeVisible();
  await expect(page.locator('#help-panel h3').first()).toHaveText('Tasks');
  await expect(page.locator('#help-text')).not.toBeEmpty();
  await page.keyboard.press('Escape');
  await expect(page.locator('#help-panel')).toHaveCount(0);
  await expect(page.locator('#help-btn')).toBeFocused();
  await page.locator('#help-btn').click();
  await page.locator('#help-guide').click();
  await expect(page.locator('h1')).toHaveText('Help');
});
