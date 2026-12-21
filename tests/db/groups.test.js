import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { ALICE, BOB, CAROL, DAVE, asOwner, call, startDb } from './db.js';

let db;
before(async () => {
  db = await startDb();
});
beforeEach(async () => {
  await db.exec('delete from public.pd_groups; delete from public.pd_people; delete from public.pd_checkins; delete from public.pd_saves');
  for (const [user, handle] of [[ALICE, 'alice'], [BOB, 'bob'], [CAROL, 'carol'], [DAVE, 'dave']]) {
    await call(db, user, 'padhai_profile', [handle, handle[0].toUpperCase() + handle.slice(1)]);
  }
});

const CARD = {
  progress: { subjects: [{ name: 'Maths', pct: 40 }], topicsWeek: 3 },
  streak: { days: 5, focusWeek: 120 },
  marks: { subjects: [{ name: 'Maths', pct: 81 }] },
};
const ONLY_ME = { progress: 'me', streak: 'me', tasks: 'me', exams: 'me', marks: 'me' };

const create = (user, name = 'Exam prep', share = ['progress', 'streak']) => call(db, user, 'padhai_group_create', [name, 'Sem 1 finals', 'exam', share]);
const codeOf = async (user, gid) => (await call(db, user, 'padhai_group', [gid])).code;
const join = (user, code, share = ['progress']) => call(db, user, 'padhai_group_join', [code, share]);
const group = (user, gid) => call(db, user, 'padhai_group', [gid]);
const member = (view, id) => view.members.find(person => person.id === id);

test('the browser can’t read the group tables or run the group helpers', async () => {
  for (const table of ['pd_groups', 'pd_members', 'pd_items', 'pd_ticks', 'pd_checkins', 'pd_pokes']) {
    await assert.rejects(call(db, ALICE, 'padhai_groups').then(() => asOwner(db, 'select 1')).then(() => db.transaction(async tx => {
      await tx.query('set local role authenticated');
      await tx.query(`select * from public.${table}`);
    })), /permission denied/, table);
  }
  await assert.rejects(db.transaction(async tx => {
    await tx.query('set local role authenticated');
    await tx.query(`select public.pd_leave('${ALICE}', '${BOB}')`);
  }), /permission denied/);
  await assert.rejects(call(db, null, 'padhai_groups'), /permission denied/);
});

test('create, peek with the code, join with consent, and see only what each member agreed to share', async () => {
  const gid = await create(ALICE, '  Exam prep  ', ['progress', 'streak', 'nonsense']);
  const code = await codeOf(ALICE, gid);
  assert.match(code, /^[A-HJKMNP-Z2-9]{8}$/);
  assert.deepEqual(await call(db, BOB, 'padhai_group_peek', ['nope1234']), null);
  const peek = await call(db, BOB, 'padhai_group_peek', [code.toLowerCase()]);
  assert.deepEqual({ name: peek.name, members: peek.members, joined: peek.joined }, { name: 'Exam prep', members: 1, joined: false });
  await assert.rejects(group(BOB, gid), /aren’t in this group/, 'no peeking inside before joining');

  assert.equal(await join(BOB, ` ${code} `, ['progress']), gid);
  // Both share nothing with friends, yet the group sees what each agreed to share with it
  await call(db, ALICE, 'padhai_share', [ONLY_ME, CARD]);
  await call(db, BOB, 'padhai_share', [ONLY_ME, CARD]);
  const [stored] = await asOwner(db, 'select card from public.pd_people where id = $1', [BOB]);
  assert.deepEqual(Object.keys(stored.card), ['progress'], 'only kinds shared with someone are kept');
  const view = await group(BOB, gid);
  assert.equal(view.role, 'member');
  assert.deepEqual(Object.keys(member(view, ALICE).card).sort(), ['progress', 'streak']);
  assert.deepEqual(Object.keys(member(view, BOB).card), ['progress']);
  assert.equal(member(view, ALICE).role, 'owner');
  // A stranger still sees nothing of Bob, and friends see only what aud allows
  assert.deepEqual((await call(db, CAROL, 'padhai_friend', [BOB])).card, {});

  await assert.rejects(join(CAROL, 'WRONGCOD'), /No group has that code/);
  assert.deepEqual((await call(db, BOB, 'padhai_groups')).groups.map(item => [item.name, item.role, item.members]), [['Exam prep', 'member', 2]]);
});

test('leaving or changing what you share takes the kind off the server', async () => {
  const gid = await create(ALICE);
  await join(BOB, await codeOf(ALICE, gid), ['progress', 'marks']);
  await call(db, BOB, 'padhai_share', [ONLY_ME, CARD]);
  await call(db, BOB, 'padhai_group_share', [gid, ['progress']]);
  let [stored] = await asOwner(db, 'select card from public.pd_people where id = $1', [BOB]);
  assert.deepEqual(Object.keys(stored.card), ['progress']);
  await call(db, BOB, 'padhai_group_leave', [gid]);
  [stored] = await asOwner(db, 'select card from public.pd_people where id = $1', [BOB]);
  assert.deepEqual(stored.card, {});
  assert.deepEqual((await call(db, BOB, 'padhai_groups')).groups, []);
});

test('roles: the owner promotes and removes; admins remove members only; members neither', async () => {
  const gid = await create(ALICE);
  const code = await codeOf(ALICE, gid);
  await join(BOB, code);
  await join(CAROL, code);
  await join(DAVE, code);
  await assert.rejects(call(db, BOB, 'padhai_group_role', [gid, CAROL, 'admin']), /Only the group’s owner/);
  await call(db, ALICE, 'padhai_group_role', [gid, BOB, 'admin']);
  assert.equal(member(await group(ALICE, gid), BOB).role, 'admin');
  await assert.rejects(call(db, ALICE, 'padhai_group_role', [gid, BOB, 'owner']), /admin or member/);
  await assert.rejects(call(db, CAROL, 'padhai_group_remove', [gid, DAVE]), /Only the owner, or an admin/);
  await call(db, BOB, 'padhai_group_remove', [gid, DAVE]);
  await assert.rejects(group(DAVE, gid), /aren’t in this group/);
  await call(db, ALICE, 'padhai_group_role', [gid, CAROL, 'admin']);
  await assert.rejects(call(db, BOB, 'padhai_group_remove', [gid, CAROL]), /Only the owner, or an admin/, 'an admin can’t remove another admin');
  await assert.rejects(call(db, BOB, 'padhai_group_remove', [gid, ALICE]), /Only the owner, or an admin/);
  await assert.rejects(call(db, BOB, 'padhai_group_update', [gid, '', '', 'exam']), /Give the group a name/);
  await call(db, BOB, 'padhai_group_update', [gid, 'Finals crew', 'Daily 2 h', 'study']);
  assert.equal((await group(CAROL, gid)).name, 'Finals crew');
  await call(db, ALICE, 'padhai_group_role', [gid, CAROL, 'member']);
  await assert.rejects(call(db, CAROL, 'padhai_group_update', [gid, 'Mine', '', 'study']), /owner and admins/);
});

test('when the owner leaves, the longest-standing admin takes over; the last one out closes it', async () => {
  const gid = await create(ALICE);
  const code = await codeOf(ALICE, gid);
  await join(BOB, code);
  await join(CAROL, code);
  await call(db, ALICE, 'padhai_group_role', [gid, CAROL, 'admin']);
  await call(db, ALICE, 'padhai_group_leave', [gid]);
  assert.equal((await group(CAROL, gid)).role, 'owner');
  await call(db, CAROL, 'padhai_group_leave', [gid]);
  assert.equal((await group(BOB, gid)).role, 'owner');
  await call(db, BOB, 'padhai_group_leave', [gid]);
  assert.deepEqual(await asOwner(db, 'select * from public.pd_groups'), []);
});

test('closing is for the owner only, and takes everything in the group with it', async () => {
  const gid = await create(ALICE);
  await join(BOB, await codeOf(ALICE, gid));
  await call(db, ALICE, 'padhai_item_add', [gid, 'goal', 'Finish Unit 3', null]);
  await assert.rejects(call(db, BOB, 'padhai_group_close', [gid]), /Only the group’s owner/);
  await call(db, ALICE, 'padhai_group_close', [gid]);
  assert.deepEqual(await asOwner(db, 'select * from public.pd_items'), []);
  assert.deepEqual((await call(db, BOB, 'padhai_groups')).groups, []);
});

test('goals and tasks: anyone adds, each member ticks their own, removing is for the adder or leaders', async () => {
  const gid = await create(ALICE);
  await join(BOB, await codeOf(ALICE, gid));
  const item = await call(db, BOB, 'padhai_item_add', [gid, 'task', '  Solve 2023 paper  ', '2027-01-05']);
  await assert.rejects(call(db, BOB, 'padhai_item_add', [gid, 'task', '   ', null]), /Write what the goal/);
  await assert.rejects(call(db, BOB, 'padhai_item_add', [gid, 'chore', 'x', null]), /goal or task/);
  await assert.rejects(call(db, CAROL, 'padhai_item_add', [gid, 'task', 'x', null]), /aren’t in this group/);
  await call(db, BOB, 'padhai_item_tick', [item, true]);
  await call(db, ALICE, 'padhai_item_tick', [item, true]);
  await call(db, ALICE, 'padhai_item_tick', [item, false]);
  const [shown] = (await group(ALICE, gid)).items;
  assert.equal(shown.title, 'Solve 2023 paper');
  assert.deepEqual(shown.done, [BOB]);
  assert.equal(shown.mine, false);
  await assert.rejects(call(db, CAROL, 'padhai_item_tick', [item, true]), /isn’t there any more/);
  const other = await call(db, ALICE, 'padhai_item_add', [gid, 'goal', 'Alice’s goal', null]);
  await assert.rejects(call(db, BOB, 'padhai_item_remove', [other]), /Only whoever added it/);
  await call(db, ALICE, 'padhai_item_remove', [item]);
  assert.equal((await group(BOB, gid)).items.length, 1);
});

test('check-ins: one per day, changeable, only for about today, seen by group members', async () => {
  const gid = await create(ALICE);
  await join(BOB, await codeOf(ALICE, gid));
  const [{ today }] = await asOwner(db, "select to_char(current_date, 'YYYY-MM-DD') as today");
  await call(db, BOB, 'padhai_checkin', [today, 90, 'Unit 2 done']);
  await call(db, BOB, 'padhai_checkin', [today, 120, 'Unit 2 and 3']);
  assert.deepEqual(member(await group(ALICE, gid), BOB).checkins, [{ day: today, minutes: 120, note: 'Unit 2 and 3' }]);
  await assert.rejects(call(db, BOB, 'padhai_checkin', ['2020-01-01', 30, '']), /only check in for today/);
  await assert.rejects(call(db, BOB, 'padhai_checkin', [today, 2000, '']), /up to 24 hours/);
});

test('nudges: members only, once a day per person, never across a block, and they reach the other person', async () => {
  const gid = await create(ALICE);
  const code = await codeOf(ALICE, gid);
  await join(BOB, code);
  await call(db, ALICE, 'padhai_poke', [gid, BOB]);
  await assert.rejects(call(db, ALICE, 'padhai_poke', [gid, BOB]), /already nudged them today/);
  await assert.rejects(call(db, ALICE, 'padhai_poke', [gid, ALICE]), /nudge yourself/);
  await assert.rejects(call(db, ALICE, 'padhai_poke', [gid, CAROL]), /isn’t in this group/);
  const pokes = (await call(db, BOB, 'padhai_groups')).pokes;
  assert.deepEqual(pokes.map(poke => [poke.name, poke.group]), [['Alice', 'Exam prep']]);
  assert.equal(member(await group(ALICE, gid), BOB).nudged, true);
  // A block hides the nudge and stops new ones, and hides each other's card in the group
  await join(CAROL, code, ['progress']);
  await call(db, CAROL, 'padhai_share', [ONLY_ME, CARD]);
  await call(db, BOB, 'padhai_block', [ALICE]);
  assert.deepEqual((await call(db, BOB, 'padhai_groups')).pokes, []);
  await assert.rejects(call(db, BOB, 'padhai_poke', [gid, ALICE]), /isn’t in this group/);
  await call(db, ALICE, 'padhai_share', [ONLY_ME, CARD]);
  assert.deepEqual(member(await group(BOB, gid), ALICE).card, {});
  assert.deepEqual(Object.keys(member(await group(BOB, gid), CAROL).card), ['progress']);
});

test('limits: 30 people in a group, 5 new groups a day', async () => {
  const gid = await create(ALICE);
  const code = await codeOf(ALICE, gid);
  for (let index = 0; index < 29; index++) {
    const id = `00000000-0000-4000-8000-1000000000${String(index).padStart(2, '0')}`;
    await db.query('insert into auth.users values ($1, $2)', [id, `${index}@x.co`]);
    await call(db, id, 'padhai_profile', [`member_${index}`, `M${index}`]);
    await join(id, code);
  }
  await assert.rejects(join(BOB, code), /This group is full/);
  for (let index = 0; index < 5; index++) await create(BOB, `G${index}`);
  await assert.rejects(create(BOB, 'Sixth'), /5 groups today/);
  await db.exec("delete from auth.users where email like '%@x.co'");
});

test('forget hands an owned group on and removes the person’s check-ins and memberships', async () => {
  const gid = await create(ALICE);
  await join(BOB, await codeOf(ALICE, gid));
  const [{ today }] = await asOwner(db, "select to_char(current_date, 'YYYY-MM-DD') as today");
  await call(db, ALICE, 'padhai_checkin', [today, 60, '']);
  await call(db, ALICE, 'padhai_forget');
  const view = await group(BOB, gid);
  assert.equal(view.role, 'owner');
  assert.deepEqual(view.members.map(person => person.id), [BOB]);
  assert.deepEqual(await asOwner(db, 'select * from public.pd_checkins'), []);
});
