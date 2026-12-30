import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  presetSchemes, evaluate, gradeFor, gpa, averagePercent, compileFormula, FormulaError, formatNumber,
  GRADES_MU, GRADES_IITM, GRADES_SCHOOL, creditsText, creditWeights, skippedNote,
} from '../../js/marks.js';

const scheme = id => presetSchemes().find(item => item.id === id);
const neededMarks = result => Object.fromEntries(result.needed.parts.map(({ part, marks }) => [part.id, marks]));

test('THE worked example: ISE 16/20 + IE 15/20, target 80% → 49 of 60 in End sem', () => {
  const result = evaluate(scheme('eng-theory'), { ise: 16, ie: 15 }, 80);
  assert.equal(result.needed.status, 'reachable');
  assert.deepEqual(neededMarks(result), { end: 49 });
  assert.equal(result.secured, 31);
  assert.equal(result.best, 91);
  assert.equal(result.current, 77.5);
  assert.equal(result.grade.letter, 'A+');
  assert.equal(result.final, null);
});

test('49 really is enough and 48 is not', () => {
  assert.ok(evaluate(scheme('eng-theory'), { ise: 16, ie: 15, end: 49 }).final >= 80);
  assert.ok(evaluate(scheme('eng-theory'), { ise: 16, ie: 15, end: 48 }).final < 80);
});

test('target secured, out of reach, and no target', () => {
  assert.equal(evaluate(scheme('eng-theory'), { ise: 20, ie: 20 }, 40).needed.status, 'secured');
  const far = evaluate(scheme('eng-theory'), { ise: 5, ie: 5 }, 80);
  assert.equal(far.needed.status, 'out-of-reach');
  assert.equal(far.best, 70);
  assert.equal(evaluate(scheme('eng-theory'), { ise: 16 }, null).needed.status, 'no-target');
});

test('nothing marked yet: everything is still possible', () => {
  const result = evaluate(scheme('eng-theory'), {}, 75);
  assert.equal(result.secured, 0);
  assert.equal(result.best, 100);
  assert.equal(result.current, null);
  assert.equal(result.grade, null);
  assert.deepEqual(neededMarks(result), { ise: 15, ie: 15, end: 45 });
});

test('everything marked: the final % and grade', () => {
  const result = evaluate(scheme('eng-theory'), { ise: 18, ie: 17, end: 50 }, 80);
  assert.equal(result.final, 85);
  assert.equal(result.finalGrade.letter, 'O');
  assert.equal(result.needed.status, 'secured');
});

test('a mark of 0 counts, and marks above the maximum are capped', () => {
  assert.equal(evaluate(scheme('eng-theory'), { ise: 0 }).current, 0);
  assert.equal(evaluate(scheme('eng-theory'), { ise: 25 }).current, 100);
  assert.equal(evaluate(scheme('eng-theory'), { ise: null, ie: undefined }).entered.length, 0);
});

test('the 150-mark practicals scheme works out of 150', () => {
  const result = evaluate(scheme('eng-150'), { ise: 18, ie: 17, prac: 21, tw: 22 }, 80);
  assert.equal(result.secured, 52);
  // Needs 120 of 150 in total: 78 so far, so 42 of 60 in End sem
  assert.deepEqual(neededMarks(result), { end: 42 });
});

test('IIT Madras foundation formula: best of two quiz rules', () => {
  const result = evaluate(scheme('iitm-foundation'), { gaa: 80, qz1: 70, qz2: 60, f: 75 });
  // max(0.6*75 + 0.3*max(70, 60), 0.45*75 + 0.25*70 + 0.3*60) = max(66, 69.25); assignments don't count
  assert.equal(result.final, 69.3);
  assert.equal(result.finalGrade.letter, 'C');
  assert.equal(evaluate(scheme('iitm-foundation'), { gaa: 20, qz1: 70, qz2: 60, f: 75 }).final, 69.3);
});

test('formula mode: marks needed with two exams left, and a whole-mark check', () => {
  const result = evaluate(scheme('iitm-foundation'), { gaa: 90, qz1: 70 }, 70);
  assert.equal(result.needed.status, 'reachable');
  const marks = neededMarks(result);
  assert.deepEqual(Object.keys(marks), ['qz2', 'f']);
  // The suggested marks reach the target, and one mark less in each does not
  assert.ok(evaluate(scheme('iitm-foundation'), { gaa: 90, qz1: 70, ...marks }).final >= 70);
  assert.ok(evaluate(scheme('iitm-foundation'), { gaa: 90, qz1: 70, qz2: marks.qz2 - 1, f: marks.f - 1 }).final < 70);
  // Formula mode can't split the formula, so "so far" waits until all parts are in
  assert.equal(result.current, null);
});

test('Python formula: the better OPPE counts 25%, the other 20%', () => {
  const low = evaluate(scheme('iitm-python'), { gaa: 100, qz1: 100, pe1: 40, pe2: 90, f: 100 });
  const high = evaluate(scheme('iitm-python'), { gaa: 100, qz1: 100, pe1: 90, pe2: 40, f: 100 });
  assert.equal(low.final, high.final);
  // 15 + 40 + 0.25*90 + 0.2*40 = 85.5
  assert.equal(low.final, 85.5);
});

test('a formula total never goes past 100%, even when its weights add up to more', () => {
  const generous = { ...scheme('iitm-python'), formula: '0.1*GAA + 0.15*Qz1 + 0.4*F + 0.25*max(PE1, PE2) + 0.2*min(PE1, PE2)' };
  const full = evaluate(generous, { gaa: 100, qz1: 100, pe1: 100, pe2: 100, f: 100 });
  assert.equal(full.final, 100);
  assert.equal(full.finalGrade.letter, 'S');
  assert.equal(evaluate(scheme('iitm-python'), { gaa: 0, qz1: 100, pe1: 100, pe2: 100, f: 100 }).final, 100, 'the presets add up to exactly 100');
  const pending = evaluate(scheme('iitm-foundation'), { gaa: 100 }, 95);
  assert.equal(pending.best, 100);
  assert.equal(pending.needed.status, 'reachable');
});

test('grade boundaries are inclusive', () => {
  assert.equal(gradeFor(80, GRADES_MU).letter, 'O');
  assert.equal(gradeFor(79.99, GRADES_MU).letter, 'A+');
  assert.equal(gradeFor(39.9, GRADES_MU).letter, 'F');
  assert.equal(gradeFor(90, GRADES_IITM).letter, 'S');
  assert.equal(gradeFor(33, GRADES_SCHOOL).letter, 'D');
  assert.equal(gradeFor(null, GRADES_MU), null);
  // Order in the table doesn't matter
  assert.equal(gradeFor(72, [...GRADES_MU].reverse()).letter, 'A');
});

test('GPA is weighted by credits and skips subjects without a grade', () => {
  assert.deepEqual(gpa([{ credits: 4, points: 10 }, { credits: 2, points: 7 }, { credits: 3, points: null }]), { gpa: 9, credits: 6, count: 2 });
  assert.equal(gpa([{ credits: 0, points: 10 }]), null);
  assert.equal(gpa([]), null);
  assert.deepEqual(averagePercent([{ credits: 3, percent: 80 }, { credits: 1, percent: 60 }]), { percent: 75, credits: 4, count: 2 });
});

test('credits are optional: none anywhere counts every subject the same, and 0 still never counts', () => {
  const [a, b, zero] = [{ name: 'A', credits: null }, { name: 'B', credits: null }, { name: 'Z', credits: 0 }];
  const none = creditWeights([a, b, zero]);
  assert.deepEqual([none.weighted, none.weightOf(a), none.weightOf(b), none.weightOf(zero), none.skipped], [false, 1, 1, 0, []]);
  const four = { name: 'C', credits: 4 };
  const some = creditWeights([a, b, zero, four]);
  assert.deepEqual([some.weighted, some.weightOf(a), some.weightOf(four), some.weightOf(zero)], [true, 0, 4, 0]);
  assert.deepEqual(some.skipped, [a, b]);
  assert.equal(creditWeights([]).weighted, false);
});

test('credits in words, and the note about subjects left out', () => {
  assert.deepEqual([3, 1, 0, 2.5, null, undefined, ''].map(credits => creditsText({ credits })), ['3 credits', '1 credit', '0 credits', '2.5 credits', '', '', '']);
  const named = (...names) => names.map(name => ({ name }));
  assert.equal(skippedNote([]), '');
  assert.equal(skippedNote(named('Maths')), 'Maths has no credits, so it isn’t counted.');
  assert.equal(skippedNote(named('Maths', 'Physics', 'Art')), 'Maths, Physics and Art have no credits, so they aren’t counted.');
  assert.equal(skippedNote(named('A', 'B', 'C', 'D')), '4 subjects have no credits, so they aren’t counted.');
});

test('the calculator does maths, brackets, minus signs, max and min, any letter case', () => {
  const run = compileFormula('-(a - 2*b)/4 + MAX(a, b, 3) + min(a,b)', ['A', 'b']);
  assert.equal(run({ A: 10, b: 2 }), -1.5 + 10 + 2);
});

test('the calculator refuses anything that is not maths', () => {
  const refuse = (text, pattern) => assert.throws(() => compileFormula(text, ['F', 'Qz1']), error => error instanceof FormulaError && pattern.test(error.message), text);
  refuse('alert(1)', /only use max\(\) and min\(\)/);
  refuse('F; fetch("x")', /can't use ";"/);
  refuse('constructor', /isn't one of this scheme's parts/);
  refuse('F +', /ends too early/);
  refuse('(F', /ends too early/);
  refuse('F F', /wrong place/);
  refuse('', /Write a formula/);
  refuse('F'.repeat(400), /under 300 characters/);
});

test('a broken formula or zero weights give a message instead of numbers', () => {
  const broken = { ...scheme('iitm-foundation'), formula: '0.5*X' };
  assert.match(evaluate(broken, {}).error, /"x"/);
  const weightless = { ...scheme('blank'), parts: [{ id: 'exam', name: 'Exam', max: 100, weight: 0, key: 'Exam' }] };
  assert.match(evaluate(weightless, {}).error, /weight above 0/);
});

test('every preset is sound: unique part ids and keys, grades from 0, formulas compile', () => {
  for (const item of presetSchemes()) {
    assert.equal(new Set(item.parts.map(part => part.id)).size, item.parts.length, item.id);
    assert.equal(new Set(item.parts.map(part => part.key.toLowerCase())).size, item.parts.length, item.id);
    assert.ok(item.grades.some(grade => grade.min === 0), item.id);
    assert.equal(evaluate(item, {}).error, undefined, item.id);
    assert.equal(evaluate(item, {}).best, 100, item.id);
  }
});

test('numbers show at most one decimal place', () => {
  assert.equal(formatNumber(77.5), '77.5');
  assert.equal(formatNumber(80), '80');
  assert.equal(formatNumber(66.666), '66.7');
  assert.equal(formatNumber(null), '');
});

// ---------- Step B ----------
import { checkScheme, gradeTableId, keyFor, neededForGrades, GRADES_IITM as IITM_TABLE } from '../../js/marks.js';

const theory = () => presetSchemes().find(scheme => scheme.id === 'eng-theory');

test('marks needed for every grade, highest first (the worked example)', () => {
  const rows = neededForGrades(theory(), { ise: 16, ie: 15 });
  const summary = rows.map(({ grade, needed }) => [grade.letter, needed.status, needed.parts[0]?.marks ?? null]);
  assert.deepEqual(summary, [
    ['O', 'reachable', 49],
    ['A+', 'reachable', 44],
    ['A', 'reachable', 39],
    ['B+', 'reachable', 29],
    ['B', 'reachable', 24],
    ['C', 'reachable', 19],
    ['D', 'reachable', 14],
    ['P', 'reachable', 9],
  ]);
});

test('grades already secured or out of reach say so', () => {
  const rows = neededForGrades(theory(), { ise: 2, ie: 3 });
  assert.equal(rows.find(row => row.grade.letter === 'O').needed.status, 'out-of-reach');
  assert.equal(rows.find(row => row.grade.letter === 'B').needed.status, 'reachable');
  const done = neededForGrades(theory(), { ise: 20, ie: 20, end: 50 });
  assert.ok(done.every(row => row.needed.status === 'secured'), 'a 90% final secures every grade');
});

test('keys are made from names and never clash', () => {
  assert.equal(keyFor('Quiz 1'), 'Quiz1');
  assert.equal(keyFor('Quiz 1', ['quiz1']), 'Quiz12');
  assert.equal(keyFor('2nd viva'), 'ndviva');
  assert.equal(keyFor('½'), 'Part');
  assert.equal(keyFor('Max'), 'Max1');
});

test('every preset passes the scheme check', () => {
  for (const scheme of presetSchemes()) assert.deepEqual(checkScheme(scheme), [], scheme.id);
});

test('the scheme check finds each problem, with the field it belongs to', () => {
  const fields = scheme => checkScheme(scheme).map(error => error.field);
  assert.deepEqual(fields({ ...theory(), name: ' ' }), ['name']);
  assert.deepEqual(fields({ ...theory(), parts: [] }), ['parts']);
  assert.deepEqual(fields({ ...theory(), parts: [{ id: 'a', name: '', max: 0, weight: -1, key: 'A' }] }), ['part-0-name', 'part-0-max', 'part-0-weight']);
  assert.deepEqual(fields({ ...theory(), parts: theory().parts.map(item => ({ ...item, weight: 0 })) }), ['parts']);
  const formula = { ...theory(), mode: 'formula', formula: 'ISE + IE + End' };
  assert.deepEqual(fields(formula), [], 'formula mode doesn’t need weights');
  assert.deepEqual(fields({ ...formula, formula: 'ISE + Viva' }), ['formula']);
  assert.match(checkScheme({ ...formula, formula: 'ISE + Viva' })[0].message, /isn't one of this scheme's parts/);
  assert.deepEqual(fields({ ...formula, formula: 'ISE / 0' }), ['formula']);
  assert.deepEqual(fields({ ...formula, formula: '0*ISE' }), ['formula']);
  const clash = { ...formula, parts: theory().parts.map(item => ({ ...item, key: 'X' })), formula: 'X' };
  assert.deepEqual(fields(clash), ['part-1-key', 'part-2-key']);
  assert.deepEqual(fields({ ...formula, parts: [{ ...theory().parts[0], key: '1st' }] }), ['part-0-key']);
});

test('grade tables are recognised, and a changed one counts as custom', () => {
  assert.equal(gradeTableId(theory().grades), 'mu');
  assert.equal(gradeTableId(structuredClone(IITM_TABLE)), 'iitm');
  assert.equal(gradeTableId([{ letter: 'X', min: 0, points: 0 }]), null);
});

// ---------- Step C ----------
import { overallTrend, planGoal, trendPoints } from '../../js/marks.js';

test('trend: the % so far after each date a mark came in', () => {
  const points = trendPoints(theory(), { ise: 16, ie: 12, end: 45 }, { ise: '2026-08-28', ie: '2026-09-25', end: '2026-12-01' });
  assert.deepEqual(points, [
    { date: '2026-08-28', percent: 80 },
    { date: '2026-09-25', percent: 70 },
    { date: '2026-12-01', percent: 73 },
  ]);
});

test('trend: marks without a date are left out, and two on one day make one point', () => {
  assert.deepEqual(trendPoints(theory(), { ise: 16, ie: 12 }, { ise: '2026-08-28' }), [{ date: '2026-08-28', percent: 80 }]);
  assert.deepEqual(trendPoints(theory(), { ise: 16, ie: 12 }, { ise: '2026-08-28', ie: '2026-08-28' }), [{ date: '2026-08-28', percent: 70 }]);
  assert.deepEqual(trendPoints(theory(), {}, {}), []);
});

test('overall trend: credit-weighted, each subject counting its latest %', () => {
  const points = overallTrend([
    { credits: 3, points: [{ date: '2026-08-28', percent: 80 }, { date: '2026-09-25', percent: 70 }] },
    { credits: 1, points: [{ date: '2026-09-01', percent: 40 }] },
  ]);
  assert.deepEqual(points, [
    { date: '2026-08-28', percent: 80 },
    { date: '2026-09-01', percent: 70 },
    { date: '2026-09-25', percent: 62.5 },
  ]);
});

const open = (id, credits, scores = {}) => ({ id, credits, scheme: theory(), scores });

test('goal planner: 8.5 GPA with nothing marked means an A+ (75%) in every subject', () => {
  const plan = planGoal({ kind: 'gpa', target: 8.5 }, [open('a', 3), open('b', 3)]);
  assert.equal(plan.status, 'reachable');
  assert.equal(plan.level, 75);
  assert.equal(plan.result, 9);
  assert.deepEqual(plan.subjects.map(item => [item.id, item.state, item.target]), [['a', 'aim', 75], ['b', 'aim', 75]]);
});

test('goal planner: a weak subject is planned as far as it can go, and the others make up for it', () => {
  // Subject b can reach at most 2+3+60 = 65% (a B, 6 points)
  const plan = planGoal({ kind: 'gpa', target: 8 }, [open('a', 3), open('b', 1, { ise: 2, ie: 3 })]);
  assert.equal(plan.status, 'reachable');
  // At A+ (75%): a gives 9, b is capped at 65% → B+ (7): (27 + 7) / 4 = 8.5 ≥ 8; at A (70%) a gives 8: (24 + 7) / 4 = 7.75
  assert.equal(plan.level, 75);
  assert.deepEqual(plan.subjects.map(item => [item.id, item.state]), [['a', 'aim'], ['b', 'short']]);
});

test('goal planner: secured, out of reach, finished subjects and no subjects', () => {
  const done = { ...open('done', 3, { ise: 20, ie: 20, end: 60 }) };
  assert.equal(planGoal({ kind: 'gpa', target: 9 }, [done]).status, 'secured');
  const low = open('low', 3, { ise: 2, ie: 3 });
  const out = planGoal({ kind: 'gpa', target: 9 }, [low]);
  assert.equal(out.status, 'out-of-reach');
  assert.equal(out.best, 7, 'the most still possible is a B+ (65%)');
  const mixed = planGoal({ kind: 'gpa', target: 9 }, [done, open('b', 3)]);
  assert.deepEqual(mixed.subjects.map(item => [item.id, item.state, item.target]), [['done', 'finished', null], ['b', 'aim', 70]], 'the O in the finished subject means an A (70%) is enough');
  assert.equal(planGoal({ kind: 'gpa', target: 8 }, []).status, 'empty');
});

test('goal planner: a percentage goal gives a whole-number % to aim for', () => {
  // a is finished at 60%; b (3 credits) must make the average 75: (60 + 3x) / 4 ≥ 75 → x = 80
  const a = open('a', 1, { ise: 12, ie: 12, end: 36 });
  const plan = planGoal({ kind: 'pct', target: 75 }, [a, open('b', 3)]);
  assert.equal(plan.status, 'reachable');
  assert.equal(plan.level, 80);
  assert.equal(plan.result, 75);
  assert.deepEqual(plan.subjects.map(item => [item.id, item.state, item.target]), [['a', 'finished', null], ['b', 'aim', 80]]);
});
