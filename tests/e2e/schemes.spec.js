import { test, expect, seed, saved } from './fixtures.js';

// Two subjects sharing the Engineering theory scheme (version 2, so migration 3 adds the schemes)
const subject = (id, name, scores) => ({ id, termId: 'sem1', schemeId: 'eng-theory', name, hue: 0, credits: 3, target: 80, scores, chapters: [] });
const own = () => ({
  version: 2,
  prefs: { theme: 'dusk', termId: 'sem1' },
  terms: [{ id: 'sem1', name: 'Semester 1', kind: 'gpa', target: 8.5 }],
  subjects: [subject('maths', 'Maths', { ise: 16, ie: 15 }), subject('physics', 'Physics', { ise: 12 })],
  example: false,
});

const dialog = page => page.locator('dialog[open]');

test('what-if sliders try marks without saving them', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#subject/maths');
  const result = page.getByTestId('what-if-result');
  // Starts at the marks needed for the target
  await expect(page.locator('#whatif-maths-end')).toHaveValue('49');
  await expect(result).toHaveText('Final 80% · O, meeting your 80% target.');
  await page.locator('#whatif-maths-end').fill('30');
  await expect(result).toHaveText('Final 61% · B+, short of your 80% target.');
  await expect(page.locator('output[for="whatif-maths-end"]')).toHaveText('30 of 60');
  // Keyboard works too
  await page.locator('#whatif-maths-end').press('ArrowRight');
  await expect(page.locator('output[for="whatif-maths-end"]')).toHaveText('31 of 60');
  expect((await saved(page))?.subjects?.[0]?.scores?.end ?? null).toBeNull();
});

test('marks for each grade are listed, highest first', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#subject/maths');
  const rows = page.getByTestId('grade-list').locator('li');
  await expect(rows.first()).toHaveText(/O\s*80%\s*49 of 60 in End sem/);
  await expect(rows.nth(1)).toHaveText(/A\+\s*75%\s*44 of 60 in End sem/);
  await expect(rows).toHaveCount(8);
});

test('editing a shared scheme from a subject changes only that subject by default', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#subject/maths');
  await page.locator('#scheme-of-maths').click();
  await expect(dialog(page)).toContainText('Physics also uses this scheme');
  // Adding up the exams needs no formula, so its box stays out of the way
  await expect(dialog(page).locator('#formula-field')).toBeHidden();
  await dialog(page).locator('#add-part').click();
  await dialog(page).locator('#scheme-part-3-name').fill('Viva');
  await dialog(page).locator('#scheme-part-3-max').fill('25');
  await dialog(page).locator('#scheme-part-3-weight').fill('25');
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.toast').first()).toContainText('Saved Engineering theory (Maths) for Maths');

  await expect(page.locator('#score-maths-ise')).toHaveValue('16');
  await page.locator('input[id^="score-maths-"]').last().fill('20');
  await page.locator('input[id^="score-maths-"]').last().press('Enter');
  const state = await saved(page);
  const maths = state.subjects.find(item => item.id === 'maths');
  const physics = state.subjects.find(item => item.id === 'physics');
  expect(physics.schemeId).toBe('eng-theory');
  const scheme = state.schemes.find(item => item.id === maths.schemeId);
  expect(scheme.name).toBe('Engineering theory (Maths)');
  expect(scheme.parts.map(item => [item.name, item.max, item.weight])).toEqual([['ISE', 20, 20], ['IE', 20, 20], ['End sem', 60, 60], ['Viva', 25, 25]]);
  expect(Object.values(maths.scores)).toEqual([16, 15, 20]);
  expect(state.schemes.find(item => item.id === 'eng-theory').parts).toHaveLength(3);
});

test('a scheme can use a formula, checked as you type', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#subject/maths');
  await page.locator('#scheme-of-maths').click();
  await dialog(page).getByLabel('Use a formula').check();
  // The formula starts out adding up the exams, which gives the same result
  await expect(dialog(page).locator('#scheme-formula')).toHaveValue('0.2*ISE + 0.2*IE + 0.6*End');
  await expect(dialog(page).locator('#scheme-formula-check')).toHaveText('Works. Full marks in every exam gives 100%.');
  await dialog(page).locator('#scheme-formula').fill('0.2*ISE + 0.2*IE + 0.6*Viva');
  await expect(dialog(page).locator('#scheme-formula-check')).toContainText('"viva", which isn\'t one of this scheme\'s parts');
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(dialog(page).locator('#scheme-formula-error')).toBeVisible();
  // Best of the two internal exams, then End sem
  await dialog(page).locator('#scheme-formula').fill('0.4*max(ISE, IE) + 0.6*End');
  await dialog(page).locator('#scheme-only-this').uncheck();
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(dialog(page)).toHaveCount(0);
  // 0.4 × 80% = 32%; 80% needs 48 / 0.6 = 80% of End sem → 48 of 60
  await expect(page.getByTestId('marks-needed')).toHaveText('48 of 60 needed in End sem for 80%.');
  const scheme = (await saved(page)).schemes.find(item => item.id === 'eng-theory');
  expect(scheme.mode).toBe('formula');
});

test('the editor explains mistakes next to the field', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#exams');
  await page.locator('#new-scheme').click();
  await dialog(page).getByRole('button', { name: 'Add scheme' }).click();
  await expect(dialog(page).locator('#scheme-name-error')).toHaveText('Give the scheme a name.');
  await expect(dialog(page).locator('#scheme-name')).toBeFocused();
  await dialog(page).locator('#scheme-name').fill('Theory with viva');
  await dialog(page).locator('#scheme-part-0-max').fill('0');
  await dialog(page).getByRole('button', { name: 'Add scheme' }).click();
  await expect(dialog(page).locator('#scheme-part-0-max-error')).toHaveText('Enter marks from 1 to 1000.');
  await dialog(page).locator('#scheme-part-0-max').fill('20');
  // Removing exams keeps at least one
  await dialog(page).getByRole('button', { name: 'Remove exam 3' }).click();
  await dialog(page).getByRole('button', { name: 'Remove exam 2' }).click();
  await expect(dialog(page).getByRole('button', { name: 'Remove exam 1' })).toBeDisabled();
  await dialog(page).getByRole('button', { name: 'Add scheme' }).click();
  await expect(page.locator('.scheme-item', { hasText: 'Theory with viva' })).toContainText('Coursework · not used');
});

test('a scheme in use cannot be deleted; an unused one can', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#exams');
  await page.locator('#edit-scheme-eng-theory').click();
  await dialog(page).getByRole('button', { name: 'Delete scheme' }).click();
  await expect(dialog(page).locator('.dialog-error')).toHaveText('Maths and Physics use this scheme. Choose another scheme for them first, in Edit subject.');
  await dialog(page).getByRole('button', { name: 'Cancel' }).click();

  await page.locator('#edit-scheme-school').click();
  await dialog(page).getByRole('button', { name: 'Delete scheme' }).click();
  await expect(page.locator('#edit-scheme-school')).toHaveCount(0);
  await page.locator('.toast-undo').first().click();
  await expect(page.locator('#edit-scheme-school')).toHaveCount(1);
});
