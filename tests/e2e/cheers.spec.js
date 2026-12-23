import { test, expect, seed, secondDevice } from './fixtures.js';
import { exampleState } from '../../js/features/example.js';
import { fakeSupabase } from '../mocks/supabase.js';

// Cheers between two students, Riya (`page`) and Aman (a second browser), on one fake Supabase
// whose padhai_ functions run the real schema.sql in a local Postgres. Nothing here depends on
// today's date: a cheer is "today" for the server whatever day the tests run.
test.use({ allowedConsoleErrors: [/^Failed to load resource/] });

const PASSWORD = 'correct-horse';
const SERVER_WAIT = { timeout: 15000 };
const SHOTS = 'tests/out';
const own = (name, theme) => {
  const state = { ...exampleState(new Date('2026-12-16T10:00:00')), example: false };
  state.prefs.name = name;
  if (theme) state.prefs.theme = theme;
  return state;
};
const toastWith = (page, text) => page.locator('.toast', { hasText: text });
const dialogButton = (page, name) => page.locator('dialog[open]').getByRole('button', { name, exact: true });
const noSidewaysScroll = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

/** Sign in on the Friends page and set up a profile. */
const join = async (page, server, { email, name, handle, theme }) => {
  server.addUser(email, PASSWORD);
  await seed(page, own(name, theme));
  await page.goto('/#friends');
  await page.locator('#sign-in').click();
  await page.locator('#account-email').fill(email);
  await page.locator('#account-password').fill(PASSWORD);
  await dialogButton(page, 'Sign in').click();
  await expect(page.locator('#save-status')).toHaveText('Synced', SERVER_WAIT);
  await page.locator('#set-up-profile').click();
  await page.locator('#profile-handle').fill(handle);
  await dialogButton(page, 'Create profile').click();
  await expect(page.getByTestId('my-handle')).toContainText(`@${handle}`, SERVER_WAIT);
};

const befriend = async (asker, answerer, handle) => {
  await asker.locator('#add-friend').click();
  await asker.locator('#friend-handle').fill(handle);
  await dialogButton(asker, 'Send request').click();
  await expect(toastWith(asker, 'Sent a friend request')).toBeVisible(SERVER_WAIT);
  await answerer.reload();
  await answerer.getByTestId('request').getByRole('button', { name: 'Accept' }).click();
  await expect(toastWith(answerer, 'friends now')).toBeVisible(SERVER_WAIT);
};

test('a friend sends a cheer once a day, and it shows on the other’s Friends page, on a phone in both themes', async ({ page, browser }) => {
  test.slow();
  await page.setViewportSize({ width: 360, height: 740 });
  const server = fakeSupabase();
  await server.attach(page);
  await join(page, server, { email: 'riya@example.com', name: 'Riya', handle: 'riya_k', theme: 'plum' });
  const aman = await secondDevice(browser, server);
  await aman.page.setViewportSize({ width: 360, height: 740 });
  await join(aman.page, server, { email: 'aman@example.com', name: 'Aman', handle: 'aman', theme: 'dusk' });
  await befriend(aman.page, page, 'riya_k');

  // Before any cheer, Friends says where cheers will show
  await expect(page.getByTestId('no-cheers')).toBeVisible();

  await aman.page.reload();
  await aman.page.getByTestId('friend').getByRole('link').click();
  await expect(aman.page.locator('h1')).toHaveText('Riya');
  await aman.page.locator('#cheer-person').click();
  const box = aman.page.locator('dialog[open]');
  await expect(box.locator('h2')).toHaveText('Cheer for Riya');
  await expect(box.getByRole('radio')).toHaveCount(5);
  await expect(box.getByRole('radio', { name: '👏 Nice work' })).toBeChecked();
  await expect(box).toContainText('One each day, so it always feels kind.');
  await box.getByText('💛 Rooting for you').click();
  expect(await noSidewaysScroll(aman.page)).toBe(true);
  await aman.page.screenshot({ path: `${SHOTS}/cheer-dialog-360-dusk.png` });
  await dialogButton(aman.page, 'Send cheer').click();
  await expect(toastWith(aman.page, 'Cheer sent')).toBeVisible(SERVER_WAIT);
  await expect(aman.page.locator('#cheer-person')).toHaveText('Cheered today');
  await expect(aman.page.locator('#cheer-person')).toBeDisabled();
  expect(server.rpcCalls('padhai_cheer').at(-1).body).toEqual({ p_uid: expect.any(String), p_msg: 3 });
  // Still cheered after the page fetches Riya again
  await aman.page.reload();
  await expect(aman.page.locator('#cheer-person')).toHaveText('Cheered today', SERVER_WAIT);

  await page.reload();
  const feed = page.getByTestId('cheers');
  await expect(feed).toContainText('Aman', SERVER_WAIT);
  await expect(feed).toContainText('💛 Rooting for you');
  await expect(feed).toContainText('just now');
  expect(await noSidewaysScroll(page)).toBe(true);
  // A background refresh may redraw Friends mid-shot; take it again if the section was replaced
  await expect(() => page.getByTestId('cheers-section').screenshot({ path: `${SHOTS}/cheers-feed-360-plum.png`, timeout: 2000 })).toPass();

  expect(aman.problems).toEqual([]);
  await aman.context.close();
});

test('groupmates cheer from the Members tab, and a refusal is explained in the window', async ({ page, browser }) => {
  test.slow();
  const server = fakeSupabase();
  await server.attach(page);
  await join(page, server, { email: 'riya@example.com', name: 'Riya', handle: 'riya_k' });
  await page.goto('/#groups');
  await page.locator('#start-group').click();
  await page.locator('#group-name').fill('Exam prep');
  await page.locator('label[for=kind-exam]').click();
  await dialogButton(page, 'Start group').click();
  await expect(page.locator('h1')).toHaveText('Exam prep');
  const code = (await page.getByTestId('invite-code').textContent()).trim();

  const aman = await secondDevice(browser, server);
  await join(aman.page, server, { email: 'aman@example.com', name: 'Aman', handle: 'aman' });
  await aman.page.goto('/#groups');
  await aman.page.locator('#join-group').click();
  await aman.page.locator('#join-code').fill(code);
  await dialogButton(aman.page, 'Find group').click();
  await dialogButton(aman.page, 'Join group').click();
  await expect(toastWith(aman.page, 'Joined Exam prep')).toBeVisible(SERVER_WAIT);

  // Riya cheers Aman from the Members tab: they aren't friends, but share a group
  await page.reload();
  await page.locator('#group-tab-members').click();
  const amanRow = page.getByTestId('member').filter({ hasText: 'Aman' });
  await expect(page.getByTestId('member').filter({ hasText: '(you)' }).getByRole('button', { name: 'Cheer' })).toHaveCount(0);
  await amanRow.getByRole('button', { name: 'Cheer' }).click();
  await page.locator('dialog[open]').getByText('✨ You’ve got this').click();
  await dialogButton(page, 'Send cheer').click();
  await expect(toastWith(page, 'Cheer sent')).toBeVisible(SERVER_WAIT);
  await expect(amanRow.getByRole('button', { name: 'Cheered today' })).toBeDisabled();
  await page.reload();
  await page.locator('#group-tab-members').click();
  await expect(amanRow.getByRole('button', { name: 'Cheered today' })).toBeDisabled(SERVER_WAIT);

  await aman.page.goto('/#friends');
  await expect(aman.page.getByTestId('cheers')).toContainText('Riya', SERVER_WAIT);
  await expect(aman.page.getByTestId('cheers')).toContainText('✨ You’ve got this');

  // Aman opens the Cheer window, but Riya blocks him before he sends it
  await aman.page.goto(`/#group/${page.url().split('#group/')[1]}`);
  await aman.page.locator('#group-tab-members').click();
  await aman.page.getByTestId('member').filter({ hasText: 'Riya' }).getByRole('button', { name: 'Cheer' }).click();
  await expect(aman.page.locator('dialog[open] h2')).toHaveText('Cheer for Riya');
  await page.goto('/#friends');
  const amanId = server.rpcCalls('padhai_cheer').at(-1).body.p_uid;
  await page.goto(`/#friend/${amanId}`);
  await page.locator('#block-person').click();
  await dialogButton(page, 'Block').click();
  await expect(toastWith(page, 'Blocked Aman')).toBeVisible(SERVER_WAIT);
  await dialogButton(aman.page, 'Send cheer').click();
  await expect(aman.page.locator('dialog[open]')).toContainText('You can cheer for your friends and people in your groups.', SERVER_WAIT);

  expect(aman.problems).toEqual([]);
  await aman.context.close();
});

test('opening Friends again shows a cheer that arrived moments ago', async ({ page, browser }) => {
  // The bug this guards: data fetched a moment before was reused when Friends opened again
  test.slow();
  const server = fakeSupabase();
  await server.attach(page);
  await join(page, server, { email: 'riya@example.com', name: 'Riya', handle: 'riya_k' });
  const aman = await secondDevice(browser, server);
  await join(aman.page, server, { email: 'aman@example.com', name: 'Aman', handle: 'aman' });
  await befriend(aman.page, page, 'riya_k');
  await aman.page.reload();
  await expect(aman.page.getByTestId('no-cheers')).toBeVisible(SERVER_WAIT);

  // Riya cheers from her phone, and Aman opens Friends again straight away
  const amanId = server.users.get('aman@example.com').id;
  await server.callAs('riya@example.com', 'padhai_cheer', { p_uid: amanId, p_msg: 1 });
  await aman.page.goto('/#home');
  await aman.page.goto('/#friends');
  await expect(aman.page.getByTestId('cheers')).toContainText('🌱 Steady progress', SERVER_WAIT);

  expect(aman.problems).toEqual([]);
  await aman.context.close();
});
