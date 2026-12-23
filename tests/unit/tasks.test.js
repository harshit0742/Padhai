// Run in India's time zone, like the date tests.
process.env.TZ = 'Asia/Kolkata';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkTask, deadlines, dueDate, inTab, isOverdue, makeTask, monthEnd, moveToTomorrow, carryToToday, nextRepeat, setDone, sortTasks, taskRange } from '../../js/tasks.js';

// Wednesday 16 December 2026
const TODAY = '2026-12-16';
let count = 0;
const newId = () => `n${++count}`;
const task = (id, values = {}) => makeTask({ title: id, date: TODAY, ...values }, id);

test('a task covers its day, its Monday–Sunday week, or its month', () => {
  assert.deepEqual(taskRange(task('a')), { start: TODAY, end: TODAY });
  assert.deepEqual(taskRange(task('b', { scope: 'week' })), { start: '2026-12-14', end: '2026-12-20' });
  assert.deepEqual(taskRange(task('c', { scope: 'month' })), { start: '2026-12-01', end: '2026-12-31' });
  // A week that crosses into a new year
  assert.deepEqual(taskRange(task('d', { scope: 'week', date: '2026-12-31' })), { start: '2026-12-28', end: '2027-01-03' });
});

test('month ends, including February in a leap year', () => {
  assert.equal(monthEnd('2026-02-10'), '2026-02-28');
  assert.equal(monthEnd('2028-02-10'), '2028-02-29');
  assert.equal(monthEnd('2026-04-30'), '2026-04-30');
});

test('makeTask cleans form values', () => {
  const week = makeTask({ title: '  Lab journal  ', scope: 'week', date: '2026-12-18', star: 7, repeat: 'daily', remind: '18:30' }, 'x');
  assert.equal(week.title, 'Lab journal');
  assert.equal(week.date, '2026-12-14', 'a week task is stored as its Monday');
  assert.equal(week.star, 3);
  assert.equal(week.repeat, null, 'only day tasks repeat');
  assert.equal(week.remind, null, 'only day tasks have a reminder time');
  const exam = makeTask({ title: 'Maths IE', kind: 'exam', scope: 'month', date: '2026-12-22' }, 'y');
  assert.equal(exam.scope, 'day', 'an exam is on one day');
  assert.equal(exam.date, '2026-12-22');
  assert.equal(makeTask({ title: 'x'.repeat(500), date: TODAY }, 'z').title.length, 120);
  assert.deepEqual(checkTask(makeTask({ title: ' ', date: 'soon' }, 'w')).map(error => error.field), ['title', 'date']);
});

test('overdue: past its last day and not done; week and month tasks have until their end', () => {
  assert.equal(isOverdue(task('a', { date: '2026-12-15' }), TODAY), true);
  assert.equal(isOverdue(task('b', { date: '2026-12-15', done: true }), TODAY), false);
  assert.equal(isOverdue(task('c', { scope: 'week', date: '2026-12-14' }), TODAY), false);
  assert.equal(isOverdue(task('d', { scope: 'week', date: '2026-12-07' }), TODAY), true);
  assert.equal(dueDate(task('e', { scope: 'month' })), '2026-12-31');
});

test('tabs: Today has day tasks, This week adds week tasks, This month adds month tasks; overdue shows everywhere', () => {
  const list = [
    task('today'),
    task('friday', { date: '2026-12-18' }),
    task('next-month', { date: '2027-01-04' }),
    task('this-week', { scope: 'week' }),
    task('this-month', { scope: 'month' }),
    task('late', { date: '2026-12-10' }),
    task('late-done', { date: '2026-12-10', done: true }),
  ];
  const shown = tab => list.filter(item => inTab(item, tab, TODAY)).map(item => item.id);
  assert.deepEqual(shown('today'), ['today', 'late']);
  assert.deepEqual(shown('week'), ['today', 'friday', 'this-week', 'late']);
  assert.deepEqual(shown('month'), ['today', 'friday', 'this-week', 'this-month', 'late', 'late-done']);
});

test('sorting: overdue, then soonest, starred and exams first; done last', () => {
  const list = [
    task('plain-friday', { date: '2026-12-18' }),
    task('done', { done: true, doneAt: TODAY }),
    task('starred-today', { star: 2 }),
    task('exam-today', { kind: 'exam' }),
    task('plain-today'),
    task('late', { date: '2026-12-01' }),
  ];
  assert.deepEqual(sortTasks(list, TODAY).map(item => item.id), ['late', 'starred-today', 'exam-today', 'plain-today', 'plain-friday', 'done']);
});

test('repeats: daily comes back tomorrow, weekly in a week, and late ones catch up to today', () => {
  const daily = task('d', { repeat: 'daily' });
  assert.equal(nextRepeat(daily, TODAY, 'x').date, '2026-12-17');
  assert.equal(nextRepeat(task('w', { repeat: 'weekly' }), TODAY, 'x').date, '2026-12-23');
  assert.equal(nextRepeat(task('late', { repeat: 'daily', date: '2026-12-10' }), TODAY, 'x').date, TODAY);
  assert.equal(nextRepeat(task('late-weekly', { repeat: 'weekly', date: '2026-12-02' }), TODAY, 'x').date, '2026-12-16');
  assert.equal(nextRepeat(task('once'), TODAY, 'x'), null);
  // Across a month and a year
  assert.equal(nextRepeat(task('nye', { repeat: 'daily', date: '2026-12-31' }), '2026-12-31', 'x').date, '2027-01-01');
});

test('ticking a repeating task adds one next copy, even if ticked, unticked and ticked again', () => {
  const tasks = [task('gym', { repeat: 'daily' })];
  const options = { today: TODAY, newId };
  const next = setDone(tasks, 'gym', true, options);
  assert.equal(next.date, '2026-12-17');
  assert.equal(next.series, 'gym');
  assert.equal(next.done, false);
  assert.equal(tasks[0].doneAt, TODAY);
  setDone(tasks, 'gym', false, options);
  assert.equal(tasks[0].doneAt, null);
  setDone(tasks, 'gym', true, options);
  assert.equal(tasks.length, 2, 'no second copy');
  // The copy repeats too, in the same series
  setDone(tasks, next.id, true, { ...options, today: '2026-12-17' });
  assert.deepEqual(tasks.map(item => [item.date, item.series]), [[TODAY, 'gym'], ['2026-12-17', 'gym'], ['2026-12-18', 'gym']]);
});

test('Move to tomorrow makes an overdue task a day task for tomorrow', () => {
  const moved = moveToTomorrow(task('late', { scope: 'week', date: '2026-12-07', star: 2 }), TODAY);
  assert.equal(moved.scope, 'day');
  assert.equal(moved.date, '2026-12-17');
  assert.equal(moved.star, 2);
});

test('deadlines: overdue first, then soonest; exams, tasks and topics within the window', () => {
  const state = {
    tasks: [
      task('Maths IE', { kind: 'exam', date: '2026-12-22' }),
      task('Lab journal', { date: '2026-12-18', star: 1 }),
      task('Far away', { date: '2027-02-01' }),
      task('Done already', { date: '2026-12-17', done: true }),
      task('Assignment', { date: '2026-12-14' }),
    ],
    subjects: [
      {
        id: 'maths',
        chapters: [{ topics: [
          { id: 't1', title: 'Rank of a matrix', status: 'todo', due: '2026-12-18' },
          { id: 't2', title: 'Finished topic', status: 'done', due: '2026-12-18' },
          { id: 't3', title: 'Old topic', status: 'todo', due: '2026-12-01' },
        ] }],
      },
    ],
  };
  const items = deadlines(state, { today: TODAY, days: 7 });
  assert.deepEqual(items.map(item => [item.type, item.title, item.date, item.overdue]), [
    ['task', 'Assignment', '2026-12-14', true],
    ['task', 'Lab journal', '2026-12-18', false],
    ['topic', 'Rank of a matrix', '2026-12-18', false],
    ['exam', 'Maths IE', '2026-12-22', false],
  ]);
  assert.equal(items[2].topicPath, 'maths/t1');
  const examsOnly = deadlines(state, { today: TODAY, days: 7, kinds: { exams: true, tasks: false, topics: false } });
  assert.deepEqual(examsOnly.map(item => item.title), ['Maths IE']);
});

test('carryToToday brings every overdue task into today and leaves the rest alone', () => {
  const list = [
    task('late-day', { scope: 'day', date: '2026-12-10' }),
    task('late-week', { scope: 'week', date: '2026-12-07' }),
    task('late-done', { scope: 'day', date: '2026-12-10', done: true }),
    task('future', { scope: 'day', date: '2026-12-20' }),
  ];
  const moved = carryToToday(list, TODAY);
  assert.deepEqual(moved.map(item => [item.id, item.scope, item.date]), [
    ['late-day', 'day', TODAY],
    ['late-week', 'day', TODAY],
    ['late-done', 'day', '2026-12-10'],
    ['future', 'day', '2026-12-20'],
  ]);
});
