import AxeBuilder from '@axe-core/playwright';
import { test, expect, seed, saved } from './fixtures.js';
import { fakeSupabase } from '../mocks/supabase.js';
import { migrate } from '../../js/store.js';
import { applyTemplate, readTemplate } from '../../js/templates.js';
import { rememberSource } from '../../js/template-updates.js';
import { STARTER_TEMPLATES } from '../../js/starter-templates.js';

// "An updated version is ready", and likes. The published ones run against the real schema.sql.
test.use({ allowedConsoleErrors: [/^Failed to load resource/] });

const PASSWORD = 'correct-horse';
const SERVER_WAIT = { timeout: 15000 };
const dialog = page => page.locator('dialog[open]');
const press = (page, name) => dialog(page).getByRole('button', { name, exact: true }).click();
const toastWith = (page, text) => page.locator('.toast', { hasText: text });
const note = page => page.getByTestId('template-update');
const titles = async (page, index = 0) => (await saved(page)).subjects[index].chapters.map(chapter => chapter.title);

/** A save whose JEE Main copy was added before "Kinematics" and two topics were in the template. */
const older = (theme = 'dusk') => {
  let next = 0;
  const makeId = () => `t${(next += 1)}`;
  const { template } = readTemplate(STARTER_TEMPLATES[0]);
  const [physics, ...rest] = template.subjects;
  const chapters = physics.chapters.replace(/Kinematics\n(?:-[^\n]*\n)+/, '').replace('- Errors in measurement\n- Dimensional analysis\n', '');
  const old = { ...template, subjects: [{ ...physics, chapters }, ...rest] };
  const state = migrate({});
  rememberSource(applyTemplate(state, old, { picked: [0, 1, 2], makeId }).subjects, old, [0, 1, 2], { id: 'jee-main', at: '2026-01-01', name: template.name });
  Object.assign(state.prefs, { name: 'Riya', theme });
  const [subject] = state.subjects;
  subject.scores = { paper: 61 };
  Object.assign(subject.chapters[0].topics[0], { status: 'done', doneAt: '2026-12-01', notes: 'my note' });
  return state;
};

test('a ready-made template’s update adds only what’s ticked, keeps your work, and Undo takes it back', async ({ page }) => {
  const state = older();
  await seed(page, state);
  await page.goto('/#subjects');
  await expect(note(page)).toContainText('JEE Main 2027 has an updated version.');
  await note(page).getByRole('button').click();
  await expect(dialog(page).getByTestId('update-subject')).toHaveCount(1);
  await expect(dialog(page)).toContainText('New: Errors in measurement, Dimensional analysis');
  await expect(dialog(page)).toContainText('Kinematics (new chapter)');
  await dialog(page).getByRole('checkbox', { name: /^Units and Measurements/ }).uncheck();
  await dialog(page).getByRole('checkbox', { name: /^Kinematics/ }).uncheck();
  await press(page, 'Add to my subjects');
  await expect(dialog(page).getByRole('alert')).toHaveText('Tick something to add, or press Skip this update.');
  await dialog(page).getByRole('checkbox', { name: /^Kinematics/ }).check();
  await press(page, 'Add to my subjects');
  await expect(toastWith(page, 'Updated from JEE Main 2027')).toBeVisible();
  await expect(note(page)).toHaveCount(0);

  const after = (await saved(page)).subjects[0];
  expect(after.chapters.slice(0, 2).map(chapter => chapter.title)).toEqual(['Units and Measurements', 'Kinematics']);
  expect(after.scores).toEqual({ paper: 61 });
  expect(after.chapters[0]).toEqual(state.subjects[0].chapters[0]);

  await toastWith(page, 'Updated from').getByRole('button', { name: 'Undo' }).click();
  await expect(note(page)).toHaveCount(1);
  expect((await saved(page)).subjects).toEqual(state.subjects);
});

test('skipping an update changes nothing and it stays away after a reload, on both pages', async ({ page }) => {
  await seed(page, older());
  await page.goto('/#templates');
  const before = await titles(page);
  await note(page).getByRole('button').click();
  await dialog(page).getByRole('button', { name: 'Skip this update' }).click();
  await expect(toastWith(page, 'Skipped the update to JEE Main 2027')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('template-card').first()).toBeVisible();
  await expect(note(page)).toHaveCount(0);
  await page.goto('/#subjects');
  await expect(page.getByTestId('subject-card')).toHaveCount(3);
  await expect(note(page)).toHaveCount(0);
  expect(await titles(page)).toEqual(before);
});

test('adding a ready-made template now has nothing to update', async ({ page }) => {
  await seed(page, migrate({}));
  await page.goto('/#templates');
  await page.locator('#tpl-open-cbse-10').click();
  await press(page, 'Add to Padhai');
  await expect(page.getByTestId('subject-card')).toHaveCount(3);
  await expect(note(page)).toHaveCount(0);
  expect((await saved(page)).subjects.map(subject => subject.from.id)).toEqual(['cbse-10', 'cbse-10', 'cbse-10']);
});

const data = chapters => ({ term: { name: 'Sem 1', kind: 'pct', target: 75 }, schemes: [], subjects: [{ name: 'Physics', chapters }] });
const published = async (page, { mine = false } = {}) => {
  const server = fakeSupabase();
  await server.attach(page);
  for (const name of ['aman', 'riya']) server.addUser(`${name}@example.com`, PASSWORD);
  await server.callAs('aman@example.com', 'padhai_profile', { p_handle: 'aman', p_name: 'Aman' });
  const code = await server.callAs('aman@example.com', 'padhai_template_publish', { p_name: 'BTech <i>1</i>', p_about: '', p_kind: 'college', p_data: data('Waves\n- Sound') });
  await seed(page, migrate({ prefs: { name: 'Riya' } }));
  await page.goto('/#templates');
  await page.locator('#explore-sign-in').click();
  await dialog(page).locator('#account-email').fill(mine ? 'aman@example.com' : 'riya@example.com');
  await page.locator('#account-password').fill(PASSWORD);
  await press(page, 'Sign in');
  await expect(page.getByTestId('explore-card')).toHaveCount(1, SERVER_WAIT);
  const change = chapters => server.callAs('aman@example.com', 'padhai_template_update', { p_code: code, p_name: 'BTech <i>1</i>', p_about: '', p_kind: 'college', p_data: data(chapters) });
  return { server, code, change };
};
const addIt = async page => {
  await page.getByTestId('explore-card').getByRole('button', { name: /^Look inside/ }).click();
  await press(page, 'Add to Padhai');
  await expect(page.getByTestId('subject-card')).toHaveCount(1, SERVER_WAIT);
};

test('when its author updates a published template, the people who added it can take the new parts', async ({ page }) => {
  test.slow();
  const { server, code, change } = await published(page);
  await addIt(page);
  expect((await saved(page)).subjects[0].from).toMatchObject({ id: code, subject: 'Physics' });
  await page.reload();
  await expect.poll(() => server.rpcCalls('padhai_template_updates').length, SERVER_WAIT).toBeGreaterThan(0);
  await expect(note(page)).toHaveCount(0);

  await change('Waves\n- Sound\nOptics <b>\n- Lenses');
  await page.reload();
  await expect(note(page)).toContainText('BTech <i>1</i> has an updated version.', SERVER_WAIT);
  await note(page).getByRole('button').click();
  await expect(dialog(page)).toContainText('Optics <b> (new chapter)Lenses');
  await press(page, 'Add to my subjects');
  await expect(toastWith(page, 'Updated from')).toBeVisible();
  expect(await titles(page)).toEqual(['Waves', 'Optics <b>']);
  await page.reload();
  await expect.poll(() => server.rpcCalls('padhai_template_updates').length, SERVER_WAIT).toBeGreaterThan(2);
  await expect(note(page)).toHaveCount(0);

  // The server not answering, or the template being removed, is never the student's problem
  server.setDown(true);
  await page.reload();
  await expect(page.getByTestId('subject-card')).toHaveCount(1);
  server.setDown(false);
  await server.callAs('aman@example.com', 'padhai_template_remove', { p_code: code });
  await page.reload();
  await expect(page.getByTestId('subject-card')).toHaveCount(1);
  await expect(note(page)).toHaveCount(0);
  expect(await titles(page)).toEqual(['Waves', 'Optics <b>']);
});

test('like a template from its card or its window, take it back, and sort by Most liked', async ({ page }) => {
  test.slow();
  const { server, code } = await published(page);
  await server.callAs('aman@example.com', 'padhai_template_publish', { p_name: 'Newer', p_about: '', p_kind: 'exam', p_data: data('') });
  await page.reload();
  const names = page.getByTestId('explore-card').getByRole('heading');
  await expect(names).toHaveText(['Newer', 'BTech <i>1</i>'], SERVER_WAIT);
  const heart = page.locator(`#like-${code}`);
  await expect(heart).toHaveAttribute('aria-pressed', 'false');
  await expect(heart).toContainText('Like for');
  await heart.click();
  await expect(heart).toHaveAttribute('aria-pressed', 'true', SERVER_WAIT);
  await expect(heart).toContainText('1 like');
  await page.locator('#explore-sort').selectOption('likes');
  await expect(names).toHaveText(['BTech <i>1</i>', 'Newer'], SERVER_WAIT);

  await page.getByTestId('explore-card').first().getByRole('button', { name: /^Look inside/ }).click();
  await expect(page.locator('#tpl-like')).toHaveAttribute('aria-pressed', 'true', SERVER_WAIT);
  await page.locator('#tpl-like').click();
  await expect(page.locator('#tpl-like')).toContainText('Like for', SERVER_WAIT);
  await press(page, 'Cancel');
  await expect(heart).toContainText('Like for');
  server.setDown(true);
  await heart.click();
  await expect(page.locator('.toast')).toContainText('server isn’t answering', SERVER_WAIT);
  await expect(heart).toHaveAttribute('aria-pressed', 'false');
});

test('your own template shows its likes without a heart to press, and never offers you updates', async ({ page }) => {
  test.slow();
  const { server, code, change } = await published(page, { mine: true });
  await server.callAs('riya@example.com', 'padhai_template_like', { p_code: code, p_on: true });
  await page.reload();
  await expect(page.getByTestId('my-template')).toContainText('1 like', SERVER_WAIT);
  await expect(page.locator('.tpl-like')).toHaveCount(0);
  await addIt(page);
  expect((await saved(page)).subjects[0].from).toBe(null);
  await change('Waves\n- Sound\nHeat');
  await page.reload();
  await expect(page.getByTestId('subject-card')).toHaveCount(1);
  await expect(note(page)).toHaveCount(0);
});

for (const theme of ['dusk', 'plum']) {
  test(`the update note and window fit every width and pass axe in ${theme}`, async ({ page }) => {
    await seed(page, older(theme));
    await page.goto('/#subjects');
    const scan = async where => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations.map(item => `${item.id}: ${item.nodes[0].target}`), where).toEqual([]);
    for (const width of [360, 390, 720, 1280, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(note(page)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `page at ${width}`).toBe(true);
      const shoot = width === 360 || width === 1280;
      if (shoot) await page.screenshot({ path: `tests/out/update-note-${theme}-${width}.png` });
      if (width === 360) await scan('the note');
      await note(page).getByRole('button').click();
      expect(await dialog(page).evaluate(item => item.scrollWidth <= item.clientWidth), `window at ${width}`).toBe(true);
      if (shoot) await page.screenshot({ path: `tests/out/update-window-${theme}-${width}.png` });
      if (width === 360) await scan('the window');
      await press(page, 'Cancel');
    }
  });
}
