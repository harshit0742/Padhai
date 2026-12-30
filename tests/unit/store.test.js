import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEY, migrate, migrations, load, newId, isFirstVisit } from '../../js/store.js';

// A stand-in for localStorage, so the store can be tested without a browser
const memoryStorage = (initial = {}) => {
  const data = { ...initial };
  return {
    data,
    getItem: key => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = String(value);
    },
  };
};

test('a brand-new save gets the default theme and the newest version', () => {
  const state = migrate({});
  assert.equal(state.prefs.theme, 'dusk');
  assert.equal(state.version, migrations.length);
});

test('migrating twice changes nothing the second time', () => {
  const once = migrate({});
  const twice = migrate(structuredClone(once));
  assert.deepEqual(twice, once);
});

test('a saved theme is kept', () => {
  assert.equal(migrate({ version: 1, prefs: { theme: 'plum' } }).prefs.theme, 'plum');
  assert.equal(migrate({ prefs: { theme: 'forest' } }).prefs.theme, 'forest');
});

test('broken shapes are repaired instead of crashing', () => {
  for (const input of [null, 'text', 42, [], { prefs: 'oops' }, { prefs: [] }, { version: 'x' }]) {
    const state = migrate(input);
    assert.equal(state.prefs.theme, 'dusk', `input ${JSON.stringify(input)}`);
    assert.equal(state.version, migrations.length);
  }
});

test('a save from a newer Padhai keeps its higher version', () => {
  assert.equal(migrate({ version: 99, prefs: { theme: 'sage' } }).version, 99);
});

test('migration 2: a version-1 save gets terms, subjects and one default term', () => {
  const state = migrate({ version: 1, prefs: { theme: 'plum' } });
  assert.equal(state.version, migrations.length);
  assert.deepEqual(state.subjects, []);
  assert.deepEqual(state.terms, [{ id: 'term-1', name: 'Semester 1', kind: 'pct', target: 75 }]);
  assert.equal(state.prefs.termId, 'term-1');
  assert.equal(state.prefs.theme, 'plum');
  assert.equal(state.example, false);
});

test('migration 2 keeps existing terms and the chosen term', () => {
  const terms = [{ id: 'a', name: 'Sem 2', kind: 'gpa', target: 9 }];
  const state = migrate({ version: 1, prefs: { theme: 'dusk', termId: 'a' }, terms, subjects: [{ id: 's' }] });
  assert.deepEqual(state.terms, terms);
  assert.equal(state.prefs.termId, 'a');
  assert.equal(state.subjects.length, 1);
});

test('migration 2 repairs terms and subjects that are not lists', () => {
  const state = migrate({ version: 1, prefs: {}, terms: 'oops', subjects: { a: 1 } });
  assert.equal(state.terms.length, 1);
  assert.deepEqual(state.subjects, []);
});

test('newId gives different ids', () => {
  const ids = new Set(Array.from({ length: 1000 }, newId));
  assert.equal(ids.size, 1000);
});

test('load notices a first visit', () => {
  load(memoryStorage());
  assert.equal(isFirstVisit, true);
  load(memoryStorage({ [KEY]: '{}' }));
  assert.equal(isFirstVisit, false);
});

test('load reads the saved state', () => {
  const storage = memoryStorage({ [KEY]: JSON.stringify({ version: 1, prefs: { theme: 'ocean' } }) });
  assert.equal(load(storage).prefs.theme, 'ocean');
});

test('a damaged save is kept aside, not thrown away', () => {
  const storage = memoryStorage({ [KEY]: '{not json' });
  const state = load(storage);
  assert.equal(state.prefs.theme, 'dusk');
  assert.equal(storage.data[`${KEY}-broken`], '{not json');
  assert.equal(storage.data[KEY], '{not json', 'the original stays until the next save');
});

test('blocked storage still starts the app', () => {
  const blocked = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  };
  assert.equal(load(blocked).prefs.theme, 'dusk');
});

test('migration 3: every save gets the preset schemes, and subjects get a scheme and mark dates', () => {
  const state = migrate({
    version: 2,
    prefs: { theme: 'dusk', termId: 't' },
    terms: [{ id: 't', name: 'Sem 1', kind: 'pct', target: 75 }],
    subjects: [
      { id: 'a', termId: 't', schemeId: null, name: 'Maths', scores: { ise: 16 } },
      { id: 'b', termId: 't', schemeId: 'gone', name: 'Physics', scores: 'oops' },
    ],
    example: false,
  });
  assert.equal(state.version, migrations.length);
  assert.deepEqual(state.schemes.map(scheme => scheme.id), ['eng-theory', 'eng-150', 'iitm-foundation', 'iitm-python', 'school', 'blank']);
  assert.equal(state.subjects[0].schemeId, 'eng-theory');
  assert.deepEqual(state.subjects[0].scores, { ise: 16 }, 'marks already entered are kept');
  assert.deepEqual(state.subjects[0].scoreDates, {});
  assert.equal(state.subjects[1].schemeId, 'eng-theory');
  assert.deepEqual(state.subjects[1].scores, {});
  assert.equal(state.prefs.hideScores, false);
});

test('migration 3 keeps schemes a save already has', () => {
  const custom = [{ id: 'mine', name: 'Mine', mode: 'weighted', parts: [], grades: [] }];
  const state = migrate({ version: 2, prefs: {}, terms: [], subjects: [{ id: 's', schemeId: 'mine', scores: {} }], schemes: custom });
  assert.deepEqual(state.schemes, custom);
  assert.equal(state.subjects[0].schemeId, 'mine');
});

test('a version-1 save upgrades all the way to the newest version', () => {
  const state = migrate({ version: 1, prefs: { theme: 'plum' } });
  assert.equal(state.version, migrations.length);
  assert.equal(state.schemes.length, 6);
  assert.equal(state.prefs.theme, 'plum');
});

test('migration 4: tasks, a name and reminder settings, keeping what is there', () => {
  const fresh = migrate({ version: 3, prefs: { theme: 'dusk' }, terms: [], subjects: [], schemes: [{ id: 's', parts: [], grades: [] }] });
  assert.equal(fresh.version, migrations.length);
  assert.deepEqual(fresh.tasks, []);
  assert.equal(fresh.prefs.name, '');
  assert.deepEqual(fresh.prefs.reminders, { on: true, days: 3, kinds: { exams: true, tasks: true, topics: true } });

  const kept = migrate({
    version: 3,
    prefs: { name: 'Harshit', reminders: { on: false, days: 14, kinds: { topics: false } } },
    terms: [],
    subjects: [],
    schemes: [{ id: 's', parts: [], grades: [] }],
    tasks: [{ id: 'a', title: 'Keep me' }, null, 'junk', { title: 'no id' }],
  });
  // (migrations 14 and 15 later add order: null and remind: null to every task)
  assert.deepEqual(kept.tasks, [{ id: 'a', title: 'Keep me', order: null, remind: null }]);
  assert.equal(kept.prefs.name, 'Harshit');
  assert.deepEqual(kept.prefs.reminders, { on: false, days: 14, kinds: { exams: true, tasks: true, topics: false } });
  assert.equal(migrate({ version: 3, prefs: { reminders: { days: 5 } }, terms: [], subjects: [], schemes: [{ id: 's' }] }).prefs.reminders.days, 3, 'an unknown window goes back to 3 days');
  assert.deepEqual(migrate(structuredClone(kept)), kept, 'running it again changes nothing');
});

test('migration 5: classes and calendar events, keeping good ones and dropping broken ones', () => {
  const base = { prefs: { theme: 'dusk' }, terms: [], subjects: [], schemes: [{ id: 's', parts: [], grades: [] }], tasks: [] };
  const fresh = migrate({ version: 4, ...base });
  assert.deepEqual(fresh.slots, []);
  assert.deepEqual(fresh.ev, []);
  const slot = { id: 'c1', day: 0, start: '09:00', end: '10:00', subjectId: null, name: 'Maths', room: '', uid: null };
  const event = { uid: 'e1', title: 'Fest', date: '2026-12-20', start: '', end: '', allDay: true, location: '' };
  const kept = migrate({ version: 4, ...base, slots: [slot, null, { day: 1 }], ev: [event, 'junk', { uid: 'x' }] });
  assert.deepEqual(kept.slots, [slot]);
  assert.deepEqual(kept.ev, [event]);
  assert.deepEqual(migrate({ version: 4, ...base, slots: 'oops', ev: {} }).slots, []);
});

test('migration 5 keeps only the newest 1500 events', () => {
  const ev = Array.from({ length: 1600 }, (_, index) => ({ uid: `e${index}`, title: 'x', date: `2026-01-01`.replace('01-01', `${String(1 + (index % 12)).padStart(2, '0')}-${String(1 + (index % 28)).padStart(2, '0')}`) }));
  const state = migrate({ version: 4, prefs: {}, terms: [], subjects: [], schemes: [{ id: 's' }], tasks: [], ev });
  assert.equal(state.ev.length, 1500);
});

test('running the migrations twice changes nothing', () => {
  const once = migrate({ version: 1, prefs: { theme: 'plum' } });
  const twice = migrate(structuredClone(once));
  assert.deepEqual(twice, once);
});

test('migration 6: new IIT Madras formulas, but only where the old preset was untouched', () => {
  const oldFoundation = '0.1*GAA + max(0.6*F + 0.2*max(Qz1, Qz2), 0.4*F + 0.2*Qz1 + 0.3*Qz2)';
  const oldPython = '0.1*GAA + 0.15*Qz1 + 0.4*F + 0.35*max(PE1, PE2)';
  const mine = '0.2*GAA + 0.8*F';
  const state = migrate({
    version: 5, prefs: {}, terms: [], subjects: [], tasks: [], slots: [], ev: [],
    schemes: [{ id: 'iitm-foundation', formula: oldFoundation, note: "Check this formula against your course's grading document: IIT Madras changes them between terms.", parts: [] }, { id: 'iitm-python', formula: mine, parts: [] }, { id: 'other', formula: oldPython, parts: [] }],
  });
  assert.equal(state.schemes[0].formula, 'max(0.6*F + 0.3*max(Qz1, Qz2), 0.45*F + 0.25*Qz1 + 0.3*Qz2)');
  assert.match(state.schemes[0].note, /Assignments \(GAA\) don't count/);
  assert.equal(state.schemes[1].formula, mine, 'an edited formula is kept');
  assert.equal(state.schemes[2].formula, oldPython, 'only the preset ids change');
  const python = migrate({ version: 5, prefs: {}, terms: [], subjects: [], schemes: [{ id: 'iitm-python', formula: oldPython, parts: [] }] });
  assert.equal(python.schemes[0].formula, '0.15*Qz1 + 0.4*F + 0.25*max(PE1, PE2) + 0.2*min(PE1, PE2)');
});

test('new saves get formulas that match the presets', async () => {
  const { presetSchemes } = await import('../../js/marks.js');
  const fresh = migrate({});
  for (const id of ['iitm-foundation', 'iitm-python']) {
    assert.equal(fresh.schemes.find(scheme => scheme.id === id).formula, presetSchemes().find(scheme => scheme.id === id).formula);
  }
});

test('migration 7: focus log, habits, journal and timer lengths, keeping good data', () => {
  const base = { prefs: { theme: 'dusk' }, terms: [], subjects: [], schemes: [{ id: 's', parts: [], grades: [] }], tasks: [], slots: [], ev: [] };
  const fresh = migrate({ version: 6, ...base });
  assert.deepEqual([fresh.focus, fresh.habits, fresh.journal], [[], [], {}]);
  assert.deepEqual(fresh.prefs.focus, { study: 25, studySec: 0, break: 5, chime: true });
  const kept = migrate({
    version: 6,
    ...base,
    prefs: { focus: { study: 50 } },
    focus: [{ id: 'f1', date: '2026-12-16', minutes: 25, taskId: null, subjectId: null }, { id: 'bad', date: 'yesterday', minutes: 5 }, null],
    habits: [{ id: 'h1', name: 'Revise', done: ['2026-12-15', 'oops'] }, { name: 'no id' }],
    journal: { '2026-12-15': { intent: 'Maths', grateful: 'Friends' }, nonsense: { intent: 'x' }, '2026-12-14': 'text' },
  });
  assert.equal(kept.focus.length, 1);
  assert.deepEqual(kept.habits, [{ id: 'h1', name: 'Revise', done: ['2026-12-15'] }]);
  assert.deepEqual(kept.journal, { '2026-12-15': { intent: 'Maths', grateful: 'Friends' } });
  assert.deepEqual(kept.prefs.focus, { study: 50, studySec: 0, break: 5, chime: true });
  assert.deepEqual(migrate({ version: 6, ...base, journal: ['x'], habits: 'x', focus: {} }).journal, {});
});

test('migration 16: the focus length gets seconds, and credits stay as they were', () => {
  const old = { version: 15, prefs: { focus: { study: 40, break: 8, chime: false } }, terms: [], schemes: [{ id: 's' }], subjects: [{ id: 'a', credits: 3 }, { id: 'b', credits: null }, { id: 'c', credits: 0 }] };
  const now = migrate(structuredClone(old));
  assert.deepEqual(now.prefs.focus, { study: 40, studySec: 0, break: 8, chime: false });
  assert.deepEqual(now.subjects.map(subject => subject.credits), [3, null, 0]);
  assert.deepEqual(migrate(structuredClone(now)), now, 'a second run changes nothing');
  for (const [saved, kept] of [[30, 30], [75, 0], ['x', 0]]) {
    assert.equal(migrate({ ...structuredClone(old), prefs: { focus: { study: 0, studySec: saved } } }).prefs.focus.studySec, kept);
  }
});

test('migration 8: flashcards, notes, resources and books, repaired and kept safe', () => {
  const base = { prefs: {}, terms: [], subjects: [], schemes: [{ id: 's' }], tasks: [], slots: [], ev: [], focus: [], habits: [], journal: {} };
  const fresh = migrate({ version: 7, ...base });
  assert.deepEqual([fresh.cards, fresh.notes, fresh.res, fresh.books], [[], [], [], []]);
  const kept = migrate({
    version: 7,
    ...base,
    cards: [{ id: 'c1', front: 'Rank', back: 'Number of independent rows', box: 9 }, { front: 'no id' }],
    notes: [{ id: 'n1', title: 'Matrices', body: 'Rank…' }, 'junk'],
    res: [{ id: 'r1', url: 'https://nptel.ac.in', title: 'NPTEL' }, { id: 'r2', url: 'javascript:alert(1)', title: 'Bad' }],
    books: [{ id: 'b1', title: 'Grewal', status: 'lost' }],
  });
  assert.deepEqual(kept.cards, [{ id: 'c1', front: 'Rank', back: 'Number of independent rows', box: 0, due: '2000-01-01' }]);
  assert.equal(kept.notes.length, 1);
  assert.deepEqual(kept.res.map(item => item.id), ['r1'], 'a javascript: link never survives');
  assert.equal(kept.books[0].status, 'want');
});

test('migration 9: topics and chapters get a doneAt date, kept only when they are finished', () => {
  const base = { prefs: {}, terms: [], schemes: [{ id: 's' }], tasks: [], slots: [], ev: [], focus: [], habits: [], journal: {}, cards: [], notes: [], res: [], books: [] };
  const state = migrate({
    version: 8,
    ...base,
    subjects: [{
      id: 'm', chapters: [
        { id: 'c1', title: 'Matrices', done: false, topics: [
          { id: 't1', title: 'Rank', status: 'done' },
          { id: 't2', title: 'Inverse', status: 'done', doneAt: '2026-12-10' },
          { id: 't3', title: 'Eigen', status: 'doing', doneAt: '2026-12-10' },
        ] },
        { id: 'c2', title: 'Calculus', done: true, doneAt: 'yesterday', topics: [] },
      ],
    }],
  });
  const [c1, c2] = state.subjects[0].chapters;
  assert.deepEqual(c1.topics.map(topic => topic.doneAt), [null, '2026-12-10', null]);
  assert.equal(c1.doneAt, null);
  assert.equal(c2.doneAt, null, 'a date that isn’t YYYY-MM-DD is dropped');
  assert.equal(c2.done, true, 'the tick itself is kept');
});

test('migration 10: sharing choices start as Only me, and good choices are kept', () => {
  const base = { prefs: {}, terms: [], subjects: [], schemes: [{ id: 's' }], tasks: [], slots: [], ev: [], focus: [], habits: [], journal: {}, cards: [], notes: [], res: [], books: [] };
  const fresh = migrate({ version: 9, ...base });
  assert.deepEqual(fresh.prefs.share, { progress: 'me', streak: 'me', tasks: 'me', exams: 'me', marks: 'me' });
  const kept = migrate({ version: 9, ...base, prefs: { share: { progress: 'friends', streak: 'everyone', marks: 'world', extra: 'friends' } } });
  assert.deepEqual(kept.prefs.share, { progress: 'friends', streak: 'everyone', tasks: 'me', exams: 'me', marks: 'me' });
  assert.deepEqual(migrate({ version: 9, ...base, prefs: { share: 'all' } }).prefs.share.progress, 'me');
  assert.deepEqual(migrate(structuredClone(kept)), kept, 'running it again changes nothing');
});

test('migration 11: the banner starts plain and the sidebar decides its own width', () => {
  const base = { prefs: {}, terms: [], subjects: [], schemes: [{ id: 's' }], tasks: [] };
  const fresh = migrate({ version: 10, ...base });
  assert.equal(fresh.prefs.banner, 'plain');
  assert.equal(fresh.prefs.slim, null);
  const kept = migrate({ version: 10, ...base, prefs: { banner: 'rain', slim: true } });
  assert.equal(kept.prefs.banner, 'rain');
  assert.equal(kept.prefs.slim, true);
  const junk = migrate({ version: 10, ...base, prefs: { banner: '<img>', slim: 'yes' } });
  assert.equal(junk.prefs.banner, 'plain');
  assert.equal(junk.prefs.slim, null);
  assert.deepEqual(migrate(structuredClone(kept)), kept, 'running it again changes nothing');
});

test('migration 12: books get page progress, and text size and banner light get defaults', () => {
  const base = { prefs: {}, terms: [], subjects: [], schemes: [{ id: 's' }], tasks: [] };
  const fresh = migrate({ version: 11, ...base, books: [{ id: 'b', title: 'Grewal', status: 'reading' }] });
  assert.deepEqual([fresh.books[0].pages, fresh.books[0].page], [null, 0]);
  assert.equal(fresh.prefs.textSize, 'm');
  assert.equal(fresh.prefs.ambient, false);
  const kept = migrate({ version: 11, ...base, books: [{ id: 'b', title: 'Grewal', pages: 300, page: 450 }], prefs: { textSize: 'xl', ambient: true } });
  assert.deepEqual([kept.books[0].pages, kept.books[0].page], [300, 300], 'a page past the end is capped');
  assert.deepEqual([kept.prefs.textSize, kept.prefs.ambient], ['xl', true]);
  const junk = migrate({ version: 11, ...base, books: [{ id: 'b', pages: -4, page: 'x' }], prefs: { textSize: 'huge', ambient: 'yes' } });
  assert.deepEqual([junk.books[0].pages, junk.books[0].page, junk.prefs.textSize, junk.prefs.ambient], [null, 0, 'm', false]);
  assert.deepEqual(migrate(structuredClone(kept)), kept, 'running it again changes nothing');
});

test('migration 13: Recently deleted starts empty, and keeps only well-formed entries', () => {
  const base = { prefs: {}, terms: [], subjects: [], schemes: [{ id: 's' }], tasks: [], books: [] };
  assert.deepEqual(migrate({ version: 12, ...base }).trash, []);
  const good = { id: 't1', at: '2026-12-20', list: 'tasks', kind: 'Task', name: 'Revise', index: 0, item: { id: 'x', title: 'Revise' } };
  const mixed = migrate({ version: 12, ...base, trash: [good, null, { id: 't2', list: 'tasks', at: 'soon', item: { id: 'y' } }, { id: 't3', at: '2026-12-20', list: 'tasks' }] });
  assert.deepEqual(mixed.trash, [good]);
  assert.deepEqual(migrate({ version: 12, ...base, trash: 'junk' }).trash, []);
  assert.deepEqual(migrate(structuredClone(mixed)), mixed, 'running it again changes nothing');
});

test('migration 14: every task gets an order, null unless it was a whole number from 1', () => {
  const base = { prefs: {}, terms: [], subjects: [], schemes: [{ id: 's' }], books: [], trash: [] };
  const upgraded = migrate({ version: 13, ...base, tasks: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B', order: 4 }, { id: 'c', title: 'C', order: 'top' }] });
  assert.deepEqual(upgraded.tasks.map(task => task.order), [null, 4, null]);
  assert.equal(upgraded.tasks[0].title, 'A', 'nothing else about a task changes');
  assert.deepEqual(migrate(structuredClone(upgraded)), upgraded, 'running it again changes nothing');
  const fromOne = migrate({ version: 1, prefs: {} });
  assert.deepEqual(fromOne.tasks, [], 'a version-1 save upgrades all the way');
});

test('migration 15: every task gets a reminder time, a real HH:MM or null', () => {
  const base = { prefs: {}, terms: [], subjects: [], schemes: [{ id: 's' }], books: [], trash: [] };
  const tasks = [
    { id: 'a', title: 'A', order: null },
    { id: 'b', title: 'B', order: 2, remind: '19:30' },
    { id: 'c', title: 'C', order: null, remind: '25:99' },
    { id: 'd', title: 'D', order: null, remind: 730 },
  ];
  const upgraded = migrate({ version: 14, ...base, tasks });
  assert.deepEqual(upgraded.tasks.map(task => task.remind), [null, '19:30', null, null]);
  assert.equal(upgraded.tasks[1].order, 2, 'nothing else about a task changes');
  assert.deepEqual(migrate(structuredClone(upgraded)), upgraded, 'running it again changes nothing');
  assert.deepEqual(migrate({ version: 1, prefs: {} }).tasks, [], 'a version-1 save upgrades all the way');
});

test('adopt takes in a copy from elsewhere: saved, migrated, keeps its time, and isn’t a local change', async () => {
  const { adopt, onSave, subscribe, S: before } = await import('../../js/store.js');
  const storage = memoryStorage();
  let saves = 0;
  let changes = 0;
  const stopSave = onSave(() => (saves += 1));
  const stopChange = subscribe(() => (changes += 1));
  const copy = { version: 4, prefs: { theme: 'plum', name: 'Riya' }, terms: [], subjects: [], updatedAt: '2026-12-15T08:00:00.000Z' };
  adopt(copy, storage);
  stopSave();
  stopChange();
  const stored = JSON.parse(storage.data[KEY]);
  assert.equal(stored.prefs.name, 'Riya');
  assert.equal(stored.version, migrations.length, 'an older copy is brought up to date');
  assert.equal(stored.updatedAt, '2026-12-15T08:00:00.000Z');
  assert.equal(saves, 0, 'sync must not treat it as a change made on this device');
  assert.equal(changes, 1, 'the page redraws');
  assert.equal(copy.version, 4, 'the copy passed in is left alone');
  assert.notEqual(before, undefined);
});
