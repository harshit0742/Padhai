import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { THEMES, AUTO, DEFAULT_THEME, resolveTheme } from '../../js/theme.js';

const json = JSON.parse(readFileSync(new URL('../../design/themes.json', import.meta.url), 'utf8'));
const css = readFileSync(new URL('../../design/themes.css', import.meta.url), 'utf8');

test('js/theme.js lists exactly the themes in design/themes.json, with the same names and modes', () => {
  assert.deepEqual(
    THEMES.map(({ id, name, dark }) => ({ id, name, dark })),
    Object.entries(json.themes).map(([id, theme]) => ({ id, name: theme.name, dark: theme.dark })),
  );
});

test('every theme has a rule in design/themes.css', () => {
  for (const { id } of THEMES) assert.match(css, new RegExp(`\\[data-theme=${id}\\]\\{`), id);
});

test('default and Automatic match design/themes.json', () => {
  assert.equal(DEFAULT_THEME, json.default);
  assert.deepEqual(AUTO, json.auto);
});

test('resolveTheme handles Automatic, known and unknown choices', () => {
  assert.equal(resolveTheme('auto', true), 'dusk');
  assert.equal(resolveTheme('auto', false), 'plum');
  assert.equal(resolveTheme('forest', false), 'forest');
  assert.equal(resolveTheme('neon', true), 'dusk');
  assert.equal(resolveTheme(undefined, false), 'dusk');
});
