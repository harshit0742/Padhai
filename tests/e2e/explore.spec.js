import AxeBuilder from '@axe-core/playwright';
import { test, expect, seed, saved, secondDevice } from './fixtures.js';
import { fakeSupabase } from '../mocks/supabase.js';
import { exampleState } from '../engineering-state.js';

// Publishing and exploring templates, against the real schema.sql. Each test starts a local Postgres.
test.use({ allowedConsoleErrors: [/^Failed to load resource/] });
test.beforeEach(() => test.slow());

const PASSWORD = 'correct-horse';
const SERVER_WAIT = { timeout: 15000 };
const dialog = page => page.locator('dialog[open]');
const press = (page, name) => dialog(page).getByRole('button', { name, exact: true }).click();
const toastWith = (page, text) => page.locator('.toast', { hasText: text });
const found = page => page.getByTestId('explore-card');
const DATA = { term: { name: 'Sem 1', kind: 'pct', target: 75 }, schemes: [], subjects: [{ name: 'Physics', chapters: 'Waves\n- Sound' }] };
const own = (name = 'Riya', theme = 'dusk') => {
  const state = { ...exampleState(new Date('2026-12-16T10:00:00')), example: false };
  Object.assign(state.prefs, { name, theme });
  return state;
};
const signIn = async (page, email) => {
  await dialog(page).locator('#account-email').fill(email);
  await page.locator('#account-password').fill(PASSWORD);
  await press(page, 'Sign in');
  await expect(page.locator('#save-status')).toHaveText('Synced', SERVER_WAIT);
};
/** Someone else on the same server, with a profile and no browser. */
const author = async (server, name, { templates = [] } = {}) => {
  const email = `${name}@example.com`;
  server.addUser(email, PASSWORD);
  await server.callAs(email, 'padhai_profile', { p_handle: name, p_name: name });
  const codes = [];
  for (const item of templates) codes.push(await server.callAs(email, 'padhai_template_publish', { p_about: '', p_kind: 'college', p_data: DATA, ...item }));
  return { email, codes };
};
const visitor = async (page, { server = fakeSupabase(), state = own(), email = 'riya@example.com' } = {}) => {
  await server.attach(page);
  if (!server.users.has(email)) server.addUser(email, PASSWORD);
  // The test's local Postgres can take a while to start; wait for it here, not inside a check
  await server.callAs(email, 'padhai_template_mine');
  await seed(page, state);
  await page.goto('/#templates');
  await page.locator('#explore-sign-in').click();
  await signIn(page, email);
  return server;
};

test('publish a term, a friend signs in from its short link and adds it, then it’s updated and removed', async ({ page, context, browser }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const state = own();
  state.subjects[0].chapters[0].topics[0].notes = 'PRIVATE-NOTE';
  const server = await visitor(page, { state });
  await expect(page.getByTestId('explore-empty')).toContainText('could be the first', SERVER_WAIT);
  await page.locator('#share-template').click();
  await page.locator('#share-name').fill('BTech <b>first</b> sem');
  await press(page, 'Publish for everyone');
  // The first time, a handle comes first; what was typed is still there afterwards
  await page.locator('#profile-handle').fill('riya_k');
  await press(page, 'Create profile');
  await expect(dialog(page)).toContainText('@riya_k', SERVER_WAIT);
  await expect(page.locator('#share-name')).toHaveValue('BTech <b>first</b> sem');
  await press(page, 'Publish');
  await expect(page.locator('#publish-kind-error')).toContainText('Choose who it’s for');
  await page.locator('#publish-kind').selectOption('college');
  await page.locator('#share-about').fill('Notes at spam.com');
  await press(page, 'Publish');
  await expect(dialog(page).getByRole('alert').last()).toContainText('Take out “spam.com”');
  await page.locator('#share-about').fill('Mumbai University');
  await press(page, 'Publish');
  await expect(dialog(page).getByRole('heading')).toHaveText('Published', SERVER_WAIT);
  await press(page, 'Copy link');
  await expect(toastWith(page, 'Copied the template link')).toBeVisible();
  const url = (await page.evaluate(() => navigator.clipboard.readText())).match(/http\S+$/)[0];
  expect(url).toMatch(/#templates\?id=[A-Z0-9]{8}$/);
  expect(JSON.stringify(server.rpcCalls('padhai_template_publish').at(-1).body)).not.toContain('PRIVATE-NOTE');
  await expect(page.getByTestId('my-template')).toContainText('College · Not added yet', SERVER_WAIT);

  // A friend on their first visit: no Guided setup, a note, and the template after signing in
  const friend = await secondDevice(browser, server);
  server.addUser('aman@example.com', PASSWORD);
  await friend.page.addInitScript(() => localStorage.removeItem('padhai-v2-onboarded'));
  await friend.page.goto(url);
  await expect(friend.page.getByTestId('invite-note')).toContainText('Someone sent you a template');
  await friend.page.waitForTimeout(600);
  await expect(dialog(friend.page)).toHaveCount(0);
  await friend.page.locator('#explore-sign-in').click();
  await signIn(friend.page, 'aman@example.com');
  await expect(dialog(friend.page).getByRole('heading')).toHaveText('BTech <b>first</b> sem', SERVER_WAIT);
  await expect(dialog(friend.page)).toContainText('Made by Riya (@riya_k). Padhai hasn’t checked it');
  await press(friend.page, 'Add to Padhai');
  await expect(friend.page.getByTestId('subject-card')).toHaveCount(5);
  expect((await saved(friend.page)).subjects.every(subject => Object.keys(subject.scores).length === 0)).toBe(true);
  await friend.page.goto('/#templates');
  await expect(found(friend.page)).toContainText('By Riya (@riya_k) · Added once', SERVER_WAIT);
  await expect(dialog(friend.page)).toHaveCount(0);

  // Riya updates it: the same subjects are ticked, and the link stays
  await page.getByTestId('my-template').getByRole('button', { name: /^Update/ }).click();
  await expect(page.locator('#share-list input:checked')).toHaveCount(5);
  await expect(page.locator('#publish-kind')).toHaveValue('college');
  await page.locator('#share-list input').first().uncheck();
  await page.locator('#share-name').fill('BTech sem 1');
  await press(page, 'Update');
  await expect(toastWith(page, 'Updated BTech sem 1')).toBeVisible(SERVER_WAIT);
  await expect(page.getByTestId('my-template').getByRole('heading')).toHaveText('BTech sem 1', SERVER_WAIT);
  await friend.page.goto(url);
  await expect(dialog(friend.page).getByTestId('template-subject')).toHaveCount(4, SERVER_WAIT);

  await page.getByTestId('my-template').getByRole('button', { name: /^Remove/ }).click();
  await press(page, 'Remove');
  await expect(toastWith(page, 'Removed BTech sem 1')).toBeVisible(SERVER_WAIT);
  await expect(page.getByTestId('my-template')).toHaveCount(0);
  await friend.page.goto('/#home');
  await friend.page.reload();
  await friend.page.goto(url);
  await expect(toastWith(friend.page, 'isn’t here any more')).toBeVisible(SERVER_WAIT);
  await friend.context.close();
});

test('Publish still opens when the check for cheers asks for the profile at the same moment', async ({ page }) => {
  const server = fakeSupabase();
  // Every answer about the profile waits until the test lets it through, as on a slow connection
  const held = [];
  const attach = async target => {
    await server.attach(target);
    await target.route('**/rest/v1/rpc/padhai_me', async route => {
      if (route.request().method() === 'POST') await new Promise(resolve => held.push(resolve));
      await route.fallback();
    });
  };
  await visitor(page, { server: { ...server, attach } });
  await expect.poll(() => held.length, SERVER_WAIT).toBeGreaterThan(0); // the check just after signing in
  await page.locator('#share-template').click();
  let asked = held.length;
  await press(page, 'Publish for everyone');
  await expect.poll(() => held.length, SERVER_WAIT).toBeGreaterThan(asked); // Publish asks too
  asked = held.length;
  await page.evaluate(() => {
    import('/js/features/news.js').then(news => news.refreshNews());
  });
  await expect.poll(() => held.length, SERVER_WAIT).toBeGreaterThan(asked);
  // Publish's own answer comes back first, then the newest one
  const newest = held.pop();
  const answered = page.waitForResponse(reply => reply.url().endsWith('/padhai_me') && reply.request().method() === 'POST');
  held.forEach(letThrough => letThrough());
  await answered;
  newest();
  await expect(page.locator('#profile-handle')).toBeVisible(SERVER_WAIT);
});

test('search, filter, sort and Show more, without losing the search box', async ({ page }) => {
  const server = fakeSupabase();
  const { codes } = await author(server, 'aman', { templates: [{ p_name: 'GATE CS', p_kind: 'exam' }, { p_name: 'Class 12', p_kind: 'school' }] });
  await author(server, 'zoya', { templates: [{ p_name: 'BTech' }] });
  server.addUser('fan@example.com', PASSWORD);
  await server.callAs('fan@example.com', 'padhai_template_added', { p_code: codes[0] });
  await visitor(page, { server });
  const titles = found(page).getByRole('heading');
  await expect(titles).toHaveText(['BTech', 'Class 12', 'GATE CS'], SERVER_WAIT);
  await page.locator('#explore-sort').selectOption('adds');
  await expect(titles).toHaveText(['GATE CS', 'BTech', 'Class 12']);
  await page.locator('#explore-find').pressSequentially('@aman', { delay: 60 });
  await expect(titles).toHaveText(['GATE CS', 'Class 12']);
  await expect(page.locator('#explore-find')).toBeFocused();
  await page.locator('#explore-kind-school').click();
  await expect(titles).toHaveText(['Class 12']);
  await expect(page.locator('#explore-kind-school')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#explore-find').fill('nothing like this');
  await expect(page.getByTestId('explore-empty')).toContainText('No templates match');

  for (const name of ['ben', 'cara', 'dev', 'esha', 'faiz']) await author(server, name, { templates: Array.from({ length: 5 }, (_, n) => ({ p_name: `Bulk ${name} ${n}` })) });
  await page.reload();
  await expect(titles).toHaveCount(24, SERVER_WAIT);
  await page.locator('#explore-more').click();
  await expect(titles).toHaveCount(28, SERVER_WAIT);
  await expect(page.locator('#explore-more')).toHaveCount(0);
});

test('a template can be reported once it’s open, and its own author isn’t offered that', async ({ page }) => {
  const server = fakeSupabase();
  await author(server, 'aman', { templates: [{ p_name: 'Spammy' }] });
  await visitor(page, { server });
  await found(page).getByRole('button', { name: 'Look inside Spammy' }).click();
  await expect(dialog(page).locator('#tpl-author')).toHaveAttribute('href', /^#friend\/[0-9a-f-]{36}$/);
  await dialog(page).getByRole('button', { name: 'Report this template' }).click();
  await press(page, 'Send report');
  await expect(page.locator('#template-why-error')).toHaveText('Say what’s wrong in a few words.');
  await page.locator('#template-why').fill('This is an advert');
  await press(page, 'Send report');
  await expect(toastWith(page, 'Report sent')).toBeVisible(SERVER_WAIT);
  expect(server.rpcCalls('padhai_template_report').at(-1).body.p_why).toBe('This is an advert');
});

test('signed out, offline and with example subjects, Explore says what to do', async ({ page }) => {
  const server = fakeSupabase();
  await server.attach(page);
  server.addUser('riya@example.com', PASSWORD);
  await page.goto('/#templates');
  await expect(page.getByTestId('template-card')).toHaveCount(5);
  await page.locator('#share-template').click();
  await press(page, 'Publish for everyone');
  await expect(toastWith(page, 'Sign in first')).toBeVisible();
  await press(page, 'Cancel');
  await page.locator('#explore-sign-in').click();
  await signIn(page, 'riya@example.com');
  await page.locator('#share-template').click();
  await press(page, 'Publish for everyone');
  await expect(toastWith(page, 'These are example subjects')).toBeVisible();
  server.setDown(true);
  await page.locator('#explore-kind-exam').click();
  await expect(page.locator('#explore-results')).toContainText('server isn’t answering', SERVER_WAIT);
  server.setDown(false);
  await page.locator('#explore-retry').click();
  await expect(page.getByTestId('explore-empty')).toBeVisible(SERVER_WAIT);
});

for (const theme of ['dusk', 'plum']) {
  test(`Explore and the publish window fit every width and pass axe in ${theme}`, async ({ page }) => {
    const server = fakeSupabase();
    await author(server, 'aman', { templates: [{ p_name: 'W'.repeat(60), p_about: 'Everything for the first semester, with units and topics', p_data: { ...DATA, subjects: ['Mathematics', 'Physics', 'Chemistry', 'Mechanics', 'Electrical'].map(name => ({ name })) } }, { p_name: 'GATE CS', p_kind: 'exam' }] });
    await author(server, 'riya', { templates: [{ p_name: 'Class 12 Science', p_kind: 'school' }] });
    await visitor(page, { server, state: own('Riya', theme) });
    await expect(found(page)).toHaveCount(3, SERVER_WAIT);
    const scan = async where => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations.map(item => `${item.id}: ${item.nodes[0].target}`), where).toEqual([]);
    await scan('Explore');
    for (const width of [360, 390, 720, 1280, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `page at ${width}`).toBe(true);
      if (width === 360 || width === 1280) await page.screenshot({ path: `tests/out/explore-${theme}-${width}.png`, fullPage: true });
      await page.getByTestId('my-template').getByRole('button', { name: /^Update/ }).click();
      await expect(page.locator('#publish-kind')).toHaveValue('school', SERVER_WAIT);
      expect(await dialog(page).evaluate(item => item.scrollWidth <= item.clientWidth), `window at ${width}`).toBe(true);
      if (width === 360) {
        await page.screenshot({ path: `tests/out/publish-${theme}-${width}.png` });
        await scan('the publish window');
      }
      await press(page, 'Cancel');
    }
  });
}
