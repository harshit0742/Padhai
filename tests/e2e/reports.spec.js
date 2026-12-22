import { test, expect, seed, saved } from './fixtures.js';
import { exampleState } from '../../js/features/example.js';

// Wednesday 16 December 2026: this week is 14–20 December
const NOW = new Date('2026-12-16T10:00:00');
const own = (extra = {}) => ({ ...exampleState(NOW), example: false, ...extra });
const rowFor = (page, name) => page.getByTestId('report-row').filter({ hasText: name });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

test('this week’s report: topics finished, tasks done, focus time and marks by subject', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#reports');
  await expect(page.locator('#report-title')).toHaveText('Semester 1 · 14–20 December 2026');
  await expect(page.getByTestId('report-topics')).toContainText('5');
  await expect(page.getByTestId('report-tasks')).toContainText('1');
  await expect(page.getByTestId('report-overall')).toContainText('SGPA so far');
  await expect(page.getByTestId('report-row')).toHaveCount(5);
  await expect(rowFor(page, 'Engineering Mathematics-I').locator('td').first()).toHaveText('3');
  await expect(rowFor(page, 'Engineering Mathematics-I')).toContainText('77.5% · A+');
  await expect(page.getByTestId('report-topic')).toHaveCount(5);
  await expect(page.getByTestId('report-topic').first()).toContainText('Today');
  // No next week to look at yet
  await expect(page.locator('#report-next')).toBeDisabled();
  await expect(page.locator('#report-this')).toBeDisabled();
});

test('finishing a topic shows up in this week’s report with today’s date', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#subject/ex-maths');
  await page.locator('#status-ex-maths-c3-t1').selectOption('done');
  const topic = (await saved(page)).subjects[0].chapters[2].topics[0];
  expect(topic).toMatchObject({ status: 'done', doneAt: '2026-12-16' });
  await page.goto('/#reports');
  await expect(page.getByTestId('report-topics')).toContainText('6');
  await expect(page.getByTestId('report-topic').filter({ hasText: 'Rank of a matrix' })).toContainText('Today');
  // Changing its status again clears the date, so it leaves the report
  await page.goto('/#subject/ex-maths');
  await page.locator('#status-ex-maths-c3-t1').selectOption('revise');
  expect((await saved(page)).subjects[0].chapters[2].topics[0].doneAt).toBeNull();
});

test('earlier weeks, the whole term, and printing', async ({ page }) => {
  await seed(page, own());
  await page.addInitScript(() => {
    window.print = () => {
      window.printed = (window.printed ?? 0) + 1;
    };
  });
  await page.goto('/#reports');
  await page.locator('#report-prev').click();
  await expect(page.locator('#report-title')).toHaveText('Semester 1 · 7–13 December 2026');
  await expect(page.locator('#report-prev')).toBeFocused();
  await expect(page.getByTestId('report-topics')).toContainText('4');
  await expect(page.locator('#report-next')).toBeEnabled();
  await page.locator('#report-next').click();
  await expect(page.locator('#report-title')).toHaveText('Semester 1 · 14–20 December 2026');

  await page.locator('#report-prev').click();
  await page.locator('#report-prev').click();
  await page.locator('#report-prev').click();
  await expect(page.getByTestId('report-no-topics')).toBeVisible();
  await expect(page.getByTestId('report-focus')).toContainText('0 min');
  await page.locator('#report-this').click();
  await expect(page.locator('#report-title')).toHaveText('Semester 1 · 14–20 December 2026');

  await page.locator('#report-term').click();
  await expect(page.locator('#report-title')).toHaveText('Semester 1 · whole term');
  await expect(page.getByTestId('report-topics')).toContainText('11');
  await expect(page.getByTestId('report-topic')).toHaveCount(0);

  await page.locator('#print-report').click();
  expect(await page.evaluate(() => window.printed)).toBe(1);
});

test('a term with no subjects says how to start', async ({ page }) => {
  const state = own();
  state.terms.push({ id: 'empty', name: 'Semester 2', kind: 'gpa', target: 8 });
  state.prefs.termId = 'empty';
  await seed(page, state);
  await page.goto('/#reports');
  await expect(page.getByTestId('reports-empty')).toContainText('Semester 2 has no subjects yet.');
  await expect(page.locator('#print-report')).toHaveCount(0);
});

test('outside text in a report is shown as text', async ({ page }) => {
  const state = own();
  state.subjects[0].name = '<img src=x onerror=alert(1)>Maths';
  state.subjects[0].chapters[0].topics[0].title = '<b>Roots</b>';
  await seed(page, state);
  await page.goto('/#reports');
  await expect(rowFor(page, '<img src=x onerror=alert(1)>Maths')).toHaveCount(1);
  await expect(page.locator('.page-content img')).toHaveCount(0);
  await expect(page.getByTestId('report-topic').filter({ hasText: '<b>Roots</b>' })).toHaveCount(1);
});

test('v1’s report sections: summary, score trend graph, syllabus bars and recent activity', async ({ page }) => {
  await seed(page, own({ prefs: { ...exampleState(NOW).prefs, name: 'Harshit' } }));
  await page.goto('/#reports');
  const summary = page.getByTestId('report-summary');
  await expect(summary).toContainText('Harshit, Semester 1, 16 December 2026');
  await expect(summary).toContainText(/\d+ of \d+ topics done, heading for [\d.]+ SGPA\./);
  await expect(page.locator('.trend-plot svg')).toBeVisible();
  const bars = page.getByTestId('report-completion').getByRole('progressbar');
  await expect(bars).toHaveCount(5);
  await expect(bars.first()).toHaveAttribute('aria-valuenow', '30');
  const activity = page.getByTestId('activity-row');
  await expect(activity).toHaveCount(10);
  await expect(activity.first()).toContainText('Today');
  // Hide scores blurs the "heading for" figure too
  await page.evaluate(() => document.body.classList.add('hide-scores'));
  await expect(summary.locator('.score')).toHaveCSS('filter', /blur/);
});
