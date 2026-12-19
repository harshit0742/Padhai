import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esc } from '../../js/ui.js';

test('esc makes text safe for HTML', () => {
  assert.equal(esc(`<img src=x onerror="alert('hi')">&`), '&lt;img src=x onerror=&quot;alert(&#39;hi&#39;)&quot;&gt;&amp;');
});

test('esc copes with numbers, null and undefined', () => {
  assert.equal(esc(42), '42');
  assert.equal(esc(null), '');
  assert.equal(esc(undefined), '');
});
