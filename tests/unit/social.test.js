import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHEERS, ago, buildCard, checkHandle, checkName, cheerText, cleanHandle, readCard, readCheers, readShare, sharesAnything, streakOf, summaryLine, visibleTo } from '../../js/social.js';
import { exampleState } from '../../js/features/example.js';
import { migrate } from '../../js/store.js';

// Wednesday 16 December 2026; its week runs Monday 14 to Sunday 20
const TODAY = '2026-12-16';

const own = () => {
  const state = migrate({});
  state.example = false;
  const termId = state.terms[0].id;
  state.prefs.termId = termId;
  state.subjects = [
    {
      id: 'm', termId, name: 'Maths', hue: 2, schemeId: state.schemes[0].id, scores: {}, chapters: [
        { id: 'c1', title: 'Matrices', done: false, topics: [
          { id: 't1', title: 'Rank', status: 'done', doneAt: '2026-12-15' },
          { id: 't2', title: 'Inverse', status: 'done', doneAt: '2026-12-01' },
          { id: 't3', title: 'Eigen', status: 'todo', doneAt: null },
          { id: 't4', title: 'Cayley', status: 'todo', doneAt: null },
        ] },
      ],
    },
  ];
  state.tasks = [
    { id: 'a', title: 'Secret plan', kind: 'task', scope: 'day', date: TODAY, done: true, doneAt: TODAY },
    { id: 'b', title: 'Read notes', kind: 'task', scope: 'day', date: TODAY, done: false },
    { id: 'e1', title: 'Maths ISE', kind: 'exam', scope: 'day', date: '2026-12-28', subjectId: 'm', done: false },
    { id: 'e2', title: 'Far away', kind: 'exam', scope: 'day', date: '2027-03-01', subjectId: 'm', done: false },
    { id: 'e3', title: 'Yesterday', kind: 'exam', scope: 'day', date: '2026-12-15', subjectId: 'm', done: false },
  ];
  state.focus = [
    { date: '2026-12-14', minutes: 50, subjectId: 'm' },
    { date: '2026-12-13', minutes: 25, subjectId: 'm' },
  ];
  return state;
};

test('handles are cleaned and checked like the server does', () => {
  assert.equal(cleanHandle('  @Riya_K '), 'riya_k');
  assert.equal(checkHandle('@Riya_K'), '');
  assert.match(checkHandle(''), /Choose a handle/);
  assert.match(checkHandle('ab'), /3 to 20/);
  assert.match(checkHandle('riya k'), /3 to 20/);
  assert.match(checkHandle('x'.repeat(21)), /3 to 20/);
  assert.match(checkName('  '), /Type the name/);
  assert.equal(checkName('Riya'), '');
});

test('sharing choices: unknown values become Only me', () => {
  assert.deepEqual(readShare({ progress: 'friends', marks: 'world' }), { progress: 'friends', streak: 'me', tasks: 'me', exams: 'me', marks: 'me' });
  assert.equal(sharesAnything(readShare(null)), false);
  assert.equal(sharesAnything({ exams: 'everyone' }), true);
});

test('the streak counts days in a row, and today not studied yet doesn’t break it', () => {
  const state = own();
  // 13 (focus), 14 (focus), 15 (topic), 16 (task) → 4 days
  assert.equal(streakOf(state, TODAY), 4);
  state.tasks[0].done = false;
  assert.equal(streakOf(state, TODAY), 3, 'today is still open');
  assert.equal(streakOf(state, '2026-12-18'), 0, 'a missed day ends it');
});

test('the card holds numbers, exam names and subject names, never task names', () => {
  const card = buildCard(own(), TODAY);
  assert.deepEqual(card.progress, { term: card.progress.term, subjects: [{ name: 'Maths', hue: 2, pct: 50 }], topicsWeek: 1 });
  assert.deepEqual(card.streak, { days: 4, focusWeek: 50 });
  assert.deepEqual(card.tasks, { doneToday: 1, doneWeek: 1, openToday: 1 });
  assert.deepEqual(card.exams, [{ title: 'Maths ISE', date: '2026-12-28', subject: 'Maths' }], 'only the next 30 days, not past ones');
  assert.deepEqual(card.marks, { subjects: [], overall: null });
  assert.ok(!JSON.stringify(card).includes('Secret plan'));
  assert.ok(!JSON.stringify(card).includes('Rank'));
});

test('example data shares nothing', () => {
  assert.deepEqual(buildCard(exampleState(), TODAY), {});
});

test('what a friend and what everyone sees', () => {
  const card = buildCard(own(), TODAY);
  const share = { progress: 'everyone', streak: 'friends', tasks: 'me', exams: 'friends', marks: 'me' };
  assert.deepEqual(Object.keys(visibleTo(card, share, 'friend')), ['progress', 'streak', 'exams']);
  assert.deepEqual(Object.keys(visibleTo(card, share, 'everyone')), ['progress']);
  assert.deepEqual(visibleTo(card, readShare({}), 'friend'), {});
});

test('a friend’s card is checked and capped before it is shown', () => {
  const card = readCard({
    progress: { term: 'Sem 1', subjects: [{ name: 'Maths', hue: 99, pct: 140 }, 'junk', { name: '<b>x</b>', pct: 'lots' }], topicsWeek: -3 },
    streak: { days: '7', focusWeek: 1e9 },
    exams: [{ title: 'ISE', date: 'tomorrow' }, { title: 'ESE', date: '2027-01-02' }],
    marks: { subjects: [{ name: 'Maths', pct: 81.5, grade: 'O' }], overall: { kind: 'gpa', value: 42 } },
    secrets: { a: 1 },
    tasks: 'many',
  });
  assert.deepEqual(card.progress.subjects, [{ name: 'Maths', hue: 5, pct: 100 }, { name: '<b>x</b>', hue: 0, pct: 0 }]);
  assert.equal(card.progress.topicsWeek, 0);
  assert.deepEqual(card.streak, { days: 7, focusWeek: 10080 });
  assert.deepEqual(card.exams, [{ title: 'ESE', date: '2027-01-02', subject: '' }]);
  assert.deepEqual(card.marks.overall, { kind: 'gpa', value: 10 });
  assert.equal(card.tasks, undefined);
  assert.equal(card.secrets, undefined);
  assert.deepEqual(readCard(null), {});
});

test('how long ago a card was updated', () => {
  const now = Date.parse('2026-12-16T12:00:00Z');
  assert.equal(ago('2026-12-16T11:59:30Z', now), 'just now');
  assert.equal(ago('2026-12-16T11:15:00Z', now), '45 min ago');
  assert.equal(ago('2026-12-16T09:00:00Z', now), '3 h ago');
  assert.equal(ago('2026-12-15T09:00:00Z', now), 'yesterday');
  assert.equal(ago('2026-12-12T09:00:00Z', now), '4 days ago');
  assert.equal(ago(null, now), '');
});

test('one line sums up a friend', () => {
  assert.equal(summaryLine({ streak: { days: 5 }, progress: { topicsWeek: 1 }, tasks: { doneToday: 2 } }), '5-day streak · 1 topic this week · 2 tasks done today');
  assert.equal(summaryLine({ streak: { days: 0 } }), 'No streak yet');
  assert.equal(summaryLine({ exams: [{}] }), '1 exam coming up');
  assert.equal(summaryLine({}), '');
});

test('cheers: five fixed messages, and what the server sends is checked, capped and newest first', () => {
  assert.equal(CHEERS.length, 5, 'the server accepts 0 to 4');
  assert.equal(cheerText(3), '💛 Rooting for you');
  assert.equal(cheerText(9), '');
  const id = '00000000-0000-4000-8000-000000000002';
  const list = readCheers([
    { id, name: 'Riya', handle: 'riya', msg: 1, at: '2026-12-20T10:00:00Z' },
    { id, name: 'Riya'.repeat(20), handle: 'riya', msg: 4, at: '2026-12-21T10:00:00Z' },
    { id, name: 'Bad', msg: 7, at: '2026-12-21T10:00:00Z' },
    { id, name: 'Bad', msg: '1', at: '2026-12-21T10:00:00Z' },
    { id: 'nope', name: 'Bad', msg: 1, at: '2026-12-21T10:00:00Z' },
    { id, name: 'Bad', msg: 1, at: 'not a time' },
    null,
  ]);
  assert.deepEqual(list.map(item => item.msg), [4, 1], 'newest first, unknown messages and bad rows dropped');
  assert.equal(list[0].name.length, 40);
  assert.deepEqual(readCheers('nope'), []);
  const many = Array.from({ length: 30 }, (_, index) => ({ id, name: 'A', msg: 0, at: new Date(Date.UTC(2026, 11, 1, index)).toISOString() }));
  assert.equal(readCheers(many).length, 20);
});
