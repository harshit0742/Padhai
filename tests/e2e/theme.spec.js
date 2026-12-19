import { readFileSync } from 'node:fs';
import { test, expect, seed, saved } from './fixtures.js';

const themes = JSON.parse(readFileSync(new URL('../../design/themes.json', import.meta.url), 'utf8')).themes;
const html = page => page.locator('html');
const cssVar = (page, name) =>
  page.evaluate(variable => getComputedStyle(document.documentElement).getPropertyValue(variable).trim(), name);

test('Dusk Copper is the default', async ({ page }) => {
  await page.goto('/#settings');
  await expect(html(page)).toHaveAttribute('data-theme', 'dusk');
  await expect(page.getByRole('radio', { name: /Dusk Copper/ })).toBeChecked();
});

test('picking a theme applies it at once, saves it and keeps it after a reload', async ({ page }) => {
  await page.goto('/#settings');
  await page.getByTestId('theme-plum').click();
  await expect(html(page)).toHaveAttribute('data-theme', 'plum');
  expect((await saved(page)).prefs.theme).toBe('plum');
  await page.reload();
  await expect(html(page)).toHaveAttribute('data-theme', 'plum');
  await expect(page.getByRole('radio', { name: /Plum & Cream/ })).toBeChecked();
  expect(await page.locator('meta[name=theme-color]').getAttribute('content')).toBe(themes.plum.colors.bg);
});

test('all 11 themes paint their own colours from design/themes.css', async ({ page }) => {
  await page.goto('/#settings');
  for (const [id, theme] of Object.entries(themes)) {
    await page.getByTestId(`theme-${id}`).click();
    await expect(html(page)).toHaveAttribute('data-theme', id);
    for (const key of ['bg', 'card', 'ink', 'acc']) {
      expect((await cssVar(page, `--${key}`)).toUpperCase(), `${theme.name} --${key}`).toBe(theme.colors[key].toUpperCase());
    }
  }
});

test('the theme picker works by keyboard', async ({ page }) => {
  await page.goto('/#settings');
  await page.getByRole('radio', { name: /Dusk Copper/ }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(html(page)).toHaveAttribute('data-theme', 'plum');
  // Focus stays on the picker after the page redraws, so arrow keys keep working
  await page.keyboard.press('ArrowRight');
  await expect(html(page)).toHaveAttribute('data-theme', 'glass');
  await expect(page.getByRole('radio', { name: /Slate Glass/ })).toBeFocused();
});

test('Automatic follows the device and switches live', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/#settings');
  await page.getByTestId('theme-auto').click();
  await expect(html(page)).toHaveAttribute('data-theme', 'plum');
  expect((await saved(page)).prefs.theme).toBe('auto');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(html(page)).toHaveAttribute('data-theme', 'dusk');
  await page.reload();
  await expect(html(page)).toHaveAttribute('data-theme', 'dusk');
});

test('a saved light theme is on the page before the app script runs (no dark flash)', async ({ page }) => {
  await seed(page, { version: 1, prefs: { theme: 'sage' } });
  await page.route('**/js/app.js', route => route.abort());
  // Aborting app.js logs a console error by design; this page is checked by hand below
  page.removeAllListeners('console');
  await page.goto('/');
  await expect(html(page)).toHaveAttribute('data-theme', 'sage');
});

test('an unknown saved theme falls back to Dusk Copper', async ({ page }) => {
  await seed(page, { version: 1, prefs: { theme: 'neon' } });
  await page.goto('/');
  await expect(html(page)).toHaveAttribute('data-theme', 'dusk');
});

test('Change theme in the sidebar opens Settings', async ({ page }) => {
  await page.goto('/');
  await page.locator('#change-theme').click();
  await expect(page.locator('h1')).toHaveText('Settings');
});
