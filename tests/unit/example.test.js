import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exampleState } from '../../js/features/example.js';
import { migrate, migrations } from '../../js/store.js';
import { STATUSES } from '../../js/chapters.js';
import { evaluate } from '../../js/marks.js';

const state = exampleState();

test('example data is at the newest version and marked as example', () => {
  assert.equal(state.version, migrations.length);
  assert.equal(state.example, true);
  assert.deepEqual(migrate(structuredClone(state)), state, 'migrating again changes nothing');
});

test('every subject belongs to a real term and the chosen term exists', () => {
  const termIds = new Set(state.terms.map(term => term.id));
  assert.ok(termIds.has(state.prefs.termId));
  for (const subject of state.subjects) assert.ok(termIds.has(subject.termId), subject.name);
});

test('every id is unique', () => {
  const ids = [
    ...state.terms.map(term => term.id),
    ...state.subjects.flatMap(subject => [
      subject.id,
      ...subject.chapters.flatMap(chapter => [chapter.id, ...chapter.topics.map(topic => topic.id)]),
    ]),
  ];
  assert.equal(new Set(ids).size, ids.length);
});

test('subjects have valid colours, credits, targets and topic statuses', () => {
  const statuses = new Set(STATUSES.map(status => status.id));
  for (const subject of state.subjects) {
    assert.ok(Number.isInteger(subject.hue) && subject.hue >= 0 && subject.hue <= 5, subject.name);
    assert.ok(subject.credits >= 0 && subject.target >= 0 && subject.target <= 100, subject.name);
    for (const chapter of subject.chapters) for (const topic of chapter.topics) assert.ok(statuses.has(topic.status), topic.title);
  }
});

test('the example data is fresh each time, so editing one copy never changes another', () => {
  const copy = exampleState();
  copy.subjects[0].name = 'Changed';
  assert.notEqual(exampleState().subjects[0].name, 'Changed');
});

test('every example subject uses a real scheme, and every mark fits its part', () => {
  for (const subject of state.subjects) {
    const scheme = state.schemes.find(item => item.id === subject.schemeId);
    assert.ok(scheme, `${subject.name} has a scheme`);
    for (const [partId, value] of Object.entries(subject.scores)) {
      const part = scheme.parts.find(item => item.id === partId);
      assert.ok(part, `${subject.name}: ${partId} is a part of ${scheme.name}`);
      assert.ok(value >= 0 && value <= part.max, `${subject.name}: ${partId} is within 0–${part.max}`);
      assert.match(subject.scoreDates[partId], /^\d{4}-\d{2}-\d{2}$/);
    }
    assert.equal(evaluate(scheme, subject.scores, subject.target).error, undefined);
  }
});

test('example Mathematics shows the marks still needed: 41 of 50 in the final', () => {
  const maths = state.subjects.find(subject => subject.id === 'ex-maths');
  const scheme = state.schemes.find(item => item.id === maths.schemeId);
  const result = evaluate(scheme, maths.scores, maths.target);
  assert.equal(result.needed.status, 'reachable');
  assert.deepEqual(result.needed.parts.map(({ part, marks }) => [part.name, marks, part.max]), [['Final exam', 41, 50]]);
});

test('example tasks are dated from today, and use real subjects', () => {
  const fixed = exampleState(new Date(2026, 11, 16, 10));
  const byId = Object.fromEntries(fixed.tasks.map(task => [task.id, task]));
  assert.equal(byId['ex-task-1'].date, '2026-12-16');
  assert.equal(byId['ex-task-3'].date, '2026-12-15', 'one overdue task, to show Move to tomorrow');
  assert.equal(byId['ex-task-5'].kind, 'exam');
  assert.equal(byId['ex-task-7'].date, '2026-12-14', 'the week task is stored as its Monday');
  assert.equal(byId['ex-task-8'].date, '2026-12-01');
  const subjectIds = new Set(fixed.subjects.map(subject => subject.id));
  for (const task of fixed.tasks) assert.ok(task.subjectId === null || subjectIds.has(task.subjectId), task.title);
  assert.equal(fixed.subjects[0].chapters[2].topics[0].due, '2026-12-18');
});

test('example classes are valid, linked to real subjects and never clash', async () => {
  const { checkSlot, clashes } = await import('../../js/timetable.js');
  const state = exampleState(new Date(2026, 11, 16, 10));
  assert.ok(state.slots.length >= 15);
  const ids = new Set(state.subjects.map(subject => subject.id));
  for (const slot of state.slots) {
    assert.deepEqual(checkSlot(slot), [], slot.id);
    assert.ok(slot.id.startsWith('ex-'));
    if (slot.subjectId) assert.ok(ids.has(slot.subjectId), slot.subjectId);
    assert.deepEqual(clashes(state.slots, slot), [], slot.id);
  }
  assert.deepEqual(state.ev.map(event => event.date), ['2026-12-17', '2026-12-22']);
  assert.ok(state.ev.every(event => event.uid.startsWith('ex-')));
});

test('every example subject is general: no college, board or exam of its own', () => {
  const text = JSON.stringify(state);
  assert.doesNotMatch(text, /engineering|IIT|TCET|Mumbai|\bISE\b|End sem|SGPA|semester|JEE|NEET|CBSE/i);
  // Two kinds of learner: a term of classes, and something learned alone
  assert.deepEqual(state.terms.map(term => [term.name, state.subjects.filter(subject => subject.termId === term.id).length]), [['This term', 5], ['Learning on my own', 2]]);
});

test('the engineering state for tests is still a valid save', async () => {
  const { exampleState: engineeringState } = await import('../engineering-state.js');
  const save = engineeringState();
  assert.deepEqual(migrate(structuredClone(save)), save);
});

test('example cards, notes, links and books are valid and linked to real subjects', async () => {
  const { checkCard, dueCards } = await import('../../js/cards.js');
  const { checkResource, checkBook, safeUrl } = await import('../../js/materials.js');
  const state = exampleState(new Date(2026, 11, 16, 10));
  const ids = new Set(state.subjects.map(subject => subject.id));
  const items = [...state.cards, ...state.notes, ...state.res, ...state.books];
  assert.ok(items.every(item => item.id.startsWith('ex-')));
  assert.ok(items.every(item => !item.subjectId || ids.has(item.subjectId)));
  for (const card of state.cards) assert.deepEqual(checkCard(card), [], card.id);
  for (const resource of state.res) {
    assert.deepEqual(checkResource(resource), [], resource.id);
    assert.equal(safeUrl(resource.url), resource.url);
  }
  for (const book of state.books) assert.deepEqual(checkBook(book), [], book.id);
  assert.equal(dueCards(state.cards, '2026-12-16').length, 3);
  assert.equal(state.notes.length, 2);
});
