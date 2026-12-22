import { test, expect, seed, saved } from './fixtures.js';

// Your own save with one subject and no chapters yet
const withSubject = (chapters = []) => ({
  version: 2,
  prefs: { theme: 'dusk', termId: 'sem1' },
  terms: [{ id: 'sem1', name: 'Semester 1', kind: 'pct', target: 75 }],
  subjects: [{ id: 'phy', termId: 'sem1', schemeId: null, name: 'Physics', hue: 3, credits: 2, target: 75, scores: {}, chapters }],
  example: false,
});
const topic = (id, title, status = 'todo', extra = {}) => ({ id, title, status, due: null, difficulty: null, notes: '', ...extra });
const twoChapters = () =>
  withSubject([
    { id: 'c1', title: 'Optics', done: false, topics: [topic('t1', 'Lenses'), topic('t2', 'Mirrors')] },
    { id: 'c2', title: 'Waves', done: false, topics: [] },
  ]);

const dialog = page => page.locator('dialog[open]');
const chapters = page => page.getByTestId('chapter');
const savedSubject = async page => (await saved(page)).subjects[0];

test('a subject card opens its page, which invites you to paste chapters', async ({ page }) => {
  await seed(page, withSubject());
  await page.goto('/#subjects');
  await page.locator('main').getByRole('link', { name: 'Physics' }).click();
  await expect(page).toHaveURL(/#subject\/phy$/);
  await expect(page.locator('h1')).toHaveText('Physics');
  await expect(page).toHaveTitle('Physics · Padhai');
  await expect(page.getByTestId('chapters-empty')).toBeVisible();
  await expect(page.locator('.page-action')).toHaveText('Add chapters');
});

test('paste chapters and topics in one go, and they survive a reload', async ({ page }) => {
  await seed(page, withSubject());
  await page.goto('/#subject/phy');
  await page.locator('#add-chapters').click();
  await dialog(page).getByLabel('Chapters and topics').fill('- Units\nQuantum Physics\n- de Broglie hypothesis\n• Uncertainty principle\n\nCrystallography');
  await dialog(page).getByRole('button', { name: 'Add chapters' }).click();
  await expect(page.locator('.toast').last()).toContainText('Added 3 chapters and 3 topics');
  await expect(chapters(page).locator('.chapter-title')).toHaveText(['General', 'Quantum Physics', 'Crystallography']);
  await expect(chapters(page).nth(1).getByTestId('topic')).toHaveCount(2);
  await page.reload();
  await expect(chapters(page)).toHaveCount(3);
  const subject = await savedSubject(page);
  expect(subject.chapters[1].topics.map(item => item.title)).toEqual(['de Broglie hypothesis', 'Uncertainty principle']);
});

test('an empty paste explains what to do', async ({ page }) => {
  await seed(page, withSubject());
  await page.goto('/#subject/phy');
  await page.locator('#add-chapters').click();
  await dialog(page).getByRole('button', { name: 'Add chapters' }).click();
  await expect(dialog(page)).toContainText('Paste at least one chapter, one per line.');
});

test('changing a topic status updates progress here and on Subjects', async ({ page }) => {
  await seed(page, twoChapters());
  await page.goto('/#subject/phy');
  await expect(page.locator('.subject-progress')).toHaveText('0 of 3 done · 0%');
  await page.getByLabel('Status of Lenses').focus();
  await page.getByLabel('Status of Lenses').selectOption('done');
  await expect(page.locator('.subject-progress')).toHaveText('1 of 3 done · 33%');
  await expect(page.getByLabel('Status of Lenses')).toBeFocused();
  // A chapter with no topics is ticked as a whole
  await page.getByLabel('Waves is finished').check();
  await expect(page.locator('.subject-progress')).toHaveText('2 of 3 done · 67%');
  // "Revision needed" doesn't count as done
  await page.getByLabel('Status of Mirrors').selectOption('revise');
  await expect(page.locator('.subject-progress')).toHaveText('2 of 3 done · 67%');
  await page.goto('/#subjects');
  await expect(page.getByTestId('subject-card')).toContainText('2 of 3 topics done · 67%');
  await page.reload();
  expect((await savedSubject(page)).chapters[0].topics.map(item => item.status)).toEqual(['done', 'revise']);
});

test('move chapters and topics up and down, by keyboard too', async ({ page }) => {
  await seed(page, twoChapters());
  await page.goto('/#subject/phy');
  await expect(page.getByRole('button', { name: 'Move Optics up' })).toBeDisabled();
  await page.getByRole('button', { name: 'Move Optics down' }).click();
  await expect(chapters(page).locator('.chapter-title')).toHaveText(['Waves', 'Optics']);
  // Optics is now last, so focus moves to its other arrow, which still works
  await expect(page.getByRole('button', { name: 'Move Optics up' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(chapters(page).locator('.chapter-title')).toHaveText(['Optics', 'Waves']);
  await page.getByRole('button', { name: 'Move Mirrors up' }).click();
  await expect(chapters(page).first().locator('.topic-title')).toHaveText(['Mirrors', 'Lenses']);
  await page.reload();
  expect((await savedSubject(page)).chapters[0].topics.map(item => item.id)).toEqual(['t2', 't1']);
});

test('rename a chapter, add topics to it, then delete it with Undo', async ({ page }) => {
  await seed(page, twoChapters());
  await page.goto('/#subject/phy');
  await page.getByRole('button', { name: 'Rename or delete Waves' }).click();
  await dialog(page).getByLabel('Name').fill('Waves and Sound');
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(chapters(page).nth(1).locator('.chapter-title')).toHaveText('Waves and Sound');

  await chapters(page).nth(1).getByRole('button', { name: 'Add topics' }).click();
  await expect(dialog(page).locator('h2')).toHaveText('Add topics to Waves and Sound');
  await dialog(page).getByLabel('Topics').fill('Doppler effect\n- Resonance');
  await dialog(page).getByRole('button', { name: 'Add topics' }).click();
  await expect(chapters(page).nth(1).locator('.topic-title')).toHaveText(['Doppler effect', 'Resonance']);
  // With topics, the chapter's own tick box goes away
  await expect(page.getByLabel('Waves and Sound is finished')).toHaveCount(0);

  await page.getByRole('button', { name: 'Rename or delete Waves and Sound' }).click();
  await dialog(page).getByRole('button', { name: 'Delete chapter' }).click();
  await expect(chapters(page)).toHaveCount(1);
  await page.locator('.toast', { hasText: 'Deleted Waves and Sound' }).getByRole('button', { name: 'Undo' }).click();
  await expect(chapters(page)).toHaveCount(2);
});

test('the topic page saves status, due date, difficulty and notes', async ({ page }) => {
  await seed(page, twoChapters());
  await page.goto('/#subject/phy');
  await page.locator('main').getByRole('link', { name: 'Lenses' }).click();
  await expect(page).toHaveURL(/#topic\/phy\/t1$/);
  await expect(page.locator('h1')).toHaveText('Lenses');
  await page.locator('label.segment', { hasText: 'In progress' }).click();
  await page.getByLabel('Due date').fill('2031-03-15');
  await page.getByLabel('Difficulty').selectOption('hard');
  await page.locator('#topic-notes-b0').click();
  await page.keyboard.type('Lens formula: 1/f = 1/v - 1/u');
  await page.keyboard.press('Enter');
  await page.keyboard.type('<b>not bold</b>');
  // Leaving the notes saves them
  await page.getByLabel('Due date').focus();
  await expect(page.locator('.topic-card .badge')).toHaveText(['Due Sat, 15 Mar 2031', 'Hard']);
  await expect.poll(async () => (await savedSubject(page)).chapters[0].topics[0].notes).toBe('Lens formula: 1/f = 1/v - 1/u\n<b>not bold</b>');
  await page.reload();
  await expect(page.locator('#topic-notes .blk-text')).toHaveText(['Lens formula: 1/f = 1/v - 1/u', '<b>not bold</b>']);
  await expect(page.locator('#topic-notes b')).toHaveCount(0);
  await expect(page.locator('#status-doing')).toBeChecked();
  const saved1 = (await savedSubject(page)).chapters[0].topics[0];
  expect(saved1).toMatchObject({ status: 'doing', due: '2031-03-15', difficulty: 'hard' });
  // Back to the subject, where the badges show too
  await page.locator('main').getByRole('link', { name: 'Physics' }).click();
  await expect(page.getByTestId('topic').first()).toContainText('Hard');
});

test('an overdue topic is flagged until it is completed', async ({ page }) => {
  await seed(page, withSubject([{ id: 'c1', title: 'Optics', done: false, topics: [topic('t1', 'Lenses', 'todo', { due: '2020-01-06' })] }]));
  await page.goto('/#subject/phy');
  await expect(page.locator('.badge.overdue')).toHaveText('Overdue · Mon, 6 Jan 2020');
  await page.getByLabel('Status of Lenses').selectOption('done');
  await expect(page.locator('.badge.overdue')).toHaveCount(0);
});

test('delete a topic from its page: you go back to the subject, and Undo restores it', async ({ page }) => {
  await seed(page, twoChapters());
  await page.goto('/#topic/phy/t2');
  await page.locator('#edit-topic').click();
  await dialog(page).getByRole('button', { name: 'Delete topic' }).click();
  await expect(page).toHaveURL(/#subject\/phy$/);
  await expect(page.locator('.topic-title')).toHaveText(['Lenses']);
  await page.locator('.toast', { hasText: 'Deleted Mirrors' }).getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.topic-title')).toHaveText(['Lenses', 'Mirrors']);
});

test('deleting the subject from its page goes back to Subjects', async ({ page }) => {
  await seed(page, twoChapters());
  await page.goto('/#subject/phy');
  await page.locator('#edit-subject').click();
  await dialog(page).getByRole('button', { name: 'Delete subject' }).click();
  await expect(page).toHaveURL(/#subjects$/);
  await expect(page.getByTestId('subjects-empty')).toBeVisible();
});

test('links to a missing subject or topic explain themselves', async ({ page }) => {
  await seed(page, twoChapters());
  await page.goto('/#subject/gone');
  await expect(page.locator('h1')).toHaveText('Subject not found');
  await page.goto('/#topic/phy/gone');
  await expect(page.locator('h1')).toHaveText('Topic not found');
  await page.locator('#go-subject').click();
  await expect(page.locator('h1')).toHaveText('Physics');
});

test('chapter and topic names are shown as text, never run as HTML', async ({ page }) => {
  await seed(page, withSubject());
  await page.goto('/#subject/phy');
  await page.locator('#add-chapters').click();
  await dialog(page).getByLabel('Chapters and topics').fill('<img src=x onerror=alert(1)>\n- <b>bold?</b>');
  await dialog(page).getByRole('button', { name: 'Add chapters' }).click();
  await expect(page.locator('.chapter-title')).toHaveText('<img src=x onerror=alert(1)>');
  await expect(page.locator('.topic-title')).toHaveText('<b>bold?</b>');
  await expect(page.locator('main img, main b, #library img')).toHaveCount(0);
});

test.describe('Syllabus page', () => {
  test('lists every subject in the term with its chapters and topics', async ({ page }) => {
    await page.goto('/#syllabus');
    await expect(page.getByTestId('syllabus-subject')).toHaveCount(5);
    await expect(page.getByTestId('syllabus-subject').first()).toContainText('Complex Numbers');
    // No reorder buttons here: that happens on the subject page
    await expect(page.locator('main [data-action=chapter-up]')).toHaveCount(0);
  });

  test('filter by status, and change a status from here', async ({ page }) => {
    await page.goto('/#syllabus');
    await page.locator('#filter-revise').click();
    await expect(page.locator('#filter-revise')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('main .topic-title')).toHaveText(["Euler's theorem on homogeneous functions"]);
    await page.getByLabel("Status of Euler's theorem on homogeneous functions").selectOption('done');
    await expect(page.getByTestId('syllabus-none')).toHaveText('No topics are revision needed right now.');
    await page.locator('#filter-done').click();
    await expect(page.locator('main .topic-title')).toContainText(["Euler's theorem on homogeneous functions"]);
    // Finished chapters without topics show under Completed too
    await expect(page.locator('main .chapter-title')).toContainText(['Atomic and Molecular Structure']);
  });

  test('follows the term picker', async ({ page }) => {
    await page.goto('/#syllabus');
    await page.locator('#term-select').selectOption({ label: 'Online degree' });
    await expect(page.getByTestId('syllabus-subject')).toHaveCount(4);
    await expect(page.getByTestId('syllabus-subject').first()).toContainText('No chapters yet');
  });
});

test.describe('sidebar Library', () => {
  test('lists the term’s subjects and opens out to chapters and topics', async ({ page }) => {
    await page.goto('/');
    const library = page.locator('#library');
    await expect(library.locator('.lib-link')).toHaveCount(5);
    await expect(library.locator('.lib-chapters').first()).toBeHidden();
    await library.getByRole('button', { name: 'Show chapters of Engineering Mathematics-I' }).click();
    await expect(library.getByRole('button', { name: 'Hide chapters of Engineering Mathematics-I' })).toBeFocused();
    await expect(library.locator('.lib-chapters').first()).toContainText('Complex Numbers');
    await library.getByRole('link', { name: /Logarithm of complex numbers/ }).click();
    await expect(page.locator('h1')).toHaveText('Logarithm of complex numbers');
    await expect(library.getByRole('link', { name: /Logarithm of complex numbers/ })).toHaveAttribute('aria-current', 'page');
  });

  test('the subject you are on opens by itself, and the list follows the term', async ({ page }) => {
    await page.goto('/#subject/ex-physics');
    await expect(page.locator('#lib-ex-physics')).toBeVisible();
    await expect(page.locator('#library .lib-link[aria-current=page]')).toHaveText('Engineering Physics-I');
    // The term picker is on the term pages now, not in the sidebar
    await page.goto('/#subjects');
    await page.locator('#term-select').selectOption({ label: 'Online degree' });
    await expect(page.locator('#library .lib-link')).toHaveCount(4);
  });

  test('on a phone, picking a topic in the menu closes it', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('/#subject/ex-maths');
    await page.locator('#menu-btn').click();
    await page.locator('#library').getByRole('link', { name: /Rank of a matrix/ }).click();
    await expect(page.locator('h1')).toHaveText('Rank of a matrix');
    await expect(page.locator('#sidebar')).toBeHidden();
  });
});
