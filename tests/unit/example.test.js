import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exampleState } from '../../js/features/example.js';
import { migrate, migrations } from '../../js/store.js';
import { STATUSES } from '../../js/chapters.js';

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
