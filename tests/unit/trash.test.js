import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_CHARS, MAX_ITEMS, daysLeft, fileAway, readTrash, restoreEntry, tidy, vanished, whereFrom } from '../../js/trash.js';

const TODAY = '2026-12-22';
let counter = 0;
const makeId = () => `e${++counter}`;

const state = () => ({
  terms: [{ id: 'sem1', name: 'Semester 1' }],
  schemes: [{ id: 'college', name: 'College' }],
  subjects: [
    {
      id: 'maths', name: 'Maths', termId: 'sem1', schemeId: 'college',
      chapters: [
        { id: 'u1', title: 'Unit 1', topics: [{ id: 'm1', title: 'Matrices' }, { id: 'm2', title: 'Rank' }] },
        { id: 'u2', title: 'Unit 2', topics: [] },
      ],
    },
    { id: 'phy', name: 'Physics', termId: 'sem1', schemeId: 'college', chapters: [] },
  ],
  tasks: [{ id: 't1', title: 'Solve 10 problems', kind: 'task', subjectId: 'maths' }, { id: 't2', title: 'Maths IE', kind: 'exam', subjectId: 'maths' }, { id: 'ex-task-1', title: 'Example' }],
  notes: [{ id: 'n1', title: '', body: 'Formulas for\nrank' }],
  res: [], books: [], cards: [{ id: 'c1', front: 'What is a matrix?' }], slots: [], habits: [],
  trash: [],
});

test('vanished files deleted items with their kind, name and place, skipping example items on show', () => {
  const before = state();
  const after = state();
  after.tasks = [];
  after.notes = [];
  after.subjects[0].chapters[0].topics = [{ id: 'm1', title: 'Matrices' }];
  after.subjects[0].chapters.splice(1, 1);
  after.subjects.splice(1, 1);
  const entries = vanished(before, after, TODAY, makeId);
  assert.deepEqual(entries.map(entry => [entry.list, entry.kind, entry.name, entry.index]), [
    ['subjects', 'Subject', 'Physics', 1],
    ['tasks', 'Task', 'Solve 10 problems', 0],
    ['tasks', 'Exam', 'Maths IE', 1],
    ['tasks', 'Task', 'Example', 2],
    ['notes', 'Note', 'Formulas for', 0],
    ['topics', 'Topic', 'Rank', 1],
    ['chapters', 'Chapter', 'Unit 2', 1],
  ]);
  assert.ok(entries.every(entry => entry.at === TODAY && entry.item.id));
  // Example items are skipped while the example is on show, and filed once kept as yours
  const exampleBefore = { ...state(), example: true };
  const exampleAfter = { ...state(), example: true, tasks: [] };
  assert.deepEqual(vanished(exampleBefore, exampleAfter, TODAY, makeId).map(entry => entry.name), ['Solve 10 problems', 'Maths IE']);
  assert.deepEqual(vanished(state(), { ...state(), tasks: [] }, TODAY, makeId).map(entry => entry.name), ['Solve 10 problems', 'Maths IE', 'Example']);
  const topic = entries.find(entry => entry.list === 'topics');
  assert.equal(whereFrom(topic), 'Maths · Unit 1');
});

test('a deleted subject is one entry, with its chapters inside', () => {
  const before = state();
  const after = state();
  after.subjects.shift();
  const entries = vanished(before, after, TODAY, makeId);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].item.chapters.length, 2);
});

test('the trash keeps 30 days, the newest 100, and stays under the size cap', () => {
  const entry = (at, size = 10) => ({ id: makeId(), at, list: 'tasks', kind: 'Task', name: 'x', item: { id: makeId(), title: 'x'.repeat(size) } });
  assert.deepEqual(tidy([entry('2026-11-22'), entry('2026-11-23')], TODAY).map(item => item.at), ['2026-11-23']);
  assert.equal(tidy(Array.from({ length: 150 }, () => entry(TODAY)), TODAY).length, MAX_ITEMS);
  const big = tidy(Array.from({ length: 40 }, () => entry(TODAY, 3000)), TODAY);
  assert.ok(JSON.stringify(big).length <= MAX_CHARS && big.length < 40);
  const filed = fileAway([entry('2026-12-01')], [entry(TODAY)], TODAY);
  assert.deepEqual(filed.map(item => item.at), [TODAY, '2026-12-01'], 'newest first');
  assert.equal(daysLeft({ at: TODAY }, TODAY), '30 days left');
  assert.equal(daysLeft({ at: '2026-11-24' }, TODAY), '2 days left');
  assert.equal(daysLeft({ at: '2026-11-23' }, TODAY), 'Last day');
});

test('restoring puts an item back in its place and takes it out of the trash', () => {
  const before = state();
  const after = state();
  after.subjects[0].chapters[0].topics.shift();
  after.tasks.splice(1, 1);
  after.trash = vanished(before, after, TODAY, makeId);
  const topic = after.trash.find(entry => entry.list === 'topics');
  const exam = after.trash.find(entry => entry.list === 'tasks');
  assert.equal(restoreEntry(after, topic.id, 'sem1'), '');
  assert.deepEqual(after.subjects[0].chapters[0].topics.map(item => item.id), ['m1', 'm2']);
  assert.equal(restoreEntry(after, exam.id, 'sem1'), '');
  assert.deepEqual(after.tasks.map(item => item.id), ['t1', 't2', 'ex-task-1']);
  assert.deepEqual(after.trash, []);
  assert.equal(restoreEntry(after, exam.id, 'sem1'), 'That item is no longer in Recently deleted.');
});

test('restoring asks for the subject or chapter first, and fixes a missing term, scheme or subject', () => {
  const before = state();
  const after = state();
  after.subjects[0].chapters[0].topics.pop();
  const topicEntries = vanished(before, after, TODAY, makeId);
  const gone = state();
  gone.subjects = [];
  gone.trash = topicEntries;
  assert.equal(restoreEntry(gone, topicEntries[0].id, 'sem1'), 'Restore the subject Maths first.');
  const noChapter = state();
  noChapter.subjects[0].chapters = [];
  noChapter.trash = topicEntries;
  assert.equal(restoreEntry(noChapter, topicEntries[0].id, 'sem1'), 'Restore the chapter Unit 1 first.');

  const subjectGone = state();
  subjectGone.subjects.splice(1, 1);
  const [subjectEntry] = vanished(state(), subjectGone, TODAY, makeId);
  subjectGone.terms = [{ id: 'sem2', name: 'Semester 2' }];
  subjectGone.schemes = [{ id: 'iitm', name: 'IITM' }];
  subjectGone.trash = [subjectEntry];
  assert.equal(restoreEntry(subjectGone, subjectEntry.id, 'sem2'), '');
  const back = subjectGone.subjects.find(item => item.id === 'phy');
  assert.deepEqual([back.termId, back.schemeId], ['sem2', 'iitm']);

  const taskGone = state();
  taskGone.tasks.shift();
  const [taskEntry] = vanished(state(), taskGone, TODAY, makeId);
  taskGone.subjects = taskGone.subjects.filter(item => item.id !== 'maths');
  taskGone.trash = [taskEntry];
  restoreEntry(taskGone, taskEntry.id, 'sem1');
  assert.equal(taskGone.tasks[0].subjectId, null, 'a task whose subject is gone comes back without one');
});

test('readTrash keeps only well-formed entries', () => {
  assert.deepEqual(readTrash([{ id: 'a', at: TODAY, list: 'tasks', item: { id: 'x' } }, { id: 'b' }, 7]).map(entry => entry.id), ['a']);
  assert.deepEqual(readTrash(undefined), []);
});
