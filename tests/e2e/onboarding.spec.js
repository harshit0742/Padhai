import { test, expect, seed, saved } from './fixtures.js';
import { exampleState } from '../../js/features/example.js';

const NOW = new Date('2026-12-16T10:00:00');
const own = () => ({ ...exampleState(NOW), example: false });
const setup = page => page.locator('#setup');
const tour = page => page.locator('#tour');
const toastWith = (page, text) => page.locator('.toast', { hasText: text });

// The fixture marks every test as onboarded; a first visit takes that away once
const firstVisit = page =>
  page.addInitScript(() => {
    if (sessionStorage.getItem('first-visit-done')) return;
    sessionStorage.setItem('first-visit-done', '1');
    localStorage.removeItem('padhai-v2-onboarded');
  });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

test('a first visit opens Guided setup; finishing it sets up your term and subjects, then the tour starts', async ({ page }) => {
  await firstVisit(page);
  await page.goto('/');
  await expect(setup(page)).toBeVisible();
  await expect(setup(page).locator('.setup-progress')).toHaveAttribute('aria-label', 'Step 1 of 6');
  await expect(page.locator('#setup-name')).toBeFocused();

  // All by keyboard: Enter is Continue
  await page.keyboard.type('Harshit');
  await page.keyboard.press('Enter');
  await expect(setup(page).locator('h2')).toHaveText('Your term');
  await page.locator('#setup-term').fill('FE Sem 1');
  await page.locator('#setup-target').fill('150');
  await page.keyboard.press('Enter');
  await expect(page.locator('#setup-target-error')).toHaveText('Enter a percentage from 0 to 100.');
  await page.locator('#setup-target').fill('80');
  await page.keyboard.press('Enter');

  await expect(setup(page).locator('h2')).toHaveText('How marks work');
  await page.locator('#setup-scheme').selectOption('jee-main');
  await expect(page.locator('#setup-scheme-parts')).toHaveText('Physics 100 · Chemistry 100 · Maths 100. Marks and % only, no grades.');
  await page.locator('#setup-next').click();
  await page.locator('#setup-subjects').fill('Physics\nChemistry');
  await page.locator('#setup-next').click();
  await expect(page.getByLabel('Chapters in Physics')).toBeVisible();
  await page.getByLabel('Chapters in Physics').fill('Optics\n- Lenses\nWaves');
  // Back keeps what you typed
  await page.locator('#setup-back').click();
  await expect(page.locator('#setup-subjects')).toHaveValue('Physics\nChemistry');
  await page.locator('#setup-next').click();
  await expect(page.getByLabel('Chapters in Physics')).toHaveValue('Optics\n- Lenses\nWaves');
  await page.locator('#setup-next').click();
  await expect(setup(page).locator('h2')).toHaveText('Your colours');
  await page.getByTestId('theme-plum').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'plum');
  await page.locator('#setup-next').click();

  await expect(setup(page)).toHaveCount(0);
  await expect(toastWith(page, 'Set up FE Sem 1 with 2 subjects')).toBeVisible();
  await expect(tour(page)).toBeVisible();
  await expect(tour(page).locator('h2')).toHaveText('Find your way');
  await expect(page.locator('#sidebar-nav')).toHaveClass(/toured/);

  const state = await saved(page);
  expect(state.example).toBe(false);
  expect(state.prefs).toMatchObject({ name: 'Harshit', theme: 'plum' });
  expect(state.terms).toEqual([expect.objectContaining({ name: 'FE Sem 1', kind: 'pct', target: 80 })]);
  expect(state.subjects.map(subject => [subject.name, subject.schemeId, subject.chapters.length])).toEqual([['Physics', 'jee-main', 2], ['Chemistry', 'jee-main', 0]]);
  expect(state.schemes.some(scheme => scheme.id === 'jee-main')).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem('padhai-v2-onboarded'))).toBe('1');

  // It doesn't open again
  await page.reload();
  await page.waitForTimeout(600);
  await expect(setup(page)).toHaveCount(0);
});

test('Undo after setup brings the example data back', async ({ page }) => {
  await firstVisit(page);
  await page.goto('/');
  await page.locator('#setup-next').click();
  await page.locator('#setup-next').click();
  await page.locator('#setup-next').click();
  await page.locator('#setup-subjects').fill('Maths');
  for (let i = 0; i < 3; i += 1) await page.locator('#setup-next').click();
  await expect(toastWith(page, 'Set up Semester 1 with 1 subject')).toBeVisible();
  await page.keyboard.press('Escape');
  await toastWith(page, 'Set up Semester 1').getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('example-strip')).toBeVisible();
  expect((await saved(page)).subjects.some(subject => subject.id === 'ex-maths')).toBe(true);
});

test('skipping every step changes nothing; Explore with example data starts the tour', async ({ page }) => {
  await firstVisit(page);
  await page.goto('/');
  await expect(page.locator('#setup-example')).toBeVisible();
  await expect(page.locator('#setup-account')).toBeVisible();
  await page.locator('#setup-example').click();
  await expect(setup(page)).toHaveCount(0);
  await expect(tour(page)).toBeVisible();
  await expect(page.getByTestId('example-strip')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tour(page)).toHaveCount(0);

  // Opened again from Settings, every step skipped: the examples stay
  await page.goto('/#settings');
  await page.locator('#open-setup').click();
  for (let i = 0; i < 6; i += 1) await page.locator('#setup-skip').click();
  await expect(toastWith(page, 'Saved your choices')).toBeVisible();
  await expect(page.getByTestId('example-strip')).toBeVisible();
});

test('Esc closes setup for good and puts a theme you only tried back', async ({ page }) => {
  await firstVisit(page);
  await page.goto('/');
  for (let i = 0; i < 5; i += 1) await page.locator('#setup-skip').click();
  await page.getByTestId('theme-glass').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'glass');
  await page.keyboard.press('Escape');
  await expect(setup(page)).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'glass');
  expect(await page.evaluate(() => localStorage.getItem('padhai-v2-onboarded'))).toBe('1');
});

test('with your own subjects, setup says so and adds a new term beside them', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#settings');
  await page.locator('#open-setup').click();
  await expect(page.getByTestId('setup-adds')).toBeVisible();
  await expect(page.locator('#setup-example')).toHaveCount(0);
  await page.locator('#setup-skip').click();
  await page.locator('#setup-term').fill('Semester 2');
  await page.locator('#setup-next').click();
  await page.locator('#setup-skip').click();
  await page.locator('#setup-subjects').fill('Engineering Mathematics-II');
  for (let i = 0; i < 3; i += 1) await page.locator('#setup-next').click();
  const state = await saved(page);
  expect(state.terms.map(term => term.name)).toContain('Semester 2');
  expect(state.subjects.filter(subject => subject.id.startsWith('ex-')).length).toBe(own().subjects.length);
  expect(state.subjects.at(-1)).toMatchObject({ name: 'Engineering Mathematics-II', schemeId: 'eng-theory' });
});

test('the tour: Next, Back, Done; Esc ends it and focus goes back', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#help');
  await page.locator('#take-tour').click();
  await expect(tour(page).getByTestId('tour-count')).toHaveText('1 of 5');
  await expect(page.locator('#tour-next')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(tour(page).locator('h2')).toHaveText('One main button');
  await expect(page.locator('#take-tour')).toHaveClass(/toured/);
  await page.locator('#tour-back').click();
  await expect(tour(page).locator('h2')).toHaveText('Find your way');
  for (const title of ['One main button', 'Search anything', 'Add from anywhere', 'Need a hand?']) {
    await page.locator('#tour-next').click();
    await expect(tour(page).locator('h2')).toHaveText(title);
  }
  await expect(page.locator('#help-btn')).toHaveClass(/toured/);
  await page.locator('#tour-next').click();
  await expect(tour(page)).toHaveCount(0);
  await expect(page.locator('.toured')).toHaveCount(0);
  await expect(page.locator('#take-tour')).toBeFocused();

  // From the ? panel, and Esc ends it
  await page.locator('#help-btn').click();
  await page.locator('#help-tour').click();
  await expect(tour(page)).toBeVisible();
  await expect(page.locator('#tour-next')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(tour(page)).toHaveCount(0);
});

for (const theme of ['dusk', 'plum']) {
  test(`on a 360 px phone the tour card stays on screen and off what it points at (${theme})`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await seed(page, { ...own(), prefs: { ...own().prefs, theme } });
    await page.goto('/#help');
    await page.locator('#take-tour').click();
    for (let step = 0; step < 5; step += 1) {
      const card = await tour(page).boundingBox();
      const target = await page.locator('.toured').boundingBox();
      expect(card.x).toBeGreaterThanOrEqual(0);
      expect(card.x + card.width).toBeLessThanOrEqual(360);
      expect(card.y).toBeGreaterThanOrEqual(0);
      expect(card.y + card.height).toBeLessThanOrEqual(740);
      const overlaps = card.x < target.x + target.width && target.x < card.x + card.width && card.y < target.y + target.height && target.y < card.y + card.height;
      expect(overlaps, `step ${step + 1}`).toBe(false);
      if (step === 0) await page.screenshot({ path: `tests/out/tour-360-${theme}.png` });
      await page.locator('#tour-next').click();
    }
    await expect(tour(page)).toHaveCount(0);
  });
}

test('the user guide: search finds sections, says when nothing matches, and Guided setup opens', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#help');
  await expect(page.locator('h1')).toHaveText('Help');
  const sections = page.getByTestId('guide-section');
  const total = await sections.count();
  expect(total).toBeGreaterThan(15);
  await page.locator('#guide-search').fill('neet');
  await expect(sections.filter({ visible: true })).not.toHaveCount(0);
  for (const section of await sections.filter({ visible: true }).all()) {
    await expect(section).toContainText(/NEET/);
    await expect(section).toHaveAttribute('open', '');
  }
  await page.locator('#guide-search').fill('weightage');
  await expect(sections.filter({ visible: true })).toHaveCount(1);
  await page.locator('#guide-search').fill('cafe');
  await expect(sections.filter({ visible: true })).toHaveCount(1);
  await page.locator('#guide-search').fill('zebra crossing');
  await expect(page.locator('#guide-empty')).toBeVisible();
  await page.locator('#guide-search').fill('');
  await expect(sections.filter({ visible: true })).toHaveCount(total);
  await page.locator('#guide-setup').click();
  await expect(setup(page)).toBeVisible();
});

test('school and entrance-exam schemes: start a new scheme from the library, or pick one for a subject', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#settings');
  await page.locator('#new-scheme').click();
  await page.locator('#scheme-start').selectOption({ label: 'NEET UG (720)' });
  await expect(page.locator('#scheme-name')).toHaveValue('NEET UG (720)');
  await expect(page.locator('#scheme-start')).toBeFocused();
  await expect(page.getByTestId('part-rows').locator('.part-row')).toHaveCount(4);
  await expect(page.locator('#scheme-grades')).toHaveValue('none');
  await page.locator('dialog[open] button[type=submit]').click();
  expect((await saved(page)).schemes.at(-1)).toMatchObject({ name: 'NEET UG (720)', grades: [] });

  await page.goto('/#subjects');
  await page.locator('#add-subject').click();
  await page.locator('#subject-name').fill('CAT mocks');
  await page.locator('#subject-scheme').selectOption({ label: 'CAT (204)' });
  await page.locator('dialog[open] button[type=submit]').click();
  const state = await saved(page);
  const subject = state.subjects.find(item => item.name === 'CAT mocks');
  expect(subject.schemeId).toBe('cat');
  expect(state.schemes.filter(scheme => scheme.id === 'cat')).toHaveLength(1);
  await page.goto(`/#subject/${subject.id}`);
  await expect(page.locator('.marks-note')).toContainText('+3 for a right answer');
  await expect(page.getByTestId('grade-list')).toHaveCount(0);
});

test('a redraw keeps sections open or closed as you left them; another page starts fresh', async ({ page }) => {
  await page.goto('/#help');
  await page.locator('#guide-2 summary').click();
  await page.locator('#guide-0 summary').click();
  await expect(page.locator('#guide-2')).toHaveAttribute('open', '');
  // What a save or arriving friends data does: draw the page again
  await page.evaluate(() => window.dispatchEvent(new Event('padhai:redraw')));
  await expect(page.locator('#guide-2')).toHaveAttribute('open', '');
  await expect(page.locator('#guide-0')).not.toHaveAttribute('open', '');
  await page.goto('/#home');
  await page.goto('/#help');
  await expect(page.locator('#guide-0')).toHaveAttribute('open', '');
  await expect(page.locator('#guide-2')).not.toHaveAttribute('open', '');
});
