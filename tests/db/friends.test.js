import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { ALICE, BOB, CAROL, DAVE, as, asOwner, call } from './db.js';
import { startDb } from './db.js';

let db;
before(async () => {
  db = await startDb();
});
// Every test starts with nobody on Padhai's friends side
beforeEach(async () => {
  await db.exec('delete from public.pd_people; delete from public.pd_reports; delete from public.pd_saves');
});

const profile = (user, handle, name = handle) => call(db, user, 'padhai_profile', [handle, name]);
const share = (user, aud, card) => call(db, user, 'padhai_share', [aud, card]);
const ask = (user, other) => call(db, user, 'padhai_ask', [other]);
const answer = (user, other, ok = true) => call(db, user, 'padhai_answer', [other, ok]);
const me = user => call(db, user, 'padhai_me');
const friendOf = (user, other) => call(db, user, 'padhai_friend', [other]);
const befriend = async (x, y) => {
  await ask(x, y);
  await answer(y, x, true);
};

const CARD = {
  progress: { subjects: [{ name: 'Maths', pct: 40 }], topicsWeek: 3 },
  streak: { days: 5, focusWeek: 120 },
  tasks: { doneWeek: 4, doneToday: 1, openToday: 2 },
  exams: [{ title: 'Maths ISE', date: '2027-01-10' }],
  marks: { subjects: [{ name: 'Maths', pct: 81 }] },
};
const everyone = { progress: 'everyone', streak: 'everyone', tasks: 'everyone', exams: 'everyone', marks: 'everyone' };

test('every friends function refuses someone who isn’t signed in', async () => {
  const calls = [
    ['padhai_profile', ['x_y', 'X']],
    ['padhai_share', [{}, {}]],
    ['padhai_me', []],
    ['padhai_find', ['abc']],
    ['padhai_ask', [BOB]],
    ['padhai_answer', [BOB, true]],
    ['padhai_unfriend', [BOB]],
    ['padhai_block', [BOB]],
    ['padhai_unblock', [BOB]],
    ['padhai_report', [BOB, 'x']],
    ['padhai_friend', [BOB]],
    ['padhai_forget', []],
    ['padhai_cheer', [BOB, 0]],
  ];
  for (const [fn, args] of calls) {
    // As anon the function can't even be run; as a session with no user it says to sign in
    await assert.rejects(call(db, null, fn, args), /permission denied/, fn);
    await assert.rejects(
      db.transaction(async tx => {
        await tx.query('set local role authenticated');
        await tx.query(`select public.${fn}(${args.map((_, index) => `$${index + 1}`).join(', ')})`, args);
      }),
      /Please sign in/,
      fn,
    );
  }
});

test('the browser can’t read the friends tables or call the private helpers', async () => {
  for (const table of ['pd_people', 'pd_friends', 'pd_blocks', 'pd_asklog', 'pd_reports']) {
    await assert.rejects(as(db, ALICE, `select * from public.${table}`), /permission denied/, table);
  }
  await assert.rejects(as(db, ALICE, `select public.pd_see('${BOB}', '${ALICE}')`), /permission denied/);
});

test('a profile needs a good, free handle and a name', async () => {
  assert.deepEqual(await profile(ALICE, ' @Alice_K ', ' Alice '), { id: ALICE, handle: 'alice_k', name: 'Alice' });
  await assert.rejects(profile(BOB, 'al', 'Bob'), /3 to 20 letters/);
  await assert.rejects(profile(BOB, 'bob smith', 'Bob'), /3 to 20 letters/);
  await assert.rejects(profile(BOB, 'bob', '   '), /Type the name/);
  await assert.rejects(profile(BOB, 'ALICE_K', 'Bob'), /That handle is taken/);
  // Changing your own name or handle is fine
  assert.equal((await profile(ALICE, 'alice_k', 'Alice K')).name, 'Alice K');
  assert.equal((await profile(ALICE, 'alice2', 'Alice K')).handle, 'alice2');
  assert.equal((await me(ALICE)).profile.handle, 'alice2');
  assert.deepEqual(await me(BOB), { profile: null });
});

test('functions that need a profile say so', async () => {
  await assert.rejects(share(ALICE, everyone, CARD), /Set up your profile first/);
  await assert.rejects(call(db, ALICE, 'padhai_find', ['bob']), /Set up your profile first/);
  await assert.rejects(ask(ALICE, BOB), /Set up your profile first/);
});

test('only kinds shared with someone are stored, and each viewer sees only what they may', async () => {
  await profile(ALICE, 'alice');
  await profile(BOB, 'bob');
  await profile(CAROL, 'carol');
  await share(ALICE, { progress: 'everyone', streak: 'friends', tasks: 'me', marks: 'nonsense' }, { ...CARD, extra: { x: 1 } });
  const [stored] = await asOwner(db, 'select aud, card from public.pd_people where id = $1', [ALICE]);
  assert.deepEqual(Object.keys(stored.card).sort(), ['progress', 'streak'], 'tasks, exams, marks and extra never reach the server');
  assert.deepEqual(stored.aud, { progress: 'everyone', streak: 'friends', tasks: 'me', exams: 'me', marks: 'me' });

  await befriend(ALICE, BOB);
  assert.deepEqual(Object.keys((await friendOf(BOB, ALICE)).card).sort(), ['progress', 'streak'], 'a friend sees friends and everyone');
  assert.deepEqual(Object.keys((await friendOf(CAROL, ALICE)).card), ['progress'], 'a stranger sees everyone only');
  assert.equal((await friendOf(CAROL, ALICE)).status, 'none');
  assert.equal((await friendOf(BOB, ALICE)).status, 'friends');

  // Changing a choice back to Only me removes it from the server straight away
  await share(ALICE, { progress: 'me', streak: 'friends' }, CARD);
  assert.deepEqual(Object.keys((await friendOf(BOB, ALICE)).card), ['streak']);
  assert.deepEqual((await friendOf(CAROL, ALICE)).card, {});
  assert.equal((await friendOf(CAROL, ALICE)).at, null, 'no “updated” time when nothing is visible');
  await assert.rejects(share(ALICE, everyone, [1, 2]), /not valid/);
  await assert.rejects(share(ALICE, everyone, { progress: 'x'.repeat(21000) }), /too much to share/);
});

test('requests: send, see on both sides, accept; asking back accepts; decline and cancel', async () => {
  await profile(ALICE, 'alice');
  await profile(BOB, 'bob');
  await profile(CAROL, 'carol');
  assert.equal(await ask(ALICE, BOB), 'sent');
  assert.equal(await ask(ALICE, BOB), 'sent', 'asking twice is harmless');
  assert.deepEqual((await me(ALICE)).outgoing.map(person => person.handle), ['bob']);
  assert.deepEqual((await me(BOB)).incoming.map(person => person.handle), ['alice']);
  assert.equal((await call(db, BOB, 'padhai_find', ['alice'])).status, 'received');
  await answer(BOB, ALICE, true);
  assert.deepEqual((await me(ALICE)).friends.map(person => person.handle), ['bob']);
  assert.deepEqual((await me(BOB)).friends.map(person => person.handle), ['alice']);
  assert.deepEqual((await me(BOB)).incoming, []);

  // Carol asks Alice, and Alice asking Carol back simply accepts
  await ask(CAROL, ALICE);
  assert.equal(await ask(ALICE, CAROL), 'friends');
  assert.equal((await me(ALICE)).friends.length, 2);

  // Declining, cancelling and unfriending
  await call(db, ALICE, 'padhai_unfriend', [CAROL]);
  assert.equal((await me(CAROL)).friends.length, 0);
  await ask(CAROL, ALICE);
  await answer(ALICE, CAROL, false);
  assert.deepEqual((await me(CAROL)).outgoing, []);
  await assert.rejects(answer(ALICE, CAROL, true), /isn’t there any more/);
  await ask(CAROL, BOB);
  await call(db, CAROL, 'padhai_unfriend', [BOB]);
  assert.deepEqual((await me(BOB)).incoming, []);
  await assert.rejects(ask(ALICE, ALICE), /That’s you/);
  await assert.rejects(ask(ALICE, DAVE), /Nobody has that handle/);
});

test('find needs the exact handle and never lists everyone', async () => {
  await profile(ALICE, 'alice');
  await profile(BOB, 'bobby_9');
  assert.equal((await call(db, ALICE, 'padhai_find', ['@Bobby_9'])).id, BOB);
  assert.equal(await call(db, ALICE, 'padhai_find', ['bobby']), null);
  assert.equal(await call(db, ALICE, 'padhai_find', ['%']), null);
  assert.equal((await call(db, ALICE, 'padhai_find', ['alice'])).status, 'me');
});

test('a block hides both people from each other and ends the friendship', async () => {
  await profile(ALICE, 'alice');
  await profile(BOB, 'bob');
  await share(ALICE, everyone, CARD);
  await befriend(ALICE, BOB);
  await call(db, BOB, 'padhai_block', [ALICE]);
  assert.deepEqual((await me(BOB)).friends, []);
  assert.deepEqual((await me(BOB)).blocked.map(person => person.handle), ['alice']);
  assert.equal(await call(db, BOB, 'padhai_find', ['alice']), null);
  assert.equal(await call(db, ALICE, 'padhai_find', ['bob']), null, 'the blocked person can’t find them either');
  await assert.rejects(friendOf(BOB, ALICE), /can’t be seen/);
  await assert.rejects(friendOf(ALICE, BOB), /can’t be seen/);
  await assert.rejects(ask(ALICE, BOB), /Nobody has that handle/);
  await assert.rejects(call(db, BOB, 'padhai_block', [BOB]), /block yourself/);
  // Unblocking lets them find each other again, but doesn't bring the friendship back
  await call(db, BOB, 'padhai_unblock', [ALICE]);
  assert.equal((await call(db, BOB, 'padhai_find', ['alice'])).status, 'none');
});

test('at most 20 friend requests a day, even when cancelled and sent again', async () => {
  await profile(ALICE, 'alice');
  await profile(BOB, 'bob');
  for (let index = 0; index < 20; index++) {
    await ask(ALICE, BOB);
    await call(db, ALICE, 'padhai_unfriend', [BOB]);
  }
  await assert.rejects(ask(ALICE, BOB), /20 friend requests today/);
});

test('reports are stored for the owner, at most 10 a day, with long text cut', async () => {
  await profile(ALICE, 'alice');
  await profile(BOB, 'bob');
  await call(db, ALICE, 'padhai_report', [BOB, `Rude ${'x'.repeat(600)}`]);
  const [row] = await asOwner(db, 'select a, person, why from public.pd_reports');
  assert.equal(row.a, ALICE);
  assert.equal(row.person, BOB);
  assert.equal(row.why.length, 500);
  for (let index = 0; index < 9; index++) await call(db, ALICE, 'padhai_report', [BOB, 'again']);
  await assert.rejects(call(db, ALICE, 'padhai_report', [BOB, 'one more']), /10 reports today/);
  await assert.rejects(call(db, ALICE, 'padhai_report', [ALICE, 'me']), /isn’t on Padhai/);
});

test('forget removes the profile, friendships, blocks and saved copy, and keeps reports without the name', async () => {
  await profile(ALICE, 'alice');
  await profile(BOB, 'bob');
  await profile(CAROL, 'carol');
  await befriend(ALICE, BOB);
  await call(db, ALICE, 'padhai_block', [CAROL]);
  await call(db, ALICE, 'padhai_report', [CAROL, 'spam']);
  await call(db, ALICE, 'padhai_push', [{ prefs: { name: 'Alice' } }, 0]);
  await call(db, ALICE, 'padhai_forget');
  assert.deepEqual(await me(ALICE), { profile: null });
  assert.deepEqual((await me(BOB)).friends, []);
  assert.deepEqual(await call(db, ALICE, 'padhai_pull', [0]), { rev: 0 });
  assert.deepEqual(await asOwner(db, 'select a, person from public.pd_reports'), [{ a: null, person: CAROL }]);
  assert.deepEqual(await asOwner(db, 'select * from public.pd_blocks'), []);
  // The handle is free again
  assert.equal((await profile(DAVE, 'alice')).handle, 'alice');
});
