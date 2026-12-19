import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEY, migrate, migrations, load } from '../../js/store.js';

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
