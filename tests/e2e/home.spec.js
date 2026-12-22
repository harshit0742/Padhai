import { test, expect, seed, saved } from './fixtures.js';
import { exampleState } from '../../js/features/example.js';

// Wednesday 16 December 2026 at 10 am
const NOW = new Date('2026-12-16T10:00:00');
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

test('Home greets you and shows v1’s dashboard: subjects, timetable, exams, tasks and your target', async ({ page }) => {
  await seed(page, { ...exampleState(NOW), example: false });
  await page.goto('/#home');
  await expect(page.locator('h1')).toHaveText('Home');
  await expect(page.locator('#add-task')).toHaveText('New task');
  await expect(page.getByTestId('greeting')).toHaveText('Good morning. Here’s a calm look at today.');
  // The date, and a kind word about the subject you're furthest through; the term picker sits beside it
  await expect(page.locator('.page-lead')).toContainText('Wednesday, 16 December. You’re');
  await expect(page.locator('.page-lead')).toContainText('Nice steady pace.');
  await expect(page.locator('.home-hi #term-select')).toBeVisible();

  // Tasks: today's tasks plus the overdue one, with 1 of 4 done
  const tasks = page.getByTestId('home-tasks');
  await expect(page.getByTestId('today-count')).toHaveText('1 of 4 done');
  await expect(tasks.getByTestId('task-row').first()).toContainText('Submit BEE assignment 2');

  // The weekly timetable, Monday first
  const timetable = page.getByTestId('home-timetable');
  await expect(timetable.locator('thead th').nth(1)).toHaveText('Mon');
  await expect(timetable.locator('.tt-pill').first()).not.toBeEmpty();

  // Upcoming assessments: the next exams with a countdown; a card opens the exam
  const exams = page.getByTestId('home-exam');
  await expect(exams.first()).toContainText('Engineering Mechanics IE');
  await expect(exams.first()).toContainText('in 3 days');
  await exams.first().click();
  await expect(page.locator('dialog[open]')).toBeVisible();
  await page.keyboard.press('Escape');

  await expect(page.getByTestId('ring')).toHaveCount(5);
  await expect(page.getByTestId('ring').first()).toHaveAttribute('aria-label', 'Engineering Mathematics-I: 3 of 10 topics done, 30%');
  await expect(page.getByTestId('ring').first()).toContainText('Now 77.5% · A+');
  // v1's status chip compares where you stand with the subject's own target
  await expect(page.getByTestId('ring').first().getByTestId('subject-status')).toHaveText(/On track|Needs attention|A little behind/);
  await expect(page.getByTestId('home-target')).not.toBeEmpty();
  await expect(page.getByTestId('where')).toHaveText('Saved on this device only. Sign in to open it on your other devices.');
});

test('the Tasks card has v1’s tabs and quick add', async ({ page }) => {
  await seed(page, { ...exampleState(NOW), example: false });
  await page.goto('/#home');
  const tasks = page.getByTestId('home-tasks');
  await page.locator('#home-tab-overdue').click();
  await expect(page.locator('#home-tab-overdue')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#home-tab-overdue')).toBeFocused();
  await expect(tasks.getByTestId('task-row')).toHaveText([/Submit BEE assignment 2/]);
  await page.locator('#home-tab-done').click();
  await expect(tasks.getByTestId('task-row').first()).toContainText('Revise De Moivre');
});

test('quick add on Home puts the task in the tab you are on', async ({ page }) => {
  await seed(page, { version: 2, prefs: { termId: 's' }, terms: [{ id: 's', name: 'Semester 1', kind: 'pct', target: 75 }], subjects: [], example: false });
  await page.goto('/#home');
  const tasks = page.getByTestId('home-tasks');
  await page.locator('#home-tab-week').click();
  await page.locator('#home-quick-title').fill('Read chapter 3 <b>notes</b>');
  await page.locator('#home-quick-title').press('Enter');
  await expect(page.locator('.toast').first()).toContainText('Added');
  await expect(page.locator('#home-quick-title')).toBeFocused();
  expect((await saved(page)).tasks.at(-1)).toMatchObject({ title: 'Read chapter 3 <b>notes</b>', scope: 'week' });
  await expect(tasks.getByText('Read chapter 3 <b>notes</b>')).toBeVisible();
});

test('Show habits and notes opens the rest, as in v1', async ({ page }) => {
  await seed(page, { ...exampleState(NOW), example: false });
  await page.goto('/#home');
  await page.locator('#home-show-more').click();
  await expect(page.getByTestId('habits-card')).toBeVisible();
  await expect(page.getByTestId('home-more')).toContainText('Recent notes and resources');
  await expect(page.locator('#home-show-more')).toHaveCount(0);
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
  await expect(page.getByTestId('home-exam').first()).toContainText('Engineering Mechanics IE');
});

test('an empty Home invites you to add a task', async ({ page }) => {
  await seed(page, { version: 2, prefs: { theme: 'plum', termId: 's' }, terms: [{ id: 's', name: 'Semester 1', kind: 'pct', target: 75 }], subjects: [], example: false });
  await page.goto('/#home');
  await expect(page.getByTestId('today-empty')).toBeVisible();
  await expect(page.getByTestId('home-exams-empty')).toBeVisible();
  await expect(page.getByTestId('home-timetable-empty')).toBeVisible();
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
