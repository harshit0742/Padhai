import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applySetup, checkTarget, freshAnswers, setupSummary, subjectNames } from '../../js/setup.js';
import { SCHEME_GROUPS, adoptScheme, checkScheme, evaluate, libraryScheme, presetSchemes, schemeLibrary } from '../../js/marks.js';
import { dropExample } from '../../js/features/example.js';
import { exampleState } from '../engineering-state.js';
import { migrate } from '../../js/store.js';

const NOW = new Date('2026-12-16T10:00:00');
const counter = () => {
  let next = 0;
  return () => `id-${++next}`;
};
const everything = ['name', 'term', 'scheme', 'subjects', 'chapters', 'theme'];
const blankSave = () => migrate({ version: 1, prefs: {} });

test('subject names: one per line, trimmed, bullets dropped, no repeats, at most 12', () => {
  assert.deepEqual(subjectNames(' Maths I \n\n- Physics\nmaths i\n•  Basic   Electrical '), ['Maths I', 'Physics', 'Basic Electrical']);
  assert.equal(subjectNames(Array.from({ length: 20 }, (_, i) => `S${i}`).join('\n')).length, 12);
  assert.equal(subjectNames('x'.repeat(200))[0].length, 80);
});

test('targets must fit the term', () => {
  assert.equal(checkTarget('pct', '80'), 80);
  assert.equal(checkTarget('pct', '120'), null);
  assert.equal(checkTarget('gpa', '8.5'), 8.5);
  assert.equal(checkTarget('gpa', '11'), null);
  assert.equal(checkTarget('pct', ''), null);
});

test('after the example data: one term, the subjects with chapters, name, theme and the picked scheme', () => {
  const state = { ...exampleState(NOW), notes: [...exampleState(NOW).notes, { id: 'mine', subjectId: 'ex-maths', title: 'Mine', body: '', updated: '2026-12-16' }] };
  const makeId = counter();
  dropExample(state, makeId);
  const added = applySetup(state, {
    ...freshAnswers(state), answered: everything, name: '  Harshit ', termName: 'FE Sem 1', termKind: 'pct', target: '80', schemeId: 'jee-main',
    subjects: 'Physics\nChemistry\nMaths', chapters: ['Optics\n- Lenses\nWaves', '', 'Matrices'], theme: 'plum',
  }, makeId);
  assert.deepEqual(added, { termName: 'FE Sem 1', subjects: 3, chapters: 3 });
  assert.equal(setupSummary(added), 'Set up FE Sem 1 with 3 subjects');
  assert.equal(state.example, false);
  assert.equal(state.terms.length, 1);
  assert.deepEqual({ ...state.terms[0], id: undefined }, { id: undefined, name: 'FE Sem 1', kind: 'pct', target: 80 });
  assert.equal(state.prefs.termId, state.terms[0].id);
  assert.equal(state.prefs.name, 'Harshit');
  assert.equal(state.prefs.theme, 'plum');
  assert.deepEqual(state.subjects.map(subject => [subject.name, subject.schemeId, subject.hue, subject.target, subject.chapters.length]), [
    ['Physics', 'jee-main', 0, 80, 2], ['Chemistry', 'jee-main', 1, 80, 0], ['Maths', 'jee-main', 2, 80, 1],
  ]);
  assert.deepEqual(state.subjects[0].chapters[0].topics.map(topic => topic.title), ['Lenses']);
  // The JEE scheme was copied in once; the student's own note is kept, unlinked
  assert.equal(state.schemes.filter(scheme => scheme.id === 'jee-main').length, 1);
  assert.deepEqual(state.notes.map(note => [note.id, note.subjectId]), [['mine', null]]);
});

test('with your own data, setup adds a new term beside it and deletes nothing', () => {
  const state = blankSave();
  state.subjects.push({ id: 'own', termId: state.terms[0].id, schemeId: 'eng-theory', name: 'Old', hue: 0, credits: 3, target: 75, scores: {}, scoreDates: {}, chapters: [] });
  const before = structuredClone(state.subjects);
  applySetup(state, { ...freshAnswers(state), answered: everything, termName: 'Sem 2', termKind: 'gpa', target: '8.5', subjects: 'New one' }, counter());
  assert.equal(state.terms.length, 2);
  assert.deepEqual(state.terms[1], { id: 'id-1', name: 'Sem 2', kind: 'gpa', target: 8.5 });
  assert.equal(state.prefs.termId, 'id-1');
  assert.deepEqual(state.subjects.slice(0, 1), before);
  assert.deepEqual(state.subjects[1], {
    id: 'id-2', termId: 'id-1', schemeId: 'blank', name: 'New one', hue: 1, credits: null, target: 75, scores: {}, scoreDates: {}, chapters: [], from: null,
  });
});

test('skipped steps change nothing; skipping everything changes nothing at all', () => {
  const state = blankSave();
  const before = structuredClone(state);
  assert.equal(setupSummary(applySetup(state, { ...freshAnswers(state), name: 'Ignored', theme: 'glass', subjects: 'Ignored' }, counter())), 'Saved your choices');
  assert.deepEqual(state, before);
  // Subjects without the term step: an empty only term is reused with its defaults
  applySetup(state, { ...freshAnswers(state), answered: ['subjects'], termName: 'Ignored', subjects: 'Maths' }, counter());
  assert.equal(state.terms.length, 1);
  assert.equal(state.terms[0].name, 'Semester 1');
  assert.equal(state.subjects[0].schemeId, 'blank', 'one exam out of 100, until the student picks a scheme');
  // A bad target or theme falls back
  const other = blankSave();
  applySetup(other, { ...freshAnswers(other), answered: everything, target: '500', theme: 'neon', schemeId: 'nope' }, counter());
  assert.equal(other.terms[0].target, 75);
  assert.equal(other.prefs.theme, undefined);
});

test('the scheme library: every scheme checks out, each is in one group, presets are unchanged', () => {
  const library = schemeLibrary();
  const ids = SCHEME_GROUPS.flatMap(group => group.ids);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual([...ids].sort(), library.map(scheme => scheme.id).sort());
  for (const scheme of library) assert.deepEqual(checkScheme(scheme), [], scheme.id);
  // New saves still get only the six presets
  assert.equal(presetSchemes().length, 6);
  assert.equal(libraryScheme('nope'), null);
  assert.notEqual(libraryScheme('neet-ug'), libraryScheme('neet-ug'));
});

test('library schemes add up the way the exams do', () => {
  const total = scheme => scheme.parts.reduce((sum, item) => sum + item.weight, 0);
  assert.equal(total(libraryScheme('jee-main')), 300);
  assert.equal(total(libraryScheme('neet-ug')), 720);
  assert.equal(total(libraryScheme('cat')), 204);
  assert.equal(total(libraryScheme('gate')), 100);
  assert.equal(total(libraryScheme('upsc-mains')), 2025);
  assert.equal(total(libraryScheme('upsc-pre')), 200);
  // NEET: 600 of 720 is 83.3%, with no grade
  const neet = evaluate(libraryScheme('neet-ug'), { phy: 150, chem: 160, bot: 150, zoo: 140 });
  assert.equal(neet.current, 83.3);
  assert.equal(neet.grade, null);
  // UPSC prelims: CSAT doesn't count toward the score
  assert.equal(evaluate(libraryScheme('upsc-pre'), { gs: 110, csat: 180 }).current, 55);
  // CA: pass at 50% overall
  assert.equal(evaluate(libraryScheme('ca-foundation'), { p1: 60, p2: 55, p3: 45, p4: 50 }).grade.letter, 'Pass');
  assert.equal(evaluate(libraryScheme('ca-inter-1'), { p1: 40, p2: 45, p3: 50 }).grade.letter, 'Fail');
});

test('adoptScheme copies a library scheme in once and keeps an edited copy as it is', () => {
  const state = blankSave();
  assert.equal(adoptScheme(state, 'cat'), 'cat');
  state.schemes.find(scheme => scheme.id === 'cat').name = 'My CAT';
  assert.equal(adoptScheme(state, 'cat'), 'cat');
  assert.deepEqual(state.schemes.filter(scheme => scheme.id === 'cat').map(scheme => scheme.name), ['My CAT']);
  assert.equal(adoptScheme(state, 'nope'), null);
});
