process.env.TZ = 'Asia/Kolkata';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { itemsByDay, monthGrid, shiftMonth } from '../../js/calendar.js';
import { emptyLocal, readLocal, reminderItems, shouldOpen, SNOOZE_MS } from '../../js/reminders.js';
import { escapeText, examEvents, foldLine, writeIcs } from '../../js/ics.js';
import { makeTask } from '../../js/tasks.js';

const TODAY = '2026-12-16';
const task = (id, values = {}) => makeTask({ title: id, date: TODAY, ...values }, id);

test('month grid: whole Monday-first weeks covering the month', () => {
  const december = monthGrid('2026-12-16');
  assert.equal(december.length, 5);
  assert.equal(december[0][0], '2026-11-30', 'starts on the Monday before the 1st');
  assert.equal(december.at(-1).at(-1), '2027-01-03', 'ends on the Sunday after the 31st');
  // February 2027 starts on a Monday and has exactly 4 weeks
  assert.deepEqual(monthGrid('2027-02-10').map(week => week[0]), ['2027-02-01', '2027-02-08', '2027-02-15', '2027-02-22']);
  // A month that needs six rows: August 2027 starts on a Sunday
  assert.equal(monthGrid('2027-08-01').length, 6);
});

test('moving between months, across the year', () => {
  assert.equal(shiftMonth('2026-12-16', 1), '2027-01-01');
  assert.equal(shiftMonth('2026-01-31', -1), '2025-12-01');
});

test('items by day: day tasks and exams on their date, topics on their due date', () => {
  const state = {
    tasks: [task('a'), task('exam', { kind: 'exam', date: '2026-12-22' }), task('week', { scope: 'week' }), task('far', { date: '2027-03-01' })],
    subjects: [{ id: 'maths', chapters: [{ topics: [{ id: 't', title: 'Rank', due: '2026-12-18' }] }] }],
  };
  const days = itemsByDay(state, '2026-11-30', '2027-01-03');
  assert.deepEqual(Object.keys(days).sort(), ['2026-12-16', '2026-12-18', '2026-12-22']);
  assert.deepEqual(days['2026-12-16'].tasks.map(item => item.id), ['a']);
  assert.equal(days['2026-12-18'].topics[0].topic.title, 'Rank');
});

const remindState = (extra = {}) => ({
  prefs: { reminders: { on: true, days: 3, kinds: { exams: true, tasks: true, topics: true } } },
  tasks: [
    task('plain-today'),
    task('plain-friday', { date: '2026-12-18' }),
    task('starred-friday', { date: '2026-12-18', star: 1 }),
    task('exam-saturday', { kind: 'exam', date: '2026-12-19' }),
    task('exam-next-week', { kind: 'exam', date: '2026-12-24' }),
    task('late', { date: '2026-12-10' }),
  ],
  subjects: [],
  ...extra,
});

test('reminders: exams, starred tasks, tasks due by tomorrow and overdue ones, within the window', () => {
  const items = reminderItems(remindState(), { today: TODAY });
  assert.deepEqual(items.map(item => item.id), ['late', 'plain-today', 'starred-friday', 'exam-saturday']);
  const week = reminderItems(remindState({ prefs: { reminders: { on: true, days: 14, kinds: { exams: true, tasks: false, topics: true } } } }), { today: TODAY });
  assert.deepEqual(week.map(item => item.id), ['exam-saturday', 'exam-next-week']);
  assert.deepEqual(reminderItems(remindState({ prefs: { reminders: { on: false, days: 3, kinds: {} } } }), { today: TODAY }), []);
  const muted = reminderItems(remindState(), { today: TODAY, local: { ...emptyLocal(), muted: ['late'] } });
  assert.equal(muted[0].id, 'plain-today');
});

test('the card opens by itself unless dismissed today, snoozed, or empty', () => {
  const items = [{ id: 'x' }];
  const now = Date.UTC(2026, 11, 16, 4);
  assert.equal(shouldOpen(items, { today: TODAY, now, local: emptyLocal() }), true);
  assert.equal(shouldOpen([], { today: TODAY, now, local: emptyLocal() }), false);
  assert.equal(shouldOpen(items, { today: TODAY, now, local: { ...emptyLocal(), gotIt: TODAY } }), false);
  assert.equal(shouldOpen(items, { today: '2026-12-17', now, local: { ...emptyLocal(), gotIt: TODAY } }), true, 'Got it lasts until tomorrow');
  assert.equal(shouldOpen(items, { today: TODAY, now, local: { ...emptyLocal(), snoozedUntil: now + SNOOZE_MS } }), false);
  assert.equal(shouldOpen(items, { today: TODAY, now: now + SNOOZE_MS, local: { ...emptyLocal(), snoozedUntil: now + SNOOZE_MS } }), true);
});

test('the device-only reminder state survives damage', () => {
  assert.deepEqual(readLocal('{oops'), emptyLocal());
  assert.deepEqual(readLocal(null), emptyLocal());
  assert.deepEqual(readLocal('{"gotIt":"soon","snoozedUntil":"x","muted":["a",3]}'), { gotIt: null, snoozedUntil: 0, muted: ['a'] });
});

test('.ics text is escaped and long lines are folded', () => {
  assert.equal(escapeText('Maths; IE, room 2\\3\nbring calculator'), 'Maths\\; IE\\, room 2\\\\3\\nbring calculator');
  const folded = foldLine(`SUMMARY:${'Engineering Mathematics '.repeat(6)}`);
  const parts = folded.split('\r\n');
  assert.ok(parts.length > 1);
  assert.ok(parts.every(part => new TextEncoder().encode(part).length <= 75));
  assert.ok(parts.slice(1).every(part => part.startsWith(' ')));
  assert.equal(parts.map((part, index) => (index ? part.slice(1) : part)).join(''), `SUMMARY:${'Engineering Mathematics '.repeat(6)}`);
  // A multi-byte letter is never split in half
  assert.ok(foldLine(`SUMMARY:${'é'.repeat(80)}`).split('\r\n').every(part => !part.includes('\uFFFD')));
});

test('exams and starred tasks become all-day events with alarms 2 days and 6 hours before', () => {
  const state = {
    subjects: [{ id: 'maths', name: 'Maths' }],
    tasks: [
      task('ie', { title: 'Maths IE', kind: 'exam', date: '2026-12-22', subjectId: 'maths' }),
      task('starred', { title: 'Submit journal', date: '2026-12-18', star: 2 }),
      task('plain', { date: '2026-12-18' }),
      task('past-exam', { kind: 'exam', date: '2026-12-01' }),
      task('done-exam', { kind: 'exam', date: '2026-12-20', done: true }),
    ],
  };
  const events = examEvents(state, TODAY);
  assert.deepEqual(events.map(event => event.title), ['Submit journal', 'Exam: Maths IE']);
  const text = writeIcs(events, { now: new Date(Date.UTC(2026, 11, 16, 4, 30)) });
  assert.ok(text.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
  assert.ok(text.endsWith('END:VCALENDAR\r\n'));
  assert.match(text, /DTSTART;VALUE=DATE:20261222\r\nDTEND;VALUE=DATE:20261223\r\nSUMMARY:Exam: Maths IE\r\nDESCRIPTION:Maths/);
  assert.match(text, /DTSTAMP:20261216T043000Z/);
  assert.equal(text.match(/BEGIN:VALARM/g).length, 4);
  assert.match(text, /TRIGGER:-P2D/);
  assert.match(text, /TRIGGER:-PT6H/);
  assert.match(text, /UID:ie@padhai/);
});
