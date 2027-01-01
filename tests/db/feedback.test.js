import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { ALICE, BOB, asOwner, call, readSchema, startDb } from './db.js';

let db;
before(async () => {
  db = await startDb();
});
beforeEach(() => db.exec('delete from public.pd_feedback'));

const send = (user, { kind = 'idea', body = 'Add a dark calendar', about = '', page = 'home' } = {}) => call(db, user, 'padhai_feedback', [kind, body, about, page]);
const stored = () => asOwner(db, 'select who, kind, body, about, page from public.pd_feedback order by id');

test('a signed-in student without a profile can send feedback, and the owner can read it', async () => {
  await send(ALICE, { kind: 'template', body: '  Waves is missing a topic \n', about: 'JEE Main 2027', page: 'templates' });
  assert.deepEqual(await stored(), [{ who: ALICE, kind: 'template', body: 'Waves is missing a topic', about: 'JEE Main 2027', page: 'templates' }]);
});

test('nobody can read or write the table from the browser, and signed-out people can’t send', async () => {
  for (const sql of ['select * from public.pd_feedback', "insert into public.pd_feedback (kind, body) values ('idea', 'x')", 'delete from public.pd_feedback']) {
    await assert.rejects(db.transaction(async tx => {
      await tx.query('set local role authenticated');
      await tx.query(sql);
    }), /permission denied/, sql);
  }
  await assert.rejects(send(null), /permission denied/);
});

test('an empty message or an unknown kind is refused, and long text is cut to fit', async () => {
  await assert.rejects(send(ALICE, { body: ' \n\t ' }), /Write your feedback first/);
  await assert.rejects(send(ALICE, { body: null }), /Write your feedback first/);
  await assert.rejects(send(ALICE, { kind: 'spam' }), /Pick what your feedback is about/);
  await assert.rejects(send(ALICE, { kind: null }), /Pick what your feedback is about/);
  await send(ALICE, { body: 'x'.repeat(5000), about: 'y'.repeat(500), page: 'z'.repeat(500) });
  const [row] = await stored();
  assert.deepEqual([row.body.length, row.about.length, row.page.length], [1000, 80, 30]);
});

test('ten messages a day each, counted per person', async () => {
  for (let count = 0; count < 10; count += 1) await send(ALICE);
  await assert.rejects(send(ALICE), /10 messages today/);
  await send(BOB);
  await asOwner(db, "update public.pd_feedback set at = now() - interval '25 hours' where who = $1", [ALICE]);
  await send(ALICE);
});

test('Delete everything about me keeps the message but not who sent it, and running the SQL again keeps both', async () => {
  await send(ALICE, { body: 'From Alice' });
  await send(BOB, { body: 'From Bob' });
  await call(db, ALICE, 'padhai_forget');
  await db.exec(await readSchema());
  assert.deepEqual((await stored()).map(row => [row.who, row.body]), [[null, 'From Alice'], [BOB, 'From Bob']]);
});
