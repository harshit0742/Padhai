import { test, expect, seed } from './fixtures.js';
import { fakeSupabase } from '../mocks/supabase.js';
import { exampleState } from '../engineering-state.js';

test.use({ allowedConsoleErrors: [/^Failed to load resource/] });

const PASSWORD = 'correct-horse';
const SERVER_WAIT = { timeout: 15000 };
const dialog = page => page.locator('dialog[open]');
const press = (page, name) => dialog(page).getByRole('button', { name, exact: true }).click();
const toastWith = (page, text) => page.locator('.toast', { hasText: text });

const signedIn = async (page, { theme = 'dusk', route = 'home' } = {}) => {
  const server = fakeSupabase();
  await server.attach(page);
  server.addUser('riya@example.com', PASSWORD);
  const state = { ...exampleState(new Date('2026-12-16T10:00:00')), example: false };
  state.prefs.theme = theme;
  await seed(page, state);
  await page.goto(`/#${route}`);
  await page.locator('#sign-in').click();
  await page.locator('#account-email').fill('riya@example.com');
  await page.locator('#account-password').fill(PASSWORD);
  await press(page, 'Sign in');
  await expect(page.locator('#save-status')).toHaveText('Synced', SERVER_WAIT);
  return server;
};

test('signed out, Send feedback explains why and opens Sign in', async ({ page }) => {
  const server = fakeSupabase();
  await server.attach(page);
  await page.goto('/');
  await page.locator('#send-feedback').click();
  await expect(dialog(page)).toContainText('Sign in or create an account first');
  await press(page, 'Sign in');
  await expect(page.locator('#account-email')).toBeVisible();
  await expect(dialog(page)).toHaveCount(1);
});

test('feedback sends the message and only the page’s name', async ({ page }) => {
  const server = await signedIn(page, { route: 'subject/ex-maths' });
  await page.locator('#send-feedback').click();
  await press(page, 'Send');
  await expect(page.locator('#feedback-body-error')).toHaveText('Write your feedback first.');
  await page.locator('#feedback-kind').selectOption('idea');
  await page.locator('#feedback-body').fill('Add <b>GATE</b> please');
  await press(page, 'Send');
  await expect(toastWith(page, 'Feedback sent. Thank you!')).toBeVisible(SERVER_WAIT);
  await expect(dialog(page)).toHaveCount(0);
  expect(server.rpcCalls('padhai_feedback').map(call => call.body)).toEqual([{ p_kind: 'idea', p_body: 'Add <b>GATE</b> please', p_about: '', p_page: 'subject' }]);
});

test('a mistake is reported from the template itself, and a failed send keeps what you wrote', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const server = await signedIn(page, { route: 'templates', theme: 'plum' });
  await page.locator('#tpl-open-neet-ug').click();
  await page.locator('#tpl-report').click();
  await expect(page.locator('#feedback-about')).toHaveText('About the template NEET UG 2027');
  await expect(page.locator('#feedback-kind')).toHaveValue('template');
  await page.locator('#feedback-body').fill('Ecology is missing a topic');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'tests/out/feedback-plum-360.png' });
  server.setDown(true);
  await press(page, 'Send');
  await expect(dialog(page).getByRole('alert')).toContainText('server isn’t answering', SERVER_WAIT);
  await expect(page.locator('#feedback-body')).toHaveValue('Ecology is missing a topic');
  server.setDown(false);
  await press(page, 'Send');
  await expect(toastWith(page, 'Feedback sent')).toBeVisible(SERVER_WAIT);
  expect(server.rpcCalls('padhai_feedback').at(-1).body).toMatchObject({ p_kind: 'template', p_about: 'NEET UG 2027', p_page: 'templates' });
});

test('on a phone, Send feedback is in the menu', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await page.locator('#menu-btn').click();
  await page.locator('#send-feedback').click();
  await expect(dialog(page).getByRole('heading')).toHaveText('Send feedback');
});
