import { test, expect, seed, saved } from './fixtures.js';

// Every test here runs on Wednesday 16 December 2026 at 10 am, so nothing depends on today's weekday
const NOW = new Date('2026-12-16T10:00:00');
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

const task = (id, values = {}) => ({ id, title: id, subjectId: null, scope: 'day', date: '2026-12-16', kind: 'task', star: 0, repeat: null, remind: null, done: false, doneAt: null, series: null, ...values });
export const own = (tasks = []) => ({
  version: 2,
  prefs: { theme: 'dusk', termId: 'sem1' },
  terms: [{ id: 'sem1', name: 'Semester 1', kind: 'gpa', target: 8.5 }],
  subjects: [
    { id: 'maths', termId: 'sem1', schemeId: 'eng-theory', name: 'Maths', hue: 0, credits: 3, target: 80, scores: {}, chapters: [] },
    { id: 'physics', termId: 'sem1', schemeId: 'eng-theory', name: 'Physics', hue: 3, credits: 3, target: 75, scores: {}, chapters: [] },
  ],
  example: false,
  tasks,
});

const rows = page => page.locator('main [data-testid="task-row"]');
const row = (page, title) => rows(page).filter({ hasText: title });
const dialog = page => page.locator('dialog[open]');

test('tabs: Today, This week and This month each show their tasks', async ({ page }) => {
  await seed(page, own([
    task('Revise integrals'),
    task('Lab journal', { date: '2026-12-18' }),
    task('Chemistry sheet', { scope: 'week', date: '2026-12-14' }),
    task('Finish Matrices', { scope: 'month', date: '2026-12-01' }),
    task('Next month', { date: '2027-01-05' }),
  ]));
  await page.goto('/#tasks');
  await expect(rows(page)).toHaveText([/Revise integrals/]);
  await expect(page.locator('#tab-today')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#tab-week').click();
  await expect(rows(page)).toHaveText([/Revise integrals/, /Lab journal/, /Chemistry sheet/]);
  await expect(row(page, 'Lab journal')).toContainText('Fri, 18 Dec');
  await page.locator('#tab-month').click();
  await expect(rows(page)).toHaveCount(4);
  await expect(row(page, 'Finish Matrices')).toContainText('This month');
});

test('add a task, with a message when the name is missing', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#tasks');
  await expect(page.getByTestId('tasks-empty')).toBeVisible();
  await page.locator('#add-task').click();
  await dialog(page).getByRole('button', { name: 'Add task' }).click();
  await expect(dialog(page).locator('#task-title-error')).toHaveText('Give the task a name.');
  await dialog(page).getByLabel('What needs doing').fill('Solve 10 problems on maxima and minima');
  await dialog(page).getByLabel('Subject').selectOption({ label: 'Maths' });
  await dialog(page).getByLabel('Priority').selectOption('2');
  await dialog(page).getByRole('button', { name: 'Add task' }).click();
  await expect(page.locator('.toast').first()).toContainText('Added Solve 10 problems');
  await expect(row(page, 'Solve 10 problems')).toContainText('Maths');
  const [saved1] = (await saved(page)).tasks;
  expect(saved1).toMatchObject({ title: 'Solve 10 problems on maxima and minima', subjectId: 'maths', scope: 'day', date: '2026-12-16', star: 2, done: false });
});

test('an exam is on one day, and a week task is saved as its week', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#tasks');
  await page.locator('#add-task').click();
  await dialog(page).getByLabel('What needs doing').fill('Maths IE');
  await dialog(page).locator('.segment', { hasText: 'Exam' }).click();
  await expect(dialog(page).locator('#task-scope-field')).toBeHidden();
  await expect(dialog(page).locator('#task-repeat-field')).toBeHidden();
  await dialog(page).getByLabel('Date').fill('2026-12-22');
  await dialog(page).getByRole('button', { name: 'Add task' }).click();

  await page.locator('#tab-week').click();
  await page.locator('#add-task').click();
  // From This week, a new task starts as a week task
  await expect(dialog(page).locator('input[name=scope][value=week]')).toBeChecked();
  await expect(dialog(page).locator('#task-date-label')).toHaveText('Any day in that week');
  await dialog(page).getByLabel('What needs doing').fill('Chemistry sheet');
  await dialog(page).getByRole('button', { name: 'Add task' }).click();
  const tasks = (await saved(page)).tasks;
  expect(tasks.map(item => [item.title, item.kind, item.scope, item.date])).toEqual([
    ['Maths IE', 'exam', 'day', '2026-12-22'],
    ['Chemistry sheet', 'task', 'week', '2026-12-14'],
  ]);
});

test('ticking a daily task off brings back the next one tomorrow', async ({ page }) => {
  await seed(page, own([task('Practise Python', { repeat: 'daily' })]));
  await page.goto('/#tasks');
  await row(page, 'Practise Python').getByRole('checkbox').check();
  await expect(page.locator('.toast').first()).toContainText('Done: Practise Python');
  await expect(page.getByTestId('tasks-done')).toContainText('Practise Python');
  await page.locator('#tab-week').click();
  await expect(page.getByTestId('tasks-open')).toContainText('Tomorrow');
  const tasks = (await saved(page)).tasks;
  expect(tasks.map(item => [item.date, item.done, item.series])).toEqual([['2026-12-16', true, 'Practise Python'], ['2026-12-17', false, 'Practise Python']]);
  expect(tasks[0].doneAt).toBe('2026-12-16');
});

test('an overdue task moves to tomorrow with one tap', async ({ page }) => {
  await seed(page, own([task('Submit BEE assignment', { date: '2026-12-14', star: 2 })]));
  await page.goto('/#tasks');
  await expect(page.getByTestId('tasks-overdue')).toContainText('Was due Mon, 14 Dec');
  await page.getByRole('button', { name: 'Move to tomorrow' }).click();
  await expect(page.locator('.toast').first()).toContainText('Moved to tomorrow: Submit BEE assignment');
  await expect(page.getByTestId('tasks-empty')).toBeVisible();
  await page.locator('#tab-week').click();
  await expect(row(page, 'Submit BEE assignment')).toContainText('Tomorrow');
  expect((await saved(page)).tasks[0]).toMatchObject({ date: '2026-12-17', star: 2 });
});

test('the star cycles through 0 to 3, and editing and deleting work with undo', async ({ page }) => {
  await seed(page, own([task('Read ahead')]));
  await page.goto('/#tasks');
  const star = page.locator('#task-star-Read\\ ahead');
  await expect(star).toHaveAttribute('aria-label', /Priority 0 of 3/);
  await star.click();
  await expect(page.locator('#task-star-Read\\ ahead')).toHaveAttribute('aria-label', /Priority 1 of 3/);
  expect((await saved(page)).tasks[0].star).toBe(1);

  await page.getByRole('button', { name: 'Edit Read ahead' }).click();
  await dialog(page).getByLabel('What needs doing').fill('Read two chapters ahead');
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(row(page, 'Read two chapters ahead')).toBeVisible();

  await page.getByRole('button', { name: 'Edit Read two chapters ahead' }).click();
  await dialog(page).getByRole('button', { name: 'Delete task' }).click();
  await expect(rows(page)).toHaveCount(0);
  await page.locator('.toast-undo').first().click();
  await expect(rows(page)).toHaveCount(1);
});

test('the subject filter narrows the list', async ({ page }) => {
  await seed(page, own([task('Maths work', { subjectId: 'maths' }), task('Physics work', { subjectId: 'physics' }), task('Laundry')]));
  await page.goto('/#tasks');
  await page.locator('#task-filter').selectOption({ label: 'Physics' });
  await expect(rows(page)).toHaveText([/Physics work/]);
  await page.locator('#task-filter').selectOption({ label: 'No subject' });
  await expect(rows(page)).toHaveText([/Laundry/]);
});

test('the + button adds a task from any page, for the subject you are on', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#subject/physics');
  await page.locator('#quick-add').click();
  // v1's Add something menu
  await expect(page.locator('#add-menu')).toBeVisible();
  await page.locator('#add-menu-task').click();
  await expect(page.locator('#add-menu')).toHaveCount(0);
  await expect(dialog(page).getByLabel('Subject')).toHaveValue('physics');
  await dialog(page).getByLabel('What needs doing').fill('Finish the lab journal');
  await dialog(page).getByRole('button', { name: 'Add task' }).click();
  expect((await saved(page)).tasks[0]).toMatchObject({ title: 'Finish the lab journal', subjectId: 'physics' });
});

test('on a phone, the floating + adds a task', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await seed(page, own());
  await page.goto('/#tasks');
  await page.locator('#fab').click();
  await page.locator('#add-menu-task').click();
  await expect(dialog(page).getByRole('heading', { name: 'Add task' })).toBeVisible();
});

test('a task due yesterday says so in lower case', async ({ page }) => {
  await seed(page, own([task('Submit BEE assignment', { date: '2026-12-15' })]));
  await page.goto('/#tasks');
  await expect(page.getByTestId('tasks-overdue')).toContainText('Was due yesterday');
});

test('quick add puts a task in the tab you are on, and Move to today brings overdue tasks in', async ({ page }) => {
  await seed(page, own([task('Old reading', { date: '2026-12-10' }), task('Last week’s sheet', { scope: 'week', date: '2026-12-07' })]));
  await page.goto('/#tasks');
  await page.locator('#task-quick-title').fill('Revise Gauss-Seidel');
  await page.locator('#task-quick-title').press('Enter');
  await expect(page.locator('.toast').first()).toContainText('Added');
  await expect(page.locator('#task-quick-title')).toBeFocused();
  expect((await saved(page)).tasks.at(-1)).toMatchObject({ title: 'Revise Gauss-Seidel', scope: 'day', date: '2026-12-16' });

  await page.locator('#tab-week').click();
  await page.locator('#task-quick-title').fill('Finish lab journal');
  await page.locator('#task-quick-title').press('Enter');
  expect((await saved(page)).tasks.at(-1)).toMatchObject({ title: 'Finish lab journal', scope: 'week', date: '2026-12-14' });

  // An empty quick add does nothing
  await page.locator('#task-quick-title').press('Enter');
  expect((await saved(page)).tasks).toHaveLength(4);

  await expect(page.getByTestId('tasks-overdue').getByTestId('task-row')).toHaveCount(2);
  await page.locator('#carry-today').click();
  await expect(page.locator('.toast', { hasText: 'Moved 2 tasks to today' })).toBeVisible();
  await expect(page.getByTestId('tasks-overdue')).toHaveCount(0);
  const moved = (await saved(page)).tasks.filter(item => ['Old reading', 'Last week’s sheet'].includes(item.id));
  expect(moved.map(item => [item.scope, item.date])).toEqual([['day', '2026-12-16'], ['day', '2026-12-16']]);
});
