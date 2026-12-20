import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { ALICE, BOB, as, call, readSchema, startDb } from './db.js';

let db;
before(async () => {
  db = await startDb();
});

const save = (name, extra = {}) => ({ version: 9, prefs: { name }, subjects: [], ...extra });
const removeCopy = user => call(db, user, 'padhai_unsave');

test('the schema is safe to run again, and running it keeps saved data', async () => {
  await call(db, ALICE, 'padhai_push', [save('Alice'), 0]);
  const schema = await readSchema();
  await db.exec(schema);
  await db.exec(schema);
  assert.equal((await call(db, ALICE, 'padhai_pull', [0])).data.prefs.name, 'Alice');
  await removeCopy(ALICE);
});

test('push and pull: the first save is revision 1, and each save on top adds one', async () => {
  assert.deepEqual(await call(db, ALICE, 'padhai_pull', [0]), { rev: 0 });
  assert.deepEqual(await call(db, ALICE, 'padhai_push', [save('Alice'), 0]), { ok: true, rev: 1 });
  const first = await call(db, ALICE, 'padhai_pull', [0]);
  assert.equal(first.rev, 1);
  assert.equal(first.data.prefs.name, 'Alice');
  assert.ok(first.at);
  assert.deepEqual(await call(db, ALICE, 'padhai_push', [save('Alice 2'), 1]), { ok: true, rev: 2 });
  // A device that already has revision 2 gets no data back, just the number
  const same = await call(db, ALICE, 'padhai_pull', [2]);
  assert.equal(same.rev, 2);
  assert.equal(same.data, null);
  await removeCopy(ALICE);
});

test('a save from an out-of-date device is refused and hands back the newer copy', async () => {
  await call(db, ALICE, 'padhai_push', [save('Laptop'), 0]);
  await call(db, ALICE, 'padhai_push', [save('Phone'), 1]); // the phone saved first: now rev 2
  const refused = await call(db, ALICE, 'padhai_push', [save('Laptop again'), 1]);
  assert.equal(refused.ok, false);
  assert.equal(refused.rev, 2);
  assert.equal(refused.data.prefs.name, 'Phone');
  // A second "first save" doesn't overwrite an existing copy either
  const again = await call(db, ALICE, 'padhai_push', [save('Another device'), 0]);
  assert.equal(again.ok, false);
  assert.equal(again.data.prefs.name, 'Phone');
  assert.equal((await call(db, ALICE, 'padhai_pull', [0])).data.prefs.name, 'Phone');
  await removeCopy(ALICE);
});

test('a device whose copy was removed elsewhere is told, instead of bringing it back', async () => {
  await call(db, ALICE, 'padhai_push', [save('Alice'), 0]);
  await removeCopy(ALICE);
  assert.deepEqual(await call(db, ALICE, 'padhai_push', [save('Old device'), 1]), { ok: false, rev: 0, removed: true });
  assert.deepEqual(await call(db, ALICE, 'padhai_pull', [0]), { rev: 0 });
});

test('each student sees and changes only their own copy', async () => {
  await call(db, ALICE, 'padhai_push', [save('Alice'), 0]);
  await call(db, BOB, 'padhai_push', [save('Bob'), 0]);
  assert.equal((await call(db, BOB, 'padhai_pull', [0])).data.prefs.name, 'Bob');
  await removeCopy(BOB);
  assert.equal((await call(db, ALICE, 'padhai_pull', [0])).data.prefs.name, 'Alice', 'Bob removing his copy leaves Alice’s');
  await removeCopy(ALICE);
});

test('not signed in: every function refuses', async () => {
  // The anon role can't run them at all
  await assert.rejects(call(db, null, 'padhai_pull', [0]), /permission denied/);
  await assert.rejects(call(db, null, 'padhai_push', [save('x'), 0]), /permission denied/);
  await assert.rejects(call(db, null, 'padhai_unsave'), /permission denied/);
  // And a token with no user inside is turned away by each function itself
  for (const sql of ['select public.padhai_pull(0)', `select public.padhai_push('{}'::jsonb, 0)`, 'select public.padhai_unsave()']) {
    await assert.rejects(
      db.transaction(async tx => {
        await tx.query('set local role authenticated');
        await tx.query(sql);
      }),
      /Please sign in/,
      sql,
    );
  }
});

test('the tables can’t be read or written directly, even when signed in', async () => {
  await assert.rejects(as(db, ALICE, 'select * from public.pd_saves'), /permission denied/);
  await assert.rejects(as(db, ALICE, `insert into public.pd_saves (id, data) values ('${ALICE}', '{}')`), /permission denied/);
  await assert.rejects(as(db, null, 'select * from public.pd_saves'), /permission denied/);
});

test('a save that isn’t an object, or is too big, is refused', async () => {
  await assert.rejects(call(db, ALICE, 'padhai_push', [[1, 2], 0]), /That save is not valid/);
  await assert.rejects(call(db, ALICE, 'padhai_push', [save('Big', { notes: 'x'.repeat(5_000_001) }), 0]), /There is too much data to save/);
  assert.deepEqual(await call(db, ALICE, 'padhai_pull', [0]), { rev: 0 });
});
