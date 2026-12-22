import { test, expect, seed, saved } from './fixtures.js';
import { exampleState } from '../../js/features/example.js';

// Wednesday 16 December 2026
const NOW = new Date('2026-12-16T10:00:00');
const withNote = body => {
  const state = { ...exampleState(NOW), example: false };
  state.notes.unshift({ id: 'n1', subjectId: null, title: 'Optics', body, updated: '2026-12-15' });
  return state;
};
const bodyOf = async page => (await saved(page))?.notes.find(note => note.id === 'n1')?.body;
const menu = page => page.locator('#note-body-menu');
const block = (page, index) => page.locator(`#note-body-b${index}`);

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

test('"/" turns a line into a heading, bullet, to-do, quote or divider, all by keyboard', async ({ page }) => {
  await seed(page, withNote(''));
  await page.goto('/#note/n1');
  await expect(block(page, 0)).toHaveAttribute('data-placeholder', 'Write something, or press / for commands');
  await block(page, 0).click();

  await page.keyboard.type('/');
  await expect(menu(page)).toBeVisible();
  await expect(menu(page).getByRole('option')).toHaveCount(6);
  await expect(block(page, 0)).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.type('head');
  await expect(menu(page).getByRole('option')).toHaveText([/Heading/]);
  await page.keyboard.press('Enter');
  await expect(menu(page)).toBeHidden();
  await expect(page.getByRole('textbox', { name: 'Heading' })).toBeFocused();
  await page.keyboard.type('Optics');

  // "- " is a shortcut for a bullet, and Enter carries the list on
  await page.keyboard.press('Enter');
  await page.keyboard.type('- Lens formula');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Mirror formula');
  await expect(page.locator('.blk-b')).toHaveCount(2);
  // Enter on an empty bullet ends the list. Typing "n" never opens the New task window here
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(page.locator('.blk-b')).toHaveCount(2);
  await expect(page.locator('dialog[open]')).toHaveCount(0);

  // Arrow keys pick in the menu
  await page.keyboard.type('/to');
  await expect(menu(page).getByRole('option')).toHaveText([/To-do/]);
  await page.keyboard.press('Enter');
  await page.keyboard.type('Revise ray diagrams');
  // A new to-do, then Backspace turns the empty one back into text
  await page.keyboard.press('Enter');
  await expect(page.locator('.blk-t')).toHaveCount(2);
  await page.keyboard.press('Backspace');
  await expect(page.locator('.blk-t')).toHaveCount(1);
  await page.keyboard.type('/');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(menu(page).locator('[aria-selected=true]')).toContainText('Quote');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Sign convention matters');
  await page.keyboard.press('Enter');
  await page.keyboard.type('/divider');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('separator', { name: /Divider/ })).toHaveCount(1);
  await page.keyboard.type('End');

  // Leaving the note saves it as plain lines
  await page.locator('#note-title').click();
  await expect.poll(() => bodyOf(page)).toBe('# Optics\n- Lens formula\n- Mirror formula\n[ ] Revise ray diagrams\n> Sign convention matters\n---\nEnd');

  // Ticking a to-do saves at once
  await page.getByRole('checkbox', { name: 'Revise ray diagrams' }).check();
  await expect.poll(() => bodyOf(page)).toContain('[x] Revise ray diagrams');
  await expect(page.locator('.blk-t')).toHaveClass(/is-done/);

  await page.reload();
  await expect(page.locator('.blk-h .blk-text')).toHaveText('Optics');
  await expect(page.locator('.blk-b .blk-text')).toHaveText(['Lens formula', 'Mirror formula']);
  await expect(page.getByRole('checkbox', { name: 'Revise ray diagrams' })).toBeChecked();
  await expect(page.locator('.blk-q .blk-text')).toHaveText('Sign convention matters');
  await expect(page.getByRole('separator')).toHaveCount(1);
});

test('the menu: Esc closes it, a word that matches nothing hides it, and a click picks', async ({ page }) => {
  await seed(page, withNote(''));
  await page.goto('/#note/n1');
  await block(page, 0).click();
  await page.keyboard.type('/');
  await expect(menu(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu(page)).toBeHidden();
  await expect(block(page, 0)).toHaveText('/');
  await expect(page).toHaveURL(/#note\/n1$/);

  await page.keyboard.type('zebra');
  await expect(menu(page)).toBeHidden();
  for (let i = 0; i < 5; i += 1) await page.keyboard.press('Backspace');
  await expect(menu(page)).toBeVisible();
  await menu(page).getByRole('option', { name: /Bullet/ }).click();
  await expect(menu(page)).toBeHidden();
  await expect(page.getByRole('textbox', { name: 'Bullet' })).toBeFocused();
  await page.keyboard.type('Snell’s law');
  // Going to another page saves too
  await page.evaluate(() => { location.hash = '#notes'; });
  await expect.poll(() => bodyOf(page)).toBe('- Snell’s law');
  await expect(page.getByTestId('note-card').first()).toContainText('Snell’s law');
});

test('Backspace joins lines, arrows move between them, and pasted lines become blocks', async ({ page }) => {
  await seed(page, withNote('First line\nSecond line'));
  await page.goto('/#note/n1');
  await block(page, 1).click();
  await page.keyboard.press('Home');
  await page.keyboard.press('Backspace');
  await expect(page.locator('.blk')).toHaveCount(1);
  await page.keyboard.type(' and ');
  await expect(block(page, 0)).toHaveText('First line and Second line');

  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(block(page, 1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(block(page, 0)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(block(page, 1)).toBeFocused();

  // Text that's pasted stays plain: marks make blocks, tags stay as words
  await block(page, 1).evaluate(element => {
    const data = new DataTransfer();
    data.setData('text/plain', '- <b>a</b>\n- b\n[ ] c');
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(page.locator('.blk-b .blk-text')).toHaveText(['<b>a</b>', 'b']);
  await expect(page.locator('.blk-b b')).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'To-do' })).toBeFocused();

  // Switching tabs saves
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await bodyOf(page)).toBe('First line and Second line\n- <b>a</b>\n- b\n[ ] c');
});

test('topic notes use blocks too, and Edit as plain text shows the marks', async ({ page }) => {
  await seed(page, { ...exampleState(NOW), example: false });
  await page.goto('/#topic/ex-maths/ex-maths-c1-t3');
  await expect(page.locator('#topic-notes')).toBeVisible();
  await page.locator('#topic-notes-b0').click();
  await page.keyboard.press('Control+End');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('[] Ask about Q3');
  await expect(page.locator('#topic-notes .blk-t')).toHaveCount(1);
  await page.locator('#topic-difficulty').focus();
  await expect.poll(async () => (await saved(page))?.subjects.find(s => s.id === 'ex-maths').chapters[0].topics[2].notes).toMatch(/\n\[ \] Ask about Q3$/);

  await page.locator('#topic-notes-mode').click();
  await expect(page.locator('#topic-notes-plain')).toHaveValue(/\[ \] Ask about Q3$/);
  await expect(page.locator('#topic-notes-mode')).toBeFocused();
  await page.locator('#topic-notes-plain').fill('# Rank\n- rows');
  await page.locator('#topic-difficulty').focus();
  await expect.poll(async () => (await saved(page)).subjects.find(s => s.id === 'ex-maths').chapters[0].topics[2].notes).toBe('# Rank\n- rows');
  await page.locator('#topic-notes-mode').click();
  await expect(page.locator('#topic-notes .blk-h .blk-text')).toHaveText('Rank');
  // The Notes page shows the words without the marks
  await page.goto('/#notes');
  await expect(page.getByTestId('topic-note').filter({ hasText: 'Rank rows' })).toHaveCount(1);
});

for (const theme of ['dusk', 'plum']) {
  test(`the editor and its menu fit a 360 px phone (${theme})`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const state = withNote('# Optics\n- Lens formula with a long line that has to wrap onto the next line on a phone\n[x] Done\n> Quote\n---\n');
    state.prefs.theme = theme;
    await seed(page, state);
    await page.goto('/#note/n1');
    await block(page, 5).click();
    await page.keyboard.type('/');
    await expect(menu(page)).toBeVisible();
    const box = await menu(page).boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(360);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `tests/out/blocks-360-${theme}.png`, fullPage: true });
  });
}
