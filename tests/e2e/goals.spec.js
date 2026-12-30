import { test, expect, seed, saved } from './fixtures.js';
import { exampleState } from '../engineering-state.js';

// A GPA term with a goal of 8.5: Maths has two marks (dated), Physics has none
const subject = (id, name, target, scores = {}, scoreDates = {}) => ({ id, termId: 'sem1', schemeId: 'eng-theory', name, hue: 0, credits: 3, target, scores, scoreDates, chapters: [] });
const own = () => ({
  version: 3,
  prefs: { theme: 'dusk', termId: 'sem1', hideScores: false },
  terms: [{ id: 'sem1', name: 'Semester 1', kind: 'gpa', target: 8.5 }],
  subjects: [
    subject('maths', 'Maths', 80, { ise: 16, ie: 15 }, { ise: '2026-08-28', ie: '2026-09-25' }),
    subject('physics', 'Physics', 75),
  ],
  example: false,
});
// Migration 3 fills in the schemes when they're missing
const withSchemes = state => ({ ...state, version: 2 });

const row = (page, id) => page.locator(`[data-testid="goal-row"][data-id="${id}"]`);

test('a GPA goal is shared out as a % to aim for in each subject', async ({ page }) => {
  await seed(page, withSchemes(own()));
  await page.goto('/#goals');
  await expect(page.getByTestId('goal-headline')).toHaveText('Aim for 75% or more in each subject still open. That gives 9 SGPA.');
  await expect(row(page, 'maths')).toContainText('Aim for 75% (A+). 44 of 60 needed in End sem for 75%.');
  await expect(row(page, 'maths')).toContainText('Now 77.5% · A+ · Target 80% → 75%');
  await expect(row(page, 'physics')).toContainText('Aim for 75% (A+).');

  // Only Maths's target changes (80 → 75): one click sets it, and Undo puts it back
  await page.locator('#apply-targets').click();
  await expect(page.locator('.toast').first()).toContainText('Set 1 subject target');
  expect((await saved(page)).subjects.find(item => item.id === 'maths').target).toBe(75);
  await expect(page.getByTestId('targets-match')).toBeVisible();
  await expect(page.locator('#apply-targets')).toHaveCount(0);
  await page.locator('.toast-undo').first().click();
  await expect(page.locator('#apply-targets')).toBeVisible();
});

test('changing the goal changes the plan, and a goal above 10 is refused', async ({ page }) => {
  await seed(page, withSchemes(own()));
  await page.goto('/#goals');
  await page.locator('#goal-target').fill('9.5');
  await page.locator('#goal-target').press('Enter');
  await expect(page.getByTestId('goal-headline')).toHaveText('Aim for 80% or more in each subject still open. That gives 10 SGPA.');
  expect((await saved(page)).terms[0].target).toBe(9.5);

  await page.locator('#goal-target').fill('10.5');
  await page.locator('#goal-target').press('Enter');
  await expect(page.locator('#goal-target-error')).toHaveText('Enter a goal from 0 to 10.');
  expect((await saved(page)).terms[0].target).toBe(9.5);
});

test('a goal that can no longer be reached says the most still possible', async ({ page }) => {
  const state = withSchemes(own());
  state.subjects = [subject('maths', 'Maths', 80, { ise: 2, ie: 3 })];
  await seed(page, state);
  await page.goto('/#goals');
  await expect(page.getByTestId('goal-headline')).toHaveText('8.5 SGPA is out of reach now. The most still possible is 7 SGPA.');
  await expect(row(page, 'maths')).toContainText('Can reach at most 65%');
});

test('the trend chart shows marks by date, with a tooltip and a table', async ({ page }) => {
  await seed(page, withSchemes(own()));
  await page.goto('/#goals');
  const plot = page.locator('.trend-plot');
  await expect(plot.locator('.trend-dot')).toHaveCount(2);
  await expect(plot.locator('.trend-value')).toHaveText('77.5%');
  // The tooltip only appears when asked for
  await expect(plot.locator('.trend-tip')).toBeHidden();
  await plot.scrollIntoViewIfNeeded();

  // Keyboard: focusing a point shows its value
  await plot.locator('.trend-hit').first().focus();
  await expect(plot.locator('.trend-tip')).toBeVisible();
  await expect(plot.locator('.trend-tip strong')).toHaveText('80%');
  await expect(plot.locator('.trend-tip span')).toContainText('Overall · 28 Aug');
  // Pointer: the crosshair snaps to the nearest date
  const box = await plot.locator('svg').boundingBox();
  await plot.locator('.trend-hit').first().blur();
  await expect(plot.locator('.trend-tip')).toBeHidden();
  await page.mouse.move(box.x + box.width - 20, box.y + box.height / 2);
  await expect(plot.locator('.trend-tip strong')).toHaveText('77.5%');
  await page.mouse.move(0, 0);
  await expect(plot.locator('.trend-tip')).toBeHidden();

  await page.getByText('Show as a table').click();
  await expect(page.locator('.trend-table tbody tr')).toHaveCount(2);
  await expect(page.locator('.trend-table tbody tr').first()).toContainText('80%');

  // One subject at a time; a subject with no marks says how the chart fills
  await page.locator('#trend-choice').selectOption({ label: 'Maths' });
  await expect(plot.locator('.trend-dot')).toHaveCount(2);
  await expect(page.locator('.trend-plot .trend-axis', { hasText: 'Target 80%' })).toBeVisible();
  await page.locator('#trend-choice').selectOption({ label: 'Physics' });
  await expect(page.getByTestId('trend-empty')).toBeVisible();
});

test('a new mark shows up in the trend with today’s date', async ({ page }) => {
  await seed(page, withSchemes(own()));
  await page.goto('/#subject/physics');
  await page.locator('#score-physics-ise').fill('18');
  await page.locator('#score-physics-ise').press('Enter');
  await page.goto('/#goals');
  await page.locator('#trend-choice').selectOption({ label: 'Physics' });
  await expect(page.locator('.trend-plot .trend-dot')).toHaveCount(1);
  await expect(page.locator('.trend-plot .trend-value')).toHaveText('90%');
});

test('the Goals page works for a GPA term and for the online degree', async ({ page }) => {
  await seed(page, exampleState());
  await page.goto('/#goals');
  await expect(page.getByTestId('goal-headline')).toContainText('SGPA');
  await expect(page.locator('[data-testid="goal-row"]')).toHaveCount(5);
  await expect(page.locator('.trend-plot svg')).toBeVisible();
  await page.locator('#term-select').selectOption({ label: 'Online degree' });
  await expect(page.locator('[data-testid="goal-row"]')).toHaveCount(4);
});

test('without credits every subject counts equally; once some have them, the rest are left out and named', async ({ page }) => {
  const state = own();
  state.subjects[1].scores = { ise: 10, ie: 10 };
  for (const item of state.subjects) item.credits = null;
  await seed(page, withSchemes(state));
  await page.goto('/#exams');
  const summary = page.getByTestId('term-summary');
  await expect(summary).toContainText('From 2 of 2 subjects with marks, each counting equally.');
  // Maths is at 77.5% (9 points) and Physics at 50%
  await page.goto('/#goals');
  await expect(page.getByTestId('goal-row')).toHaveCount(2);
  await expect(page.getByTestId('goal-skipped')).toHaveCount(0);

  await page.goto('/#subject/maths');
  await page.locator('#edit-subject').click();
  await page.locator('dialog[open]').getByLabel('Credits').fill('4');
  await page.locator('dialog[open]').getByRole('button', { name: 'Save' }).click();
  await page.goto('/#exams');
  await expect(summary).toContainText('From 1 of 2 subjects with marks, weighted by credits. Physics has no credits, so it isn’t counted.');
  await page.goto('/#goals');
  await expect(page.getByTestId('goal-row')).toHaveCount(1);
  await expect(page.getByTestId('goal-skipped')).toHaveText('Physics has no credits, so it isn’t counted.');
  await page.goto('/#reports');
  await expect(page.getByTestId('report-skipped')).toHaveText('Physics has no credits, so it isn’t counted.');
});
