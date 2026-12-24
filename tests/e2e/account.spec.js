import { test, expect, seed } from './fixtures.js';
import { exampleState } from '../engineering-state.js';
import { fakeSupabase, SUPABASE_KEY } from '../mocks/supabase.js';

// Supabase is never contacted: tests/mocks/supabase.js answers instead.
// Refused requests (wrong password, an expired token) make Chromium log "Failed to load resource".
test.use({ allowedConsoleErrors: [/^Failed to load resource/] });

const NOW = new Date('2026-12-16T10:00:00');
const own = () => {
  const state = { ...exampleState(NOW), example: false };
  state.prefs.name = 'Harshit';
  return state;
};
const toastWith = (page, text) => page.locator('.toast', { hasText: text });
const session = page => page.evaluate(() => JSON.parse(localStorage.getItem('padhai-v2-session')));
const dialogButton = (page, name) => page.locator('dialog[open]').getByRole('button', { name, exact: true });

const signInWith = async (page, email, password) => {
  await page.locator('#sign-in').click();
  await page.locator('#account-email').fill(email);
  await page.locator('#account-password').fill(password);
  await dialogButton(page, 'Sign in').click();
};

test('without Supabase details, Settings says accounts aren’t set up', async ({ page }) => {
  await page.goto('/#settings');
  await expect(page.getByTestId('account-not-set-up')).toHaveText('Accounts aren’t set up on this copy of Padhai yet. Everything is saved on this device.');
});

test('create an account, confirm it from the email, and stay signed in after a reload', async ({ page }) => {
  const server = fakeSupabase();
  await server.attach(page);
  await seed(page, own());
  await page.goto('/#settings');
  await page.locator('#account-sign-up').click();
  await expect(page.locator('dialog[open] h2')).toHaveText('Create your account');

  // Checked before anything is sent
  await page.locator('#account-email').fill('harshit@');
  await page.locator('#account-password').fill('short');
  await dialogButton(page, 'Create account').click();
  await expect(page.locator('#account-email-error')).toHaveText('Type your email address, like name@example.com.');
  await expect(page.locator('#account-password-error')).toHaveText('Choose a password of at least 8 characters.');
  expect(server.calls).toEqual([]);

  await page.locator('#account-email').fill('harshit@example.com');
  await page.locator('#account-password').fill('padhai-2026');
  await dialogButton(page, 'Create account').click();
  await expect(page.getByTestId('check-email')).toContainText('Check harshit@example.com for a link');
  expect(server.calls[0].path).toBe(`/auth/v1/signup?redirect_to=${encodeURIComponent('http://localhost:8300/')}`);
  await dialogButton(page, 'Got it').click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.locator('#sign-in')).toHaveText('Sign in');

  // Opening the link from the email signs in, and the tokens never stay in the address
  await page.goto(server.confirmLink('harshit@example.com'));
  await expect(toastWith(page, 'Your email is confirmed. You’re signed in as harshit@example.com.')).toBeVisible();
  await expect(page).toHaveURL(/#home$/);
  await expect(page.getByTestId('greeting')).toHaveText(/Good (morning|afternoon|evening)/);
  await expect(page.locator('#sign-in')).toHaveText('Harshit');
  expect((await session(page)).user.email).toBe('harshit@example.com');

  await page.reload();
  await expect(page.locator('#sign-in')).toHaveText('Harshit');
  // The button opens Settings at Your account
  await page.locator('#sign-in').click();
  await expect(page).toHaveURL(/#settings$/);
  await expect(page.getByTestId('account-who')).toHaveText('Signed in as harshit@example.com.');
});

test('signing in: wrong password, an unconfirmed email, then the right password', async ({ page }) => {
  const server = fakeSupabase();
  await server.attach(page);
  server.addUser('riya@example.com', 'correct-horse');
  await page.goto('/#home');

  await signInWith(page, 'riya@example.com', 'wrong-horse');
  await expect(page.locator('dialog[open] .dialog-error')).toHaveText('That email and password don’t match. Check them and try again, or create an account.');
  await expect(dialogButton(page, 'Sign in')).toBeEnabled();

  // Typing into the dialog again and switching to Create account keeps the email
  await page.locator('#account-switch').click();
  await expect(page.locator('#account-email')).toHaveValue('riya@example.com');
  await page.locator('#account-switch').click();

  await page.locator('#account-password').fill('correct-horse');
  await dialogButton(page, 'Sign in').click();
  await expect(toastWith(page, 'Signed in as riya@example.com')).toBeVisible();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.locator('#sign-in')).toHaveText('riya');
  await expect(page.locator('#sign-in')).toHaveAttribute('aria-label', 'Your account: riya@example.com');
  // Only the publishable key is ever sent, never anything secret
  expect(server.calls.every(call => !JSON.stringify(call).includes('sb_secret'))).toBe(true);
});

test('switching between Sign in and Create account never leaves two dialogs open, even for a moment', async ({ page }) => {
  const server = fakeSupabase();
  await server.attach(page);
  await page.goto('/#home');
  await page.locator('#sign-in').click();
  // Counted in the same instant as the click: a slow computer can type into the page right then
  const dialogsRightAfter = await page.evaluate(() => {
    document.getElementById('account-switch').click();
    return document.querySelectorAll('dialog').length;
  });
  expect(dialogsRightAfter).toBe(1);
  await expect(page.locator('dialog[open] h2')).toHaveText('Create your account');
});

test('an account that hasn’t been confirmed is told what to do', async ({ page }) => {
  const server = fakeSupabase();
  await server.attach(page);
  await page.goto('/#home');
  await page.locator('#sign-in').click();
  await page.locator('#account-switch').click();
  await page.locator('#account-email').fill('new@example.com');
  await page.locator('#account-password').fill('a-long-password');
  await dialogButton(page, 'Create account').click();
  await dialogButton(page, 'Got it').click();
  await signInWith(page, 'new@example.com', 'a-long-password');
  await expect(page.locator('dialog[open] .dialog-error')).toHaveText('Confirm your email first: open the link we sent you, then sign in.');
});

test('an expired email link says so, and leaves the app usable', async ({ page }) => {
  const server = fakeSupabase();
  await server.attach(page);
  await page.goto('/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
  await expect(toastWith(page, 'That email link has expired or was already used.')).toBeVisible();
  await expect(page).toHaveURL(/#home$/);
  await expect(page.locator('#sign-in')).toHaveText('Sign in');
});

test('offline, signing in explains instead of failing silently', async ({ page, context }) => {
  const server = fakeSupabase();
  await server.attach(page);
  server.addUser('riya@example.com', 'correct-horse');
  await page.goto('/#home');
  await context.setOffline(true);
  await signInWith(page, 'riya@example.com', 'correct-horse');
  await expect(page.locator('dialog[open] .dialog-error')).toContainText('You’re offline.');
  await context.setOffline(false);
  await dialogButton(page, 'Sign in').click();
  await expect(toastWith(page, 'Signed in as riya@example.com')).toBeVisible();
});

test('change password, then sign out: the data stays on this device', async ({ page }) => {
  const server = fakeSupabase();
  await server.attach(page);
  server.addUser('riya@example.com', 'correct-horse');
  await seed(page, own());
  await page.goto('/#home');
  await signInWith(page, 'riya@example.com', 'correct-horse');
  await expect(page.locator('#sign-in')).toHaveText('Harshit');

  await page.goto('/#settings');
  await page.locator('#change-password').click();
  await page.locator('#new-password').fill('battery-staple');
  await page.locator('#new-password-again').fill('battery-stapel');
  await dialogButton(page, 'Change password').click();
  await expect(page.locator('#new-password-again-error')).toHaveText('The two passwords are different. Type the same one twice.');
  await page.locator('#new-password-again').fill('battery-staple');
  await dialogButton(page, 'Change password').click();
  await expect(toastWith(page, 'Password changed')).toBeVisible();
  expect(server.users.get('riya@example.com').password).toBe('battery-staple');

  await page.locator('#sign-out').click();
  // Keeping the data is already chosen
  await expect(page.locator('#signout-keep')).toBeChecked();
  await dialogButton(page, 'Sign out').click();
  await expect(toastWith(page, 'Signed out. Everything stays on this device.')).toBeVisible();
  await expect(page.locator('#sign-in')).toHaveText('Sign in');
  await expect(page.locator('#account-sign-in')).toBeVisible();
  expect(await session(page)).toBeNull();
  expect(server.calls.some(call => call.path === '/auth/v1/logout')).toBe(true);
  await page.goto('/#subjects');
  await expect(page.getByTestId('subject-card')).toHaveCount(5);

  // The new password works
  await signInWith(page, 'riya@example.com', 'battery-staple');
  await expect(toastWith(page, 'Signed in as riya@example.com')).toBeVisible();
});

test('padhai_ calls carry the user’s token, and a token that ran out is refreshed once', async ({ page }) => {
  const server = fakeSupabase();
  await server.attach(page);
  server.addUser('riya@example.com', 'correct-horse');
  await page.goto('/#home');
  await signInWith(page, 'riya@example.com', 'correct-horse');
  await expect(page.locator('#sign-in')).toHaveText('riya');
  const call = (name, args) => page.evaluate(([fn, values]) => import('/js/features/cloud.js').then(cloud => cloud.rpc(fn, values)), [name, args]);

  // Signing in syncs straight away: this device's copy is the account's first
  await expect(page.locator('#save-status')).toHaveText('Synced');
  expect((await call('padhai_pull', { p_rev: 1 })).rev).toBe(1);
  const first = server.rpcCalls('padhai_pull')[0];
  expect(first.auth).toMatch(/^Bearer access-/);
  expect(first.auth).not.toContain(SUPABASE_KEY);

  const before = (await session(page)).access;
  server.expireAccessTokens();
  expect((await call('padhai_pull', { p_rev: 0 })).rev).toBe(1);
  expect((await session(page)).access).not.toBe(before);

  // If the account no longer accepts the refresh token, the device signs out and says why
  server.revokeEverything();
  const message = await page.evaluate(() => import('/js/features/cloud.js').then(cloud => cloud.rpc('padhai_pull', { p_rev: 0 }).then(() => 'worked', error => error.message)));
  expect(message).toBe('You’ve been signed out. Sign in again to keep syncing.');
  await expect(page.locator('#sign-in')).toHaveText('Sign in');
});

for (const theme of ['dusk', 'plum']) {
  for (const width of [390, 1280]) {
    test(`account screens fit at ${width} px in ${theme}`, async ({ page }) => {
      const server = fakeSupabase();
      await server.attach(page);
      server.addUser('a-rather-long-email-address@college-mail.example', 'correct-horse');
      const state = own();
      state.prefs.theme = theme;
      await seed(page, state);
      await page.setViewportSize({ width, height: 860 });
      await page.goto('/#settings');
      await page.locator('#account-sign-in').click();
      await page.locator('#account-email').fill('a-rather-long-email-address@college-mail.example');
      await page.locator('#account-password').fill('nope');
      await dialogButton(page, 'Sign in').click();
      await expect(page.locator('dialog[open] .dialog-error')).toBeVisible();
      await page.screenshot({ path: `tests/out/sign-in-${theme}-${width}.png` });
      const box = await page.locator('dialog[open]').boundingBox();
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      await page.locator('#account-password').fill('correct-horse');
      await dialogButton(page, 'Sign in').click();
      await expect(page.getByTestId('account-who')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `tests/out/account-${theme}-${width}.png` });
    });
  }
}
