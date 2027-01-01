import { readFile } from 'node:fs/promises';
import { test, expect, seed, saved, secondDevice } from './fixtures.js';
import { fakeSupabase } from '../mocks/supabase.js';
import { exampleState } from '../engineering-state.js';

const SHOTS = 'tests/out';
const dialog = page => page.locator('dialog[open]');
const press = (page, name) => dialog(page).getByRole('button', { name, exact: true }).click();
const toastWith = (page, text) => page.locator('.toast', { hasText: text });
const cards = page => page.getByTestId('subject-card');
const fits = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('dialog[open]')].every(item => item.scrollWidth <= item.clientWidth));
const mine = theme => {
  const state = { ...exampleState(new Date('2026-12-16T10:00:00')), example: false };
  state.prefs.theme = theme ?? 'dusk';
  return state;
};
const copied = page => page.evaluate(() => navigator.clipboard.readText());

test('a first visitor adds JEE Main: the examples go, it survives a reload, and Undo brings them back', async ({ page }) => {
  await page.goto('/#templates');
  await expect(page.getByTestId('template-card')).toHaveCount(6);
  await expect(page.getByTestId('template-card').first()).toContainText('3 subjects, 54 chapters, 205 topics');
  await page.locator('#tpl-open-jee-main').click();
  await expect(dialog(page)).toContainText('jeemain.nta.nic.in');
  await expect(dialog(page)).toContainText('clears the example data first');
  await dialog(page).locator('summary').first().click();
  await expect(dialog(page)).toContainText('Rotational Motion');
  await press(page, 'Add to Padhai');
  await expect(page).toHaveURL(/#subjects$/);
  await expect(cards(page)).toHaveCount(3);
  await expect(page.locator('#term-select option')).toHaveText(['JEE Main 2027']);
  await expect(page.getByTestId('example-strip')).toHaveCount(0);
  await toastWith(page, 'Added JEE Main 2027').getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('example-strip')).toBeVisible();

  await page.goto('/#templates');
  await page.locator('#tpl-open-jee-main').click();
  await press(page, 'Add to Padhai');
  await page.reload();
  await expect(cards(page)).toHaveCount(3);
  await cards(page).first().click();
  await expect(page.locator('h1')).toHaveText('Physics');
  await expect(page.getByTestId('chapter')).toHaveCount(20);
});

test('NEET marks are out of 180, and unticked subjects stay out', async ({ page }) => {
  await seed(page, mine());
  await page.goto('/#templates');
  await page.locator('#tpl-open-neet-ug').click();
  for (const name of ['Physics', 'Chemistry', 'Botany', 'Zoology']) await dialog(page).getByLabel(name, { exact: true }).uncheck();
  await press(page, 'Add to Padhai');
  await expect(dialog(page).getByRole('alert')).toHaveText('Tick at least one subject to add.');
  await dialog(page).getByLabel('Botany').check();
  await press(page, 'Add to Padhai');
  await expect(cards(page)).toHaveCount(1);
  await expect(toastWith(page, 'Added Botany')).toBeVisible();
  const before = mine();
  const state = await saved(page);
  expect(state.subjects).toHaveLength(before.subjects.length + 1);
  expect(state.subjects.slice(0, -1).map(subject => subject.scores)).toEqual(before.subjects.map(subject => subject.scores));
  const scheme = state.schemes.find(item => item.id === state.subjects.at(-1).schemeId);
  expect(scheme.parts.map(part => part.max)).toEqual([180]);
});

test('CBSE Class 12: three of the four subjects, with practicals out of 30 where there are any', async ({ page }) => {
  await seed(page, mine());
  await page.goto('/#templates');
  await page.locator('#tpl-open-cbse-12-science').click();
  await expect(dialog(page)).toContainText('cbseacademic.nic.in');
  await dialog(page).getByLabel('Biology', { exact: true }).uncheck();
  await press(page, 'Add to Padhai');
  await expect(cards(page)).toHaveCount(3);
  const state = await saved(page);
  const maxes = state.subjects.slice(-3).map(subject => [subject.name, state.schemes.find(scheme => scheme.id === subject.schemeId).parts.map(part => part.max)]);
  expect(maxes).toEqual([['Physics', [30, 70]], ['Chemistry', [30, 70]], ['Mathematics', [20, 80]]]);
  await cards(page).first().click();
  await expect(page.getByTestId('chapter')).toHaveCount(14);
});

test('GATE is added as one subject whose aptitude and subject marks make 100', async ({ page }) => {
  await seed(page, mine());
  await page.goto('/#templates');
  await page.locator('#tpl-open-gate-cs').click();
  await expect(dialog(page)).toContainText('gate2027.iitm.ac.in');
  await expect(dialog(page).locator('#tpl-term option:checked')).toHaveText('A new term: GATE 2027');
  await press(page, 'Add to Padhai');
  await expect(cards(page)).toHaveCount(1);
  await cards(page).first().click();
  await expect(page.locator('h1')).toHaveText('Computer Science');
  await expect(page.getByTestId('chapter')).toHaveCount(17);
  await expect(page.getByRole('spinbutton', { name: 'General aptitude' })).toBeVisible();
});

test('CA Foundation is added as four papers out of 100, averaged equally, with the pass rule', async ({ page }) => {
  await seed(page, mine());
  await page.goto('/#templates');
  await page.locator('#tpl-open-ca-foundation').click();
  await expect(dialog(page)).toContainText('boslive.icai.org');
  await expect(dialog(page).locator('#tpl-term option:checked')).toHaveText('A new term: CA Foundation');
  await press(page, 'Add to Padhai');
  await expect(cards(page)).toHaveCount(4);
  await cards(page).first().click();
  await expect(page.locator('h1')).toHaveText('Accounting');
  await expect(page.getByTestId('chapter')).toHaveCount(11);
  await expect(page.locator('.marks-note')).toContainText('at least 40 in each paper and 50% overall');
  await page.reload();
  const state = await saved(page);
  const papers = state.subjects.slice(-4);
  expect(papers.map(subject => subject.credits)).toEqual([null, null, null, null]);
  expect(new Set(papers.map(subject => subject.schemeId)).size).toBe(1);
});

test('a term shared by link opens on a friend’s first visit, without the marks or Guided setup', async ({ page, context, browser }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const state = mine();
  state.subjects[0].chapters[0].topics[0].notes = 'PRIVATE-NOTE';
  await seed(page, state);
  await page.goto('/#subjects');
  await page.locator('#share-term').click();
  await page.locator('#share-name').fill('Sem 1 <b>engineering</b>');
  await expect(page.locator('#share-size')).toContainText('chapters');
  await press(page, 'Copy link');
  await expect(toastWith(page, 'Copied the template link')).toBeVisible();
  const url = await copied(page);
  expect(url).toContain('/#templates?t=z');

  const friend = await secondDevice(browser, fakeSupabase());
  // As on a real first visit, where Guided setup would normally open
  await friend.page.addInitScript(() => localStorage.removeItem('padhai-v2-onboarded'));
  await friend.page.goto(url);
  await expect(dialog(friend.page).getByRole('heading')).toHaveText('Sem 1 <b>engineering</b>');
  await expect(dialog(friend.page)).toContainText('Padhai hasn’t checked it');
  await friend.page.waitForTimeout(600);
  await expect(dialog(friend.page)).toHaveCount(1);
  await press(friend.page, 'Add to Padhai');
  const names = state.subjects.filter(subject => subject.termId === state.prefs.termId).map(subject => subject.name);
  await expect(cards(friend.page)).toHaveCount(names.length);
  const got = await saved(friend.page);
  expect(got.subjects.map(subject => subject.name)).toEqual(names);
  expect(got.subjects.every(subject => Object.keys(subject.scores).length === 0)).toBe(true);
  expect(JSON.stringify(got)).not.toContain('PRIVATE-NOTE');
  await friend.page.reload();
  await expect(dialog(friend.page)).toHaveCount(0);
  expect(friend.problems).toEqual([]);
  await friend.context.close();
});

test('one subject shared as a file is added to the term you’re in', async ({ page }) => {
  await seed(page, mine());
  await page.goto('/#subjects');
  await cards(page).first().click();
  const name = await page.locator('h1').textContent();
  await page.locator('#share-subject').click();
  await expect(page.locator('#share-list input:checked')).toHaveCount(1);
  const waiting = page.waitForEvent('download');
  await page.locator('#share-file').click();
  const download = await waiting;
  expect(download.suggestedFilename()).toMatch(/^padhai-template-.+\.json$/);
  const file = await download.path();
  expect(JSON.parse(await readFile(file, 'utf8')).kind).toBe('template');
  await press(page, 'Cancel');

  const terms = (await saved(page))?.terms.length ?? mine().terms.length;
  await page.goto('/#templates');
  await page.locator('#template-file').setInputFiles(file);
  await expect(dialog(page).getByRole('heading')).toHaveText(name);
  await expect(page.locator('#tpl-term')).toHaveValue(mine().prefs.termId);
  await press(page, 'Add to Padhai');
  await expect(cards(page).filter({ hasText: name })).toHaveCount(2);
  expect((await saved(page)).terms).toHaveLength(terms);
});

test('sharing asks for a name and a subject, and warns when the link is long', async ({ page }) => {
  await page.goto('/#templates');
  await page.locator('#tpl-open-jee-main').click();
  await press(page, 'Add to Padhai');
  await page.locator('#share-term').click();
  await expect(page.locator('#share-size')).toContainText('Save as a file is safer');
  await page.locator('#share-name').fill(' ');
  await press(page, 'Copy link');
  await expect(page.locator('#share-name-error')).toHaveText('Give the template a name.');
  await page.locator('#share-name').fill('Maths only');
  for (const box of await page.locator('#share-list input').all()) await box.uncheck();
  await press(page, 'Copy link');
  await expect(dialog(page).getByRole('alert')).toHaveText('Tick at least one subject to share.');
  await page.locator('#share-list').getByLabel('Mathematics').check();
  await expect(page.locator('#share-size')).toHaveText('1 subject, 14 chapters, 48 topics.');
});

test('a broken link or the wrong file says so and adds nothing', async ({ page }) => {
  await seed(page, mine());
  await page.goto('/#templates?t=zAAAAnope');
  await expect(toastWith(page, 'broken or was cut short')).toBeVisible();
  await expect(page).toHaveURL(/#templates$/);
  await page.goto('/#templates?open=gone');
  await expect(toastWith(page, 'isn’t here any more')).toBeVisible();
  await page.locator('#template-file').setInputFiles({ name: 'photo.json', mimeType: 'application/json', buffer: Buffer.from('not json') });
  await expect(toastWith(page, 'isn’t a Padhai template')).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
  // Closing a preview from a link leaves a clean address
  await page.goto('/#templates?open=neet-ug');
  await expect(dialog(page).getByRole('heading')).toHaveText('NEET UG 2027');
  await press(page, 'Cancel');
  await expect(page).toHaveURL(/#templates$/);
});

test('an empty term points to templates', async ({ page }) => {
  await page.goto('/#subjects');
  await page.locator('#example-start').click();
  await page.locator('#empty-templates').click();
  await expect(page.locator('h1')).toHaveText('Templates');
});

for (const theme of ['dusk', 'plum']) {
  test(`the template windows fit phones and laptops in ${theme}`, async ({ page }) => {
    test.slow();
    await seed(page, mine(theme));
    for (const width of [360, 390, 720, 1280, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/#templates');
      await page.locator('#tpl-open-neet-ug').click();
      await dialog(page).locator('summary').first().click();
      expect(await fits(page), `preview at ${width}`).toBe(true);
      if (width === 360 || width === 1280) await page.screenshot({ path: `${SHOTS}/template-preview-${theme}-${width}.png` });
      await press(page, 'Cancel');
      await page.locator('#share-template').click();
      await expect(page.locator('#share-size')).not.toBeEmpty();
      expect(await fits(page), `share at ${width}`).toBe(true);
      if (width === 360) await page.screenshot({ path: `${SHOTS}/template-share-${theme}-${width}.png` });
      await press(page, 'Cancel');
    }
  });
}
