import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STATUSES, progress } from '../../js/chapters.js';

const topic = status => ({ status });

test('the four topic statuses, in order', () => {
  assert.deepEqual(STATUSES.map(status => status.label), ['Not started', 'In progress', 'Completed', 'Revision needed']);
});

test('progress counts completed topics only', () => {
  const subject = { chapters: [{ topics: [topic('done'), topic('doing'), topic('revise'), topic('todo')] }] };
  assert.deepEqual(progress(subject), { done: 1, total: 4, percent: 25 });
});

test('a chapter without topics counts once, done when ticked', () => {
  const subject = { chapters: [{ done: true, topics: [] }, { done: false }, { topics: [topic('done')] }] };
  assert.deepEqual(progress(subject), { done: 2, total: 3, percent: 67 });
});

test('no chapters means nothing to count, not a division by zero', () => {
  assert.deepEqual(progress({ chapters: [] }), { done: 0, total: 0, percent: 0 });
  assert.deepEqual(progress({}), { done: 0, total: 0, percent: 0 });
  assert.deepEqual(progress(undefined), { done: 0, total: 0, percent: 0 });
});
