import { readFileSync } from 'node:fs';
import { test, expect, seed, saved } from './fixtures.js';
import { exampleState } from '../../js/features/example.js';

// Settings → Text and banner, and Your data: Back up, Restore, Clear everything
const NOW = new Date('2026-12-16T10:00:00');
const own = (extra = {}) => ({ ...exampleState(NOW), example: false, ...extra });
const dialog = page => page.locator('dialog[open]');
const toastWith = (page, text) => page.locator('.toast', { hasText: text });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

test('Back up downloads every bit of data, and Restore brings it back with Undo', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#settings');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#backup').click()]);
  expect(download.suggestedFilename()).toBe('padhai-backup-2026-12-16.json');
  const file = JSON.parse(readFileSync(await download.path(), 'utf8'));
  expect(file).toMatchObject({ app: 'padhai', kind: 'backup', savedOn: '2026-12-16' });
  expect(file.data.subjects).toHaveLength((await saved(page)).subjects.length);
  await expect(toastWith(page, 'Backed up')).toBeVisible();

  // Change something, then restore the backup over it
  await page.getByLabel('Your name').fill('Someone else');
  await page.getByLabel('Your name').press('Enter');
  await page.locator('#restore-file').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await expect(dialog(page).locator('h2')).toHaveText('Restore this backup?');
  await expect(dialog(page)).toContainText(`${file.data.subjects.length} subjects`);
  await dialog(page).getByRole('button', { name: 'Restore' }).click();
  await expect(toastWith(page, 'Restored your backup')).toBeVisible();
  expect((await saved(page)).prefs.name ?? '').toBe(file.data.prefs.name ?? '');
  await toastWith(page, 'Restored your backup').getByRole('button', { name: 'Undo' }).click();
  expect((await saved(page)).prefs.name).toBe('Someone else');
});

test('Restore refuses a file that isn’t a backup and changes nothing', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#settings');
  const before = await saved(page);
  await page.locator('#restore-file').setInputFiles({ name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"hello": "world"}') });
  await expect(toastWith(page, 'That file isn’t a Padhai backup')).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
  expect(await saved(page)).toEqual(before);
});

test('Clear everything needs the word clear, keeps the theme, and can be undone', async ({ page }) => {
  await seed(page, own({ prefs: { ...exampleState(NOW).prefs, theme: 'plum' } }));
  await page.goto('/#settings');
  await page.locator('#clear-all').click();
  await dialog(page).getByRole('button', { name: 'Clear everything' }).click();
  await expect(dialog(page)).toContainText('Type the word clear to confirm.');
  await dialog(page).getByLabel('Type clear to confirm').fill('Clear');
  await dialog(page).getByRole('button', { name: 'Clear everything' }).click();
  await expect(toastWith(page, 'Cleared everything')).toBeVisible();
  const cleared = await saved(page);
  expect([cleared.subjects, cleared.tasks, cleared.notes]).toEqual([[], [], []]);
  expect(cleared.prefs.theme).toBe('plum');
  await toastWith(page, 'Cleared everything').getByRole('button', { name: 'Undo' }).click();
  expect((await saved(page)).subjects.length).toBeGreaterThan(0);
});

test('text size scales the page, and the banner light can be turned on', async ({ page }) => {
  await page.goto('/#settings');
  await page.getByLabel('Text size').selectOption({ label: 'Extra large' });
  await expect(page.locator('html')).toHaveAttribute('data-text', 'xl');
  expect((await saved(page)).prefs.textSize).toBe('xl');
  await expect(page.locator('.page-body')).toHaveCSS('zoom', '1.3');
  await page.getByLabel('Slow light across the banner').check();
  await expect(page.locator('body')).toHaveClass(/ambient/);
  expect((await saved(page)).prefs.ambient).toBe(true);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-text', 'xl');
  // Nothing scrolls sideways on a phone at the biggest size
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/#home');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
