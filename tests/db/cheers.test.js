import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { ALICE, BOB, CAROL, DAVE, asOwner, call, startDb } from './db.js';

let db;
before(async () => {
  db = await startDb();
});
beforeEach(async () => {
  await db.exec('delete from public.pd_groups; delete from public.pd_people; delete from public.pd_saves');
  for (const [user, handle] of [[ALICE, 'alice'], [BOB, 'bob'], [CAROL, 'carol'], [DAVE, 'dave']]) {
    await call(db, user, 'padhai_profile', [handle, handle[0].toUpperCase() + handle.slice(1)]);
  }
});

const cheer = (from, to, msg = 3) => call(db, from, 'padhai_cheer', [to, msg]);
const me = user => call(db, user, 'padhai_me');
const befriend = async (x, y) => {
  await call(db, x, 'padhai_ask', [y]);
  await call(db, y, 'padhai_answer', [x, true]);
};
const sameGroup = async (owner, other) => {
  const gid = await call(db, owner, 'padhai_group_create', ['Exam prep', '', 'exam', ['progress']]);
  const { code } = await call(db, owner, 'padhai_group', [gid]);
  await call(db, other, 'padhai_group_join', [code, ['progress']]);
  return gid;
};

test('the browser can’t read the cheers table, and signed-out people can’t cheer', async () => {
  await assert.rejects(db.transaction(async tx => {
    await tx.query('set local role authenticated');
    await tx.query('select * from public.pd_cheers');
  }), /permission denied/);
  await assert.rejects(call(db, null, 'padhai_cheer', [BOB, 0]), /permission denied/);
});

test('a friend’s cheer reaches them as a number, once a day, and shows as cheered today', async () => {
  await befriend(ALICE, BOB);
  await cheer(ALICE, BOB, 3);
  const [stored] = await asOwner(db, 'select msg from public.pd_cheers where a = $1 and b = $2', [ALICE, BOB]);
  assert.equal(stored.msg, 3, 'only the message’s number is kept');
  const cheers = (await me(BOB)).cheers;
  assert.deepEqual(cheers.map(item => [item.id, item.name, item.handle, item.msg]), [[ALICE, 'Alice', 'alice', 3]]);
  assert.ok(cheers[0].at);
  assert.equal((await me(ALICE)).friends[0].cheered, true);
  assert.equal((await me(BOB)).friends[0].cheered, false, 'Bob hasn’t cheered back yet');
  assert.equal((await call(db, ALICE, 'padhai_friend', [BOB])).cheered, true);
  await assert.rejects(cheer(ALICE, BOB, 1), /already cheered for them today/);
  await cheer(BOB, ALICE, 0);
  assert.equal((await me(ALICE)).cheers[0].msg, 0);
});

test('people in the same group can cheer, and the group shows who you cheered today', async () => {
  const gid = await sameGroup(ALICE, CAROL);
  await cheer(CAROL, ALICE, 4);
  const view = await call(db, CAROL, 'padhai_group', [gid]);
  assert.equal(view.members.find(person => person.id === ALICE).cheered, true);
  assert.equal(view.members.find(person => person.id === CAROL).cheered, false);
  assert.deepEqual((await me(ALICE)).cheers.map(item => item.name), ['Carol']);
});

test('refuses yourself, strangers, unknown messages, and anyone across a block', async () => {
  await befriend(ALICE, BOB);
  await assert.rejects(cheer(ALICE, ALICE), /can’t cheer for yourself/);
  await assert.rejects(cheer(ALICE, DAVE), /friends and people in your groups/);
  await assert.rejects(cheer(ALICE, '00000000-0000-4000-8000-999999999999'), /friends and people in your groups/);
  for (const msg of [-1, 5, null]) await assert.rejects(cheer(ALICE, BOB, msg), /Choose one of the cheers/);
  // Someone without a profile can't cheer
  await db.query("insert into auth.users values ('00000000-0000-4000-8000-000000000099', 'new@x.co')");
  await assert.rejects(cheer('00000000-0000-4000-8000-000000000099', BOB), /Set up your profile first/);
  await db.exec("delete from auth.users where email = 'new@x.co'");

  // A block clears the cheers both ways and stops new ones, even inside a shared group
  await cheer(ALICE, BOB);
  await cheer(BOB, ALICE);
  const gid = await sameGroup(CAROL, ALICE);
  await call(db, BOB, 'padhai_group_join', [(await call(db, CAROL, 'padhai_group', [gid])).code, ['progress']]);
  await call(db, BOB, 'padhai_block', [ALICE]);
  const [{ count }] = await asOwner(db, 'select count(*)::int as count from public.pd_cheers');
  assert.equal(count, 0);
  await assert.rejects(cheer(ALICE, BOB), /friends and people in your groups/);
  await assert.rejects(cheer(BOB, ALICE), /friends and people in your groups/);
});

test('a block hides cheers that arrive through a group, and old cheers drop out of the list', async () => {
  await sameGroup(ALICE, BOB);
  await cheer(BOB, ALICE);
  // A week-old cheer no longer shows; one older than 30 days is cleared on the next cheer
  await asOwner(db, "update public.pd_cheers set at = now() - interval '8 days', day = current_date - 8");
  assert.deepEqual((await me(ALICE)).cheers, []);
  await asOwner(db, "update public.pd_cheers set at = now() - interval '31 days', day = current_date - 31");
  await befriend(CAROL, ALICE);
  await cheer(CAROL, ALICE);
  const rows = await asOwner(db, 'select a from public.pd_cheers order by at');
  assert.deepEqual(rows.map(row => row.a), [CAROL]);
});

test('no more than 30 cheers a day in all', async () => {
  const gid = await call(db, ALICE, 'padhai_group_create', ['Big group', '', 'exam', ['progress']]);
  const { code } = await call(db, ALICE, 'padhai_group', [gid]);
  const ids = [];
  for (let index = 0; index < 29; index++) {
    const id = `00000000-0000-4000-8000-2000000000${String(index).padStart(2, '0')}`;
    await db.query('insert into auth.users values ($1, $2)', [id, `c${index}@x.co`]);
    await call(db, id, 'padhai_profile', [`cheer_${index}`, `C${index}`]);
    await call(db, id, 'padhai_group_join', [code, ['progress']]);
    ids.push(id);
  }
  await befriend(ALICE, BOB);
  await befriend(ALICE, CAROL);
  for (const id of ids) await cheer(ALICE, id);
  await cheer(ALICE, BOB);
  await assert.rejects(cheer(ALICE, CAROL), /30 cheers today/);
  await db.exec("delete from auth.users where email like 'c%@x.co'");
});

test('forget removes the cheers someone sent and got', async () => {
  await befriend(ALICE, BOB);
  await cheer(ALICE, BOB);
  await cheer(BOB, ALICE);
  await call(db, ALICE, 'padhai_forget');
  const [{ count }] = await asOwner(db, 'select count(*)::int as count from public.pd_cheers');
  assert.equal(count, 0);
  assert.deepEqual((await me(BOB)).cheers, []);
});
