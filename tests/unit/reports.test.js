import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReport, recentActivity, standingOf, weekOf } from '../../js/reports.js';
import { exampleState } from '../engineering-state.js';

// Wednesday 16 December 2026: the week is Monday 14 to Sunday 20
const state = exampleState(new Date(2026, 11, 16, 10));
const week = weekOf('2026-12-16');
const row = (report, id) => report.subjects.find(item => item.id === id);

test('a week runs Monday to Sunday', () => {
  assert.deepEqual(weekOf('2026-12-16'), { from: '2026-12-14', to: '2026-12-20' });
  assert.deepEqual(weekOf('2026-12-14'), { from: '2026-12-14', to: '2026-12-20' });
  assert.deepEqual(weekOf('2026-12-20'), { from: '2026-12-14', to: '2026-12-20' });
  assert.deepEqual(weekOf('2027-01-01'), { from: '2026-12-28', to: '2027-01-03' });
});

test('the weekly report counts topics finished, tasks done and focus minutes in that week only', () => {
  const report = buildReport(state, 'ex-sem1', week);
  assert.equal(report.term.name, 'Semester 1');
  assert.equal(report.totals.finished, 5);
  assert.deepEqual(report.topics.map(topic => topic.doneAt), ['2026-12-16', '2026-12-16', '2026-12-15', '2026-12-15', '2026-12-14']);
  assert.equal(row(report, 'ex-maths').finished, 3);
  assert.equal(row(report, 'ex-bee').finished, 2);
  assert.equal(row(report, 'ex-physics').finished, 0);
  // One example task was done today (Revise De Moivre’s theorem)
  assert.equal(report.totals.tasks, 1);
  assert.equal(row(report, 'ex-maths').tasks, 1);
  // Focus minutes for this term's subjects, plus Computational Thinking (another term) as "other"
  const focusThisWeek = state.focus.filter(entry => entry.date >= week.from && entry.date <= week.to);
  assert.equal(report.totals.focus, focusThisWeek.reduce((sum, entry) => sum + entry.minutes, 0));
  assert.equal(report.totals.otherFocus, focusThisWeek.filter(entry => entry.subjectId === 'ex-ct').reduce((sum, entry) => sum + entry.minutes, 0));
  assert.equal(report.subjects.reduce((sum, item) => sum + item.focus, 0) + report.totals.otherFocus, report.totals.focus);
});

test('a week with nothing in it is all zeros, not an error', () => {
  const report = buildReport(state, 'ex-sem1', weekOf('2026-01-07'));
  assert.deepEqual(report.totals, { finished: 0, tasks: 0, focus: 0, otherFocus: 0 });
  assert.deepEqual(report.topics, []);
  assert.deepEqual(report.marks, []);
  // Marks and syllabus progress are where things stand now, whatever the week
  assert.equal(row(report, 'ex-maths').syllabus.done, 3);
});

test('the term report counts every finished topic, dated or not, and gives SGPA so far', () => {
  const copy = exampleState(new Date(2026, 11, 16, 10));
  copy.subjects[0].chapters[0].topics[2].status = 'done'; // finished before dates were kept
  copy.subjects[0].chapters[0].topics[2].doneAt = null;
  const report = buildReport(copy, 'ex-sem1');
  assert.equal(row(report, 'ex-maths').finished, 4);
  assert.equal(report.topics.length, 0, 'the term view lists subjects, not every topic');
  assert.equal(report.overall.kind, 'gpa');
  assert.ok(report.overall.value > 0 && report.overall.value <= 10);
  // A week never counts a topic with no date
  assert.equal(row(buildReport(copy, 'ex-sem1', week), 'ex-maths').finished, 3);
});

test('marks entered in the week are listed with their exam', () => {
  const copy = exampleState(new Date(2026, 11, 16, 10));
  copy.subjects[0].scores.end = 50;
  copy.subjects[0].scoreDates.end = '2026-12-15';
  const report = buildReport(copy, 'ex-sem1', week);
  assert.deepEqual(report.marks, [{ subjectId: 'ex-maths', part: 'End sem', score: 50, max: 60, date: '2026-12-15' }]);
  assert.equal(row(report, 'ex-maths').standing.final, true);
});

test('standing: so far until every exam is in, then final; nothing without marks', () => {
  const maths = state.subjects.find(item => item.id === 'ex-maths');
  const now = standingOf(maths, state.schemes);
  assert.equal(now.final, false);
  assert.equal(now.percent, 77.5);
  assert.equal(now.grade.letter, 'A+');
  assert.equal(standingOf({ ...maths, scores: {} }, state.schemes), null);
});

test('a percentage term gives a credit-weighted average', () => {
  const copy = exampleState(new Date(2026, 11, 16, 10));
  copy.terms[0].kind = 'pct';
  const report = buildReport(copy, 'ex-sem1');
  assert.equal(report.overall.kind, 'pct');
  assert.ok(report.overall.value > 0 && report.overall.value <= 100);
});

test('a term with some credits missing names the subjects it left out', () => {
  const copy = structuredClone(state);
  const [first, ...others] = copy.subjects.filter(subject => subject.termId === 'ex-sem1');
  assert.deepEqual(buildReport(copy, 'ex-sem1').skipped, []);
  first.credits = null;
  assert.deepEqual(buildReport(copy, 'ex-sem1').skipped, [{ id: first.id, name: first.name }]);
  for (const subject of others) subject.credits = null;
  const equal = buildReport(copy, 'ex-sem1');
  assert.deepEqual(equal.skipped, []);
  assert.ok(equal.overall.value > 0);
});

test('week titles', async () => {
  const { weekTitle } = await import('../../js/reports.js');
  assert.equal(weekTitle(weekOf('2026-12-16')), '14–20 December 2026');
  assert.equal(weekTitle(weekOf('2026-12-01')), '30 November – 6 December 2026');
  assert.equal(weekTitle(weekOf('2026-12-30')), '28 December 2026 – 3 January 2027');
});

test('recent activity lists the newest finished topics and tasks, newest first, capped', () => {
  const items = recentActivity(state, 'ex-sem1', 4);
  assert.equal(items.length, 4);
  assert.deepEqual(items.map(item => item.date), [...items.map(item => item.date)].sort().reverse());
  assert.ok(items.some(item => item.kind === 'task' && item.title === 'Revise De Moivre’s theorem'));
  // Undated topics never show, and the other term's topics stay out
  const all = recentActivity(state, 'ex-sem1', 100);
  assert.ok(all.every(item => typeof item.date === 'string'));
  assert.ok(all.filter(item => item.kind === 'topic').every(item => state.subjects.find(subject => subject.name === item.where)?.termId === 'ex-sem1'));
  assert.deepEqual(recentActivity({ subjects: [], tasks: [] }, 'x'), []);
});
