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

// WCAG contrast of two #rrggbb colours
const luminance = hex => {
  const [r, g, b] = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

test('text is readable in every theme (WCAG AA, 4.5:1): ink on the page and cards, and small text on a --pen fill', () => {
  for (const { id } of THEMES) {
    // A theme has several rules; its colours are in the one that sets --bg
    const rule = [...css.matchAll(new RegExp(`\\[data-theme=${id}\\][^{]*\\{([^}]*)\\}`, 'g'))].map(match => match[1]).find(body => body.includes('--bg:'));
    const value = name => rule.match(new RegExp(`--${name}:(#[0-9A-Fa-f]{6})`))?.[1];
    for (const [text, back] of [['ink', 'bg'], ['ink', 'card'], ['soft', 'card'], ['penink', 'pen']]) {
      assert.ok(contrast(value(text), value(back)) >= 4.5, `${id}: --${text} on --${back} is ${contrast(value(text), value(back)).toFixed(2)}:1`);
    }
  }
});

test('small text never sits on --acc (under 4.5:1 in the light themes): components use --pen for filled chips', () => {
  const styles = ['../../css/base.css', '../../css/components.css'].map(path => readFileSync(new URL(path, import.meta.url), 'utf8')).join('\n');
  const offenders = [...styles.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter(([, , body]) => /color:\s*var\(--penink\)/.test(body) && /background:\s*var\(--acc\)/.test(body)).map(([, selector]) => selector.trim());
  // The theme picker's tick is an icon, not text, so 3:1 is enough for it
  assert.deepEqual(offenders, ['.theme-check']);
});
