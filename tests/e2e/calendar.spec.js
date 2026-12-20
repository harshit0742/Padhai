import { test, expect, seed, saved } from './fixtures.js';
import { exampleState } from '../../js/features/example.js';
import { readFileSync } from 'node:fs';

// Wednesday 16 December 2026 at 10 am
const NOW = new Date('2026-12-16T10:00:00');
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await seed(page, { ...exampleState(NOW), example: false });
});

test('the month grid marks days with something on, and picking a day lists it', async ({ page }) => {
  await page.goto('/#calendar');
  await expect(page.locator('#cal-month')).toHaveText('December 2026');
  await expect(page.locator('.cal-grid tbody tr')).toHaveCount(5);
  // Today is picked to start with
  await expect(page.locator('#day-2026-12-16')).toHaveAttribute('aria-label', /Wednesday, 16 December, today: 3 tasks/);
  await expect(page.getByTestId('day-list')).toContainText('Wednesday, 16 December · Today');
  // Saturday has the Mechanics exam (a filled dot), Friday a topic due
  await expect(page.locator('#day-2026-12-19 .cal-dot.is-exam')).toHaveCount(1);
  await page.locator('#day-2026-12-19').click();
  await expect(page.getByTestId('day-list').getByTestId('task-row')).toHaveText([/Engineering Mechanics IE/]);
  await page.locator('#day-2026-12-18').click();
  await expect(page.getByTestId('day-list')).toContainText('Rank of a matrix');
  await expect(page.getByTestId('day-list')).toContainText('Topic due');
  await page.locator('#day-2026-12-25').click();
  await expect(page.getByTestId('day-empty')).toBeVisible();
});

test('previous, next and this month, and arrow keys move between days', async ({ page }) => {
  await page.goto('/#calendar');
  await page.locator('#cal-next').click();
  await expect(page.locator('#cal-month')).toHaveText('January 2027');
  await expect(page.locator('#day-2027-01-09 .cal-dot.is-exam')).toHaveCount(1);
  await page.locator('#cal-prev').click();
  await page.locator('#cal-prev').click();
  await expect(page.locator('#cal-month')).toHaveText('November 2026');
  await page.locator('#cal-this').click();
  await expect(page.locator('#cal-month')).toHaveText('December 2026');

  // Keyboard: only the picked day is in the tab order; arrows move it
  await page.locator('#day-2026-12-16').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#day-2026-12-17')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#day-2026-12-24')).toBeFocused();
  await expect(page.locator('#day-2026-12-24')).toHaveAttribute('tabindex', '0');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#cal-month')).toHaveText('January 2027');
  await expect(page.locator('#day-2027-01-07')).toBeFocused();
});

test('adding a task for a picked day uses that date', async ({ page }) => {
  await page.goto('/#calendar');
  await page.locator('#day-2026-12-23').click();
  await page.locator('#add-on-day').click();
  await expect(page.locator('dialog[open]').getByLabel('Date')).toHaveValue('2026-12-23');
  await page.locator('dialog[open]').getByLabel('What needs doing').fill('Return library books');
  await page.locator('dialog[open]').getByRole('button', { name: 'Add task' }).click();
  await expect(page.getByTestId('day-list')).toContainText('Return library books');
  expect((await saved(page)).tasks.at(-1).date).toBe('2026-12-23');
});

test('the exams calendar file downloads with alarms', async ({ page }) => {
  await page.goto('/#calendar');
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#download-ics').click()]);
  expect(file.suggestedFilename()).toBe('padhai-exams.ics');
  // Check the toast before reading the file: the toast leaves after 4 seconds, and reading can be slow
  await expect(page.locator('.toast', { hasText: 'Downloaded 3 events' })).toBeVisible();
  const text = readFileSync(await file.path(), 'utf8');
  expect(text).toContain('SUMMARY:Exam: Engineering Mechanics IE');
  expect(text).toContain('DTSTART;VALUE=DATE:20261219');
  expect(text).toContain('TRIGGER:-P2D');
  // Two exams and today's starred task
  expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(3);
});
