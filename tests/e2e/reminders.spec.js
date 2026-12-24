import { test, expect, seed, saved, showReminders } from './fixtures.js';
import { exampleState } from '../../js/features/example.js';

// Wednesday 16 December 2026 at 10 am
const NOW = new Date('2026-12-16T10:00:00');
const card = page => page.getByTestId('reminder-card');
const items = page => card(page).getByTestId('reminder-row');

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await seed(page, { ...exampleState(NOW), example: false });
});

test('the card opens with the app, soonest first, inside the page', async ({ page }) => {
  await showReminders(page);
  await page.goto('/#home');
  await expect(card(page)).toBeVisible();
  // Overdue first; then today's starred task; the daily task due today; Friday's topic; Saturday's exam
  await expect(items(page)).toHaveText([/Submit BEE assignment 2/, /Solve 10 problems/, /Practise Python/, /Rank of a matrix/, /Engineering Mechanics IE/]);
  await expect(page.locator('#bell .bell-count')).toHaveText('5');
  await expect(page.locator('#bell')).toHaveAttribute('aria-label', 'Reminders: 5 coming up soon');
  // It sits in the page content, after the main button, not on top of it
  const button = await page.locator('#add-task').boundingBox();
  const box = await card(page).boundingBox();
  expect(box.y).toBeGreaterThan(button.y + button.height);
});

test('tick off, mute with undo, and open from the card', async ({ page }) => {
  await showReminders(page);
  await page.goto('/#home');
  // Ticked items leave the card, so click rather than check (which waits to see it stay ticked)
  await items(page).filter({ hasText: 'Submit BEE' }).getByRole('checkbox').click();
  await expect(items(page)).toHaveCount(4);
  expect((await saved(page)).tasks.find(task => task.id === 'ex-task-3').done).toBe(true);

  await page.getByRole('button', { name: 'Mute the reminder for Practise Python for 30 minutes' }).click();
  await expect(items(page)).toHaveCount(3);
  await expect(page.locator('#bell .bell-count')).toHaveText('3');
  await page.locator('.toast', { hasText: 'Muted' }).locator('.toast-undo').click();
  await expect(items(page)).toHaveCount(4);

  await page.getByRole('link', { name: 'Open Rank of a matrix' }).click();
  await expect(page.locator('.page')).toHaveAttribute('data-page', 'topic');
  await expect(card(page)).toHaveCount(0);
});

test('Got it hides the card until tomorrow; the bell brings it back', async ({ page }) => {
  await showReminders(page);
  await page.goto('/#home');
  await page.locator('#reminders-got-it').click();
  await expect(card(page)).toHaveCount(0);
  await expect(page.locator('#bell')).toBeFocused();
  await page.reload();
  await expect(page.locator('.page')).toHaveAttribute('data-page', 'home');
  await expect(card(page)).toHaveCount(0);

  await page.locator('#bell').click();
  await expect(card(page)).toBeVisible();
  await expect(page.locator('#reminder-heading')).toBeFocused();

  // The next day it opens by itself again
  await page.clock.setFixedTime(new Date('2026-12-17T09:00:00'));
  await page.reload();
  await expect(card(page)).toBeVisible();
});

test('Remind me later waits 3 hours', async ({ page }) => {
  await showReminders(page);
  await page.goto('/#home');
  await page.locator('#reminders-later').click();
  await expect(page.locator('.toast').first()).toContainText('3 hours');
  await page.reload();
  await expect(card(page)).toHaveCount(0);
  await page.clock.setFixedTime(new Date('2026-12-16T13:30:00'));
  await page.reload();
  await expect(card(page)).toBeVisible();
});

test('Settings choose the window and kinds, or switch reminders off', async ({ page }) => {
  await page.goto('/#settings');
  await page.locator('#reminder-days').selectOption('7');
  await page.locator('#remind-tasks').uncheck();
  await page.locator('#remind-topics').uncheck();
  expect((await saved(page)).prefs.reminders).toEqual({ on: true, days: 7, kinds: { exams: true, tasks: false, topics: false } });
  await page.locator('#bell').click();
  await expect(items(page)).toHaveText([/Engineering Mechanics IE/]);

  await page.locator('#reminders-on').uncheck();
  await expect(page.locator('#reminder-days')).toBeDisabled();
  await expect(page.locator('#bell .bell-count')).toBeHidden();
  await expect(card(page)).toHaveCount(0);
});

test('on a 360 px phone the card fits and covers nothing', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await showReminders(page);
  await page.goto('/#tasks');
  await expect(card(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  // Every button in the card can be tapped: nothing sits on top of it
  for (const button of await card(page).getByRole('button').all()) {
    await button.evaluate(element => element.scrollIntoView({ block: 'center' }));
    const box = await button.boundingBox();
    const topmost = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.textContent?.trim() ?? '', { x: box.x + box.width / 2, y: box.y + box.height / 2 });
    expect(topmost).toBe((await button.textContent()).trim());
  }
});

test('ticking a topic in the card records the day, so reports and streaks count it', async ({ page }) => {
  await showReminders(page);
  await page.goto('/#home');
  await items(page).filter({ hasText: 'Rank of a matrix' }).getByRole('checkbox').click();
  await expect(items(page)).toHaveCount(4);
  const topics = (await saved(page)).subjects.flatMap(subject => subject.chapters.flatMap(chapter => chapter.topics));
  expect(topics.find(topic => topic.title.startsWith('Rank of a matrix'))).toMatchObject({ status: 'done', doneAt: '2026-12-16' });
});
