import { test, expect, seed, saved } from './fixtures.js';
import { exampleState } from '../../js/features/example.js';

// Settings → Recently deleted: what you delete waits 30 days and can be restored
const NOW = new Date('2026-12-16T10:00:00');
const own = () => ({ ...exampleState(NOW), example: false });
const dialog = page => page.locator('dialog[open]');
const toastWith = (page, text) => page.locator('.toast', { hasText: text });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

test('a deleted topic and task wait in Recently deleted, and Restore puts them back', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#settings');
  await expect(page.getByTestId('trash-empty')).toHaveText('Nothing deleted in the last 30 days.');

  // Delete a topic from its page
  await page.goto('/#subject/ex-maths');
  await page.locator('.topic-title a, a.topic-title').filter({ hasText: 'Rank of a matrix' }).click();
  await page.locator('#edit-topic').click();
  await dialog(page).getByRole('button', { name: 'Delete topic' }).click();
  await expect(toastWith(page, 'Deleted Rank of a matrix')).toBeVisible();

  // Delete a task
  await page.goto('/#tasks');
  await page.getByRole('button', { name: 'Edit Solve 10 problems on maxima and minima' }).click();
  await dialog(page).getByRole('button', { name: 'Delete task' }).click();
  await expect(toastWith(page, 'Deleted Solve 10 problems')).toBeVisible();

  await page.goto('/#settings');
  const rows = page.getByTestId('trash-row');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Solve 10 problems on maxima and minima');
  await expect(rows.first()).toContainText('Task · 30 days left');
  await expect(rows.nth(1)).toContainText('Topic in Engineering Mathematics-I · Matrices · 30 days left');

  // Restore the topic: it's back in its chapter, in its old place
  await rows.nth(1).getByRole('button', { name: 'Restore Rank of a matrix' }).click();
  await expect(toastWith(page, 'Restored Rank of a matrix')).toBeVisible();
  await expect(rows).toHaveCount(1);
  const matrices = (await saved(page)).subjects.find(subject => subject.id === 'ex-maths').chapters.find(chapter => chapter.title === 'Matrices');
  expect(matrices.topics.map(topic => topic.title)).toEqual(['Rank of a matrix', 'Systems of linear equations']);

  // Undo the restore, then restore both again; the task returns to the Tasks page
  await toastWith(page, 'Restored Rank of a matrix').getByRole('button', { name: 'Undo' }).click();
  await expect(rows).toHaveCount(2);
  await page.getByRole('button', { name: 'Restore Solve 10 problems on maxima and minima' }).click();
  await expect(toastWith(page, 'Restored Solve 10 problems')).toBeVisible();
  await page.goto('/#tasks');
  await expect(page.getByRole('button', { name: 'Edit Solve 10 problems on maxima and minima' })).toBeVisible();
});

test('restoring a topic whose subject is gone asks for the subject first; Empty clears the list with Undo', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#subject/ex-physics');
  const firstTopic = page.locator('.topic-title a, a.topic-title').first();
  const topicName = (await firstTopic.textContent()).trim();
  await firstTopic.click();
  await page.locator('#edit-topic').click();
  await dialog(page).getByRole('button', { name: 'Delete topic' }).click();
  await expect(toastWith(page, `Deleted ${topicName}`)).toBeVisible();

  // Now delete the whole subject
  await page.goto('/#subjects');
  await page.locator('#edit-subject-ex-physics').click();
  await dialog(page).getByRole('button', { name: /^Delete/ }).click();
  await expect(toastWith(page, 'Deleted Engineering Physics-I')).toBeVisible();

  await page.goto('/#settings');
  await expect(page.getByTestId('trash-row')).toHaveCount(2);
  await page.getByRole('button', { name: `Restore ${topicName}` }).click();
  await expect(toastWith(page, 'Restore the subject Engineering Physics-I first.')).toBeVisible();
  await expect(page.getByTestId('trash-row')).toHaveCount(2);

  // The subject comes back with its chapters, then the topic can follow
  await page.getByRole('button', { name: 'Restore Engineering Physics-I' }).click();
  await expect(toastWith(page, 'Restored Engineering Physics-I')).toBeVisible();
  await page.getByRole('button', { name: `Restore ${topicName}` }).click();
  await expect(page.getByTestId('trash-empty')).toBeVisible();

  // Delete something again, then empty the list, and Undo that
  await page.goto('/#subjects');
  await page.locator('#edit-subject-ex-physics').click();
  await dialog(page).getByRole('button', { name: /^Delete/ }).click();
  await page.goto('/#settings');
  await page.locator('#empty-trash').click();
  await expect(page.getByTestId('trash-empty')).toBeVisible();
  await toastWith(page, 'Emptied recently deleted').getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('trash-row')).toHaveCount(1);
});

for (const theme of ['dusk', 'plum']) {
  for (const width of [360, 1280]) {
    test(`Recently deleted fits at ${width} px in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 860 });
      await seed(page, { ...own(), prefs: { ...own().prefs, theme } });
      await page.goto('/#tasks');
      await page.getByRole('button', { name: 'Edit Solve 10 problems on maxima and minima' }).click();
      await dialog(page).getByRole('button', { name: 'Delete task' }).click();
      await page.goto('/#settings');
      await page.getByTestId('recently-deleted').scrollIntoViewIfNeeded();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      await page.getByTestId('recently-deleted').screenshot({ path: `tests/out/trash-${theme}-${width}.png` });
    });
  }
}
