import { test, expect, seed, saved } from './fixtures.js';
import { exampleState } from '../engineering-state.js';

// A save of your own: one engineering subject with no marks yet (version 2, so migration 3 runs)
const own = (extra = {}) => ({
  version: 2,
  prefs: { theme: 'dusk', termId: 'sem1' },
  terms: [{ id: 'sem1', name: 'Semester 1', kind: 'gpa', target: 8.5 }],
  subjects: [{ id: 'maths', termId: 'sem1', schemeId: null, name: 'Maths', hue: 0, credits: 3, target: 80, scores: {}, chapters: [] }],
  example: false,
  ...extra,
});

const mark = (page, part) => page.locator(`#score-maths-${part}`);

test('marks typed on the subject page give the marks still needed (the worked example)', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#subject/maths');
  await expect(page.getByTestId('marks-now')).toContainText('–');
  await mark(page, 'ise').fill('16');
  await mark(page, 'ise').press('Tab');
  await expect(page.locator('.toast').first()).toContainText('Saved ISE');
  await mark(page, 'ie').fill('15');
  await mark(page, 'ie').press('Enter');
  await expect(page.getByTestId('marks-needed')).toHaveText('49 of 60 needed in End sem for 80%.');
  // The line has room above it, instead of touching the boxes
  const [box, line] = [await page.getByTestId('marks-secured').boundingBox(), await page.getByTestId('marks-needed').boundingBox()];
  expect(line.y - (box.y + box.height)).toBeGreaterThanOrEqual(10);
  await expect(page.getByTestId('marks-now')).toContainText('77.5% · A+');
  await expect(page.getByTestId('marks-secured')).toContainText('31%');
  await expect(page.getByTestId('marks-best')).toContainText('91%');

  const state = await saved(page);
  expect(state.version).toBeGreaterThanOrEqual(3);
  expect(state.subjects[0].schemeId).toBe('eng-theory');
  expect(state.subjects[0].scores).toEqual({ ise: 16, ie: 15 });
  expect(state.subjects[0].scoreDates.ise).toMatch(/^\d{4}-\d{2}-\d{2}$/);

  // The final mark completes the subject
  await mark(page, 'end').fill('50');
  await mark(page, 'end').press('Enter');
  await expect(page.getByTestId('marks-now')).toContainText('Final');
  await expect(page.getByTestId('marks-now')).toContainText('81% · O');
  await expect(page.getByTestId('marks-needed')).toHaveText('Your 80% target is secured.');
});

// Leaving a mark box saves it and redraws the page. The redraw used to replace the box being
// pressed halfway through the press, so the first tap on it was lost.
const typeOnFirstPress = async (page, press) => {
  await seed(page, own());
  await page.goto('/#subject/maths');
  await press(mark(page, 'ise'));
  await page.keyboard.type('16');
  await press(mark(page, 'ie'));
  await expect(mark(page, 'ie')).toBeFocused();
  await expect(mark(page, 'ise')).toHaveValue('16');
  await expect(page.getByTestId('marks-secured')).toContainText('16%');
  await page.keyboard.type('15');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('marks-needed')).toHaveText('49 of 60 needed in End sem for 80%.');
  expect((await saved(page)).subjects[0].scores).toEqual({ ise: 16, ie: 15 });
};

test('a redraw while a mark is being typed saves it and shows the saved value', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#subject/maths');
  await mark(page, 'ise').click();
  await page.keyboard.type('16');
  // Something else redraws the page, such as a sync finishing
  await page.evaluate(() => window.dispatchEvent(new Event('padhai:redraw')));
  await expect(mark(page, 'ise')).toHaveValue('16');
  await expect(mark(page, 'ise')).toBeFocused();
  await expect(page.getByTestId('marks-secured')).toContainText('16%');
  expect((await saved(page)).subjects[0].scores).toEqual({ ise: 16 });
});

test('one click moves from a mark just typed to the next box', async ({ page }) => {
  await typeOnFirstPress(page, box => box.click());
});

test('Tab moves from a mark just typed to the next box', async ({ page }) => {
  let first = true;
  await typeOnFirstPress(page, async box => {
    if (first) await box.focus();
    else await page.keyboard.press('Tab');
    first = false;
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('one tap moves from a mark just typed to the next box', async ({ page }) => {
    await typeOnFirstPress(page, box => box.tap());
  });
});

test('a button works on the first press after typing a mark', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#subject/maths');
  await mark(page, 'ise').click();
  await page.keyboard.type('16');
  await page.locator('#edit-subject').click();
  await expect(page.locator('dialog[open]')).toBeVisible();
  expect((await saved(page)).subjects[0].scores).toEqual({ ise: 16 });
});

test('a mark above the maximum is capped, and a blank mark is cleared', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#subject/maths');
  await mark(page, 'ise').fill('25');
  await mark(page, 'ise').press('Enter');
  await expect(page.locator('.toast').first()).toContainText('ISE is out of 20, so it’s saved as 20');
  await expect(mark(page, 'ise')).toHaveValue('20');
  expect((await saved(page)).subjects[0].scores.ise).toBe(20);

  await mark(page, 'ise').fill('');
  await mark(page, 'ise').press('Enter');
  await expect(page.locator('.toast', { hasText: 'Cleared ISE' })).toBeVisible();
  expect((await saved(page)).subjects[0].scores).toEqual({});
});

test('a negative mark is refused with a message', async ({ page }) => {
  await seed(page, own({ subjects: [{ ...own().subjects[0], scores: { ise: 12 } }] }));
  await page.goto('/#subject/maths');
  await mark(page, 'ise').fill('-3');
  await mark(page, 'ise').press('Enter');
  await expect(page.locator('.toast').first()).toContainText('Enter ISE marks from 0 to 20, or leave it blank.');
  await expect(mark(page, 'ise')).toHaveValue('12');
  expect((await saved(page)).subjects[0].scores.ise).toBe(12);
});

test('an out-of-reach target says what is still possible', async ({ page }) => {
  await seed(page, own({ subjects: [{ ...own().subjects[0], scores: { ise: 2, ie: 3 } }] }));
  await page.goto('/#subject/maths');
  await expect(page.getByTestId('marks-needed')).toHaveText('80% is out of reach now. Up to 65% is still possible.');
});

test('the Exams page shows every subject in the term and the SGPA so far', async ({ page }) => {
  await seed(page, exampleState());
  await page.goto('/#exams');
  await expect(page.locator('h1')).toHaveText('Exams & Grades');
  await expect(page.locator('.exam-subject')).toHaveCount(5);
  await expect(page.getByTestId('marks-ex-maths').getByTestId('marks-needed')).toHaveText('49 of 60 needed in End sem for 80%.');
  await expect(page.getByTestId('term-summary')).toContainText('SGPA so far');
  const before = await page.getByTestId('term-summary').locator('.term-figure').textContent();

  // Typing a mark here saves it and changes the SGPA
  await page.locator('#score-ex-physics-ie').fill('20');
  await page.locator('#score-ex-physics-ie').press('Enter');
  await expect(page.getByTestId('term-summary').locator('.term-figure')).not.toHaveText(before);
  expect((await saved(page)).subjects.find(subject => subject.id === 'ex-physics').scores.ie).toBe(20);

  // The online degree uses the IIT Madras formula
  await page.locator('#term-select').selectOption({ label: 'Online degree' });
  await expect(page.locator('.exam-subject')).toHaveCount(4);
  await expect(page.getByTestId('marks-ex-mds')).toContainText('IIT Madras BS');
});

test('subject cards show the mark so far, and the dialog changes the marking scheme', async ({ page }) => {
  await seed(page, own({ subjects: [{ ...own().subjects[0], scores: { ise: 16, ie: 15 } }] }));
  await page.goto('/#subjects');
  await expect(page.getByTestId('subject-score')).toHaveText('Now 77.5% · A+');
  await page.locator('#edit-subject-maths').click();
  await page.locator('dialog[open]').getByLabel('Marking scheme').selectOption({ label: 'Engineering with practicals (150)' });
  await page.locator('dialog[open]').getByRole('button', { name: 'Save' }).click();
  expect((await saved(page)).subjects[0].schemeId).toBe('eng-150');
  await page.goto('/#subject/maths');
  await expect(page.locator('#score-maths-prac')).toBeVisible();
  // Marks already entered stay
  await expect(mark(page, 'ise')).toHaveValue('16');
});

test('hide scores blurs marks until focused, and is remembered', async ({ page }) => {
  await page.goto('/#settings');
  await page.locator('#hide-scores').check();
  await expect(page.locator('body')).toHaveClass(/hide-scores/);
  expect((await saved(page)).prefs.hideScores).toBe(true);

  await page.goto('/#exams');
  const figure = page.getByTestId('term-summary').locator('.term-figure');
  await page.mouse.move(0, 0);
  await expect(figure).toHaveCSS('filter', /blur/);
  const input = page.locator('#score-ex-maths-work');
  await input.focus();
  await expect(page.getByTestId('marks-ex-maths').locator('.stat-value .score').first()).toHaveCSS('filter', 'none');

  await page.reload();
  await expect(page.locator('body')).toHaveClass(/hide-scores/);
  await page.goto('/#settings');
  await page.locator('#hide-scores').uncheck();
  await expect(page.locator('body')).not.toHaveClass(/hide-scores/);
});

test('Exams & Grades: Upcoming shows exam cards with a countdown, and Trends shows the chart', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-16T10:00:00'));
  await page.goto('/#exams');
  await expect(page.locator('#exams-tab-scores')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#exams-tab-upcoming').click();
  const card = page.getByTestId('exam-card').first();
  await expect(card).toContainText('Science midterm');
  await expect(card).toContainText('In 3 days');
  await page.locator('#add-exam').click();
  await expect(page.locator('dialog[open]').getByRole('radio', { name: 'Exam' })).toBeChecked();
  await page.keyboard.press('Escape');
  await page.locator('#exams-tab-trends').click();
  await expect(page.locator('.trend-plot svg')).toBeVisible();
});
