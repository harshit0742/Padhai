import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyUpdate, isCode, readFrom, rememberSource, updatesFor } from '../../js/template-updates.js';
import { applyTemplate, chaptersText, makeTemplate, readTemplate } from '../../js/templates.js';
import { STARTER_TEMPLATES } from '../../js/starter-templates.js';
import { migrate, migrations } from '../../js/store.js';
import { fileAway, restoreEntry, vanished } from '../../js/trash.js';

const ids = () => {
  let next = 0;
  return () => `id-${(next += 1)}`;
};
const makeId = ids();
const SCHEME = { id: 'a', name: 'Mine', mode: 'weighted', formula: '', note: '', parts: [{ id: 'x', name: 'Final', max: 100, weight: 100, key: 'F' }], grades: [] };
const template = (chapters, { name = 'Physics', max = 100, more = [] } = {}) =>
  readTemplate({ name: 'Sem 1', schemes: [{ ...SCHEME, parts: [{ ...SCHEME.parts[0], max }] }], subjects: [{ name, chapters, schemeId: 'a' }, ...more] }).template;
const source = (at = 'v1') => ({ id: 'K7MQ2XRP', at, name: 'Sem 1' });
/** A save with a copy of `chapters` added from the template. */
const added = chapters => {
  const state = migrate({});
  const from = template(chapters);
  const { subjects } = applyTemplate(state, from, { picked: [0], makeId });
  rememberSource(subjects, from, [0], source());
  return state;
};
const offered = (state, next) => updatesFor(state.subjects, next, 'K7MQ2XRP').flatMap(item => item.items.map(row => `${row.chapter ? 'NEW ' : ''}${row.title}: ${row.topics.join(', ')}`));
const update = (state, next, picked = 'all', at = 'v2') => {
  const found = updatesFor(state.subjects, next, 'K7MQ2XRP');
  return applyUpdate(state, next, {
    source: source(at), makeId, subjectIds: state.subjects.map(subject => subject.id),
    picked: found.flatMap(item => item.items.map(row => row.key)).filter((key, index) => picked === 'all' || picked.includes(index)),
  });
};
const START = 'Motion\n- Speed\n- Velocity\nForces\n- Friction\nWaves';

test('a copy of the same version has nothing new, and neither does a subject made by hand', () => {
  const state = added(START);
  assert.deepEqual(offered(state, template(START)), []);
  assert.deepEqual(offered(state, template('  motion \n- SPEED\n- velocity\nForces\n- Friction\nWaves')), [], 'capitals and spaces aren’t news');
  state.subjects[0].from = null;
  assert.deepEqual(offered(state, template(`${START}\nLight`)), []);
});

test('new chapters and topics go in where the template has them, and nothing else changes', () => {
  const state = added(START);
  const [subject] = state.subjects;
  subject.scores = { p1: 91 };
  subject.chapters[0].title = 'Kinematics (my name)';
  Object.assign(subject.chapters[0].topics[0], { status: 'done', doneAt: '2026-12-01', notes: 'mine', due: '2027-02-01' });
  Object.assign(subject.chapters[2], { done: true, doneAt: '2026-12-02' });
  subject.chapters[1].topics.push({ id: 'own', title: 'My extra', status: 'doing', due: null, difficulty: null, notes: '', doneAt: null });
  const before = structuredClone(subject);
  const next = template('Units\n- SI\nMotion\n- Speed\n- Acceleration\n- Velocity\nEnergy\n- Work\nForces\n- Friction\n- Tension\nWaves\nLight');
  assert.deepEqual(offered(state, next), ['NEW Units: SI', 'Kinematics (my name): Acceleration', 'NEW Energy: Work', 'Forces: Tension', 'NEW Light: ']);
  assert.deepEqual(update(state, next), { chapters: 3, topics: 4 });
  assert.equal(chaptersText(subject), 'Units\n- SI\nKinematics (my name)\n- Speed\n- Acceleration\n- Velocity\nEnergy\n- Work\nForces\n- Friction\n- Tension\n- My extra\nWaves\nLight');

  // Take the new things out again: exactly what was there before is left, in the same order
  const had = new Set(before.chapters.flatMap(chapter => [chapter.id, ...chapter.topics.map(topic => topic.id)]));
  const rest = subject.chapters.filter(chapter => had.has(chapter.id)).map(chapter => ({ ...chapter, topics: chapter.topics.filter(topic => had.has(topic.id)) }));
  assert.deepEqual({ ...subject, chapters: rest, from: null }, { ...before, from: null });
  const every = subject.chapters.flatMap(chapter => [chapter.id, ...chapter.topics.map(topic => topic.id)]);
  assert.equal(new Set(every).size, every.length);
  assert.deepEqual(offered(state, next), [], 'and it isn’t offered twice');
});

test('what you deleted, renamed or added yourself isn’t offered again', () => {
  const state = added(START);
  const [subject] = state.subjects;
  subject.chapters[0].topics.shift();                    // deleted Speed
  subject.chapters[0].topics[0].title = 'Velocity, v';   // renamed Velocity
  subject.chapters.splice(1, 1);                         // deleted Forces
  subject.chapters.push({ id: 'own', title: 'light', done: false, doneAt: null, topics: [{ id: 'own-t', title: 'Mirrors' }] });
  assert.deepEqual(offered(state, template(`${START}\nLight\n- Mirrors`)), []);
  assert.deepEqual(offered(state, template('Motion\n- Speed\n- Velocity\nForces\n- Friction\n- Tension\nWaves\nLight\n- Mirrors\n- Lenses')), ['light: Lenses'], 'a deleted chapter’s new topics stay out too');
});

test('left out or skipped once, never offered again, but the next update still is', () => {
  const state = added(START);
  const second = template(`${START}\nLight\n- Mirrors\nSound\n- Echo`);
  assert.deepEqual(update(state, second, [1]), { chapters: 1, topics: 1 });
  assert.equal(chaptersText(state.subjects[0]), `${START}\nSound\n- Echo`);
  assert.equal(state.subjects[0].from.at, 'v2');
  assert.deepEqual(offered(state, second), []);
  const third = template(`${START}\nLight\n- Mirrors\nSound\n- Echo\n- Pitch\nHeat`);
  const text = chaptersText(state.subjects[0]);
  assert.deepEqual(update(state, third, [], 'v3'), { chapters: 0, topics: 0 });
  assert.equal(chaptersText(state.subjects[0]), text, 'skipping changes nothing you can see');
  assert.deepEqual(offered(state, third), []);
  assert.deepEqual(offered(state, template(`${START}\nHeat\nMagnets`)), ['NEW Magnets: ']);
  assert.deepEqual(offered(state, template(`${START}\nSound\n- Echo\n- Pitch\n- Ultrasound`)), ['Sound: Ultrasound']);
});

test('a chapter the author renamed, or a topic they moved, isn’t added a second time', () => {
  const state = added(START);
  assert.deepEqual(offered(state, template('Motion in a line\n- Speed\n- Velocity\n- Graphs\nForces\n- Friction\nWaves')), ['Motion: Graphs']);
  assert.deepEqual(offered(state, template('Motion\n- Speed\nForces\n- Friction\n- Velocity\nWaves')), [], 'moved to Forces');
  assert.deepEqual(offered(state, template('Motion\n- Speed\nVectors\n- Velocity\nForces\n- Friction\nWaves')), [], 'split into its own chapter');
  update(state, template('Motion in a line\n- Speed\n- Velocity\n- Graphs\nForces\n- Friction\nWaves'));
  assert.equal(chaptersText(state.subjects[0]), 'Motion\n- Speed\n- Velocity\n- Graphs\nForces\n- Friction\nWaves');
  assert.deepEqual(offered(state, template('Motion in a line\n- Speed\n- Velocity\n- Graphs\n- Signs\nForces\n- Friction\nWaves')), ['Motion: Signs']);
});

test('a subject is still found when its author renames it, and left alone when it’s gone', () => {
  const state = added(START);
  assert.deepEqual(offered(state, template(`${START}\nLight`, { name: 'Applied Physics', more: [{ name: 'Maths', chapters: 'Waves' }] })), ['NEW Light: ']);
  state.subjects[0].name = 'My physics';
  assert.deepEqual(offered(state, template(`${START}\nLight`)), ['NEW Light: '], 'and when you rename it');
  const other = template('Cells\nGenes', { name: 'Biology' });
  assert.deepEqual(offered(state, other), []);
  const before = structuredClone(state);
  update(state, other);
  assert.deepEqual(state, before);
});

test('a new marking scheme is pointed out, never applied', () => {
  const state = added(START);
  const schemeId = state.subjects[0].schemeId;
  const next = template(`${START}\nLight`, { max: 50 });
  assert.equal(updatesFor(state.subjects, next, 'K7MQ2XRP')[0].marksChanged, true);
  update(state, next);
  assert.equal(state.subjects[0].schemeId, schemeId);
  assert.equal(updatesFor(state.subjects, template(`${START}\nLight\nHeat`, { max: 50 }), 'K7MQ2XRP')[0].marksChanged, false);
});

test('every ready-made template can be added and has nothing new, and remembering it takes little room', () => {
  for (const starter of STARTER_TEMPLATES) {
    const state = migrate({});
    const { template: ready } = readTemplate(starter);
    const picked = ready.subjects.map((subject, index) => index);
    rememberSource(applyTemplate(state, ready, { picked, makeId }).subjects, ready, picked, { id: starter.id, at: starter.updated, name: starter.name });
    assert.deepEqual(updatesFor(state.subjects, ready, starter.id), [], starter.id);
    assert.deepEqual(state.subjects.map(subject => subject.from.subject), ready.subjects.map(subject => subject.name));
    assert.ok(JSON.stringify(state.subjects.map(subject => subject.from)).length < 7000, starter.id);
    // Without the last chapter of each subject, that chapter is what's offered
    const shorter = { ...ready, subjects: ready.subjects.map(subject => ({ ...subject, chapters: subject.chapters.replace(/\n(?!-)[^\n]*(?:\n-[^\n]*)*$/, '') })) };
    const old = migrate({});
    rememberSource(applyTemplate(old, shorter, { picked, makeId }).subjects, shorter, picked, { id: starter.id, at: 'x', name: starter.name });
    for (const item of updatesFor(old.subjects, ready, starter.id)) assert.equal(item.items.length, 1, `${starter.id} ${item.subject}`);
  }
});

test('migration 17: old subjects get null, a good source is kept, and running it again changes nothing', () => {
  const old = migrate({ prefs: { termId: 't' }, version: 2, subjects: [{ id: 's', termId: 't', name: 'Maths', chapters: [] }], terms: [{ id: 't', name: 'Sem 1' }] });
  assert.equal(old.version, migrations.length);
  assert.equal(old.subjects[0].from, null);
  const sixteen = { ...migrate({}), version: 16, subjects: [{ id: 's', name: 'Maths', scores: { a: 5 }, chapters: [] }] };
  assert.deepEqual(migrate(sixteen).subjects, [{ id: 's', name: 'Maths', scores: { a: 5 }, chapters: [], from: null }]);
  const state = added(START);
  const again = migrate(JSON.parse(JSON.stringify({ ...state, version: 16 })));
  assert.deepEqual(again.subjects[0].from, state.subjects[0].from);
});

test('a damaged or hostile source is rebuilt or dropped', () => {
  for (const raw of [null, 5, 'x', [], {}, { id: '' }, { id: '"><b>' }, { id: 'A b' }, { id: 'k7mq2xrp"' }]) assert.equal(readFrom(raw), null, JSON.stringify(raw));
  const from = readFrom({ id: 'jee-main', at: 5, chapters: { ok1: 'c1', '<b>': 'x', ok2: 7 }, topics: 'aa <b> bb', extra: 1 });
  assert.deepEqual(from, { id: 'jee-main', at: '', name: 'Template', subject: '', marks: '', chapters: { ok1: 'c1' }, topics: 'aa bb' });
  assert.deepEqual([isCode('K7MQ2XRP'), isCode('jee-main')], [true, false]);
});

test('sharing your copy doesn’t say where it came from, and it survives Recently deleted', () => {
  const state = added(START);
  const shared = makeTemplate(state, { subjectIds: [state.subjects[0].id], name: 'Mine', about: '' });
  assert.ok(!JSON.stringify(shared).includes('K7MQ2XRP'));
  const before = structuredClone(state);
  state.subjects = [];
  const [entry] = vanished(before, state, '2027-01-02', makeId);
  state.trash = fileAway(state.trash, [entry], '2027-01-02');
  restoreEntry(state, entry.id, {});
  assert.deepEqual(state.subjects[0]?.from, before.subjects[0].from);
});
