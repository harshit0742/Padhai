import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addToLog, advance, clock, duration, focusSettings, lastWeek, lengthText, logEntry, MAX_FOCUS_LOG, minutesBetween, minutesBySubject, minutesOn,
  newTimer, pause, readTimer, remaining, reset, skip, start, studiedMinutes,
} from '../../js/focus.js';
import { isDone, makeHabit, pastEntries, recentDays, streak, streakText, toggleHabit, writeJournal } from '../../js/habits.js';

const MIN = 60_000;
const T0 = new Date(2026, 11, 16, 10, 0).getTime();
const settings = { study: 25, studySec: 0, break: 5, chime: true };

test('focusSettings keeps lengths within limits', () => {
  assert.deepEqual(focusSettings({}), { study: 25, studySec: 0, break: 5, chime: true });
  assert.deepEqual(focusSettings({ focus: { study: 500, break: 0, chime: false } }), { study: 120, studySec: 0, break: 1, chime: false });
  assert.deepEqual(focusSettings({ focus: { study: 'lots', break: 7.4 } }), { study: 25, studySec: 0, break: 7, chime: true });
  const length = focus => { const { study, studySec } = focusSettings({ focus }); return [study, studySec]; };
  assert.deepEqual(length({ study: 0, studySec: 30 }), [0, 30]);
  assert.deepEqual(length({ study: 0, studySec: 0 }), [0, 1], 'never nothing at all');
  assert.deepEqual(length({ study: 120, studySec: 59 }), [120, 0], 'two hours at the most');
  assert.deepEqual(length({ study: 10, studySec: 'x' }), [10, 0]);
});

test('a length can have seconds, and a session under a minute counts no minutes', () => {
  assert.deepEqual([1500, 30, 90, 7200, 1].map(lengthText), ['25 min', '30 sec', '1 min 30 sec', '120 min', '1 sec']);
  const run = (study, studySec) => {
    const short = { ...settings, study, studySec };
    return advance(start(newTimer(short), T0), T0 + 3 * MIN, short).sessions.map(({ minutes, seconds }) => [minutes, seconds]);
  };
  assert.deepEqual(run(0, 30), [[0, 30]]);
  assert.deepEqual(run(1, 50), [[1, 110]], 'whole minutes only, as Skip counts them');
});

test('a timer counts down from when it started, and pausing keeps the time left', () => {
  let timer = newTimer(settings, { taskId: 't1', subjectId: 's1' });
  assert.equal(remaining(timer, T0), 25 * MIN);
  timer = start(timer, T0);
  assert.equal(start(timer, T0 + 5000), timer, 'starting twice changes nothing');
  assert.equal(remaining(timer, T0 + 10 * MIN), 15 * MIN);
  assert.equal(studiedMinutes(timer, T0 + 10 * MIN + 59_000), 10);
  timer = pause(timer, T0 + 10 * MIN);
  // Time passes while paused, and nothing changes
  assert.equal(remaining(timer, T0 + 60 * MIN), 15 * MIN);
  timer = start(timer, T0 + 60 * MIN);
  assert.equal(remaining(timer, T0 + 70 * MIN), 5 * MIN);
});

test('finishing study logs the session and starts the break by itself', () => {
  const timer = start(newTimer(settings, { taskId: 't1', subjectId: 's1' }), T0);
  assert.deepEqual(advance(timer, T0 + 24 * MIN, settings).sessions, []);
  const done = advance(timer, T0 + 25 * MIN, settings);
  assert.deepEqual(done.sessions, [{ minutes: 25, seconds: 1500, endedAt: T0 + 25 * MIN, taskId: 't1', subjectId: 's1' }]);
  assert.equal(done.timer.phase, 'break');
  assert.equal(done.timer.status, 'running');
  assert.equal(remaining(done.timer, T0 + 26 * MIN), 4 * MIN);
  // After the break, a new study session waits for Start, still on the same task
  const after = advance(done.timer, T0 + 30 * MIN, settings).timer;
  assert.deepEqual([after.phase, after.status, after.taskId, after.left], ['study', 'idle', 't1', 25 * MIN]);
});

test('a long sleep (closed laptop) logs the session once and ends the break', () => {
  const timer = start(newTimer(settings), T0);
  const result = advance(timer, T0 + 5 * 60 * MIN, settings);
  assert.equal(result.sessions.length, 1);
  assert.equal(result.sessions[0].endedAt, T0 + 25 * MIN);
  assert.deepEqual([result.timer.phase, result.timer.status], ['study', 'idle']);
});

test('skip ends study early (counting whole minutes) or ends the break', () => {
  const timer = start(newTimer(settings), T0);
  const early = skip(timer, T0 + 12 * MIN + 30_000, settings);
  assert.deepEqual(early.sessions.map(session => session.minutes), [12]);
  assert.equal(early.timer.phase, 'break');
  assert.deepEqual(skip(timer, T0 + 30_000, settings).sessions, [], 'under a minute is not logged');
  const back = skip(early.timer, T0 + 13 * MIN, settings);
  assert.deepEqual([back.timer.phase, back.timer.status], ['study', 'idle']);
  assert.equal(reset(early.timer, { ...settings, study: 50 }).left, 50 * MIN);
});

test('clock shows minutes and seconds, rounding seconds up', () => {
  assert.equal(clock(25 * MIN), '25:00');
  assert.equal(clock(24 * MIN + 59_001), '25:00');
  assert.equal(clock(59_000), '0:59');
  assert.equal(clock(0), '0:00');
  assert.equal(clock(65 * MIN), '1:05:00');
});

test('readTimer accepts only a sound saved timer', () => {
  const timer = start(newTimer(settings), T0);
  assert.deepEqual(readTimer(JSON.stringify(timer)), timer);
  assert.equal(readTimer('nope'), null);
  assert.equal(readTimer(JSON.stringify({ ...timer, endsAt: null })), null);
  assert.equal(readTimer(JSON.stringify({ ...timer, phase: 'nap' })), null);
});

test('the focus log adds up minutes by day and subject', () => {
  const state = {};
  const at = (day, hour) => new Date(2026, 11, day, hour).getTime();
  addToLog(state, [
    logEntry({ minutes: 25, endedAt: at(14, 10), subjectId: 'maths' }, 'a'),
    logEntry({ minutes: 25, endedAt: at(16, 9), subjectId: 'maths' }, 'b'),
    logEntry({ minutes: 12, endedAt: at(16, 23), subjectId: null }, 'c'),
  ]);
  assert.equal(state.focus[0].date, '2026-12-14');
  assert.equal(minutesOn(state.focus, '2026-12-16'), 37);
  assert.equal(minutesBetween(state.focus, '2026-12-14', '2026-12-16'), 62);
  assert.deepEqual(minutesBySubject(state.focus, '2026-12-14', '2026-12-16'), { maths: 50, '': 12 });
  assert.deepEqual(lastWeek(state.focus, '2026-12-16').map(day => day.minutes), [0, 0, 0, 0, 25, 0, 37]);
  assert.equal(duration(80), '1 h 20 min');
  assert.equal(duration(60), '1 h');
  assert.equal(duration(45), '45 min');
  addToLog(state, Array.from({ length: MAX_FOCUS_LOG }, (_, index) => ({ id: `x${index}`, date: '2026-12-17', minutes: 1 })));
  assert.equal(state.focus.length, MAX_FOCUS_LOG);
  assert.equal(state.focus[0].id, 'x0', 'the three oldest went first');
});

test('habits: ticking, streaks that survive until the day is over, and the last week', () => {
  const habit = makeHabit('  Revise 30 min  ', 'h1');
  assert.equal(habit.name, 'Revise 30 min');
  for (const date of ['2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15']) toggleHabit(habit, date);
  assert.equal(streak(habit, '2026-12-16'), 4, 'today not ticked yet: the streak still stands');
  toggleHabit(habit, '2026-12-16');
  assert.equal(streak(habit, '2026-12-16'), 5);
  assert.equal(streak(habit, '2026-12-18'), 0, 'a whole missed day breaks it');
  toggleHabit(habit, '2026-12-16');
  assert.equal(isDone(habit, '2026-12-16'), false);
  assert.deepEqual(recentDays(habit, '2026-12-16').map(day => day.done), [false, false, true, true, true, true, false]);
  assert.equal(streakText(1), '1-day streak');
  assert.equal(streakText(0), '');
});

test('streaks run across the end of a month and a year', () => {
  const habit = makeHabit('Read', 'h');
  for (const date of ['2026-12-30', '2026-12-31', '2027-01-01']) toggleHabit(habit, date);
  assert.equal(streak(habit, '2027-01-01'), 3);
  toggleHabit(habit, '2026-02-28');
  toggleHabit(habit, '2026-03-01');
  assert.equal(streak(habit, '2026-03-01'), 2);
});

test('journal: saving a field, removing an empty day, and the last two weeks', () => {
  const state = { journal: { '2026-12-14': { intent: 'Example', grateful: '', example: true } } };
  writeJournal(state, '2026-12-16', 'intent', 'Finish matrices');
  writeJournal(state, '2026-12-16', 'grateful', 'x'.repeat(2000));
  assert.equal(state.journal['2026-12-16'].grateful.length, 1000);
  writeJournal(state, '2026-12-14', 'grateful', 'Mine now');
  assert.equal(state.journal['2026-12-14'].example, undefined, 'writing in an example entry makes it yours');
  writeJournal(state, '2026-12-16', 'intent', '');
  writeJournal(state, '2026-12-16', 'grateful', '  ');
  assert.equal(state.journal['2026-12-16'], undefined);
  state.journal['2026-11-01'] = { intent: 'Too old', grateful: '' };
  assert.deepEqual(pastEntries(state.journal, '2026-12-16').map(entry => entry.date), ['2026-12-14']);
});
