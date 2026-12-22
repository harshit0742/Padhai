import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kindLabel, searchIndex, searchItems } from '../../js/search.js';
import { exampleState } from '../../js/features/example.js';

const state = exampleState(new Date(2026, 11, 16, 10));
const index = searchIndex(state, [{ route: 'reports', title: 'Reports' }]);
const find = query => searchItems(index, query);

test('the index holds subjects, chapters, topics, tasks, notes, links, books, cards and pages', () => {
  const kinds = new Set(index.map(item => item.kind));
  for (const kind of ['subject', 'chapter', 'topic', 'task', 'exam', 'note', 'link', 'book', 'card', 'page']) assert.ok(kinds.has(kind), kind);
  assert.equal(kindLabel('card'), 'Flashcard');
});

test('every word must match, in any order, ignoring case and accents', () => {
  assert.equal(find('rank matrix')[0].title, 'Rank of a matrix');
  assert.equal(find('MATRIX RANK')[0].title, 'Rank of a matrix');
  assert.equal(find('schrödinger').length, find('schrodinger').length);
  assert.deepEqual(find('zzz nothing'), []);
  assert.deepEqual(find('   '), []);
});

test('a title that starts with the words comes first, then titles, then the line underneath', () => {
  const results = find('engineering mathematics');
  assert.equal(results[0].title, 'Engineering Mathematics-I');
  assert.equal(results[0].kind, 'subject');
  // Topics of that subject match through their subject name, so they come after titles
  const firstSubLineMatch = results.findIndex(item => !item.title.toLowerCase().includes('mathematics'));
  if (firstSubLineMatch !== -1) assert.ok(results.slice(firstSubLineMatch).every(item => !item.title.toLowerCase().includes('engineering mathematics')));
});

test('note bodies and topic notes are searched too, and results are capped', () => {
  assert.ok(find('echelon').some(item => item.kind === 'note'));
  assert.ok(searchItems(index, 'e', 5).length <= 5);
  assert.equal(find('reports')[0].href, '#reports');
});
