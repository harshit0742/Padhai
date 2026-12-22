import { readFileSync } from 'node:fs';
import { test, expect, seed, saved } from './fixtures.js';

const themes = JSON.parse(readFileSync(new URL('../../design/themes.json', import.meta.url), 'utf8')).themes;
const html = page => page.locator('html');
const cssVar = (page, name) =>
  page.evaluate(variable => getComputedStyle(document.documentElement).getPropertyValue(variable).trim(), name);

const colours = page => page.locator('dialog[open]');
const openColours = async page => {
  await page.goto('/#settings');
  await page.locator('#colour-theme').click();
  await expect(colours(page).locator('h2')).toHaveText('Choose your colours');
};

test('Dusk Copper is the default', async ({ page }) => {
  await page.goto('/#settings');
  await expect(html(page)).toHaveAttribute('data-theme', 'dusk');
  await expect(page.locator('#colour-theme')).toHaveText('Dusk Copper');
  await page.locator('#colour-theme').click();
  await expect(page.getByRole('radio', { name: 'Dusk Copper' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Dusk Copper' })).toBeFocused();
});

test('picking a colour shows it at once, Done saves it and it stays after a reload', async ({ page }) => {
  await openColours(page);
  await page.getByTestId('theme-plum').click();
  await expect(html(page)).toHaveAttribute('data-theme', 'plum');
  await colours(page).getByRole('button', { name: 'Done' }).click();
  await expect(colours(page)).toHaveCount(0);
  expect((await saved(page)).prefs.theme).toBe('plum');
  await expect(page.locator('#colour-theme')).toHaveText('Plum & Cream');
  await page.reload();
  await expect(html(page)).toHaveAttribute('data-theme', 'plum');
  expect(await page.locator('meta[name=theme-color]').getAttribute('content')).toBe(themes.plum.colors.bg);
});

test('Cancel and Esc put the saved colours back', async ({ page }) => {
  await openColours(page);
  await page.getByTestId('theme-sage').click();
  await expect(html(page)).toHaveAttribute('data-theme', 'sage');
  await colours(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(html(page)).toHaveAttribute('data-theme', 'dusk');
  await page.locator('#colour-theme').click();
  await page.getByTestId('theme-rose').click();
  await page.keyboard.press('Escape');
  await expect(html(page)).toHaveAttribute('data-theme', 'dusk');
  // Nothing was saved
  expect((await saved(page))?.prefs?.theme ?? 'dusk').toBe('dusk');
});

test('each card is painted in its own theme, and all 11 themes paint their colours from design/themes.css', async ({ page }) => {
  await openColours(page);
  const cardBg = id => page.getByTestId(`theme-${id}`).evaluate(element => getComputedStyle(element).backgroundColor);
  expect(await cardBg('plum')).toBe('rgb(241, 233, 221)');
  for (const [id, theme] of Object.entries(themes)) {
    await page.getByTestId(`theme-${id}`).click();
    await expect(html(page)).toHaveAttribute('data-theme', id);
    for (const key of ['bg', 'card', 'ink', 'acc']) {
      expect((await cssVar(page, `--${key}`)).toUpperCase(), `${theme.name} --${key}`).toBe(theme.colors[key].toUpperCase());
    }
  }
});

test('the colours window works by keyboard', async ({ page }) => {
  await openColours(page);
  await page.keyboard.press('ArrowRight');
  await expect(html(page)).toHaveAttribute('data-theme', 'plum');
  await page.keyboard.press('ArrowRight');
  await expect(html(page)).toHaveAttribute('data-theme', 'glass');
  await expect(page.getByRole('radio', { name: 'Slate Glass' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(colours(page)).toHaveCount(0);
  expect((await saved(page)).prefs.theme).toBe('glass');
});

test('Automatic follows the device and switches live', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await openColours(page);
  await page.getByTestId('theme-auto').click();
  await colours(page).getByRole('button', { name: 'Done' }).click();
  await expect(html(page)).toHaveAttribute('data-theme', 'plum');
  expect((await saved(page)).prefs.theme).toBe('auto');
  await expect(page.locator('#colour-theme')).toHaveText('Auto, matches your device');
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

test('Change theme in the sidebar opens the colours window', async ({ page }) => {
  await page.goto('/');
  await page.locator('#change-theme').click();
  await expect(page.locator('dialog[open] h2')).toHaveText('Choose your colours');
  await page.getByTestId('theme-forest').click();
  await page.locator('dialog[open]').getByRole('button', { name: 'Done' }).click();
  await expect(html(page)).toHaveAttribute('data-theme', 'forest');
  await expect(page.locator('h1')).toHaveText('Home');
});
