import { test, expect, seed, saved, secondDevice } from './fixtures.js';
import { exampleState } from '../../js/features/example.js';
import { fakeSupabase } from '../mocks/supabase.js';

// Riya (`page`) starts a group and Aman (a second browser) joins it. The fake Supabase runs the
// real schema.sql for every group function, so these tests check the real rules.
test.use({ allowedConsoleErrors: [/^Failed to load resource/] });

const PASSWORD = 'correct-horse';
const own = (name, theme) => {
  const state = { ...exampleState(new Date('2026-12-16T10:00:00')), example: false };
  state.prefs.name = name;
  if (theme) state.prefs.theme = theme;
  return state;
};
const toastWith = (page, text) => page.locator('.toast', { hasText: text });
// The fake server runs real SQL in PGlite, which is slow when many specs run at once.
const SERVER_WAIT = { timeout: 15000 };
const dialogButton = (page, name) => page.locator('dialog[open]').getByRole('button', { name, exact: true });
const lastShare = server => server.rpcCalls('padhai_share').at(-1)?.body;

/** Sign in on the Groups page and set up a profile, sharing nothing with friends. */
const join = async (page, server, { email, name, handle, theme }) => {
  server.addUser(email, PASSWORD);
  await seed(page, own(name, theme));
  await page.goto('/#groups');
  await page.locator('#sign-in').click();
  await page.locator('#account-email').fill(email);
  await page.locator('#account-password').fill(PASSWORD);
  await dialogButton(page, 'Sign in').click();
  await expect(page.locator('#save-status')).toHaveText('Synced', SERVER_WAIT);
  await page.locator('#set-up-profile').click();
  await page.locator('#profile-handle').fill(handle);
  for (const box of await page.locator('dialog[open] [name=share]').all()) await box.uncheck();
  await dialogButton(page, 'Create profile').click();
  await expect(page.locator('#start-group')).toBeVisible(SERVER_WAIT);
};

const startGroup = async (page, name) => {
  await page.locator('#start-group').click();
  await page.locator('#group-name').fill(name);
  await page.locator('#group-about').fill('Daily 2 h till the <b>finals</b>');
  await page.locator('label[for=kind-exam]').click();
  await dialogButton(page, 'Start group').click();
  await expect(page.locator('h1')).toHaveText(name);
  return (await page.getByTestId('invite-code').textContent()).trim();
};

const joinWithCode = async (page, code, { untick = [] } = {}) => {
  await page.goto('/#groups');
  await page.locator('#join-group').click();
  await page.locator('#join-code').fill(code.toLowerCase());
  await dialogButton(page, 'Find group').click();
  await expect(page.getByTestId('join-found')).toBeVisible();
  for (const key of untick) await page.locator(`#group-share-${key}`).uncheck();
  await dialogButton(page, 'Join group').click();
};

test('signed out, Groups explains; without a profile, it asks for one', async ({ page }) => {
  const server = fakeSupabase();
  await server.attach(page);
  await page.goto('/#groups');
  await expect(page.getByTestId('groups-signed-out')).toBeVisible();
  server.addUser('riya@example.com', PASSWORD);
  await page.locator('#groups-sign-in').click();
  await page.locator('#account-email').fill('riya@example.com');
  await page.locator('#account-password').fill(PASSWORD);
  await dialogButton(page, 'Sign in').click();
  // The first friends call starts the fake server's local Postgres, which takes a few seconds
  await expect(page.getByTestId('groups-no-profile')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('#set-up-profile')).toBeVisible();
});

test('start, join with consent, check in, share a task, nudge, promote and leave', async ({ page, browser }) => {
  test.slow();
  const server = fakeSupabase();
  await server.attach(page);
  await join(page, server, { email: 'riya@example.com', name: 'Riya', handle: 'riya_k' });
  const code = await startGroup(page, 'Exam prep');
  expect(code).toMatch(/^[A-Z2-9]{8}$/);
  await expect(page.getByTestId('group-meta')).toHaveText('Exam prep · 1 person · You’re the owner');
  await expect(page.locator('.group-about')).toHaveText('Daily 2 h till the <b>finals</b>');
  await expect(page.locator('#group-tab-week')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#group-tab-members').click();
  await expect(page.locator('#group-tab-members')).toBeFocused();
  await expect(page.getByTestId('my-group-share')).toHaveText('You share Syllabus progress and Study streak with this group.');

  const aman = await secondDevice(browser, server);
  await join(aman.page, server, { email: 'aman@example.com', name: 'Aman', handle: 'aman' });
  await joinWithCode(aman.page, code, { untick: ['streak'] });
  await expect(toastWith(aman.page, 'Joined Exam prep')).toBeVisible(SERVER_WAIT);
  await expect(aman.page.getByTestId('group-meta')).toContainText('2 people · You’re a member');
  await aman.page.locator('#group-tab-members').click();
  await expect(aman.page.getByTestId('my-group-share')).toHaveText('You share Syllabus progress with this group.');
  // Aman shares nothing with friends, yet his card carries progress for the group
  await expect.poll(() => Object.keys(lastShare(server)?.p_card ?? {})).toEqual(['progress']);
  expect((await saved(aman.page)).prefs.share.progress).toBe('me');

  // Aman checks in
  await aman.page.locator('#group-tab-week').click();
  await aman.page.locator('#checkin-minutes').selectOption('120');
  await aman.page.locator('#checkin-note').fill('Unit 2 done');
  await aman.page.locator('#check-in').click();
  await expect(toastWith(aman.page, 'Checked in: 2 h today')).toBeVisible(SERVER_WAIT);
  await expect(aman.page.getByTestId('my-checkin')).toHaveText('You checked in: Studied 2 h today · Unit 2 done');
  await expect(aman.page.locator('#check-in')).toHaveText('Update check-in');

  // Riya sees Aman's dot for today on This week, then on Members his check-in and only the kind he shared
  await page.reload();
  const amanWeek = page.getByTestId('week-row').filter({ hasText: 'Aman' });
  await expect(amanWeek.locator('.week-dot.is-on')).toHaveCount(1);
  await expect(amanWeek.locator('.week-dots')).toHaveAttribute('aria-label', /^Studied on 1 of 7 days this week: \w{3} 2 h$/);
  await expect(page.getByTestId('together')).toContainText('Together you’ve studied 2 h in the last 7 days.');
  await page.locator('#group-tab-members').click();
  const amanRow = page.getByTestId('member').filter({ hasText: '@aman' });
  await expect(amanRow).toContainText('Studied 2 h today · Unit 2 done');
  await amanRow.locator('summary').click();
  await expect(amanRow.getByTestId('card-progress')).toBeVisible();
  await expect(amanRow.getByTestId('card-streak')).toHaveCount(0);

  // A shared task, ticked by Aman
  await page.locator('#group-tab-goals').click();
  await page.locator('#add-item').click();
  await page.locator('#item-title').fill('Solve the 2023 paper');
  await dialogButton(page, 'Add').click();
  await expect(toastWith(page, 'Added task')).toBeVisible(SERVER_WAIT);
  await expect(page.getByTestId('group-item')).toContainText('0 of 2 done');
  await expect(page.getByTestId('group-progress')).toContainText('0% done together');
  await aman.page.reload();
  await aman.page.locator('#group-tab-goals').click();
  await aman.page.getByTestId('group-item').getByRole('checkbox').check();
  await expect(toastWith(aman.page, 'Ticked off')).toBeVisible(SERVER_WAIT);
  await expect(aman.page.getByTestId('group-item')).toContainText('1 of 2 done');
  await expect(aman.page.getByTestId('group-progress')).toContainText('50% done together');
  await expect(aman.page.getByTestId('group-item').locator('.group-item-remove')).toHaveCount(0);

  // Nudge, once a day
  await page.reload();
  await page.locator('#group-tab-members').click();
  await amanRow.getByRole('button', { name: 'Nudge' }).click();
  await expect(toastWith(page, 'Nudged Aman')).toBeVisible(SERVER_WAIT);
  await expect(amanRow.getByRole('button', { name: 'Nudged today' })).toBeDisabled();
  await aman.page.goto('/#groups');
  await expect(aman.page.getByTestId('nudges')).toContainText('Riya nudged you in Exam prep');

  // Promote, then Aman leaves
  await amanRow.getByRole('button', { name: 'Make admin' }).click();
  await expect(toastWith(page, 'Aman is an admin now')).toBeVisible(SERVER_WAIT);
  await expect(amanRow.locator('.badge')).toHaveText('Admin');
  await aman.page.getByTestId('group').getByRole('link').click();
  await aman.page.locator('#group-tab-members').click();
  await expect(aman.page.locator('#edit-group')).toBeVisible();
  await expect(aman.page.locator('#close-group')).toHaveCount(0);
  await aman.page.locator('#leave-group').click();
  await dialogButton(aman.page, 'Leave group').click();
  await expect(toastWith(aman.page, 'Left Exam prep')).toBeVisible(SERVER_WAIT);
  await expect(aman.page).toHaveURL(/#groups$/);
  await expect(aman.page.getByTestId('groups-empty')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('group-meta')).toContainText('1 person');

  expect(aman.problems).toEqual([]);
  await aman.context.close();
});

test('a wrong code is explained, changing what you share works, and the owner can close the group', async ({ page, browser }) => {
  test.slow();
  const server = fakeSupabase();
  await server.attach(page);
  await join(page, server, { email: 'riya@example.com', name: 'Riya', handle: 'riya_k' });
  const code = await startGroup(page, 'Project team');

  await page.goto('/#groups');
  await page.locator('#join-group').click();
  await page.locator('#join-code').fill('abc');
  await dialogButton(page, 'Find group').click();
  await expect(page.locator('#join-code-error')).toContainText('8 letters and numbers');
  await page.locator('#join-code').fill('ZZZZ2222');
  await dialogButton(page, 'Find group').click();
  await expect(page.locator('#join-code-error')).toHaveText('No group has that code. Check it with whoever invited you.');
  // Your own group's code just opens it
  await page.locator('#join-code').fill(code);
  await dialogButton(page, 'Find group').click();
  await expect(page.locator('h1')).toHaveText('Project team');

  await page.locator('#group-tab-members').click();
  await page.locator('#change-group-share').click();
  await page.locator('#group-share-streak').uncheck();
  await page.locator('#group-share-marks').check();
  await dialogButton(page, 'Save').click();
  await expect(toastWith(page, 'Saved what you share with this group')).toBeVisible(SERVER_WAIT);
  await expect(page.getByTestId('my-group-share')).toHaveText('You share Syllabus progress and Marks with this group.');
  await expect.poll(() => Object.keys(lastShare(server)?.p_card ?? {}).sort()).toEqual(['marks', 'progress']);

  await page.locator('#edit-group').click();
  await page.locator('#group-name').fill('');
  await dialogButton(page, 'Save group').click();
  await expect(page.locator('#group-name-error')).toHaveText('Give the group a name.');
  await page.locator('#group-name').fill('Mini project');
  await dialogButton(page, 'Save group').click();
  await expect(page.locator('h1')).toHaveText('Mini project');

  await page.locator('#close-group').click();
  await dialogButton(page, 'Close group').click();
  await expect(toastWith(page, 'Closed Mini project')).toBeVisible(SERVER_WAIT);
  await expect(page).toHaveURL(/#groups$/);
  await expect(page.getByTestId('groups-empty')).toBeVisible();

  // The closed group's code leads nowhere now
  const aman = await secondDevice(browser, server);
  await join(aman.page, server, { email: 'aman@example.com', name: 'Aman', handle: 'aman' });
  await aman.page.locator('#join-group').click();
  await aman.page.locator('#join-code').fill(code);
  await dialogButton(aman.page, 'Find group').click();
  await expect(aman.page.locator('#join-code-error')).toContainText('No group has that code');
  expect(aman.problems).toEqual([]);
  await aman.context.close();
});

for (const theme of ['dusk', 'plum']) {
  for (const width of [360, 390, 1280]) {
    test(`group screens fit at ${width} px in ${theme}`, async ({ page, browser }) => {
      test.slow();
      const server = fakeSupabase();
      await server.attach(page);
      await page.setViewportSize({ width, height: 860 });
      await join(page, server, { email: 'riya@example.com', name: 'Riya Deshmukh-Kulkarni', handle: 'riya_deshmukh_kulkar', theme });
      const code = await startGroup(page, 'Semester 1 end-sem preparation crew');
      const aman = await secondDevice(browser, server);
      await join(aman.page, server, { email: 'aman@example.com', name: 'Aman', handle: 'aman' });
      await joinWithCode(aman.page, code);
      await aman.page.locator('#check-in').click();
      await expect(toastWith(aman.page, 'Checked in')).toBeVisible(SERVER_WAIT);
      await page.locator('#group-tab-goals').click();
      await page.locator('#add-item').click();
      await page.locator('#item-title').fill('Solve the 2023 and 2024 question papers for every subject');
      await page.locator('#item-due').fill('2027-01-10');
      await dialogButton(page, 'Add').click();
      await expect(page.getByTestId('group-item')).toBeVisible(SERVER_WAIT);
      await page.reload();
      await page.locator('#group-tab-members').click();
      await expect(page.getByTestId('member')).toHaveCount(2);
      await page.getByTestId('member').first().locator('summary').click();
      const fits = async name => {
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), name).toBeLessThanOrEqual(0);
        await page.screenshot({ path: `tests/out/${name}-${theme}-${width}.png`, fullPage: true });
      };
      await fits('group');
      for (const tab of ['week', 'progress', 'goals']) {
        await page.locator(`#group-tab-${tab}`).click();
        await fits(`group-${tab}`);
      }
      await page.goto('/#groups');
      await expect(page.getByTestId('group')).toBeVisible();
      await fits('groups');
      await page.locator('#join-group').click();
      await page.locator('#join-code').fill(code);
      await dialogButton(page, 'Find group').click();
      await expect(page.locator('h1')).toHaveText('Semester 1 end-sem preparation crew');
      expect(aman.problems).toEqual([]);
      await aman.context.close();
    });
  }
}
