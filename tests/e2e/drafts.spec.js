import { WHATS_NEW } from '../../js/whatsnew.js';
import { test, expect, seed } from './fixtures.js';
import { exampleState } from '../engineering-state.js';

// Drafts in the new task, exam and note windows (kept on this device only), and What's new in Help.
const own = () => ({ ...exampleState(new Date('2026-12-16T10:00:00')), example: false });
const toastWith = (page, text) => page.locator('.toast', { hasText: text });
const box = page => page.locator('dialog[open]');
const drafts = page => page.evaluate(() => JSON.parse(localStorage.getItem('padhai-v2-drafts') ?? '{}'));

test('a new task window closed without saving keeps a draft; Start fresh and saving forget it', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#home');
  // N opens a new task with nothing chosen for it
  await page.keyboard.press('n');
  await page.locator('#task-title').fill('Finish the physics lab journal');
  await page.locator('#task-subject').selectOption('ex-physics');
  await box(page).locator('.segment', { hasText: 'A week' }).click();
  await page.locator('#task-star').selectOption('2');
  await box(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(toastWith(page, 'Kept as a draft')).toBeVisible();
  expect((await drafts(page)).task.values).toMatchObject({ title: 'Finish the physics lab journal', scope: 'week', star: '2' });

  // Back after a reload, with the week chosen (so the reminder time is hidden)
  await page.reload();
  await page.keyboard.press('n');
  await expect(box(page).getByTestId('draft-note')).toContainText('Your draft from last time is back.');
  await expect(page.locator('#task-title')).toHaveValue('Finish the physics lab journal');
  await expect(box(page).getByRole('radio', { name: 'A week' })).toBeChecked();
  await expect(page.locator('#task-remind-field')).toBeHidden();
  await expect(page.locator('#task-star')).toHaveValue('2');
  await expect(page.locator('#task-subject')).toHaveValue('ex-physics');

  // Start fresh: the window as it opened, and no draft
  await box(page).getByRole('button', { name: 'Start fresh' }).click();
  await expect(page.locator('#task-title')).toHaveValue('');
  await expect(box(page).getByRole('radio', { name: 'A day' })).toBeChecked();
  await expect(page.locator('#task-remind-field')).toBeVisible();
  await expect(box(page).getByTestId('draft-note')).toHaveCount(0);
  expect(await drafts(page)).toEqual({});
  await expect(page.locator('#task-title')).toBeFocused();

  // Typed again and saved: gone
  await page.locator('#task-title').fill('Revise Unit 2');
  await box(page).getByRole('button', { name: 'Add task' }).click();
  await expect(toastWith(page, 'Added Revise Unit 2')).toBeVisible();
  await expect(toastWith(page, 'Kept as a draft')).toHaveCount(0);
  expect(await drafts(page)).toEqual({});

  // The Tasks page's tab wins over a draft's "For", but an unset subject filter doesn't block the draft's subject
  await page.keyboard.press('n');
  await page.locator('#task-title').fill('Lab write-up');
  await box(page).locator('.segment', { hasText: 'A month' }).click();
  await page.locator('#task-subject').selectOption('ex-physics');
  await page.keyboard.press('Escape');
  await page.goto('/#tasks');
  await page.locator('.page-action').click();
  await expect(page.locator('#task-title')).toHaveValue('Lab write-up');
  await expect(box(page).getByRole('radio', { name: 'A day' })).toBeChecked();
  await expect(page.locator('#task-subject')).toHaveValue('ex-physics');
  await box(page).getByRole('button', { name: 'Start fresh' }).click();
  await page.keyboard.press('Escape');

  // Esc on an empty new window keeps nothing
  await page.locator('.page-action').click();
  await page.keyboard.press('Escape');
  await expect(toastWith(page, 'Kept as a draft')).toHaveCount(0);
  expect(await drafts(page)).toEqual({});
});

test('exam and note windows keep their own drafts, and the page’s own choice wins', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#exams');
  await page.locator('#add-exam').click();
  await page.locator('#task-title').fill('Maths ISE 2');
  await page.keyboard.press('Escape');
  await expect(toastWith(page, 'Kept as a draft')).toBeVisible();

  // A new task doesn't get the exam's draft
  await page.goto('/#tasks');
  await page.locator('.page-action').click();
  await expect(box(page).getByTestId('draft-note')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.goto('/#exams');
  await page.locator('#add-exam').click();
  await expect(page.locator('#task-title')).toHaveValue('Maths ISE 2');
  await expect(box(page).getByRole('radio', { name: 'Exam' })).toBeChecked();
  await page.keyboard.press('Escape');

  // A note draft, then opened from a subject: the subject comes from the page
  await page.goto('/#notes');
  await page.locator('.page-action').click();
  await page.locator('#note-new-title').fill('Rank of a matrix');
  await page.locator('#note-new-subject').selectOption('ex-physics');
  await page.keyboard.press('Escape');
  await page.locator('.page-action').click();
  await expect(page.locator('#note-new-title')).toHaveValue('Rank of a matrix');
  await expect(page.locator('#note-new-subject')).toHaveValue('ex-physics');
  await box(page).getByRole('button', { name: 'Add note' }).click();
  await expect(page).toHaveURL(/#note\//);
  expect(Object.keys(await drafts(page))).toEqual(['exam']);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('padhai-v2')).notes.some(note => note.title === 'Rank of a matrix'))).toBe(true);
});

test('What’s new: a dot on ? until help is opened, a list in Help, and no dot on a first visit', async ({ page, browser }) => {
  await seed(page, own());
  await page.goto('/#home');
  await expect(page.getByTestId('help-dot')).toBeVisible();
  await expect(page.locator('#help-btn')).toHaveAccessibleName(/something new/);
  await page.locator('#help-btn').click();
  await expect(box(page).getByTestId('help-new')).toContainText('See what’s new');
  await expect(page.getByTestId('help-dot')).toHaveCount(0);
  await box(page).getByRole('link', { name: 'See what’s new' }).click();
  await expect(page.locator('h1')).toHaveText('Help');
  const list = page.getByTestId('whats-new');
  await expect(list).toHaveAttribute('open', '');
  await expect(list.getByTestId('whats-new-entry').first()).toContainText(WHATS_NEW[0].title);
  await expect(list).toContainText('Invite links');
  await page.reload();
  await expect(page.getByTestId('help-dot')).toHaveCount(0);
  await page.locator('#help-btn').click();
  await expect(box(page).getByTestId('help-new')).toHaveCount(0);
  await page.keyboard.press('Escape');
  // What's new is in the guide's search
  await page.goto('/#help');
  await page.locator('#guide-search').fill('invite links');
  await expect(page.getByTestId('whats-new')).toBeVisible();

  // Someone arriving for the first time has nothing "new" yet
  const fresh = await browser.newContext({ baseURL: 'http://localhost:8300', serviceWorkers: 'block' });
  const visitor = await fresh.newPage();
  await visitor.route(/fonts\.(googleapis|gstatic)\.com/, route => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await visitor.addInitScript(() => localStorage.setItem('padhai-v2-onboarded', '1'));
  await visitor.goto('/#home');
  await expect(visitor.locator('h1')).toBeVisible();
  await expect(visitor.getByTestId('help-dot')).toHaveCount(0);
  await fresh.close();
});

test('a draft reopened on a later day starts on that day, unless you had picked a date', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-11T10:00:00'));
  await seed(page, own());
  await page.goto('/#home');
  await page.keyboard.press('n');
  await page.locator('#task-title').fill('Lab journal');
  await page.keyboard.press('Escape');

  await page.clock.setFixedTime(new Date('2027-01-13T10:00:00'));
  await page.reload();
  await page.keyboard.press('n');
  await expect(page.locator('#task-title')).toHaveValue('Lab journal');
  // The 11th was only the window's own starting date; bringing it back would make the task overdue
  await expect(page.locator('#task-date')).toHaveValue('2027-01-13');

  // A date you chose does come back
  await page.locator('#task-date').fill('2027-01-20');
  await page.keyboard.press('Escape');
  await page.keyboard.press('n');
  await expect(page.locator('#task-date')).toHaveValue('2027-01-20');
});
