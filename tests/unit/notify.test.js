import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LATE_MS, dueReminders, newestAt, newsItems, passedOnSave, readNotified, reminderKey, reminderKeys, reminderMoment, reminderText } from '../../js/notify.js';
import { makeTask, readRemind, setDone } from '../../js/tasks.js';

// Fixed local times, so nothing depends on today's date or the time the tests run
const at = (date, time) => new Date(`${date}T${time}:00`);
const task = (id, values) => makeTask({ title: `Task ${id}`, date: '2027-01-11', ...values }, id);
const state = tasks => ({ tasks, subjects: [{ id: 'm', name: 'Maths' }] });

test('a reminder time is HH:MM on one day; anything else is no reminder', () => {
  assert.equal(readRemind('07:30'), '07:30');
  for (const bad of ['7:30', '24:00', '12:60', '', null, 730]) assert.equal(readRemind(bad), null, String(bad));
  assert.equal(task('a', { remind: '19:30' }).remind, '19:30');
  assert.equal(task('b', { scope: 'week', remind: '19:30' }).remind, null, 'a week task has no time');
  assert.equal(task('c', { kind: 'exam', remind: '09:00' }).remind, '09:00');
});

test('when a reminder goes off: its day at its time, local, and never for a finished task', () => {
  assert.deepEqual(reminderMoment(task('a', { remind: '19:30' })), at('2027-01-11', '19:30'));
  assert.equal(reminderMoment(task('b', {})), null);
  assert.equal(reminderMoment(task('c', { remind: '19:30', done: true })), null);
});

test('due reminders: once each, not early, not more than two hours late, soonest first', () => {
  const tasks = [task('late', { remind: '17:00' }), task('b', { remind: '19:30' }), task('a', { remind: '19:00' }), task('later', { remind: '21:00' }), task('off', {})];
  const now = at('2027-01-11', '19:31');
  assert.deepEqual(dueReminders(state(tasks), now).map(item => item.id), ['a', 'b']);
  assert.ok(now - reminderMoment(tasks[0]) > LATE_MS, '17:00 is too long ago to pop up');
  const shown = [{ key: reminderKey(tasks[2]), at: now.getTime() }];
  assert.deepEqual(dueReminders(state(tasks), now, shown).map(item => item.id), ['b'], 'shown ones stay quiet');
  // Moving the task to a new time arms it again
  const moved = { ...tasks[2], remind: '19:15' };
  assert.deepEqual(dueReminders(state([moved]), now, shown).map(item => item.id), ['a']);
});

test('a reminder set for a time already past stays quiet on save; one set ahead still goes off', () => {
  const before = reminderKeys(state([task('old', { remind: '08:00' })]));
  const after = state([task('old', { remind: '08:00' }), task('new-past', { remind: '19:00' }), task('new-ahead', { remind: '21:00' })]);
  assert.deepEqual(passedOnSave(after, at('2027-01-11', '20:00'), before).map(item => item.id), ['new-past']);
});

test('a daily task keeps its reminder time on the next copy', () => {
  const tasks = [task('a', { remind: '07:00', repeat: 'daily' })];
  setDone(tasks, 'a', true, { today: '2027-01-11', newId: () => 'a2' });
  assert.equal(tasks.find(item => item.id === 'a2').remind, '07:00');
});

test('the list of shown reminders forgets entries after 3 days and drops odd ones', () => {
  const now = at('2027-01-11', '12:00');
  const list = readNotified([{ key: 'new', at: now.getTime() - 1000 }, { key: 'old', at: now.getTime() - 4 * 86400000 }, { key: 3 }, null], now);
  assert.deepEqual(list.map(item => item.key), ['new']);
  assert.deepEqual(readNotified('nope', now), []);
});

test('what a reminder says', () => {
  const text = reminderText(task('a', { title: 'Solve 10 problems', remind: '19:30', subjectId: 'm' }), state([]));
  assert.equal(text.line, 'Reminder: Solve 10 problems at 7:30 pm');
  assert.equal(text.body, 'Reminder for 7:30 pm · Maths');
  assert.equal(text.url, '#tasks');
  assert.equal(reminderText(task('e', { title: 'Mechanics IE', kind: 'exam', remind: '09:00' }), state([])).line, 'Exam: Mechanics IE at 9 am');
});

test('news for the bell: cheers and nudges newer than what you saw, newest first', () => {
  const cheers = [{ id: 'u1', name: 'Riya', msg: 3, at: '2027-01-11T10:00:00.000Z' }];
  const pokes = [
    { name: 'Aman', handle: 'aman', group: 'Exam prep', gid: 'g1', at: '2027-01-11T12:00:00.000Z' },
    { name: 'Old', handle: 'old', group: 'Exam prep', gid: 'g1', at: '2027-01-09T12:00:00+05:30' },
  ];
  const items = newsItems({ cheers, pokes }, '2027-01-10T00:00:00.000Z');
  assert.deepEqual(items.map(item => item.text), ['Aman nudged you in Exam prep', 'Riya cheered for you: 💛 Rooting for you']);
  assert.deepEqual(items.map(item => item.url), ['#group/g1', '#friends']);
  assert.equal(newsItems({ cheers, pokes }, null).length, 3, 'nothing seen yet: everything is new');
  assert.equal(newestAt(items), '2027-01-11T12:00:00.000Z');
  assert.equal(newestAt([]), null);
  // Times in different offsets compare as times, not as text
  assert.equal(newestAt([{ at: '2027-01-11T12:00:00+05:30' }, { at: '2027-01-11T07:00:00Z' }]), '2027-01-11T07:00:00.000Z');
});
