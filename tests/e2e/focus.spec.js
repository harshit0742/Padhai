import { test, expect, seed, saved } from './fixtures.js';
import { exampleState } from '../engineering-state.js';

// Wednesday 16 December 2026 at 10 am. The fake clock also runs the timer's setInterval,
// so 25 minutes pass in an instant.
const NOW = new Date('2026-12-16T10:00:00');
const MIN = 60_000;
const own = (extra = {}) => ({ ...exampleState(NOW), example: false, ...extra });
const toastWith = (page, text) => page.locator('.toast', { hasText: text });
const homeClock = page => page.getByTestId('focus-card').locator('[data-timer-clock]');

test.beforeEach(async ({ page }) => {
  // Paused, so time moves only when a test calls runFor
  await page.clock.install({ time: new Date(NOW.getTime() - 1000) });
  await page.clock.pauseAt(NOW);
});

test('a focus session counts down, logs its minutes on the task’s subject, then starts the break', async ({ page }) => {
  await seed(page, own({ focus: [] }));
  await page.goto('/#home');
  await expect(homeClock(page)).toHaveText('25:00');
  await expect(page.locator('#timer-pill')).toBeHidden();
  await page.getByLabel('Working on').selectOption({ label: 'Solve 10 problems on maxima and minima' });
  await page.locator('#focus-toggle').click();
  await expect(page.locator('#focus-toggle')).toHaveText('Pause');
  await expect(page.locator('#focus-toggle')).toBeFocused();

  await page.clock.runFor(MIN + 1000);
  await expect(homeClock(page)).toHaveText('23:59');
  // The top bar shows the time on every page
  await page.goto('/#tasks');
  await expect(page.locator('#timer-pill')).toBeVisible();
  await expect(page.locator('#timer-pill')).toHaveText(/^23:5\d$/);

  await page.clock.runFor(24 * MIN);
  await expect(toastWith(page, 'Focus session done: 25 min. Take a 5-minute break.')).toBeVisible();
  const log = (await saved(page)).focus;
  expect(log).toEqual([{ id: expect.any(String), date: '2026-12-16', minutes: 25, taskId: 'ex-task-1', subjectId: 'ex-maths' }]);
  await expect(page.locator('#timer-pill')).toHaveClass(/is-break/);

  await page.clock.runFor(5 * MIN + 1000);
  await expect(toastWith(page, 'Break’s over. Press Start when you’re ready.')).toBeVisible();
  await expect(page.locator('#timer-pill')).toBeHidden();
  await page.goto('/#home');
  await expect(homeClock(page)).toHaveText('25:00');
  await expect(page.getByTestId('focus-today')).toHaveText('25 min today');
  // The task stays chosen for the next session
  await expect(page.getByLabel('Working on')).toHaveValue('ex-task-1');
});

test('pause holds the time, skip logs the minutes so far, and a reload carries on', async ({ page }) => {
  await seed(page, own({ focus: [] }));
  await page.goto('/#home');
  await page.locator('#focus-toggle').click();
  await page.clock.runFor(10 * MIN);
  await page.locator('#focus-toggle').click();
  await expect(homeClock(page)).toHaveText('15:00');
  await page.clock.runFor(30 * MIN);
  await expect(homeClock(page)).toHaveText('15:00');
  await expect(page.locator('#focus-toggle')).toHaveText('Resume');

  await page.locator('#focus-toggle').click();
  await page.clock.runFor(2 * MIN + 30_000);
  // Reloading the page doesn't lose the session
  await page.reload();
  await expect(homeClock(page)).toHaveText('12:30');
  await page.locator('#focus-skip').click();
  await expect(toastWith(page, 'Focus session done: 12 min')).toBeVisible();
  expect((await saved(page)).focus.map(entry => entry.minutes)).toEqual([12]);
  await expect(page.locator('#focus-skip')).toHaveText('Skip break');
  await page.locator('#focus-skip').click();
  await expect(homeClock(page)).toHaveText('25:00');
});

test('focus mode fills the screen, ticks off the task, and Esc is a way out', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#home');
  await page.getByLabel('Working on').selectOption({ label: 'Practise Python for 30 minutes' });
  await page.locator('#focus-mode-open').click();
  const mode = page.locator('#focus-mode');
  await expect(mode).toBeVisible();
  await expect(mode.locator('h2')).toHaveText('Practise Python for 30 minutes');
  await mode.locator('#focus-toggle-fm').click();
  await page.clock.runFor(3 * MIN);
  await expect(mode.locator('[data-timer-clock]')).toHaveText('22:00');

  await mode.locator('#focus-finish').click();
  await expect(toastWith(page, 'Done: Practise Python for 30 minutes')).toBeVisible();
  const state = await saved(page);
  expect(state.tasks.find(task => task.id === 'ex-task-4').done).toBe(true);
  // The timer keeps going, now with no task
  await expect(mode.locator('h2')).toHaveText('Focus');
  await expect(mode.locator('#focus-mode-task')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(mode).toHaveCount(0);
  await expect(page.locator('#focus-mode-open')).toBeFocused();
  // The pill opens focus mode again
  await page.locator('#timer-pill').click();
  await expect(page.locator('#focus-mode')).toBeVisible();
  await page.locator('#focus-exit').click();
  await expect(page.locator('#focus-mode')).toHaveCount(0);
});

test('sounds play and stop from either set of controls, and the volume is remembered', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#home');
  // Home has v1's controls: choose a sound, then Play or Stop
  await expect(page.locator('#home-sound')).toHaveValue('rain');
  await page.locator('#home-sound-play').click();
  await expect(page.locator('#home-sound-play')).toHaveText('Stop');
  await expect(page.locator('#home-sound-play')).toHaveAttribute('aria-pressed', 'true');
  // Choosing another sound while one plays switches to it
  await page.locator('#home-sound').selectOption('lofi');
  await expect(page.locator('#home-sound-play')).toHaveText('Stop');
  await page.locator('#focus-mode-open').click();
  await expect(page.locator('#fm-sound-rain')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#fm-sound-lofi')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#fm-sound-lofi').click();
  await expect(page.locator('#fm-sound-lofi')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#fm-volume').fill('0.2');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('padhai-v2-sound')))).toEqual({ volume: 0.2 });
  await page.keyboard.press('Escape');
  await expect(page.locator('#home-volume')).toHaveValue('0.2');
  await expect(page.locator('#home-sound-play')).toHaveText('Play');
});

test('breathing walks through in, hold, out and hold', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#home');
  await page.locator('#breathe-open').click();
  const words = page.locator('#breathe-step');
  await page.clock.runFor(700);
  await expect(words).toHaveText('Breathe in');
  await page.clock.runFor(4000);
  await expect(words).toHaveText('Hold');
  await page.clock.runFor(4000);
  await expect(words).toHaveText('Breathe out');
  await page.clock.runFor(60_000);
  await expect(words).toHaveText('Well done. Notice how you feel.');
  await page.locator('#breathe-close').click();
  await expect(page.locator('#breathe')).toHaveCount(0);
  await expect(page.locator('#breathe-open')).toBeFocused();
});

// The timer's lengths are a button that opens a window, on Home, in focus mode and in Settings
const lengths = page => page.getByRole('dialog', { name: 'Timer length' });
const setLengths = async (page, { study, seconds, rest }) => {
  if (study !== undefined) await lengths(page).getByLabel('Focus minutes').fill(study);
  if (seconds !== undefined) await lengths(page).getByLabel('Focus seconds').fill(seconds);
  if (rest !== undefined) await lengths(page).getByLabel('Break minutes').fill(rest);
  await lengths(page).getByRole('button', { name: 'Set timer' }).click();
};

test('the timer length changes from Home, and Settings shows the same one', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#home');
  const button = page.locator('#focus-length');
  await expect(button).toContainText('25 min focus · 5 min break');
  await button.click();
  await expect(lengths(page).getByLabel('Focus minutes')).toHaveValue('25');
  await setLengths(page, { study: '40', rest: '8' });
  await expect(lengths(page)).toHaveCount(0);
  await expect(toastWith(page, 'Timer set')).toBeVisible();
  await expect(homeClock(page)).toHaveText('40:00');
  await expect(button).toContainText('40 min focus · 8 min break');
  expect((await saved(page)).prefs.focus).toEqual({ study: 40, studySec: 0, break: 8, chime: true });

  await page.goto('/#settings');
  await expect(button).toContainText('40 min focus · 8 min break');
  await page.getByLabel('Play a soft chime').uncheck();
  await button.click();
  await lengths(page).getByRole('button', { name: '50 / 10' }).click();
  await expect(lengths(page).getByLabel('Focus minutes')).toHaveValue('50');
  await setLengths(page, {});
  // Changing the length leaves the chime as you set it
  expect((await saved(page)).prefs.focus).toEqual({ study: 50, studySec: 0, break: 10, chime: false });
  await page.reload();
  await expect(button).toContainText('50 min focus · 10 min break');
  await page.goto('/#home');
  await expect(homeClock(page)).toHaveText('50:00');
});

test('focus mode can set a length in seconds, and a session under a minute isn’t counted', async ({ page }) => {
  await seed(page, own({ focus: [] }));
  await page.goto('/#home');
  await page.locator('#focus-mode-open').click();
  const mode = page.locator('#focus-mode');
  await mode.locator('#focus-length-fm').click();
  await setLengths(page, { study: '0', seconds: '30' });
  await expect(mode.locator('[data-timer-clock]')).toHaveText('0:30');
  await expect(mode.locator('#focus-length-fm')).toContainText('30 sec focus · 5 min break');
  await expect(mode.locator('#focus-length-fm')).toBeFocused();
  await mode.locator('#focus-toggle-fm').click();
  await page.clock.runFor(31_000);
  await expect(toastWith(page, 'Focus session done: 30 sec. Take a 5-minute break.')).toBeAttached();
  expect((await saved(page)).focus).toEqual([]);
});

test('a session already running keeps its length, and the next one uses the new one', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#home');
  await page.locator('#focus-toggle').click();
  await page.clock.runFor(5 * MIN);
  await page.locator('#focus-length').click();
  await expect(lengths(page).getByTestId('length-later')).toBeVisible();
  await setLengths(page, { study: '10' });
  await expect(homeClock(page)).toHaveText('20:00');
  await page.locator('#focus-skip').click();
  await page.locator('#focus-skip').click();
  await expect(homeClock(page)).toHaveText('10:00');
});

test('the timer length window explains a length it can’t use, and fits a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await seed(page, own());
  await page.goto('/#home');
  await page.locator('#focus-length').click();
  await setLengths(page, { study: '0', seconds: '0' });
  await expect(lengths(page)).toContainText('Set at least 1 second.');
  await setLengths(page, { study: '120', seconds: '1' });
  await expect(lengths(page)).toContainText('Enter whole minutes, up to 120 in all.');
  await setLengths(page, { study: '25', seconds: '75', rest: '99' });
  await expect(lengths(page)).toContainText('Enter seconds from 0 to 59.');
  await expect(lengths(page)).toContainText('Enter 1 to 30 minutes.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('dialog[open]').scrollWidth <= document.querySelector('dialog[open]').clientWidth)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(lengths(page)).toHaveCount(0);
  await expect(homeClock(page)).toHaveText('25:00');
  // The longest: two hours exactly
  await page.locator('#focus-length').click();
  await setLengths(page, { study: '120', seconds: '0' });
  await expect(homeClock(page)).toHaveText('2:00:00');
});

test('habits: tick today, keep a streak, add, edit and delete with Undo', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#home');
  // Habits sit behind Show habits and notes, as in v1
  await expect(page.getByTestId('habits-card')).toHaveCount(0);
  await page.locator('#home-show-more').click();
  const card = page.getByTestId('habits-card');
  const revise = card.getByTestId('habit-row').filter({ hasText: 'Revise 30 min' });
  await expect(revise.getByTestId('habit-streak')).toHaveText('4-day streak');
  await revise.getByRole('checkbox').check();
  await expect(toastWith(page, 'Done: Revise 30 min')).toBeVisible();
  await expect(card.getByTestId('habit-row').filter({ hasText: 'Revise 30 min' }).getByTestId('habit-streak')).toHaveText('5-day streak');
  expect((await saved(page)).habits[0].done).toContain('2026-12-16');

  await card.getByRole('button', { name: 'Add habit' }).click();
  const box = page.locator('dialog[open]');
  await box.getByRole('button', { name: 'Add habit' }).click();
  await expect(box.locator('#habit-name-error')).toHaveText('Give the habit a short name.');
  await box.getByLabel('Habit').fill('Drink water <3');
  await box.getByRole('button', { name: 'Add habit' }).click();
  await expect(card.getByTestId('habit-row')).toHaveCount(4);
  await expect(card.getByText('Drink water <3')).toBeVisible();

  await card.getByRole('button', { name: 'Edit Drink water <3' }).click();
  await page.locator('dialog[open]').getByLabel('Habit').fill('Drink 2 litres of water');
  await page.locator('dialog[open]').getByRole('button', { name: 'Save' }).click();
  await expect(card.getByText('Drink 2 litres of water')).toBeVisible();
  await card.getByRole('button', { name: 'Edit Drink 2 litres of water' }).click();
  await page.locator('dialog[open]').getByRole('button', { name: 'Delete habit' }).click();
  await expect(card.getByTestId('habit-row')).toHaveCount(3);
  await toastWith(page, 'Deleted Drink 2 litres of water').getByRole('button', { name: 'Undo' }).click();
  await expect(card.getByTestId('habit-row')).toHaveCount(4);
});

test('the journal saves when you move on, survives a reload, and lists the last two weeks', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#journal');
  await expect(page.locator('h1')).toHaveText('Journal');
  await expect(page.getByTestId('journal-entry')).toHaveCount(2);
  await expect(page.getByTestId('journal-entry').first()).toContainText('Yesterday');
  await page.getByLabel('What is one thing I’d like to give my attention to?').fill('Matrices: rank and systems of equations');
  await page.getByLabel('What am I grateful for?').click();
  await expect.poll(async () => (await saved(page)).journal['2026-12-16']?.intent).toBe('Matrices: rank and systems of equations');
  await page.getByLabel('What am I grateful for?').fill('Chai with friends <b>after</b> class');
  await page.getByLabel('What am I grateful for?').blur();
  await page.reload();
  await expect(page.getByLabel('What am I grateful for?')).toHaveValue('Chai with friends <b>after</b> class');
  // Habits live here too
  await expect(page.getByTestId('habits-card')).toBeVisible();
});

test('a new student sees friendly empty habits and journal, and Start with my own clears the examples', async ({ page }) => {
  await seed(page, exampleState(NOW));
  await page.goto('/#journal');
  await page.locator('#example-start').click();
  const state = await saved(page);
  expect([state.habits, state.focus, state.journal]).toEqual([[], [], {}]);
  await expect(page.getByTestId('habits-empty')).toBeVisible();
  await expect(page.getByTestId('journal-empty')).toBeVisible();
});
