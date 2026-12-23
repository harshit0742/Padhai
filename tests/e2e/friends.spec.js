import { test, expect, seed, saved, secondDevice } from './fixtures.js';
import { exampleState } from '../../js/features/example.js';
import { fakeSupabase } from '../mocks/supabase.js';

// Two friends, Riya (`page`) and Aman (a second browser), on one fake Supabase whose friends
// functions run the real schema.sql in a local Postgres. The tests never depend on today's date:
// they check which parts of a card show, not the numbers in them.
test.use({ allowedConsoleErrors: [/^Failed to load resource/] });

const PASSWORD = 'correct-horse';
const own = name => {
  const state = { ...exampleState(new Date('2026-12-16T10:00:00')), example: false };
  state.prefs.name = name;
  return state;
};
const toastWith = (page, text) => page.locator('.toast', { hasText: text });
// The fake server runs real SQL in PGlite, which is slow when many specs run at once.
const SERVER_WAIT = { timeout: 15000 };
const dialogButton = (page, name) => page.locator('dialog[open]').getByRole('button', { name, exact: true });

const signIn = async (page, email) => {
  await page.locator('#sign-in').click();
  await page.locator('#account-email').fill(email);
  await page.locator('#account-password').fill(PASSWORD);
  await dialogButton(page, 'Sign in').click();
  await expect(page.locator('#save-status')).toHaveText('Synced', SERVER_WAIT);
};

/** Sign in on the Friends page and set up a profile with the suggested sharing choices. */
const join = async (page, server, { email, name, handle, state }) => {
  server.addUser(email, PASSWORD);
  await seed(page, state ?? own(name));
  await page.goto('/#friends');
  await signIn(page, email);
  await page.locator('#set-up-profile').click();
  await expect(page.locator('#profile-name')).toHaveValue(name);
  await page.locator('#profile-handle').fill(handle);
  await dialogButton(page, 'Create profile').click();
  await expect(page.getByTestId('my-handle')).toContainText(`@${handle.toLowerCase()}`);
};

const addFriend = async (page, handle) => {
  await page.locator('#add-friend').click();
  await page.locator('#friend-handle').fill(handle);
  await dialogButton(page, 'Send request').click();
};

const lastShare = server => server.rpcCalls('padhai_share').at(-1)?.body;

test('without accounts set up, or signed out, Friends explains what to do', async ({ page }) => {
  await page.goto('/#friends');
  await expect(page.getByTestId('friends-not-set-up')).toBeVisible();
  await expect(page.locator('.page-action')).toHaveCount(0);

  const server = fakeSupabase();
  await server.attach(page);
  await page.reload();
  await expect(page.getByTestId('friends-signed-out')).toContainText('Sign in to add friends');
  await page.locator('#friends-sign-in').click();
  await expect(page.locator('dialog[open] h2')).toHaveText('Sign in');
});

test('two friends: set up, ask, accept, see only what is shared, change it, unfriend', async ({ page, browser }) => {
  // Starts a local Postgres and two or three browsers
  test.slow();
  const server = fakeSupabase();
  await server.attach(page);
  await join(page, server, { email: 'riya@example.com', name: 'Riya', handle: 'Riya_K' });
  // The suggested choices: progress, streak and exams with friends; tasks and marks private
  await expect.poll(() => lastShare(server)?.p_aud).toEqual({ progress: 'friends', streak: 'friends', tasks: 'me', exams: 'friends', marks: 'me' });
  expect(Object.keys(lastShare(server).p_card).sort()).toEqual(['exams', 'progress', 'streak']);
  expect((await saved(page)).prefs.share.progress).toBe('friends');

  const aman = await secondDevice(browser, server);
  await join(aman.page, server, { email: 'aman@example.com', name: 'Aman', handle: 'aman' });
  await addFriend(aman.page, '@Riya_K');
  await expect(toastWith(aman.page, 'Sent a friend request to Riya')).toBeVisible(SERVER_WAIT);
  await expect(aman.page.getByTestId('sent-request')).toContainText('@riya_k');

  await page.reload();
  await expect(page.getByTestId('request')).toContainText('Aman');
  await page.getByTestId('request').getByRole('button', { name: 'Accept' }).click();
  await expect(toastWith(page, 'You and Aman are friends now')).toBeVisible(SERVER_WAIT);
  await expect(page.getByTestId('friend')).toContainText('Aman');

  await aman.page.reload();
  await expect(aman.page.getByTestId('friend')).toContainText('Riya');
  await expect(aman.page.getByTestId('friend')).toContainText(/streak/i);
  await aman.page.getByTestId('friend').getByRole('link').click();
  await expect(aman.page.locator('h1')).toHaveText('Riya');
  await expect(aman.page.getByTestId('friend-status')).toContainText('@riya_k · Friends');
  await expect(aman.page.getByTestId('card-progress')).toBeVisible();
  await expect(aman.page.getByTestId('card-streak')).toBeVisible();
  await expect(aman.page.getByTestId('card-exams')).toBeVisible();
  await expect(aman.page.getByTestId('card-marks')).toHaveCount(0);
  await expect(aman.page.getByTestId('card-tasks')).toHaveCount(0);

  // Riya shares her marks with friends; Aman sees them after the card is sent
  await page.goto('/#sharing');
  await page.locator('label[for=share-marks-friends]').click();
  await expect(toastWith(page, 'Changed who sees this')).toBeVisible(SERVER_WAIT);
  await expect.poll(() => lastShare(server)?.p_aud.marks, { timeout: 10_000 }).toBe('friends');
  await aman.page.reload();
  await expect(aman.page.getByTestId('card-marks')).toBeVisible();

  // Aman unfriends: Riya's friends-only card disappears for him
  await aman.page.locator('#unfriend').click();
  await dialogButton(aman.page, 'Unfriend').click();
  await expect(toastWith(aman.page, 'Unfriended Riya')).toBeVisible(SERVER_WAIT);
  await expect(aman.page.getByTestId('friend-status')).toContainText('Not friends yet');
  await expect(aman.page.getByTestId('friend-shares-nothing')).toBeVisible();
  await page.goto('/#friends');
  await expect(page.getByTestId('friends-empty')).toBeVisible();

  expect(aman.problems).toEqual([]);
  await aman.context.close();
});

test('Add a friend explains a wrong handle, your own handle, and a request already sent', async ({ page, browser }) => {
  // Starts a local Postgres and two or three browsers
  test.slow();
  const server = fakeSupabase();
  await server.attach(page);
  await join(page, server, { email: 'riya@example.com', name: 'Riya', handle: 'riya_k' });
  const aman = await secondDevice(browser, server);
  await join(aman.page, server, { email: 'aman@example.com', name: 'Aman', handle: 'aman' });

  await addFriend(page, 'nobody_here');
  await expect(page.locator('#friend-handle-error')).toHaveText('Nobody has that handle. Check the spelling with your friend.');
  await page.locator('#friend-handle').fill('riya_k');
  await dialogButton(page, 'Send request').click();
  await expect(page.locator('#friend-handle-error')).toHaveText('That’s you. Ask a friend for their handle.');
  await page.locator('#friend-handle').fill('a b');
  await dialogButton(page, 'Send request').click();
  await expect(page.locator('#friend-handle-error')).toContainText('3 to 20 letters');
  await page.locator('#friend-handle').fill('aman');
  await dialogButton(page, 'Send request').click();
  await expect(toastWith(page, 'Sent a friend request to Aman')).toBeVisible(SERVER_WAIT);
  await addFriend(page, 'aman');
  await expect(page.locator('#friend-handle-error')).toHaveText('You’ve already asked Aman. It’s up to them now.');
  await dialogButton(page, 'Cancel').click();
  // Cancelling the request
  await page.getByTestId('sent-request').getByRole('button', { name: 'Cancel request' }).click();
  await expect(toastWith(page, 'Cancelled your request to Aman')).toBeVisible(SERVER_WAIT);
  await expect(page.getByTestId('sent-request')).toHaveCount(0);

  // A handle someone else has is refused when setting up
  const third = await secondDevice(browser, server);
  server.addUser('neha@example.com', PASSWORD);
  await seed(third.page, own('Neha'));
  await third.page.goto('/#friends');
  await signIn(third.page, 'neha@example.com');
  await third.page.locator('#set-up-profile').click();
  await third.page.locator('#profile-handle').fill('AMAN');
  await dialogButton(third.page, 'Create profile').click();
  await expect(third.page.locator('#profile-handle-error')).toHaveText('That handle is taken. Try another one.');

  for (const device of [aman, third]) {
    expect(device.problems).toEqual([]);
    await device.context.close();
  }
});

test('blocking and reporting: the blocked person can’t find you any more', async ({ page, browser }) => {
  // Starts a local Postgres and two or three browsers
  test.slow();
  const server = fakeSupabase();
  await server.attach(page);
  await join(page, server, { email: 'riya@example.com', name: 'Riya', handle: 'riya_k' });
  const aman = await secondDevice(browser, server);
  await join(aman.page, server, { email: 'aman@example.com', name: 'Aman', handle: 'aman' });
  await addFriend(aman.page, 'riya_k');
  await page.reload();
  await page.getByTestId('request').getByRole('button', { name: 'Accept' }).click();
  await page.getByTestId('friend').getByRole('link').click();
  await expect(page.locator('h1')).toHaveText('Aman');

  await page.locator('#report-person').click();
  await page.locator('#report-why').fill('Sends <b>rude</b> nudges');
  await dialogButton(page, 'Send report').click();
  await expect(toastWith(page, 'Report sent, and blocked')).toBeVisible(SERVER_WAIT);
  await expect(page).toHaveURL(/#friends$/);
  await expect(page.getByTestId('friends-empty')).toBeVisible();
  await expect(page.getByTestId('blocked')).toContainText('People you blocked (1)');

  await aman.page.reload();
  await expect(aman.page.getByTestId('friends-empty')).toBeVisible();
  await addFriend(aman.page, 'riya_k');
  await expect(aman.page.locator('#friend-handle-error')).toHaveText('Nobody has that handle. Check the spelling with your friend.');
  await dialogButton(aman.page, 'Cancel').click();

  // Unblocking lets them find each other again
  await page.getByTestId('blocked').locator('summary').click();
  await page.getByTestId('blocked').getByRole('button', { name: 'Unblock' }).click();
  await expect(toastWith(page, 'Unblocked Aman')).toBeVisible(SERVER_WAIT);
  await addFriend(aman.page, 'riya_k');
  await expect(toastWith(aman.page, 'Sent a friend request to Riya')).toBeVisible(SERVER_WAIT);

  expect(aman.problems).toEqual([]);
  await aman.context.close();
});

test('Who sees what: choices are saved and the preview shows what a friend and anyone sees', async ({ page }) => {
  await seed(page, own('Riya'));
  await page.goto('/#sharing');
  await expect(page.getByTestId('preview-empty')).toHaveText('A friend sees your name and handle, and nothing else.');
  await page.locator('label[for=share-progress-friends]').click();
  await expect(page.getByTestId('share-preview').getByTestId('card-progress')).toBeVisible();
  await expect(page.getByTestId('share-preview').getByTestId('card-marks')).toHaveCount(0);
  await page.getByRole('button', { name: 'Anyone with your handle' }).click();
  await expect(page.getByTestId('preview-empty')).toHaveText('Someone with your handle sees your name and handle, and nothing else.');
  await page.locator('label[for=share-progress-everyone]').click();
  await expect(page.getByTestId('share-preview').getByTestId('card-progress')).toBeVisible();
  expect((await saved(page)).prefs.share).toEqual({ progress: 'everyone', streak: 'me', tasks: 'me', exams: 'me', marks: 'me' });
  // Undo puts the choice back
  await page.locator('.toast-undo').last().click();
  expect((await saved(page)).prefs.share.progress).toBe('friends');
});

test('example data is never shared, and the preview says why', async ({ page }) => {
  await page.goto('/#sharing');
  await page.locator('label[for=share-progress-friends]').click();
  await expect(page.getByTestId('preview-empty')).toContainText('example data');
});

test('Delete everything about me removes the profile and saved copy, and keeps this device’s data', async ({ page }) => {
  // Starts a local Postgres and two or three browsers
  test.slow();
  const server = fakeSupabase();
  await server.attach(page);
  await join(page, server, { email: 'riya@example.com', name: 'Riya', handle: 'riya_k' });
  expect(server.saves.size).toBe(1);
  await page.goto('/#sharing');
  await expect(page.getByTestId('sharing-profile')).toContainText('@riya_k');
  await page.locator('#forget-me').click();
  await dialogButton(page, 'Delete everything').click();
  await expect(page.locator('#forget-sure-error')).toHaveText('Tick the box to say you understand.');
  await page.locator('#forget-sure').check();
  await dialogButton(page, 'Delete everything').click();
  await expect(toastWith(page, 'Deleted your profile, friends and saved copy')).toBeVisible(SERVER_WAIT);
  expect(server.saves.size).toBe(0);
  expect((await saved(page)).prefs.name).toBe('Riya');
  await page.goto('/#friends');
  await expect(page.getByTestId('friends-no-profile')).toBeVisible();
  await expect(page.locator('#save-status')).toHaveText('Not syncing');
});

for (const theme of ['dusk', 'plum']) {
  for (const width of [360, 390, 1280]) {
    test(`friends screens fit at ${width} px in ${theme}`, async ({ page, browser }) => {
      test.slow();
      const server = fakeSupabase();
      await server.attach(page);
      await page.setViewportSize({ width, height: 860 });
      const aman = await secondDevice(browser, server);
      await seed(aman.page, own('Aman Deshmukh-Kulkarni'));
      server.addUser('aman@example.com', PASSWORD);
      await aman.page.goto('/#friends');
      await signIn(aman.page, 'aman@example.com');
      await aman.page.locator('#set-up-profile').click();
      await aman.page.locator('#profile-handle').fill('aman_deshmukh_kulkar');
      for (const box of await aman.page.locator('dialog[open] [name=share]').all()) await box.check();
      await dialogButton(aman.page, 'Create profile').click();
      // Ticked in the dialog: everything with friends, so the friend page shows every part
      await expect(aman.page.getByTestId('my-handle')).toBeVisible();

      const riya = own('Riya');
      riya.prefs.theme = theme;
      riya.prefs.share = { progress: 'friends', streak: 'everyone', tasks: 'me', exams: 'friends', marks: 'friends' };
      await join(page, server, { email: 'riya@example.com', name: 'Riya', handle: 'riya_k', state: riya });
      await addFriend(aman.page, 'riya_k');
      await expect(toastWith(aman.page, 'Sent')).toBeVisible(SERVER_WAIT);
      await page.reload();
      await expect(page.getByTestId('request')).toBeVisible();
      const fits = async name => {
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), name).toBeLessThanOrEqual(0);
        await page.screenshot({ path: `tests/out/${name}-${theme}-${width}.png`, fullPage: true });
      };
      await fits('friends-request');
      await page.getByTestId('request').getByRole('button', { name: 'Accept' }).click();
      await expect(page.getByTestId('friend')).toBeVisible();
      await fits('friends');
      await page.getByTestId('friend').getByRole('link').click();
      await expect(page.getByTestId('friend-card')).toBeVisible();
      await fits('friend');
      await page.goto('/#sharing');
      await fits('sharing');
      expect(aman.problems).toEqual([]);
      await aman.context.close();
    });
  }
}

test('when the server is down, Friends asks once and offers Try again, instead of asking over and over', async ({ page }) => {
  test.slow();
  const server = fakeSupabase();
  await server.attach(page);
  await join(page, server, { email: 'riya@example.com', name: 'Riya', handle: 'riya_k' });
  server.setDown(true);
  const before = server.rpcCalls('padhai_me').length;
  await page.reload();
  await expect(page.getByTestId('friends-error')).toBeVisible(SERVER_WAIT);
  await page.waitForTimeout(2000);
  expect(server.rpcCalls('padhai_me').length - before).toBeLessThanOrEqual(2);
  // Try again asks once more, and works once the server is back
  server.setDown(false);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByTestId('my-handle')).toContainText('@riya_k', SERVER_WAIT);
});
