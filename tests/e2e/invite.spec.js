import { test, expect, seed, secondDevice } from './fixtures.js';
import { exampleState } from '../../js/features/example.js';
import { fakeSupabase } from '../mocks/supabase.js';

// Invite links between Riya (`page`) and Aman (a second browser) on one fake Supabase.
// The clipboard and the phone share sheet are stand-ins that record what they were given.
test.use({ allowedConsoleErrors: [/^Failed to load resource/] });

const PASSWORD = 'correct-horse';
const SERVER_WAIT = { timeout: 15000 };
const own = name => {
  const state = { ...exampleState(new Date('2026-12-16T10:00:00')), example: false };
  state.prefs.name = name;
  return state;
};
const toastWith = (page, text) => page.locator('.toast', { hasText: text });
const dialogButton = (page, name) => page.locator('dialog[open]').getByRole('button', { name, exact: true });

/** Record copies instead of using the real clipboard; `phone` also gives a share sheet and a finger. */
const fakeSharing = (page, { phone = false } = {}) =>
  page.addInitScript(isPhone => {
    window.copied = [];
    window.shared = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => window.copied.push(text) } });
    if (isPhone) {
      navigator.share = async data => window.shared.push(data);
      const real = window.matchMedia.bind(window);
      window.matchMedia = query => (query === '(pointer: coarse)' ? { matches: true, media: query, addEventListener() {}, removeEventListener() {} } : real(query));
    }
  }, phone);

const signIn = async (page, email) => {
  await page.locator('#sign-in').click();
  await page.locator('#account-email').fill(email);
  await page.locator('#account-password').fill(PASSWORD);
  await dialogButton(page, 'Sign in').click();
  await expect(page.locator('#save-status')).toHaveText('Synced', SERVER_WAIT);
};

const createProfile = async (page, handle) => {
  await page.locator('#set-up-profile').click();
  await page.locator('#profile-handle').fill(handle);
  await dialogButton(page, 'Create profile').click();
};

const join = async (page, server, { email, name, handle, at = '/#friends' }) => {
  server.addUser(email, PASSWORD);
  await seed(page, own(name));
  await page.goto(at);
  await signIn(page, email);
  await createProfile(page, handle);
};

test('Invite a friend copies a link; opening it signed out explains, then Add a friend opens filled in', async ({ page, browser }) => {
  test.slow();
  const server = fakeSupabase();
  await server.attach(page);
  await fakeSharing(page);
  await join(page, server, { email: 'riya@example.com', name: 'Riya', handle: 'riya_k' });
  await expect(page.getByTestId('my-handle')).toContainText('@riya_k', SERVER_WAIT);

  await page.locator('#invite-friend').click();
  await expect(toastWith(page, 'Copied your invite link')).toBeVisible();
  const [copied] = await page.evaluate(() => window.copied);
  expect(copied).toMatch(/^Riya wants to study together on Padhai\. .+ http:\/\/localhost:8300\/#friends\?add=riya_k$/);
  const link = copied.split(' ').at(-1);

  // Aman opens it on a new device, not signed in
  server.addUser('aman@example.com', PASSWORD);
  const aman = await secondDevice(browser, server, own('Aman'));
  await aman.page.goto(link);
  await expect(aman.page.locator('h1')).toHaveText('Friends');
  await expect(aman.page).toHaveURL(/#friends$/);
  await expect(aman.page.getByTestId('invite-note')).toContainText('@riya_k invited you to be friends. Sign in or create an account');
  // The invite waits through a reload, and nothing has been sent
  await aman.page.reload();
  await expect(aman.page.getByTestId('invite-note')).toBeVisible();
  await signIn(aman.page, 'aman@example.com');
  await expect(aman.page.getByTestId('invite-note')).toContainText('Choose a handle and Padhai opens the invite for you.');
  await createProfile(aman.page, 'aman');

  const box = aman.page.locator('dialog[open]');
  await expect(box.locator('h2')).toHaveText('Add a friend', SERVER_WAIT);
  await expect(aman.page.locator('#friend-handle')).toHaveValue('riya_k');
  expect(server.rpcCalls('padhai_ask')?.length ?? 0).toBe(0);
  await dialogButton(aman.page, 'Send request').click();
  await expect(toastWith(aman.page, 'Sent a friend request to Riya')).toBeVisible(SERVER_WAIT);
  // Handed over once: a redraw or reload doesn't open it again
  await aman.page.reload();
  await expect(aman.page.getByTestId('sent-request')).toBeVisible(SERVER_WAIT);
  await expect(aman.page.locator('dialog[open]')).toHaveCount(0);
  expect(await aman.page.evaluate(() => localStorage.getItem('padhai-v2-invite'))).toBeNull();

  await page.reload();
  await expect(page.getByTestId('request')).toContainText('Aman', SERVER_WAIT);
  expect(aman.problems).toEqual([]);
  await aman.context.close();
});

test('a group’s invite link opens Join a group with the group found; a phone uses the share sheet', async ({ page, browser }) => {
  test.slow();
  const server = fakeSupabase();
  await server.attach(page);
  await fakeSharing(page, { phone: true });
  await join(page, server, { email: 'riya@example.com', name: 'Riya', handle: 'riya_k', at: '/#groups' });
  await page.locator('#start-group').click({ timeout: SERVER_WAIT.timeout });
  await page.locator('#group-name').fill('Exam prep');
  await dialogButton(page, 'Start group').click();
  await expect(page.locator('h1')).toHaveText('Exam prep');
  const code = (await page.getByTestId('invite-code').textContent()).trim();

  await page.locator('#share-group-link').click();
  await expect.poll(() => page.evaluate(() => window.shared)).toEqual([
    { title: 'Padhai', text: 'Join “Exam prep” on Padhai. Open this link to see the group and join:', url: `http://localhost:8300/#groups?join=${code}` },
  ]);
  expect(await page.evaluate(() => window.copied)).toEqual([]);

  const aman = await secondDevice(browser, server);
  await join(aman.page, server, { email: 'aman@example.com', name: 'Aman', handle: 'aman', at: '/#groups' });
  await expect(aman.page.locator('#start-group')).toBeVisible(SERVER_WAIT);
  await aman.page.goto(`/#groups?join=${code.toLowerCase()}`);
  await expect(aman.page).toHaveURL(/#groups$/);
  const found = aman.page.getByTestId('join-found');
  await expect(found).toContainText('Exam prep', SERVER_WAIT);
  await dialogButton(aman.page, 'Join group').click();
  // The toast comes first and fades after a few seconds; the group page may take longer to load
  await expect(toastWith(aman.page, 'Joined Exam prep')).toBeVisible(SERVER_WAIT);
  await expect(aman.page.locator('h1')).toHaveText('Exam prep', SERVER_WAIT);
  expect(aman.problems).toEqual([]);
  await aman.context.close();
});

test('an invite link with a broken handle is ignored, and a first visit with an invite skips Guided setup', async ({ browser }) => {
  const server = fakeSupabase();
  const visitor = await secondDevice(browser, server);
  // A brand-new visitor: no save and not onboarded
  await visitor.page.addInitScript(() => localStorage.removeItem('padhai-v2-onboarded'));
  await visitor.page.goto('/#friends?add=riya_k');
  await expect(visitor.page.getByTestId('invite-note')).toBeVisible();
  await visitor.page.waitForTimeout(800);
  await expect(visitor.page.locator('dialog[open]')).toHaveCount(0);

  await visitor.page.goto('/#friends?add=<b>no</b>');
  await expect(visitor.page).toHaveURL(/#friends$/);
  // The earlier, good invite is still the one waiting
  await expect(visitor.page.getByTestId('invite-note')).toContainText('@riya_k');
  expect(visitor.problems).toEqual([]);
  await visitor.context.close();

  // The same first visit without an invite does open Guided setup
  const plain = await secondDevice(browser, server);
  await plain.page.addInitScript(() => localStorage.removeItem('padhai-v2-onboarded'));
  await plain.page.goto('/#friends');
  await expect(plain.page.locator('dialog[open]')).toHaveCount(1);
  await plain.context.close();
});
