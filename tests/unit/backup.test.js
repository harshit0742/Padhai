import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backupFile, backupSummary, clearedState, readBackup } from '../../js/backup.js';
import { migrations } from '../../js/store.js';
import { exampleState } from '../../js/features/example.js';

const state = { ...exampleState(new Date(2026, 11, 16, 10)), example: false };

test('a backup round-trips: Back up then Restore gives the same data', () => {
  const file = backupFile(state, '2026-12-16');
  assert.equal(file.name, 'padhai-backup-2026-12-16.json');
  const { state: back, error } = readBackup(file.text);
  assert.equal(error, undefined);
  assert.deepEqual(back, state);
});

test('an old save goes through the migrations, and a bare saved state is accepted too', () => {
  const old = { version: 1, prefs: { theme: 'plum' } };
  const { state: back } = readBackup(JSON.stringify(old));
  assert.equal(back.version, migrations.length);
  assert.equal(back.prefs.theme, 'plum');
  assert.ok(Array.isArray(back.terms) && back.terms.length === 1);
});

test('anything that isn’t a backup is refused with a plain sentence', () => {
  for (const text of ['', '   ', 'not json', '[]', '42', '{"hello":1}', JSON.stringify({ app: 'padhai', kind: 'backup', data: null })]) {
    const result = readBackup(text);
    assert.equal(result.state, undefined, text);
    assert.match(result.error, /Padhai backup|empty/, text);
  }
});

test('the summary counts what a backup holds', () => {
  assert.equal(backupSummary(state), `${state.subjects.length} subjects, ${state.tasks.length} tasks, ${state.notes.length} notes and ${state.cards.length} flashcards`);
  assert.equal(backupSummary({ subjects: [{}], tasks: [], notes: [], cards: [] }), '1 subject, 0 tasks, 0 notes and 0 flashcards');
});

test('Clear everything keeps only how Padhai looks', () => {
  const look = { ...state, prefs: { ...state.prefs, theme: 'plum', banner: 'rain', textSize: 'l', name: 'Harshit' } };
  const cleared = clearedState(look);
  assert.deepEqual([cleared.prefs.theme, cleared.prefs.banner, cleared.prefs.textSize], ['plum', 'rain', 'l']);
  assert.equal(cleared.prefs.name ?? '', '');
  assert.deepEqual([cleared.subjects, cleared.tasks, cleared.notes], [[], [], []]);
  assert.equal(cleared.terms.length, 1);
  assert.equal(cleared.example, false);
});
