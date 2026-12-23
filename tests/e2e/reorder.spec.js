import { test, expect, seed, saved } from './fixtures.js';
import { exampleState } from '../../js/features/example.js';

// D2, from v1: rename in place, and drag (or arrow keys) to reorder subjects, chapters and tasks.
// Wednesday 16 December 2026 at 10 am
const NOW = new Date('2026-12-16T10:00:00');
const own = () => ({ ...exampleState(NOW), example: false });
const toastWith = (page, text) => page.locator('.toast', { hasText: text });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

/** Press on `from`, move a little, then over the middle of `to`, and let go: a mouse drag. */
const dragTo = async (page, from, to) => {
  // The mouse can only press what is on screen
  await to.scrollIntoViewIfNeeded();
  await from.scrollIntoViewIfNeeded();
  const a = await from.boundingBox();
  const b = await to.boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + 10, { steps: 3 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
};

test('a subject’s name renames in place: Enter saves, Esc puts it back', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#subject/ex-maths');
  const title = page.locator('#subject-title');
  await title.click();
  const box = page.getByRole('textbox', { name: 'Subject name' });
  await expect(box).toBeFocused();
  await box.fill('Maths <i>I</i>');
  await box.press('Enter');
  await expect(page.locator('h1')).toHaveText('Maths <i>I</i>');
  await expect(toastWith(page, 'Renamed')).toBeVisible();
  await expect(page.locator('#subject-title')).toBeFocused();
  expect((await saved(page)).subjects.find(subject => subject.id === 'ex-maths').name).toBe('Maths <i>I</i>');

  // By keyboard: Enter on the title starts, Esc cancels
  await page.locator('#subject-title').press('Enter');
  await page.getByRole('textbox', { name: 'Subject name' }).fill('Something else');
  await page.keyboard.press('Escape');
  await expect(page.locator('h1')).toHaveText('Maths <i>I</i>');
  // An empty name is never saved
  await page.locator('#subject-title').click();
  await page.getByRole('textbox', { name: 'Subject name' }).fill('   ');
  await page.keyboard.press('Enter');
  await expect(page.locator('h1')).toHaveText('Maths <i>I</i>');
});

test('a task’s name renames in place, and its date chip changes the date', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#tasks');
  await page.locator('#task-name-ex-task-1').click();
  const box = page.getByRole('textbox', { name: 'Task name' });
  await box.fill('Solve 12 problems');
  await box.press('Enter');
  await expect(page.locator('#task-name-ex-task-1')).toHaveText('Solve 12 problems');
  const task = (await saved(page)).tasks.find(item => item.id === 'ex-task-1');
  expect(task).toMatchObject({ title: 'Solve 12 problems', done: false });

  await page.locator('#task-date-ex-task-4').click();
  const date = page.getByLabel('Date for Practise Python for 30 minutes');
  await date.fill('2026-12-18');
  await date.press('Enter');
  await expect(toastWith(page, 'Moved to Fri, 18 Dec')).toBeVisible();
  expect((await saved(page)).tasks.find(item => item.id === 'ex-task-4').date).toBe('2026-12-18');
});

test('dragging a task by its grip puts it in a new place, which stays after a reload', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#tasks');
  const rows = page.getByTestId('tasks-open').getByTestId('task-row');
  await expect(rows).toHaveText([/Solve 10 problems/, /Practise Python/]);
  await dragTo(page, rows.nth(1).locator('.grip'), rows.nth(0));
  await expect(rows).toHaveText([/Practise Python/, /Solve 10 problems/]);
  await expect(toastWith(page, 'Moved')).toBeVisible();
  const tasks = (await saved(page)).tasks;
  expect([tasks.find(item => item.id === 'ex-task-4').order, tasks.find(item => item.id === 'ex-task-1').order]).toEqual([1, 2]);
  await page.reload();
  await expect(page.getByTestId('tasks-open').getByTestId('task-row')).toHaveText([/Practise Python/, /Solve 10 problems/]);
  // The drag didn't tick or rename anything
  expect(tasks.find(item => item.id === 'ex-task-4').done).toBe(false);
});

test('with a grip focused, the arrow keys move a chapter and focus stays on it', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#subject/ex-maths');
  const titles = page.getByTestId('chapter').locator('.chapter-title');
  const before = await titles.allTextContents();
  const secondId = await page.getByTestId('chapter').nth(1).getAttribute('data-id');
  await page.locator(`#grip-chapter-${secondId}`).focus();
  await page.keyboard.press('ArrowUp');
  await expect(titles.first()).toHaveText(before[1]);
  await expect(page.locator(`#grip-chapter-${secondId}`)).toBeFocused();
  await expect(page.locator('#reorder-announce')).toHaveText(`Moved to place 1 of ${before.length}.`);
  await page.keyboard.press('ArrowDown');
  await expect(titles).toHaveText(before);
  const chapters = (await saved(page)).subjects.find(subject => subject.id === 'ex-maths').chapters;
  expect(chapters.map(chapter => chapter.title)).toEqual(before);
});

test('subjects move by dragging a tile, and in the sidebar Library with the mouse', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#subjects');
  const tiles = page.getByTestId('subject-card');
  const names = await tiles.locator('.tile-name').allTextContents();
  await dragTo(page, tiles.nth(2).locator('.grip'), tiles.nth(0));
  await expect(tiles.first().locator('.tile-name')).toHaveText(names[2]);
  const order = (await saved(page)).subjects.map(subject => subject.name);
  expect(order.indexOf(names[2])).toBeLessThan(order.indexOf(names[0]));
  // The Library follows the same order
  const library = page.locator('#library .lib-link');
  await expect(library.first()).toHaveText(names[2]);

  // Drag the first Library row onto the second
  await dragTo(page, library.nth(0), library.nth(1));
  await expect(library.nth(1)).toHaveText(names[2]);
  await expect(page.locator('h1')).toHaveText('Subjects');
  // A plain click on a Library row still opens the subject
  await library.nth(0).click();
  await expect(page.locator('.page')).toHaveAttribute('data-page', 'subject');
});

test('a finger drags a grip too (pointer events, not mouse-only drag and drop)', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#tasks');
  const rows = page.getByTestId('tasks-open').getByTestId('task-row');
  await rows.nth(1).scrollIntoViewIfNeeded();
  const grip = await rows.nth(1).locator('.grip').boundingBox();
  const target = await rows.nth(0).boundingBox();
  await page.evaluate(
    ({ grip, target }) => {
      const handle = document.elementFromPoint(grip.x + grip.width / 2, grip.y + grip.height / 2);
      const fire = (type, x, y) => handle.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0, clientX: x, clientY: y }));
      fire('pointerdown', grip.x + grip.width / 2, grip.y + grip.height / 2);
      fire('pointermove', grip.x + grip.width / 2, grip.y + grip.height / 2 + 20);
      fire('pointermove', target.x + target.width / 2, target.y + target.height / 2);
      fire('pointerup', target.x + target.width / 2, target.y + target.height / 2);
    },
    { grip, target },
  );
  await expect(rows).toHaveText([/Practise Python/, /Solve 10 problems/]);
});

test('grips and rename boxes fit on a phone', async ({ page }) => {
  await seed(page, own());
  await page.setViewportSize({ width: 360, height: 740 });
  for (const route of ['tasks', 'subjects', 'subject/ex-maths', 'home']) {
    await page.goto(`/#${route}`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `#${route} scrolls sideways`).toBeLessThanOrEqual(0);
  }
  await page.goto('/#tasks');
  await page.locator('#task-name-ex-task-1').click();
  await page.screenshot({ path: 'tests/out/reorder-tasks-360.png' });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('a click right after a drag still opens the row, however late the page’s timers run', async ({ page }) => {
  // A busy computer can run timers late: freeze them, so the drag's "swallow the next click" never times out
  await page.clock.install({ time: new Date('2026-12-16T10:00:00') });
  await page.clock.pauseAt(new Date('2026-12-16T10:00:01'));
  await seed(page, own());
  await page.goto('/#subjects');
  const library = page.locator('#library .lib-link');
  const first = await library.nth(0).textContent();
  await dragTo(page, library.nth(0), library.nth(1));
  await expect(library.nth(1)).toHaveText(first);
  // The drop itself opened nothing
  await expect(page.locator('h1')).toHaveText('Subjects');
  // A new press is a new click, not the end of the drag
  await library.nth(0).click();
  await expect(page.locator('.page')).toHaveAttribute('data-page', 'subject');
});
