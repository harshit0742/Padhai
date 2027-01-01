import AxeBuilder from '@axe-core/playwright';
import { test, expect, seed } from './fixtures.js';
import { exampleState } from '../engineering-state.js';

// Accessibility: axe checks each page against WCAG 2.1 A and AA, in Dusk Copper and Plum & Cream.
const PAGES = ['home', 'subjects', 'subject/ex-maths', 'syllabus', 'exams', 'goals', 'tasks', 'calendar', 'timetable', 'journal', 'notes', 'flashcards', 'resources', 'books', 'reports', 'templates', 'friends', 'groups', 'sharing', 'settings', 'help'];
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

const scan = page => new AxeBuilder({ page }).withTags(TAGS).analyze();
const summary = results => results.violations.map(item => `${item.id} (${item.impact}): ${item.nodes.length}× ${item.nodes.slice(0, 3).map(node => node.target.join(' ')).join(' | ')}`);

// On a phone some labels are hidden (the search button is only a magnifying glass), so that's checked too
for (const [theme, width] of [['dusk', 1280], ['plum', 1280], ['plum', 390]]) {
  test(`every page passes axe in ${theme} at ${width} px`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height: 800 });
    const state = exampleState(new Date('2026-12-16T10:00:00'));
    state.prefs.theme = theme;
    await seed(page, state);
    const found = {};
    for (const route of PAGES) {
      await page.goto(`/#${route}`);
      await expect(page.locator('h1')).toBeVisible();
      await page.waitForTimeout(150);
      const problems = summary(await scan(page));
      if (problems.length) found[route] = problems;
    }
    expect(found).toEqual({});
  });
}

// The windows people use most, open on top of the page (axe then checks the open dialog too)
const WINDOWS = [
  ['the task window', '#tasks', page => page.locator('.page-action').click()],
  ['Add something', '#home', page => page.getByRole('button', { name: 'Add something' }).first().click()],
  ['the help panel', '#home', page => page.locator('#help-btn').click()],
  ['search', '#home', page => page.keyboard.press('Control+k')],
  ['Choose your colours', '#settings', page => page.getByRole('button', { name: /Colour theme|Change theme/ }).first().click()],
  ['Guided setup', '#help', page => page.locator('#guide-setup').click()],
  ['the reminder card', '#home', page => page.locator('#bell').click()],
  ['a template', '#templates', page => page.locator('#tpl-open-jee-main').click()],
  ['sharing a template', '#subjects', page => page.locator('#share-term').click()],
];

for (const theme of ['dusk', 'plum']) {
  test(`open windows pass axe in ${theme}`, async ({ page }) => {
    test.slow();
    const state = exampleState(new Date('2026-12-16T10:00:00'));
    state.prefs.theme = theme;
    await seed(page, state);
    const found = {};
    for (const [name, route, open] of WINDOWS) {
      // A fresh page each time: going to the same address again wouldn't close the last window
      await page.goto(`/${route}`);
      await page.reload();
      await expect(page.locator('h1')).toBeVisible();
      await open(page);
      await expect(page.locator('dialog[open], .reminder-card').first(), name).toBeVisible();
      await page.waitForTimeout(300);
      const problems = summary(await scan(page));
      if (problems.length) found[name] = problems;
    }
    expect(found).toEqual({});
  });
}
