import { test, expect, seed } from './fixtures.js';
import { exampleState } from '../engineering-state.js';

// The example data in a chosen theme, so layouts are checked with real-looking content
const exampleIn = theme => ({ ...exampleState(), prefs: { ...exampleState().prefs, theme } });

const WIDTHS = [360, 390, 720, 1280, 1920];
const THEMES = { dusk: 'Dusk Copper', plum: 'Plum & Cream' };
const PAGES = ['home', 'subjects', 'subject/ex-maths', 'topic/ex-maths/ex-maths-c1-t3', 'syllabus', 'exams', 'goals', 'tasks', 'calendar', 'settings', 'timetable', 'journal', 'flashcards', 'notes', 'note/ex-note-1', 'resources', 'books', 'reports', 'templates', 'help', 'nowhere'];
const PHONE = 680;

for (const [theme, themeName] of Object.entries(THEMES)) {
  for (const width of WIDTHS) {
    test(`${themeName} at ${width} px: no sideways scrolling, right navigation`, async ({ page }) => {
      // 390 and 1280 px also take a full-page screenshot of every page, so they get longer
      test.slow(width === 390 || width === 1280);
      await seed(page, exampleIn(theme));
      await page.setViewportSize({ width, height: 860 });
      for (const route of PAGES) {
        await page.goto(`/#${route}`);
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await expect(page.locator('h1')).toBeVisible();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `#${route} scrolls sideways`).toBeLessThanOrEqual(0);
      }
      // Focus mode fills the screen, and must fit every width too
      await page.goto('/#home');
      await page.locator('#focus-mode-open').click();
      await expect(page.locator('#focus-mode')).toBeVisible();
      expect(await page.locator('#focus-mode').evaluate(element => element.scrollWidth - element.clientWidth), 'focus mode scrolls sideways').toBeLessThanOrEqual(0);
      if (width === 390 || width === 1280) await page.screenshot({ path: `tests/out/focus-mode-${theme}-${width}.png` });
      await page.keyboard.press('Escape');
      // The weekly timetable is a second view of the Timetable page
      await page.goto('/#timetable');
      await page.locator('#tab-grid').click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'the weekly timetable scrolls sideways').toBeLessThanOrEqual(0);
      if (width <= PHONE) {
        await expect(page.locator('.bottombar')).toBeVisible();
        await expect(page.locator('#fab')).toBeVisible();
        await expect(page.locator('#sidebar')).toBeHidden();
        await expect(page.locator('#menu-btn')).toBeVisible();
      } else {
        await expect(page.locator('.bottombar')).toBeHidden();
        await expect(page.locator('#sidebar')).toBeVisible();
        await expect(page.locator('#menu-btn')).toBeHidden();
      }
      if (width === 390 || width === 1280) {
        for (const route of ['home', 'subjects', 'subject/ex-maths', 'topic/ex-maths/ex-maths-c1-t3', 'syllabus', 'exams', 'goals', 'tasks', 'calendar', 'settings', 'timetable', 'journal', 'flashcards', 'notes', 'note/ex-note-1', 'resources', 'books', 'reports', 'templates', 'help']) {
          await page.goto(`/#${route}`);
          if (route === 'timetable') await page.locator('#tab-week').click();
          await page.screenshot({ path: `tests/out/${route.split('/')[0]}-${theme}-${width}.png`, fullPage: true });
        }
        // The whole-term report, and the report as it prints
        await page.goto('/#reports');
        await page.locator('#report-term').click();
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'the term report scrolls sideways').toBeLessThanOrEqual(0);
        await page.screenshot({ path: `tests/out/reports-term-${theme}-${width}.png`, fullPage: true });
        await page.locator('#report-week').click();
        if (width === 1280) {
          await page.emulateMedia({ media: 'print' });
          await page.screenshot({ path: `tests/out/reports-print-${theme}.png`, fullPage: true });
          await page.emulateMedia({ media: 'screen' });
        }
        // A flashcard review, turned over
        await page.goto('/#flashcards');
        await page.locator('#review-start').click();
        await page.locator('#review-flip').click();
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'the review scrolls sideways').toBeLessThanOrEqual(0);
        await page.screenshot({ path: `tests/out/review-${theme}-${width}.png`, fullPage: true });
        await page.locator('#review-stop').click();
        await page.goto('/#subjects');
        await page.locator('[data-action=edit-subject]').first().click();
        await page.screenshot({ path: `tests/out/subject-dialog-${theme}-${width}.png` });
        const box = await page.locator('dialog[open]').boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        await page.keyboard.press('Escape');
        // The scheme editor in formula mode, its widest form
        await page.goto('/#exams');
        await page.locator('#edit-scheme-iitm-foundation').click();
        const editor = page.locator('dialog[open]');
        await page.screenshot({ path: `tests/out/scheme-dialog-${theme}-${width}.png` });
        const editorBox = await editor.boundingBox();
        expect(editorBox.x + editorBox.width).toBeLessThanOrEqual(width);
        expect(await editor.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0);
        await page.keyboard.press('Escape');
        await page.goto('/#timetable');
        await page.locator('#tab-grid').click();
        await page.screenshot({ path: `tests/out/timetable-grid-${theme}-${width}.png`, fullPage: true });
        await page.locator('#add-class').click();
        await page.screenshot({ path: `tests/out/class-dialog-${theme}-${width}.png` });
        const classBox = await page.locator('dialog[open]').boundingBox();
        expect(classBox.x + classBox.width).toBeLessThanOrEqual(width);
      }
    });
  }
}

// Fonts are a little wider on some computers (GitHub's Linux runner was 30 px wider at 720 px).
// Stretching every letter checks the layout has room to spare, not just enough on this machine.
for (const width of WIDTHS) {
  test(`${width} px with wider text still has no sideways scrolling`, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 });
    for (const route of PAGES) {
      await page.goto(`/#${route}`);
      await page.addStyleTag({ content: '* { letter-spacing: 0.06em !important; }' });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `#${route} scrolls sideways`).toBeLessThanOrEqual(0);
    }
  });
}

test('on a phone, the end of the page is never hidden under the bottom bar or + button', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/#settings');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const last = await page.getByTestId('where').boundingBox();
  const fab = await page.locator('#fab').boundingBox();
  const bottomBar = await page.locator('#bottombar').boundingBox();
  expect(last.y + last.height).toBeLessThanOrEqual(Math.min(fab.y, bottomBar.y));
});

test('on a phone, toasts sit above the + button', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  await page.locator('#sign-in').click();
  const toast = await page.locator('.toast').boundingBox();
  const fab = await page.locator('#fab').boundingBox();
  expect(toast.y + toast.height).toBeLessThanOrEqual(fab.y);
});

test('on a phone, the menu opens the sidebar and closes after picking a page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/');
  await page.locator('#menu-btn').click();
  await expect(page.locator('#sidebar')).toBeVisible();
  await expect(page.locator('#menu-btn')).toHaveAttribute('aria-expanded', 'true');
  await page.locator('.sidebar [data-route=settings]').click();
  await expect(page.locator('h1')).toHaveText('Settings');
  await expect(page.locator('#sidebar')).toBeHidden();
  // Esc closes it too, and focus goes back to the menu button
  await page.locator('#menu-btn').click();
  await expect(page.locator('#sidebar')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#sidebar')).toBeHidden();
  await expect(page.locator('#menu-btn')).toBeFocused();
});

test('on a phone, the bottom bar moves between pages', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await page.goto('/');
  await page.locator('.bottombar [data-route=tasks]').click();
  await expect(page.locator('h1')).toHaveText('Tasks');
  await expect(page.locator('.bottombar [data-route=tasks]')).toHaveAttribute('aria-current', 'page');
});
