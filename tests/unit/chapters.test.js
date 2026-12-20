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

import { parseChapters, parseTopics, move, MAX_CHAPTERS, MAX_TOPICS, MAX_TITLE } from '../../js/chapters.js';

const counter = () => {
  let next = 0;
  return () => `id${++next}`;
};
const titles = chapters => chapters.map(chapter => [chapter.title, chapter.topics.map(topic => topic.title)]);

test('pasted chapters: one per line, "-" lines are topics of the chapter above', () => {
  const text = `Complex Numbers
- De Moivre's theorem
-Roots of complex numbers

Matrices
  - Rank of a matrix  `;
  const { chapters, topicCount, skipped } = parseChapters(text, counter());
  assert.deepEqual(titles(chapters), [
    ['Complex Numbers', ["De Moivre's theorem", 'Roots of complex numbers']],
    ['Matrices', ['Rank of a matrix']],
  ]);
  assert.equal(topicCount, 3);
  assert.equal(skipped, 0);
});

test('new topics start as Not started with no due date, difficulty or notes', () => {
  const { chapters } = parseChapters('Optics\n- Lenses', counter());
  assert.deepEqual(chapters[0], {
    id: 'id1', title: 'Optics', done: false, doneAt: null,
    topics: [{ id: 'id2', title: 'Lenses', status: 'todo', due: null, difficulty: null, notes: '', doneAt: null }],
  });
});

test('bullets pasted from documents (•, *, –) also mark topics, and Windows line endings work', () => {
  const { chapters } = parseChapters('Waves\r\n• Interference\r\n* Diffraction\r\n– Polarisation', counter());
  assert.deepEqual(titles(chapters), [['Waves', ['Interference', 'Diffraction', 'Polarisation']]]);
});

test('topics before any chapter go into a General chapter', () => {
  const { chapters } = parseChapters('- Units\n- Dimensions\nKinematics', counter());
  assert.deepEqual(titles(chapters), [['General', ['Units', 'Dimensions']], ['Kinematics', []]]);
});

test('blank lines, lone bullets and extra spaces are ignored', () => {
  const { chapters } = parseChapters('\n  \n-\n   Thermo    dynamics  \n-   \n', counter());
  assert.deepEqual(titles(chapters), [['Thermo dynamics', []]]);
  assert.deepEqual(parseChapters('', counter()).chapters, []);
  assert.deepEqual(parseChapters(undefined, counter()).chapters, []);
});

test('very long lines are cut, and huge pastes are capped and counted', () => {
  const { chapters } = parseChapters('x'.repeat(500), counter());
  assert.equal(chapters[0].title.length, MAX_TITLE);
  const many = Array.from({ length: MAX_CHAPTERS + 5 }, (_, index) => `Chapter ${index}`).join('\n');
  const result = parseChapters(many, counter());
  assert.equal(result.chapters.length, MAX_CHAPTERS);
  assert.equal(result.skipped, 5);
  const topics = `One\n${Array.from({ length: MAX_TOPICS + 2 }, () => '- t').join('\n')}`;
  assert.equal(parseChapters(topics, counter()).skipped, 2);
});

test('pasted topics: one per line, bullets optional, capped by the room left', () => {
  const { topics, skipped } = parseTopics('- Hall effect\nFermi level\n\n', counter());
  assert.deepEqual(topics.map(topic => topic.title), ['Hall effect', 'Fermi level']);
  assert.equal(skipped, 0);
  assert.equal(parseTopics('a\nb\nc', counter(), 2).skipped, 1);
});

test('move shifts an item up or down and refuses to go past the ends', () => {
  const list = ['a', 'b', 'c'];
  assert.equal(move(list, 0, 1), true);
  assert.deepEqual(list, ['b', 'a', 'c']);
  assert.equal(move(list, 2, -1), true);
  assert.deepEqual(list, ['b', 'c', 'a']);
  assert.equal(move(list, 0, -1), false);
  assert.equal(move(list, 2, 1), false);
  assert.equal(move(list, 5, -1), false);
  assert.deepEqual(list, ['b', 'c', 'a']);
});

import { statusChanges, chapterChanges, makeTopic, makeChapter } from '../../js/chapters.js';

test('Completed records the day it was finished; any other status clears it', () => {
  const topic = makeTopic('t', 'Rank');
  assert.equal(topic.doneAt, null);
  assert.equal(makeChapter('c', 'Matrices').doneAt, null);
  const done = { ...topic, ...statusChanges(topic, 'done', '2026-12-16') };
  assert.deepEqual(statusChanges(topic, 'done', '2026-12-16'), { status: 'done', doneAt: '2026-12-16' });
  // Choosing Completed again later keeps the first date
  assert.equal(statusChanges(done, 'done', '2026-12-20').doneAt, '2026-12-16');
  assert.deepEqual(statusChanges(done, 'revise', '2026-12-20'), { status: 'revise', doneAt: null });
  assert.deepEqual(chapterChanges(true, '2026-12-16'), { done: true, doneAt: '2026-12-16' });
  assert.deepEqual(chapterChanges(false, '2026-12-16'), { done: false, doneAt: null });
});
