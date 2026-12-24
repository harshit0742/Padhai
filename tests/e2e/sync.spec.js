import { test, expect, seed, saved, secondDevice } from './fixtures.js';
import { exampleState } from '../../js/features/example.js';
import { fakeSupabase, userId } from '../mocks/supabase.js';

// Two devices on one account: `page` is the laptop, and phone() opens a second browser with
// its own storage. Both talk to the same fake Supabase, so their saves meet as they would.
test.use({ allowedConsoleErrors: [/^Failed to load resource/] });

const EMAIL = 'harshit@example.com';
const PASSWORD = 'correct-horse';
const own = (name = 'Harshit') => {
  const state = { ...exampleState(new Date('2026-12-16T10:00:00')), example: false };
  state.prefs.name = name;
  return state;
};
const statusOf = page => page.locator('#save-status');
const toastWith = (page, text) => page.locator('.toast', { hasText: text });
const dialogButton = (page, name) => page.locator('dialog[open]').getByRole('button', { name, exact: true });
const record = page => page.evaluate(() => JSON.parse(localStorage.getItem('padhai-v2-sync')));

const signIn = async page => {
  await page.locator('#sign-in').click();
  await page.locator('#account-email').fill(EMAIL);
  await page.locator('#account-password').fill(PASSWORD);
  await dialogButton(page, 'Sign in').click();
};

const addTask = async (page, title) => {
  await page.goto('/#tasks');
  await page.locator('#add-task').click();
  await page.locator('#task-title').fill(title);
  await dialogButton(page, 'Add task').click();
};

/** A second device on the same account. */
const phone = secondDevice;

test('the first device sends its copy up; a new device takes it; changes flow both ways', async ({ page, browser }) => {
  test.slow(); // two browsers
  const server = fakeSupabase();
  server.addUser(EMAIL, PASSWORD);
  await server.attach(page);
  await seed(page, own());
  await page.goto('/#home');
  await signIn(page);
  await expect(statusOf(page)).toHaveText('Synced');
  expect(server.saves.get(userId(1)).rev).toBe(1);
  expect(server.saves.get(userId(1)).data.prefs.name).toBe('Harshit');
  expect(await record(page)).toEqual({ userId: userId(1), rev: 1, dirty: false, paused: null });

  // A phone on its first visit (example data) takes the account's copy without asking
  const second = await phone(browser, server);
  await second.page.goto('/#subjects');
  await expect(second.page.getByTestId('example-strip')).toBeVisible();
  await signIn(second.page);
  await expect(toastWith(second.page, 'Your subjects, marks and tasks from your account are on this device now.')).toBeVisible();
  await expect(second.page.getByTestId('example-strip')).toHaveCount(0);
  await expect(second.page.locator('#sign-in')).toHaveText('Harshit');
  await expect(statusOf(second.page)).toHaveText('Synced');

  // A change on the laptop is sent a moment later...
  await addTask(page, 'Revise Fourier series');
  await expect(statusOf(page)).toHaveText('Syncing…');
  await expect(statusOf(page)).toHaveText('Synced');
  expect(server.saves.get(userId(1)).rev).toBe(2);
  // ...and the phone picks it up when it next looks (here: Sync now in Settings)
  await second.page.goto('/#settings');
  await second.page.locator('#sync-now').click();
  await expect(toastWith(second.page, 'Updated with changes from your other device.')).toBeVisible();
  await second.page.goto('/#tasks');
  await expect(second.page.getByTestId('task-row').filter({ hasText: 'Revise Fourier series' })).toHaveCount(1);
  expect(second.problems).toEqual([]);
  await second.context.close();
});

test('both changed while apart: the student chooses, and Undo brings the other copy back', async ({ page, context, browser }) => {
  test.slow(); // two browsers
  const server = fakeSupabase();
  server.addUser(EMAIL, PASSWORD);
  await server.attach(page);
  await seed(page, own());
  await page.goto('/#home');
  await signIn(page);
  await expect(statusOf(page)).toHaveText('Synced');
  const second = await phone(browser, server);
  await second.page.goto('/#home');
  await signIn(second.page);
  await expect(statusOf(second.page)).toHaveText('Synced');

  // The laptop goes offline and changes something; meanwhile the phone saves a change
  await context.setOffline(true);
  await addTask(page, 'Laptop task');
  await expect(statusOf(page)).toHaveText('Offline');
  await addTask(second.page, 'Phone task');
  await expect(statusOf(second.page)).toHaveText('Synced');

  // Back online, the laptop finds a newer copy and asks; nothing is merged
  await context.setOffline(false);
  await expect(page.locator('dialog[open] h2')).toHaveText('Which copy should we keep?');
  await expect(page.getByTestId('copy-device')).toHaveText('9 subjects · 6 topics done · 10 tasks · 18 marks · 10 notes and cards');
  await expect(page.getByTestId('copy-account')).toHaveText('9 subjects · 6 topics done · 10 tasks · 18 marks · 10 notes and cards');
  await dialogButton(page, 'Keep this copy').click();
  await expect(page.locator('#keep-device-error')).toHaveText('Choose one of the two copies, or press Cancel to decide later.');

  // Decide later: the top bar and Settings keep asking
  await dialogButton(page, 'Cancel').click();
  await expect(statusOf(page)).toHaveText('Choose a copy');
  await page.goto('/#settings');
  await expect(page.getByTestId('sync-status')).toHaveText('This device and your account both changed since they last synced. Choose which copy to keep.');
  await page.locator('#choose-copy').click();

  // Use the account's copy: the laptop's task goes, with Undo
  await page.locator('#keep-account').check();
  await dialogButton(page, 'Keep this copy').click();
  await expect(statusOf(page)).toHaveText('Synced');
  let titles = (await saved(page)).tasks.map(task => task.title);
  expect(titles).toContain('Phone task');
  expect(titles).not.toContain('Laptop task');

  // Undo: the laptop's copy comes back and becomes the account's copy
  await toastWith(page, 'Using your account’s copy on this device.').getByRole('button', { name: 'Undo' }).click();
  await expect(toastWith(page, 'Kept this device’s copy. Your account has it now.')).toBeVisible();
  titles = (await saved(page)).tasks.map(task => task.title);
  expect(titles).toContain('Laptop task');
  expect(titles).not.toContain('Phone task');
  expect(server.saves.get(userId(1)).data.tasks.map(task => task.title)).toContain('Laptop task');
  expect(second.problems).toEqual([]);
  await second.context.close();
});

test('signing in on a device with its own data, to an account with a copy, asks first', async ({ page }) => {
  const server = fakeSupabase();
  server.addUser(EMAIL, PASSWORD);
  server.saves.set(userId(1), { data: { ...own('Phone me'), tasks: [] }, rev: 4, at: new Date().toISOString() });
  await server.attach(page);
  await seed(page, own());
  await page.goto('/#home');
  await signIn(page);
  await expect(page.locator('dialog[open] h2')).toHaveText('Which copy should we keep?');
  await expect(page.getByTestId('copy-account')).toContainText('0 tasks');
  await page.locator('#keep-device').check();
  await dialogButton(page, 'Keep this copy').click();
  await expect(statusOf(page)).toHaveText('Synced');
  expect(server.saves.get(userId(1)).rev).toBe(5);
  expect(server.saves.get(userId(1)).data.prefs.name).toBe('Harshit');
});

test('sign out: unsynced changes can only stay; synced data can be removed and comes back on sign-in', async ({ page, context }) => {
  const server = fakeSupabase();
  server.addUser(EMAIL, PASSWORD);
  await server.attach(page);
  await seed(page, own());
  await page.goto('/#home');
  await signIn(page);
  await expect(statusOf(page)).toHaveText('Synced');

  // Offline with a change: removing isn't offered
  await context.setOffline(true);
  await addTask(page, 'Not synced yet');
  await page.goto('/#settings');
  await page.locator('#sign-out').click();
  await expect(page.locator('#signout-remove')).toBeDisabled();
  await expect(page.getByTestId('signout-note')).toContainText('haven’t reached your account yet');
  await dialogButton(page, 'Cancel').click();

  // Things kept only on this device: a draft, and Google Calendar's events and sign-in
  await page.evaluate(() => {
    localStorage.setItem('padhai-v2-drafts', JSON.stringify({ task: { values: { title: 'Something private' }, at: Date.now() } }));
    localStorage.setItem('padhai-v2-gcal', JSON.stringify({ connected: true, calendars: [], events: [], fetchedAt: Date.now() }));
    sessionStorage.setItem('padhai-v2-gcal-token', JSON.stringify({ token: 'google-token', expiresAt: Date.now() + 3_600_000 }));
  });

  // Back online it syncs, and then removing is allowed
  await context.setOffline(false);
  await expect(statusOf(page)).toHaveText('Synced');
  await page.locator('#sign-out').click();
  await expect(page.locator('#signout-remove')).toBeEnabled();
  await page.locator('#signout-remove').check();
  await dialogButton(page, 'Sign out').click();
  await expect(toastWith(page, 'Signed out and removed your data from this device. Your account still has it.')).toBeVisible();
  expect((await saved(page)).subjects).toEqual([]);
  expect(await record(page)).toBeNull();
  // The next person at this computer sees none of it
  expect(await page.evaluate(() => [localStorage.getItem('padhai-v2-drafts'), localStorage.getItem('padhai-v2-gcal'), sessionStorage.getItem('padhai-v2-gcal-token')])).toEqual([null, null, null]);
  await expect(statusOf(page)).toHaveText('Saved');

  // Signing in again brings everything back
  await signIn(page);
  await expect(toastWith(page, 'Your subjects, marks and tasks from your account are on this device now.')).toBeVisible();
  expect((await saved(page)).tasks.map(task => task.title)).toContain('Not synced yet');
});

test('removing the saved copy stops every device from syncing, without bringing it back', async ({ page, browser }) => {
  test.slow(); // two browsers
  const server = fakeSupabase();
  server.addUser(EMAIL, PASSWORD);
  await server.attach(page);
  await seed(page, own());
  await page.goto('/#home');
  await signIn(page);
  await expect(statusOf(page)).toHaveText('Synced');
  const second = await phone(browser, server);
  await second.page.goto('/#home');
  await signIn(second.page);
  await expect(statusOf(second.page)).toHaveText('Synced');

  await page.goto('/#settings');
  await page.locator('#remove-copy').click();
  await expect(page.locator('dialog[open] h2')).toHaveText('Remove your saved copy?');
  await dialogButton(page, 'Remove saved copy').click();
  await expect(toastWith(page, 'Removed your saved copy from your account')).toBeVisible();
  expect(server.saves.has(userId(1))).toBe(false);
  await expect(statusOf(page)).toHaveText('Not syncing');
  await expect(page.locator('#resume-sync')).toBeVisible();
  // A change here stays here
  await addTask(page, 'Only on the laptop');
  await page.waitForTimeout(2000);
  expect(server.saves.has(userId(1))).toBe(false);

  // The phone changes something: it learns the copy is gone and stops, instead of re-creating it
  await addTask(second.page, 'Phone change');
  await expect(toastWith(second.page, 'Your saved copy was removed from your account, so this device stopped syncing.')).toBeVisible();
  await expect(statusOf(second.page)).toHaveText('Not syncing');
  expect(server.saves.has(userId(1))).toBe(false);

  // Turning it back on from the laptop saves the laptop's copy
  await page.goto('/#settings');
  await page.locator('#resume-sync').click();
  await expect(statusOf(page)).toHaveText('Synced');
  expect(server.saves.get(userId(1)).data.tasks.map(task => task.title)).toContain('Only on the laptop');
  expect(second.problems).toEqual([]);
  await second.context.close();
});

test('forgot password: an email link signs in and asks for a new password', async ({ page }) => {
  const server = fakeSupabase();
  server.addUser(EMAIL, PASSWORD);
  await server.attach(page);
  await page.goto('/#home');
  await page.locator('#sign-in').click();
  await page.locator('#account-email').fill(EMAIL);
  await page.locator('#forgot-password').click();
  await expect(page.locator('#forgot-email')).toHaveValue(EMAIL);
  await dialogButton(page, 'Email me a link').click();
  await expect(page.getByTestId('check-reset-email')).toContainText(EMAIL);
  expect(server.users.get(EMAIL).resetAsked).toBe(true);
  await dialogButton(page, 'Got it').click();

  await page.goto(server.recoveryLink(EMAIL));
  await expect(page.locator('dialog[open] h2')).toHaveText('Choose a new password');
  await page.locator('#new-password').fill('a-brand-new-one');
  await page.locator('#new-password-again').fill('a-brand-new-one');
  await dialogButton(page, 'Save new password').click();
  await expect(toastWith(page, 'Password changed')).toBeVisible();
  expect(server.users.get(EMAIL).password).toBe('a-brand-new-one');
  await expect(page).toHaveURL(/#home$/);
});

test('when the server is down, the device keeps everything and says so', async ({ page }) => {
  const server = fakeSupabase();
  server.addUser(EMAIL, PASSWORD);
  await server.attach(page);
  await seed(page, own());
  await page.goto('/#home');
  await signIn(page);
  await expect(statusOf(page)).toHaveText('Synced');
  server.setDown(true);
  await addTask(page, 'While the server is down');
  await expect(statusOf(page)).toHaveText('Not synced');
  await page.goto('/#settings');
  await expect(page.getByTestId('sync-status')).toHaveText('Padhai’s server isn’t answering right now. Try again in a minute. Everything is still saved on this device.');
  server.setDown(false);
  await page.locator('#sync-now').click();
  await expect(statusOf(page)).toHaveText('Synced');
  expect(server.saves.get(userId(1)).data.tasks.map(task => task.title)).toContain('While the server is down');
});

for (const theme of ['dusk', 'plum']) {
  for (const width of [360, 390, 1280]) {
    test(`the copy chooser and sync status fit at ${width} px in ${theme}`, async ({ page }) => {
      const server = fakeSupabase();
      server.addUser(EMAIL, PASSWORD);
      server.saves.set(userId(1), { data: { ...own('Phone me'), tasks: [] }, rev: 4, at: new Date().toISOString() });
      await server.attach(page);
      const state = own();
      state.prefs.theme = theme;
      await seed(page, state);
      await page.setViewportSize({ width, height: 860 });
      await page.goto('/#settings');
      await signIn(page);
      const chooser = page.locator('dialog[open]');
      await expect(chooser.locator('h2')).toHaveText('Which copy should we keep?');
      await page.locator('#keep-device').check();
      const box = await chooser.boundingBox();
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(await chooser.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0);
      if (width !== 360) await page.screenshot({ path: `tests/out/copy-chooser-${theme}-${width}.png` });
      await dialogButton(page, 'Cancel').click();
      await expect(page.locator('#choose-copy')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      if (width !== 360) await page.screenshot({ path: `tests/out/sync-settings-${theme}-${width}.png` });
    });
  }
}

/* ---------- something changes while a request is on its way ---------- */

/** Hold the next reply from one server function: the server has answered, but the page hasn't heard yet. */
const holdReply = async (page, name) => {
  await page.evaluate(wanted => {
    const realFetch = window.fetch;
    window.fetch = async (...args) => {
      const reply = await realFetch(...args);
      if (!String(args[0]?.url ?? args[0]).includes(wanted)) return reply;
      window.fetch = realFetch;
      await new Promise(resolve => {
        window.letReplyIn = resolve;
      });
      return reply;
    };
  }, name);
  return {
    held: () => page.waitForFunction(() => Boolean(window.letReplyIn)),
    release: () => page.evaluate(() => window.letReplyIn()),
  };
};
/** What the browser says when the student comes back to the tab: Padhai checks the account. */
const comeBack = page => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
const accountTitles = server => server.saves.get(userId(1)).data.tasks.map(task => task.title);

/** The laptop, signed in and synced. */
const syncedLaptop = async page => {
  const server = fakeSupabase();
  server.addUser(EMAIL, PASSWORD);
  await server.attach(page);
  await seed(page, own());
  await page.goto('/#home');
  await signIn(page);
  await expect(statusOf(page)).toHaveText('Synced');
  return server;
};

test('a task added while a check is on its way still reaches the account', async ({ page }) => {
  const server = await syncedLaptop(page);
  const reply = await holdReply(page, 'padhai_pull');
  await comeBack(page);
  await reply.held();
  await addTask(page, 'Added during the check');
  await reply.release();
  await expect.poll(() => accountTitles(server)).toContain('Added during the check');
  await expect(statusOf(page)).toHaveText('Synced');
  expect((await record(page)).dirty).toBe(false);
});

test('a task added while a newer copy is on its way is never replaced without asking', async ({ page }) => {
  const server = await syncedLaptop(page);
  // Another device saved something newer
  const row = server.saves.get(userId(1));
  const data = structuredClone(row.data);
  data.tasks.push({ ...data.tasks[0], id: 'from-the-phone', title: 'Phone task' });
  server.saves.set(userId(1), { ...row, data, rev: row.rev + 1 });

  const reply = await holdReply(page, 'padhai_pull');
  await comeBack(page);
  await reply.held();
  await addTask(page, 'Added during the check');
  await reply.release();
  await expect(page.locator('dialog[open] h2')).toHaveText('Which copy should we keep?');
  expect((await saved(page)).tasks.map(task => task.title)).toContain('Added during the check');
  expect(accountTitles(server)).toContain('Phone task');
});

test('removing the saved copy during a check keeps this device stopped', async ({ page }) => {
  const server = await syncedLaptop(page);
  await page.goto('/#settings');
  const reply = await holdReply(page, 'padhai_pull');
  await comeBack(page);
  await reply.held();
  await page.locator('#remove-copy').click();
  await dialogButton(page, 'Remove saved copy').click();
  await expect(toastWith(page, 'Removed your saved copy from your account')).toBeVisible();
  await reply.release();
  // Give the late reply time to do harm
  await page.waitForTimeout(500);
  await expect(statusOf(page)).toHaveText('Not syncing');
  await expect(page.locator('#resume-sync')).toBeVisible();
  expect((await record(page)).paused).toBe('removed');
  expect(server.saves.has(userId(1))).toBe(false);
});

test('removing the saved copy while a change is being sent keeps this device stopped', async ({ page }) => {
  const server = await syncedLaptop(page);
  const reply = await holdReply(page, 'padhai_push');
  await addTask(page, 'Being sent');
  await reply.held();
  await page.goto('/#settings');
  await page.locator('#remove-copy').click();
  await dialogButton(page, 'Remove saved copy').click();
  await expect(toastWith(page, 'Removed your saved copy from your account')).toBeVisible();
  await reply.release();
  await page.waitForTimeout(500);
  await expect(statusOf(page)).toHaveText('Not syncing');
  expect((await record(page)).paused).toBe('removed');
  expect(server.saves.has(userId(1))).toBe(false);
});
