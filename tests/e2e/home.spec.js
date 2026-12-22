import { test, expect, seed, saved } from './fixtures.js';
import { exampleState } from '../../js/features/example.js';

// Wednesday 16 December 2026 at 10 am
const NOW = new Date('2026-12-16T10:00:00');
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

test('Home greets you, lists today, what is coming up, and each subject’s progress', async ({ page }) => {
  await seed(page, { ...exampleState(NOW), example: false });
  await page.goto('/#home');
  await expect(page.locator('h1')).toHaveText('Home');
  await expect(page.getByTestId('greeting')).toHaveText('Good morning. Here’s a calm look at today.');
  // The date, and a kind word about the subject you're furthest through
  await expect(page.locator('.page-lead')).toContainText('Wednesday, 16 December. You’re');
  await expect(page.locator('.page-lead')).toContainText('Nice steady pace.');

  // Today: today's tasks plus the overdue one, with 1 of 4 done
  await expect(page.getByTestId('today-count')).toHaveText('1 of 4 done');
  await expect(page.locator('.home-card').first().getByTestId('task-row').first()).toContainText('Submit BEE assignment 2');

  // Coming up: the topic due Friday, the exam on Saturday; not today's tasks
  const coming = page.getByTestId('coming-row');
  await expect(coming).toHaveText([/Fri, 18 Dec\s*Rank of a matrix/, /Sat, 19 Dec\s*Engineering Mechanics IE/, /Sun, 20 Dec\s*Finish the chemistry numericals sheet/, /Mon, 21 Dec\s*Schrodinger/]);
  await expect(coming.nth(1)).toContainText('Exam');
  await coming.first().getByRole('link').click();
  await expect(page.locator('.page')).toHaveAttribute('data-page', 'topic');

  await page.goto('/#home');
  await expect(page.getByTestId('ring')).toHaveCount(5);
  await expect(page.getByTestId('ring').first()).toHaveAttribute('aria-label', 'Engineering Mathematics-I: 3 of 10 topics done, 30%');
  await expect(page.getByTestId('ring').first()).toContainText('Now 77.5% · A+');
  // v1's status chip compares where you stand with the subject's own target
  await expect(page.getByTestId('ring').first().getByTestId('subject-status')).toHaveText(/On track|Needs attention|A little behind/);
  await expect(page.getByTestId('home-target')).not.toBeEmpty();
});

test('ticking a task on Home saves it', async ({ page }) => {
  await seed(page, { ...exampleState(NOW), example: false });
  await page.goto('/#home');
  await page.getByRole('checkbox', { name: 'Solve 10 problems on maxima and minima' }).check();
  await expect(page.getByTestId('today-count')).toHaveText('2 of 4 done');
  expect((await saved(page)).tasks.find(task => task.id === 'ex-task-1').done).toBe(true);
});

test('your name from Settings appears in the greeting', async ({ page }) => {
  await page.goto('/#settings');
  await page.getByLabel('Your name').fill('Harshit');
  await page.getByLabel('Your name').press('Enter');
  await expect(page.locator('.toast').first()).toContainText('Saved your name');
  await page.goto('/#home');
  await expect(page.getByTestId('greeting')).toHaveText('Good morning, Harshit. Here’s a calm look at today.');
});

test('a first visit shows the example tasks on Home', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('example-strip')).toBeVisible();
  await expect(page.getByTestId('today-count')).toHaveText('1 of 4 done');
  await expect(page.getByTestId('coming-row').first()).toContainText('Rank of a matrix');
});

test('an empty Home invites you to add a task', async ({ page }) => {
  await seed(page, { version: 2, prefs: { theme: 'plum', termId: 's' }, terms: [{ id: 's', name: 'Semester 1', kind: 'pct', target: 75 }], subjects: [], example: false });
  await page.goto('/#home');
  await expect(page.getByTestId('today-empty')).toBeVisible();
  await expect(page.getByTestId('coming-empty')).toBeVisible();
  await page.locator('#add-task').click();
  await expect(page.locator('dialog[open]')).toBeVisible();
});

test('Goals lists this month’s goals and adds one', async ({ page }) => {
  await seed(page, { ...exampleState(NOW), example: false });
  await page.goto('/#goals');
  await page.locator('#goals-tab-mine').click();
  const goals = page.getByTestId('month-goals');
  await expect(goals.getByTestId('task-row')).toHaveText([/Finish Matrices before the End sem/, /Sleep by 11 on weeknights/]);
  await page.locator('#add-month-goal').click();
  await expect(page.locator('dialog[open] h2')).toHaveText('Add a goal for the month');
  await page.locator('dialog[open]').getByLabel('What needs doing').fill('Do 20 flashcards a day');
  await page.locator('dialog[open]').getByRole('button', { name: 'Add task' }).click();
  await expect(goals.getByTestId('task-row')).toHaveCount(3);
  expect((await saved(page)).tasks.at(-1)).toMatchObject({ scope: 'month', date: '2026-12-01' });
});
