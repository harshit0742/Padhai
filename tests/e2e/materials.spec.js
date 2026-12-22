import { test, expect, seed, saved } from './fixtures.js';
import { exampleState } from '../../js/features/example.js';

// Wednesday 16 December 2026. Three example cards are due today.
const NOW = new Date('2026-12-16T10:00:00');
const own = (extra = {}) => ({ ...exampleState(NOW), example: false, ...extra });
const toastWith = (page, text) => page.locator('.toast', { hasText: text });
const cardOf = async (page, id) => (await saved(page)).cards.find(card => card.id === id);

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

test('flashcards: review the due cards with the mouse and the keyboard', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#flashcards');
  await expect(page.getByTestId('card-row')).toHaveCount(8);
  await page.locator('#review-start').click();
  await expect(page.locator('#review-progress')).toHaveText('0 of 3 known');
  await expect(page.getByTestId('review-front')).toHaveText('De Moivre’s theorem');
  await expect(page.getByTestId('review-back')).toHaveCount(0);

  // Space turns it over, 2 is Knew it: back in 1 day
  await expect(page.locator('#review-flip')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.getByTestId('review-back')).toHaveText('(cos θ + i sin θ)ⁿ = cos nθ + i sin nθ');
  await page.keyboard.press('2');
  await expect(page.getByTestId('review-front')).toHaveText('de Broglie wavelength');
  expect(await cardOf(page, 'ex-card-1')).toMatchObject({ box: 1, due: '2026-12-17' });

  // Again keeps it due today and puts it at the end of the queue
  await page.locator('#review-flip').click();
  await page.locator('#review-again').click();
  await expect(page.getByTestId('review-front')).toHaveText('When is a square matrix singular?');
  expect(await cardOf(page, 'ex-card-4')).toMatchObject({ box: 0, due: '2026-12-16' });
  await page.locator('#review-flip').click();
  await page.locator('#review-knew').click();
  expect(await cardOf(page, 'ex-card-2')).toMatchObject({ box: 2, due: '2026-12-19' });

  await expect(page.getByTestId('review-front')).toHaveText('de Broglie wavelength');
  await page.keyboard.press('Space');
  await page.keyboard.press('1');
  await expect(page.getByTestId('review-front')).toHaveText('de Broglie wavelength');
  await page.keyboard.press('Space');
  await page.keyboard.press('2');
  await expect(page.locator('#review-done')).toHaveText(/^3 cards reviewed/);
  await expect(page.locator('#review-done')).toBeFocused();
  expect(await cardOf(page, 'ex-card-4')).toMatchObject({ box: 1, due: '2026-12-17' });

  await page.locator('#review-close').click();
  await expect(page.getByTestId('review-nothing')).toHaveText('Nothing due today. Cards you knew come back in a few days.');
});

test('flashcards: add, filter by subject, edit and delete a card', async ({ page }) => {
  await seed(page, own({ cards: [] }));
  await page.goto('/#flashcards');
  await expect(page.getByTestId('cards-empty')).toBeVisible();
  await expect(page.getByTestId('review-nothing')).toHaveText('Add a few cards, then review them here.');

  await page.locator('#add-card').click();
  await page.locator('dialog[open] button[type=submit]').click();
  await expect(page.locator('#card-front-error')).toHaveText('Write the question or word for the front.');
  await page.locator('#card-subject').selectOption({ label: 'Engineering Mathematics-I' });
  await page.locator('#card-front').fill('<b>Rank</b> of a matrix');
  await page.locator('#card-back').fill('The number of non-zero rows in echelon form');
  await page.locator('dialog[open] button[type=submit]').click();
  await expect(toastWith(page, 'Added a card')).toBeVisible();
  // Typed text is shown as text, never as HTML
  await expect(page.getByTestId('card-row').locator('.material-title')).toHaveText('<b>Rank</b> of a matrix');
  await expect(page.getByTestId('card-row').locator('b')).toHaveCount(0);
  const [card] = (await saved(page)).cards;
  expect(card).toMatchObject({ subjectId: 'ex-maths', box: 0, due: '2026-12-16' });
  await expect(page.locator('#review-start')).toHaveText('Start review (1)');

  await page.locator('#cards-filter').selectOption({ label: 'Engineering Physics-I' });
  await expect(page.getByTestId('cards-empty')).toBeVisible();
  await page.locator('#cards-filter').selectOption({ label: 'Engineering Mathematics-I' });
  await expect(page.getByTestId('card-row')).toHaveCount(1);

  await page.locator(`#card-edit-${card.id}`).click();
  await page.locator('#card-back').fill('Largest number of independent rows');
  await page.locator('dialog[open] button[type=submit]').click();
  await expect(page.getByTestId('card-row')).toContainText('Largest number of independent rows');

  await page.locator(`#card-edit-${card.id}`).click();
  await page.locator('dialog[open]').getByRole('button', { name: 'Delete card' }).click();
  await expect(page.getByTestId('cards-empty')).toBeVisible();
  await toastWith(page, 'Deleted a card').getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('card-row')).toHaveCount(1);
});

test('notes: write a note, keep it after a reload, delete it with Undo; topic notes are listed', async ({ page }) => {
  const state = own({ notes: [] });
  state.subjects[0].chapters[0].topics[0].notes = 'Polar form: r(cos θ + i sin θ)';
  await seed(page, state);
  await page.goto('/#notes');
  await expect(page.getByTestId('notes-empty')).toHaveCount(0);
  await expect(page.getByTestId('topic-note')).toHaveCount(1);
  await expect(page.getByTestId('topic-note')).toContainText('Polar form');

  await page.locator('#add-note').click();
  await page.locator('#note-new-title').fill('Fourier series');
  await page.locator('#note-new-subject').selectOption({ label: 'Engineering Mathematics-I' });
  await page.locator('dialog[open] button[type=submit]').click();
  await expect(page).toHaveURL(/#note\/[\w-]+$/);
  await expect(page.locator('h1')).toHaveText('Fourier series');
  await page.locator('#note-body-b0').fill('a0/2 + Σ (an cos nx + bn sin nx)');
  await page.locator('#note-title').click();
  await expect.poll(async () => (await saved(page)).notes[0]).toMatchObject({ title: 'Fourier series', subjectId: 'ex-maths', body: 'a0/2 + Σ (an cos nx + bn sin nx)', updated: '2026-12-16' });

  // A change saves when the tab is hidden, without clicking away
  await page.locator('#note-body-b0').fill('Half-range series next');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect((await saved(page)).notes[0].body).toBe('Half-range series next');
  await page.reload();
  await expect(page.locator('#note-body-b0')).toHaveText('Half-range series next');

  await page.locator('#delete-note').click();
  await expect(page).toHaveURL(/#notes$/);
  await toastWith(page, 'Deleted Fourier series').getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('note-card')).toHaveCount(1);
  await page.getByTestId('note-card').click();
  await expect(page.locator('#note-body-b0')).toHaveText('Half-range series next');
});

test('a missing note says so', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#note/nope');
  await expect(page.locator('h1')).toHaveText('Note not found');
  await page.locator('#go-notes').click();
  await expect(page.getByTestId('note-card')).toHaveCount(2);
});

test('resources: unsafe links are refused, safe ones open in a new tab', async ({ page }) => {
  await seed(page, own({ res: [] }));
  await page.goto('/#resources');
  await expect(page.getByTestId('resources-empty')).toBeVisible();

  await page.locator('#add-link').click();
  await page.locator('#res-url').fill('javascript:alert(1)');
  await page.locator('dialog[open] button[type=submit]').click();
  await expect(page.locator('#res-url-error')).toHaveText('That isn’t a web address Padhai can open. Paste a link that starts with https://');
  expect((await saved(page)).res).toEqual([]);

  await page.locator('#res-url').fill('youtube.com/watch?v=abc');
  await page.locator('#res-title').fill('<img src=x onerror=alert(1)> Rank explained');
  await page.locator('#res-subject').selectOption({ label: 'Engineering Mathematics-I' });
  await page.locator('dialog[open] button[type=submit]').click();
  const link = page.getByTestId('resource-row').locator('a');
  await expect(link).toHaveAttribute('href', 'https://youtube.com/watch?v=abc');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(link).toContainText('<img src=x onerror=alert(1)> Rank explained');
  await expect(page.getByTestId('resource-row').locator('img')).toHaveCount(0);
  await expect(page.getByTestId('resource-row').locator('.resource-kind')).toHaveText('Video');
  expect((await saved(page)).res[0]).toMatchObject({ url: 'https://youtube.com/watch?v=abc', kind: 'video', subjectId: 'ex-maths' });

  // Kind chips and the subject filter
  await page.locator('#add-link').click();
  await page.locator('#res-url').fill('https://example.org/notes.pdf');
  await page.locator('dialog[open] button[type=submit]').click();
  await expect(page.getByTestId('resource-row')).toHaveCount(2);
  await page.locator('#kind-pdf').click();
  await expect(page.getByTestId('resource-row')).toHaveCount(1);
  await expect(page.getByTestId('resource-row')).toContainText('example.org');
  await page.locator('#kind-all').click();
  await page.locator('#res-filter').selectOption({ label: 'Engineering Mathematics-I' });
  await expect(page.getByTestId('resource-row')).toHaveCount(1);
});

test('books: move a book between lists', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#books');
  await expect(page.locator('#books-reading')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#books-reading .chip-count')).toHaveText('1');
  await expect(page.getByTestId('book-row')).toHaveCount(1);
  // v1's ring shows how far you've read
  await expect(page.getByTestId('book-row').getByRole('progressbar')).toHaveAttribute('aria-valuenow', '33');
  await expect(page.getByTestId('book-row')).toContainText('Page 412 of 1240');
  await page.locator('#book-edit-ex-book-1').click();
  await page.locator('#book-page').fill('620');
  await page.locator('dialog[open] button[type=submit]').click();
  await expect(page.getByTestId('book-row')).toContainText('Page 620 of 1240');
  expect((await saved(page)).books.find(book => book.id === 'ex-book-1').page).toBe(620);
  await page.locator('#book-status-ex-book-1').selectOption('done');
  await expect(toastWith(page, 'Moved Higher Engineering Mathematics to Finished')).toBeVisible();
  await expect(page.getByTestId('books-none')).toBeVisible();
  await page.locator('#books-done').click();
  await expect(page.getByTestId('book-row')).toHaveCount(2);
  expect((await saved(page)).books.find(book => book.id === 'ex-book-1').status).toBe('done');

  await page.locator('#add-book').click();
  await page.locator('#book-title').fill('Engineering Physics');
  await page.locator('#book-author').fill('Gaur and Gupta');
  await page.locator('dialog[open] button[type=submit]').click();
  // A book added from the Finished list starts there
  await expect(page.getByTestId('book-row')).toHaveCount(3);
});

test('the subject page shows its notes and links, and adds more for that subject', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#subject/ex-maths');
  const section = page.getByTestId('subject-materials');
  await expect(section.getByTestId('note-row').getByRole('link')).toHaveText('Rank of a matrix: quick method');
  await expect(section.getByTestId('resource-row')).toContainText('MIT 18.06 Linear Algebra lectures');
  await page.locator('#subject-add-link').click();
  await expect(page.locator('#res-subject')).toHaveValue('ex-maths');
  await page.locator('#res-url').fill('https://nptel.ac.in');
  await page.locator('dialog[open] button[type=submit]').click();
  await expect(section.getByTestId('resource-row')).toHaveCount(2);
  await section.getByTestId('note-row').getByRole('link').click();
  await expect(page.locator('#note-subject')).toHaveValue('ex-maths');
});

test('Start with my own clears the example cards, notes, links and books but keeps yours', async ({ page }) => {
  const state = exampleState(NOW);
  state.cards.push({ id: 'mine-1', subjectId: 'ex-maths', front: 'Mine', back: 'Kept', box: 0, due: '2026-12-16' });
  await seed(page, state);
  await page.goto('/#flashcards');
  await page.locator('#example-start').click();
  const after = await saved(page);
  expect(after.cards).toEqual([{ id: 'mine-1', subjectId: null, front: 'Mine', back: 'Kept', box: 0, due: '2026-12-16' }]);
  expect([after.notes, after.res, after.books]).toEqual([[], [], []]);
});
