import { test, expect, seed, saved } from './fixtures.js';

// A save of your own (no example data): one term, no subjects
const own = (extra = {}) => ({
  version: 2,
  prefs: { theme: 'dusk', termId: 'sem1' },
  terms: [{ id: 'sem1', name: 'Semester 1', kind: 'pct', target: 75 }],
  subjects: [],
  example: false,
  ...extra,
});

const cards = page => page.getByTestId('subject-card');
const dialog = page => page.locator('dialog[open]');

const addSubject = async (page, { name, credits, target, hue } = {}) => {
  await page.locator('#add-subject').click();
  await dialog(page).getByLabel('Name').fill(name);
  if (hue) await dialog(page).locator('.hue', { hasText: hue }).click();
  if (credits !== undefined) await dialog(page).getByLabel('Credits').fill(String(credits));
  if (target !== undefined) await dialog(page).getByLabel('Target %').fill(String(target));
  await dialog(page).getByRole('button', { name: 'Add subject' }).click();
};

test.describe('first visit', () => {
  test('shows example subjects with a note saying they are examples', async ({ page }) => {
    await page.goto('/#subjects');
    await expect(page.getByTestId('example-strip')).toContainText('These are example subjects');
    await expect(cards(page)).toHaveCount(5);
    await expect(cards(page).first()).toContainText('Mathematics');
    await expect(cards(page).first()).toContainText('3 of 10 topics done · 30%');
    await expect(cards(page).first().getByRole('progressbar')).toHaveAttribute('aria-valuenow', '30');
    // Nothing is saved until the student changes something
    expect(await page.evaluate(() => localStorage.getItem('padhai-v2'))).toBeNull();
  });

  test('the term picker switches to the other example term', async ({ page }) => {
    await page.goto('/#subjects');
    await page.locator('#term-select').selectOption({ label: 'Learning on my own' });
    await expect(cards(page)).toHaveCount(2);
    await expect(page.locator('#term-select')).toHaveValue('ex-own');
    await page.reload();
    await expect(cards(page)).toHaveCount(2);
    await expect(page.getByTestId('example-strip')).toBeVisible();
  });

  test('Start with my own clears the examples, and Undo brings them back', async ({ page }) => {
    await page.goto('/#subjects');
    await page.locator('#example-start').click();
    await expect(page.getByTestId('example-strip')).toHaveCount(0);
    await expect(page.getByTestId('subjects-empty')).toBeVisible();
    await expect(page.locator('#term-select option')).toHaveText(['Semester 1']);
    await page.reload();
    await expect(page.getByTestId('subjects-empty')).toBeVisible();
    // Undo is offered right after clearing
    await page.goto('/#subjects');
    expect((await saved(page)).example).toBe(false);
  });

  test('Undo after Start with my own restores the examples', async ({ page }) => {
    await page.goto('/#subjects');
    await page.locator('#example-start').click();
    await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
    await expect(cards(page)).toHaveCount(5);
    await expect(page.getByTestId('example-strip')).toBeVisible();
  });

  test('Keep these as mine hides the note but keeps the subjects', async ({ page }) => {
    await page.goto('/#subjects');
    await page.locator('#example-keep').click();
    await expect(page.getByTestId('example-strip')).toHaveCount(0);
    await page.reload();
    await expect(cards(page)).toHaveCount(5);
    await expect(page.getByTestId('example-strip')).toHaveCount(0);
  });
});

test.describe('subjects', () => {
  test('empty term invites you to add a subject', async ({ page }) => {
    await seed(page, own());
    await page.goto('/#subjects');
    await expect(page.getByTestId('subjects-empty')).toContainText('Add your subjects once');
    await expect(page.locator('.page-action')).toHaveText('Add subject');
  });

  test('add a subject, and it survives a reload', async ({ page }) => {
    await seed(page, own());
    await page.goto('/#subjects');
    await addSubject(page, { name: 'Engineering Graphics', credits: 2.5, target: 82, hue: 'Lilac' });
    await expect(page.locator('.toast').first()).toContainText('Added Engineering Graphics');
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toContainText('2.5 credits · Target 82%');
    await expect(cards(page)).toContainText('No chapters yet');
    await page.reload();
    await expect(cards(page)).toContainText('Engineering Graphics');
    const subject = (await saved(page)).subjects[0];
    expect(subject).toMatchObject({ name: 'Engineering Graphics', credits: 2.5, target: 82, hue: 5, termId: 'sem1', chapters: [] });
  });

  test('credits can be left blank, and cleared later', async ({ page }) => {
    await seed(page, own());
    await page.goto('/#subjects');
    await page.locator('#add-subject').click();
    await expect(dialog(page).getByLabel('Credits (optional)')).toHaveValue('');
    await page.keyboard.press('Escape');
    await addSubject(page, { name: 'French', target: 70 });
    await expect(cards(page)).toContainText('No tasks left · Target 70%');
    await expect(cards(page)).not.toContainText('credit');
    expect((await saved(page)).subjects[0].credits).toBeNull();
    // Add credits, then clear them again
    for (const [typed, stored] of [['4', 4], ['', null]]) {
      await cards(page).getByRole('button', { name: 'Edit French' }).click();
      await dialog(page).getByLabel('Credits').fill(typed);
      await dialog(page).getByRole('button', { name: 'Save' }).click();
      await expect(dialog(page)).toHaveCount(0);
      expect((await saved(page)).subjects[0].credits).toBe(stored);
    }
    await page.goto(`/#subject/${(await saved(page)).subjects[0].id}`);
    await expect(page.locator('.subject-meta')).toHaveText('Target 70% · Semester 1 (target 75%)');
  });

  test('a tap anywhere on a subject’s card opens it, but its buttons still do their own job', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page, own());
    await page.goto('/#subjects');
    await addSubject(page, { name: 'French' });
    const id = (await saved(page)).subjects[0].id;
    for (const part of ['.ring', '.subject-progress', '.tile-score']) {
      await cards(page).locator(part).click();
      await expect(page).toHaveURL(new RegExp(`#subject/${id}$`));
      await expect(page.locator('h1')).toHaveText('French');
      await page.goto('/#subjects');
    }
    // The empty corner of the card, away from any text
    const box = await cards(page).boundingBox();
    await page.mouse.click(box.x + 6, box.y + box.height - 8);
    await expect(page.locator('h1')).toHaveText('French');
    await page.goto('/#subjects');
    await cards(page).getByRole('button', { name: 'Edit French' }).click();
    await expect(dialog(page)).toBeVisible();
    await expect(page).toHaveURL(/#subjects$/);
  });

  test('opening a subject from its card opens it out in the Library too', async ({ page }) => {
    await page.goto('/#subjects');
    await cards(page).first().locator('.ring').click();
    await expect(page.locator('h1')).toHaveText('Mathematics');
    await expect(page.locator('#library').getByRole('button', { name: 'Hide chapters of Mathematics' })).toHaveAttribute('aria-expanded', 'true');
  });

  test('the form explains what is wrong instead of saving bad values', async ({ page }) => {
    await seed(page, own());
    await page.goto('/#subjects');
    await page.locator('#add-subject').click();
    await dialog(page).getByLabel('Credits').fill('99');
    await dialog(page).getByLabel('Target %').fill('');
    await dialog(page).getByRole('button', { name: 'Add subject' }).click();
    await expect(dialog(page)).toContainText('Give the subject a name.');
    await expect(dialog(page)).toContainText('Enter credits between 0 and 40, or leave it blank.');
    await expect(dialog(page)).toContainText('Enter a target between 0 and 100.');
    await expect(dialog(page).getByLabel('Name')).toBeFocused();
    await expect(dialog(page).getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await expect(cards(page)).toHaveCount(0);
  });

  test('edit a subject, then delete it with Undo', async ({ page }) => {
    await seed(page, own());
    await page.goto('/#subjects');
    await addSubject(page, { name: 'Maths' });
    await cards(page).getByRole('button', { name: 'Edit Maths' }).click();
    await dialog(page).getByLabel('Name').fill('Engineering Mathematics-I');
    await dialog(page).getByRole('button', { name: 'Save' }).click();
    await expect(cards(page)).toContainText('Engineering Mathematics-I');
    // Focus goes back to the edit button after the dialog closes
    await expect(cards(page).getByRole('button', { name: 'Edit Engineering Mathematics-I' })).toBeFocused();

    await cards(page).getByRole('button', { name: 'Edit Engineering Mathematics-I' }).click();
    await dialog(page).getByRole('button', { name: 'Delete subject' }).click();
    await expect(cards(page)).toHaveCount(0);
    await page.locator('.toast', { hasText: 'Deleted Engineering Mathematics-I' }).getByRole('button', { name: 'Undo' }).click();
    await expect(cards(page)).toHaveCount(1);
    await page.reload();
    await expect(cards(page)).toContainText('Engineering Mathematics-I');
  });

  test('subject names are shown as text, never run as HTML', async ({ page }) => {
    await seed(page, own());
    await page.goto('/#subjects');
    const name = '<img src=x onerror="document.title=1">';
    await addSubject(page, { name });
    await expect(cards(page).locator('.tile-name')).toHaveText(name);
    await expect(cards(page).locator('img')).toHaveCount(0);
  });
});

test.describe('terms', () => {
  test('add a term: it becomes the current term, then move a subject into it', async ({ page }) => {
    await seed(page, own());
    await page.goto('/#subjects');
    await addSubject(page, { name: 'Physics' });
    await page.locator('#add-term').click();
    await dialog(page).getByLabel('Name').fill('Semester 2');
    await dialog(page).getByLabel('GPA (out of 10)').check();
    await expect(dialog(page).getByLabel('Target')).toHaveValue('8');
    await dialog(page).getByRole('button', { name: 'Add term' }).click();
    await expect(page.locator('#term-select')).toHaveValue(/.+/);
    await expect(page.locator('#term-select option:checked')).toHaveText('Semester 2');
    await expect(page.locator('.term-target')).toHaveText('Target 8 GPA');
    await expect(page.getByTestId('subjects-empty')).toBeVisible();

    await page.locator('#term-select').selectOption({ label: 'Semester 1' });
    await cards(page).getByRole('button', { name: 'Edit Physics' }).click();
    await dialog(page).getByLabel('Term').selectOption({ label: 'Semester 2' });
    await dialog(page).getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('.toast').last()).toContainText('Moved Physics to Semester 2');
    await expect(cards(page)).toHaveCount(0);
    await page.locator('#term-select').selectOption({ label: 'Semester 2' });
    await expect(cards(page)).toContainText('Physics');
  });

  test('edit a term name and target', async ({ page }) => {
    await seed(page, own());
    await page.goto('/#subjects');
    await page.locator('#edit-term').click();
    await dialog(page).getByLabel('Name').fill('FE Sem 1');
    await dialog(page).getByLabel('Target').fill('101');
    await dialog(page).getByRole('button', { name: 'Save' }).click();
    await expect(dialog(page)).toContainText('Enter a target between 0 and 100.');
    await dialog(page).getByLabel('Target').fill('80');
    await dialog(page).getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('#term-select option:checked')).toHaveText('FE Sem 1');
    await expect(page.locator('.term-target')).toHaveText('Target 80%');
  });

  test('a term with subjects, or the last term, cannot be deleted', async ({ page }) => {
    await seed(page, own({
      terms: [
        { id: 'sem1', name: 'Semester 1', kind: 'pct', target: 75 },
        { id: 'sem2', name: 'Semester 2', kind: 'pct', target: 75 },
      ],
      subjects: [{ id: 'm', termId: 'sem1', schemeId: null, name: 'Maths', hue: 0, credits: 3, target: 75, scores: {}, chapters: [] }],
    }));
    await page.goto('/#subjects');
    await page.locator('#edit-term').click();
    await dialog(page).getByRole('button', { name: 'Delete term' }).click();
    await expect(dialog(page).getByRole('alert')).toHaveText('This term still has 1 subject. Move or delete it first.');
    await page.keyboard.press('Escape');

    // An empty term can go, with Undo
    await page.locator('#term-select').selectOption('sem2');
    await page.locator('#edit-term').click();
    await dialog(page).getByRole('button', { name: 'Delete term' }).click();
    await expect(page.locator('#term-select option')).toHaveText(['Semester 1']);
    await expect(cards(page)).toHaveCount(1);
    await page.locator('.toast', { hasText: 'Deleted Semester 2' }).getByRole('button', { name: 'Undo' }).click();
    await expect(page.locator('#term-select option')).toHaveText(['Semester 1', 'Semester 2']);
  });

  test('the only term cannot be deleted', async ({ page }) => {
    await seed(page, own());
    await page.goto('/#subjects');
    await page.locator('#edit-term').click();
    await dialog(page).getByRole('button', { name: 'Delete term' }).click();
    await expect(dialog(page).getByRole('alert')).toContainText('Keep at least one term');
  });
});
