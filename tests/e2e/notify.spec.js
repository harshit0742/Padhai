import { test, expect, seed, secondDevice } from './fixtures.js';
import { exampleState } from '../../js/features/example.js';
import { makeTask } from '../../js/tasks.js';
import { fakeSupabase } from '../mocks/supabase.js';

// Reminder times on tasks, notifications on this device, and friends' news in the bell.
// The clock is fixed (Monday 11 January 2027), so nothing depends on when the tests run.
const DAY = '2027-01-11';
const own = (tasks = []) => {
  const state = { ...exampleState(new Date(`${DAY}T08:00:00`)), example: false };
  state.tasks = tasks;
  return state;
};
const reminderTask = (id, remind, values = {}) => makeTask({ title: 'Revise Unit 2 of Maths', date: DAY, remind, ...values }, id);
const toastWith = (page, text) => page.locator('.toast', { hasText: text });

/** A stand-in for the browser's notifications that records what was shown. */
const fakeNotifications = (page, permission = 'default') =>
  page.addInitScript(start => {
    window.shownNotes = [];
    class FakeNotification {
      static permission = start;
      static requestPermission = async () => {
        FakeNotification.permission = 'granted';
        return 'granted';
      };
      constructor(title, options) {
        window.shownNotes.push({ title, body: options?.body, tag: options?.tag });
      }
      close() {}
    }
    window.Notification = FakeNotification;
  }, permission);

/** Move the fake clock on in 5-second steps until the text shows (a toast hides itself after a few seconds). */
const waitForToast = async (page, text, limitMs = 90_000) => {
  for (let passed = 0; passed < limitMs; passed += 5000) {
    if (await toastWith(page, text).count()) return;
    await page.clock.runFor(5000);
  }
  await expect(toastWith(page, text)).toBeVisible();
};

/** Move the fake clock on in 5-second steps, checking the text never shows. */
const neverToast = async (page, text, forMs = 30_000) => {
  for (let passed = 0; passed <= forMs; passed += 5000) {
    await expect(toastWith(page, text)).toHaveCount(0);
    await page.clock.runFor(5000);
  }
};

// Install a second early: the clock may tick a little before it's paused, and pausing in the past is refused.
const at = async (page, time) => {
  const moment = new Date(`${DAY}T${time}`);
  await page.clock.install({ time: new Date(moment.getTime() - 1000) });
  await page.clock.pauseAt(moment);
};

test('a task’s reminder time: set in the window, shown on the row, and only for one-day tasks', async ({ page }) => {
  await at(page, '08:00:00');
  await seed(page, own());
  await page.goto('/#tasks');
  await page.locator('.page-action').click();
  await page.locator('#task-title').fill('Revise Unit 2 of Maths');
  await expect(page.locator('#task-remind-field')).toBeVisible();
  await expect(page.locator('#task-remind')).toHaveAccessibleName('Remind me at');
  await page.locator('dialog[open] .segment', { hasText: 'A week' }).click();
  await expect(page.locator('#task-remind-field')).toBeHidden();
  await page.locator('dialog[open] .segment', { hasText: 'A day' }).click();
  await page.locator('#task-remind').fill('19:30');
  await page.locator('dialog[open]').getByRole('button', { name: 'Add task' }).click();
  await expect(page.getByTestId('task-remind')).toContainText('7:30 pm');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('padhai-v2')).tasks.find(task => task.title === 'Revise Unit 2 of Maths'));
  expect(saved.remind).toBe('19:30');
});

test('at its time, a reminder shows once as a toast; one set for a time already past stays quiet', async ({ page }) => {
  await at(page, '19:29:00');
  await seed(page, own([reminderTask('r1', '19:30')]));
  await page.goto('/#home');
  await expect(toastWith(page, 'Reminder:')).toHaveCount(0);
  await waitForToast(page, 'Reminder: Revise Unit 2 of Maths at 7:30 pm');
  // Once only, even after a reload
  await page.reload();
  await neverToast(page, 'Reminder:');

  // It's now after 7:31 pm: a new task set for 7:00 pm doesn't go off the moment it's saved
  await page.goto('/#tasks');
  await page.locator('.page-action').click();
  await page.locator('#task-title').fill('Already past');
  await page.locator('#task-remind').fill('19:00');
  await page.locator('dialog[open]').getByRole('button', { name: 'Add task' }).click();
  await expect(toastWith(page, 'Added Already past')).toBeVisible();
  await neverToast(page, 'Reminder: Already past');
});

test('notifications: turned on in Settings, shown while Padhai is in the background', async ({ page }) => {
  await fakeNotifications(page);
  // Padhai is open but you're in another window
  await page.addInitScript(() => {
    document.hasFocus = () => false;
  });
  await at(page, '19:29:00');
  await seed(page, own([reminderTask('r1', '19:30', { subjectId: 'ex-maths' })]));
  await page.goto('/#settings');
  await expect(page.locator('#notify-hint')).toHaveAttribute('data-status', 'off');
  await page.locator('#notify-device').check();
  await expect(toastWith(page, 'Notifications on')).toBeVisible();
  await expect(page.locator('#notify-hint')).toHaveAttribute('data-status', 'on');
  await expect(page.locator('#notify-device')).toBeChecked();

  await page.clock.runFor(90_000);
  await expect.poll(() => page.evaluate(() => window.shownNotes)).toEqual([
    { title: 'Revise Unit 2 of Maths', body: 'Reminder for 7:30 pm · Engineering Mathematics-I', tag: 'padhai-r1' },
  ]);

  // Turning it off stops them (this device only)
  await page.locator('#notify-device').uncheck();
  await expect(toastWith(page, 'Notifications off on this device')).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('padhai-v2-notify')))).toEqual({ on: false });
});

test('blocked or missing notifications are explained, and the switch can’t be used', async ({ page }) => {
  await fakeNotifications(page, 'denied');
  await page.goto('/#settings');
  await expect(page.locator('#notify-hint')).toHaveAttribute('data-status', 'denied');
  await expect(page.locator('#notify-hint')).toContainText('Your browser blocked notifications for Padhai');
  await expect(page.locator('#notify-device')).toBeDisabled();

  await page.addInitScript(() => {
    delete window.Notification;
  });
  await page.reload();
  await expect(page.locator('#notify-hint')).toHaveAttribute('data-status', 'unsupported');
  await expect(page.locator('#notify-device')).toBeDisabled();
});

test.describe('friends’ news in the bell', () => {
  test.use({ allowedConsoleErrors: [/^Failed to load resource/] });

  test('a cheer counts on the bell, shows in the card, and is seen once the card is closed', async ({ page, browser }) => {
    test.slow();
    const server = fakeSupabase();
    await server.attach(page);
    const PASSWORD = 'correct-horse';
    const join = async (tab, email, name, handle) => {
      server.addUser(email, PASSWORD);
      await seed(tab, own());
      await tab.goto('/#friends');
      await tab.locator('#sign-in').click();
      await tab.locator('#account-email').fill(email);
      await tab.locator('#account-password').fill(PASSWORD);
      await tab.locator('dialog[open]').getByRole('button', { name: 'Sign in', exact: true }).click();
      await expect(tab.locator('#save-status')).toHaveText('Synced', { timeout: 15000 });
      await tab.locator('#set-up-profile').click();
      await tab.locator('#profile-name').fill(name);
      await tab.locator('#profile-handle').fill(handle);
      await tab.locator('dialog[open]').getByRole('button', { name: 'Create profile' }).click();
      await expect(tab.getByTestId('my-handle')).toContainText(`@${handle}`, { timeout: 15000 });
    };
    await join(page, 'riya@example.com', 'Riya', 'riya_k');
    const aman = await secondDevice(browser, server);
    await aman.page.setViewportSize({ width: 360, height: 740 });
    await join(aman.page, 'aman@example.com', 'Aman', 'aman');
    await server.callAs('aman@example.com', 'padhai_ask', { p_id: server.users.get('riya@example.com').id });
    await server.callAs('riya@example.com', 'padhai_answer', { p_id: server.users.get('aman@example.com').id, p_ok: true });
    await server.callAs('riya@example.com', 'padhai_cheer', { p_uid: server.users.get('aman@example.com').id, p_msg: 3 });

    await aman.page.goto('/#home');
    await aman.page.reload();
    const bell = aman.page.locator('#bell');
    // Example topics may be due too; the cheer adds one to whatever else is coming up
    await expect(bell).toHaveAttribute('aria-label', /1 from friends/, { timeout: 15000 });
    const before = Number(await bell.locator('.bell-count').textContent());
    await bell.click();
    await expect(aman.page.getByTestId('news')).toContainText('Riya cheered for you: 💛 Rooting for you');
    expect(await aman.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await aman.page.getByTestId('reminder-card').screenshot({ path: 'tests/out/bell-news-360-dusk.png' });

    await aman.page.locator('#reminders-close').click();
    await expect(bell).not.toHaveAttribute('aria-label', /from friends/);
    const after = before - 1;
    if (after) await expect(bell.locator('.bell-count')).toHaveText(String(after));
    else await expect(bell.locator('.bell-count')).toBeHidden();
    // Still seen after a reload, once the news has been fetched again
    await aman.page.reload();
    await aman.page.waitForTimeout(2500);
    await expect(bell).not.toHaveAttribute('aria-label', /from friends/);

    expect(aman.problems).toEqual([]);
    await aman.context.close();
  });
});

test('a reminder set on another device still shows here when it syncs in a little late', async ({ page }) => {
  await at(page, '19:40:00');
  await seed(page, own());
  await page.goto('/#home');
  await expect(page.locator('h1')).toBeVisible();
  // What sync does with the account's copy
  await page.evaluate(async task => {
    const { S, adopt } = await import('/js/store.js');
    adopt({ ...structuredClone(S), tasks: [task] });
  }, reminderTask('phone', '19:30'));
  await waitForToast(page, 'Reminder: Revise Unit 2 of Maths at 7:30 pm');
});

test('closing the browser’s question without answering isn’t called blocked', async ({ page }) => {
  await fakeNotifications(page);
  await page.addInitScript(() => {
    window.Notification.requestPermission = async () => 'default';
  });
  await page.goto('/#settings');
  await page.locator('#notify-device').click();
  await expect(toastWith(page, 'Notifications are still off')).toBeVisible();
  await expect(page.locator('#notify-device')).not.toBeChecked();
  await expect(page.locator('#notify-hint')).toHaveAttribute('data-status', 'off');
});
