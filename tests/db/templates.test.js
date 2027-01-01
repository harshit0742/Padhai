import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { ADDRESSES, NOT_ADDRESSES } from '../addresses.js';
import { ALICE, BOB, CAROL, DAVE, addAuthUser, asOwner, call, readSchema, startDb } from './db.js';

const ERIN = '00000000-0000-4000-8000-00000000000e';
let db;
before(async () => {
  db = await startDb();
  await addAuthUser(db, ERIN, 'erin@example.com');
});
beforeEach(async () => {
  await db.exec('delete from public.pd_people; delete from public.pd_template_reports; delete from public.pd_template_adds');
  await call(db, ALICE, 'padhai_profile', ['alice', 'Alice']);
  await call(db, BOB, 'padhai_profile', ['bob', 'Bob']);
});

const DATA = { term: { name: 'Sem 1', kind: 'pct', target: 75 }, schemes: [], subjects: [{ name: 'Physics', chapters: 'Waves\n- Sound' }, { name: 'Chemistry', chapters: '' }] };
const publish = (user, { name = 'Class 12', about = 'CBSE', kind = 'school', data = DATA } = {}) => call(db, user, 'padhai_template_publish', [name, about, kind, data]);
const update = (user, code, { name = 'Class 12', about = '', kind = 'school', data = DATA } = {}) => call(db, user, 'padhai_template_update', [code, name, about, kind, data]);
const list = (user, { find = '', kind = '', sort = 'new', page = 0 } = {}) => call(db, user, 'padhai_template_list', [find, kind, sort, page]);
const names = async (user, options) => (await list(user, options)).items.map(item => item.name);
const open = (user, code) => call(db, user, 'padhai_template_open', [code]);
const added = (user, code) => call(db, user, 'padhai_template_added', [code]);
const report = (user, code, why = 'Spam') => call(db, user, 'padhai_template_report', [code, why]);
const like = (user, code, on = true) => call(db, user, 'padhai_template_like', [code, on]);
const updates = (user, codes) => call(db, user, 'padhai_template_updates', [codes]);
const mine = user => call(db, user, 'padhai_template_mine');
const fresh = () => asOwner(db, 'delete from public.pd_template_log');

test('every template function refuses a signed-out visitor, and the tables can’t be touched directly', async () => {
  const calls = [['publish', ['x', '', 'other', DATA]], ['update', ['x', 'x', '', 'other', DATA]], ['remove', ['x']], ['list', ['', '', 'new', 0]], ['mine', []], ['open', ['x']], ['added', ['x']], ['like', ['x', true]], ['updates', [['x']]], ['report', ['x', '']]];
  for (const [name, args] of calls) await assert.rejects(call(db, null, `padhai_template_${name}`, args), /permission denied/, name);
  for (const table of ['pd_templates', 'pd_template_adds', 'pd_template_likes', 'pd_template_reports', 'pd_template_log']) {
    for (const sql of [`select * from public.${table}`, `delete from public.${table}`]) {
      await assert.rejects(db.transaction(async tx => {
        await tx.query('set local role authenticated');
        await tx.query(sql);
      }), /permission denied/, sql);
    }
  }
  await assert.rejects(call(db, ALICE, 'pd_template_reported', [ALICE]), /permission denied/);
});

test('a published template can be found and opened by someone without a profile', async () => {
  const code = await publish(ALICE, { name: '  Class \n 12 ', data: { ...DATA, secret: 'x' } });
  assert.match(code, /^[A-HJ-NP-Z2-9]{8}$/);
  const { items, more } = await list(CAROL);
  assert.equal(more, false);
  assert.deepEqual({ ...items[0], at: '', edited: '' }, { code, name: 'Class 12', about: 'CBSE', kind: 'school', subjects: ['Physics', 'Chemistry'], at: '', edited: '', adds: 0, likes: 0, liked: false, by: { id: ALICE, name: 'Alice', handle: 'alice' }, mine: false, hidden: false });
  const opened = await open(CAROL, ` ${code.toLowerCase()} `);
  assert.deepEqual(opened.data, DATA, 'only the known parts are kept');
  await assert.rejects(open(CAROL, 'NOTACODE'), /isn’t here any more/);
});

test('publishing needs a profile, a name, a kind, and 1 to 12 named subjects of a sensible size', async () => {
  await assert.rejects(publish(CAROL), /Set up your profile first/);
  await assert.rejects(publish(ALICE, { name: ' \n ' }), /Give the template a name/);
  for (const kind of ['spam', null]) await assert.rejects(publish(ALICE, { kind }), /who the template is for/);
  for (const data of [null, [], {}, { subjects: {} }, { subjects: [] }, { subjects: Array(13).fill({ name: 'x' }) }]) await assert.rejects(publish(ALICE, { data }), /1 to 12 subjects/, JSON.stringify(data));
  for (const subject of ['x', {}, { name: 5 }, { name: ' ' }]) await assert.rejects(publish(ALICE, { data: { subjects: [subject] } }), /needs a name/);
  await assert.rejects(publish(ALICE, { data: { subjects: [{ name: 'x', chapters: 'y'.repeat(60_000) }] } }), /too big to publish/);
  const code = await publish(ALICE, { name: 'n'.repeat(90), about: 'a'.repeat(300) });
  const item = await open(ALICE, code);
  assert.deepEqual([item.name.length, item.about.length], [60, 200]);
});

test('web addresses are refused anywhere, but ordinary syllabus words are not', async () => {
  const topic = chapters => ({ data: { subjects: [{ name: 'x', chapters }] } });
  for (const bad of ADDRESSES) {
    await assert.rejects(publish(ALICE, { about: bad }), /can’t hold web addresses/, bad);
    await assert.rejects(publish(ALICE, topic(`Waves\n- ${bad}\n- Sound`)), /can’t hold web addresses/, bad);
  }
  for (const fine of NOT_ADDRESSES) {
    await publish(ALICE, topic(fine));
    await fresh();
  }
});

test('search needs every word, and filter, order and pages work', async () => {
  const jee = await publish(ALICE, { name: 'JEE crash', kind: 'exam' });
  const college = await publish(BOB, { name: 'Sem 1', about: '100% syllabus', kind: 'college' });
  assert.deepEqual(await names(CAROL), ['Sem 1', 'JEE crash']);
  assert.deepEqual(await names(CAROL, { find: 'PHYSICS jee' }), ['JEE crash']);
  assert.deepEqual(await names(CAROL, { find: '@bob' }), ['Sem 1']);
  assert.deepEqual(await names(CAROL, { find: '0%' }), ['Sem 1']);
  assert.deepEqual(await names(CAROL, { find: '_' }), []);
  assert.deepEqual(await names(CAROL, { kind: 'college' }), ['Sem 1']);
  for (const user of [BOB, CAROL, CAROL, ALICE]) await added(user, jee);
  await added(BOB, college);
  const { items } = await list(CAROL, { sort: 'adds' });
  assert.deepEqual(items.map(item => [item.name, item.adds]), [['JEE crash', 2], ['Sem 1', 0]], 'once each, and never the author');

  await asOwner(db, `insert into public.pd_templates (code, author, name, kind, subjects, data, at)
    select 'X' || n, $1, 'Bulk ' || n, 'other', '{x}', '{}', now() - interval '1 day' * n from generate_series(1, 30) n`, [ALICE]);
  const first = await list(CAROL, { find: 'bulk' });
  const second = await list(CAROL, { find: 'bulk', page: 1 });
  assert.deepEqual([first.items.length, first.more, second.items.length, second.more], [24, true, 6, false]);
  assert.equal(new Set([...first.items, ...second.items].map(item => item.code)).size, 30);
});

test('five published a day, even after removing them, and twenty in all', async () => {
  for (let count = 0; count < 5; count += 1) await call(db, ALICE, 'padhai_template_remove', [await publish(ALICE)]);
  await assert.rejects(publish(ALICE), /published 5 templates today/);
  await publish(BOB);
  for (let count = 0; count < 20; count += 1) {
    await fresh();
    await publish(ALICE);
  }
  await fresh();
  await assert.rejects(publish(ALICE), /20 templates, the most/);
});

test('only the author can update or remove a template, and its link stays the same', async () => {
  const code = await publish(ALICE);
  await assert.rejects(update(BOB, code), /isn’t one of your templates/);
  await assert.rejects(call(db, BOB, 'padhai_template_remove', [code]), /isn’t one of your templates/);
  await assert.rejects(update(ALICE, code, { about: 'spam.com' }), /web addresses/);
  await update(ALICE, code, { name: 'Class 12 Science', kind: 'other', data: { subjects: [{ name: 'Biology' }] } });
  const item = await open(BOB, code);
  assert.deepEqual([item.name, item.kind, item.subjects], ['Class 12 Science', 'other', ['Biology']]);
  assert.deepEqual((await mine(ALICE)).map(own => [own.code, own.mine]), [[code, true]]);
  assert.deepEqual(await mine(BOB), []);
  await asOwner(db, "insert into public.pd_template_log (who, what) select $1, 'edit' from generate_series(1, 30)", [ALICE]);
  await assert.rejects(update(ALICE, code), /30 times today/);
  await call(db, ALICE, 'padhai_template_remove', [code]);
  await assert.rejects(open(BOB, code), /isn’t here any more/);
});

test('three different people’s reports hide a template from everyone but its author', async () => {
  const code = await publish(ALICE);
  await assert.rejects(report(ALICE, code), /your own template/);
  for (const user of [BOB, BOB, CAROL]) await report(user, code, 'y'.repeat(900));
  assert.equal((await names(DAVE)).length, 1, 'two people aren’t enough');
  await report(DAVE, code);
  assert.deepEqual(await names(ERIN), []);
  assert.deepEqual(await names(ALICE), []);
  for (const act of [open, added, report]) await assert.rejects(act(ERIN, code), /isn’t here any more/);
  assert.deepEqual((await mine(ALICE)).map(item => item.hidden), [true]);
  assert.equal((await open(ALICE, code)).hidden, true);
  const rows = await asOwner(db, 'select name, author, char_length(why) as size from public.pd_template_reports order by id');
  assert.deepEqual(rows[0], { name: 'Class 12', author: ALICE, size: 500 });

  // An update doesn't clear reports by itself
  await update(ALICE, code);
  assert.deepEqual(await names(ERIN), []);
  // Padhai's owner looks and keeps it; changing it afterwards starts the count again
  await asOwner(db, "update public.pd_templates set status = 'ok'");
  assert.equal((await names(ERIN)).length, 1);
  await update(ALICE, code);
  assert.equal((await asOwner(db, 'select status from public.pd_templates'))[0].status, 'auto');
  for (const user of [BOB, CAROL, DAVE]) await report(user, code);
  assert.deepEqual(await names(ERIN), []);
  await asOwner(db, "update public.pd_templates set status = 'hidden'");
  await update(ALICE, code);
  assert.deepEqual(await names(ERIN), [], 'hidden by the owner stays hidden');
});

test('a like counts once each, can be taken back, and is never for your own', async () => {
  const code = await publish(ALICE);
  const other = await publish(BOB, { name: 'Bob’s' });
  assert.deepEqual(await like(BOB, code), { liked: true, likes: 1 });
  assert.deepEqual(await like(BOB, code), { liked: true, likes: 1 });
  assert.deepEqual(await like(CAROL, code), { liked: true, likes: 2 });
  await assert.rejects(like(ALICE, code), /your own template/);
  await assert.rejects(like(BOB, 'NOTACODE'), /isn’t here any more/);
  assert.deepEqual(await names(CAROL), ['Bob’s', 'Class 12'], 'newest first');
  const { items } = await list(CAROL, { sort: 'likes' });
  assert.deepEqual(items.map(item => [item.name, item.likes, item.liked]), [['Class 12', 2, true], ['Bob’s', 0, false]]);
  assert.ok(items.every(item => !('likers' in item) && typeof item.likes === 'number'), 'only how many, never who');
  assert.deepEqual([(await open(DAVE, code)).liked, (await mine(ALICE))[0].likes], [false, 2]);
  for (const off of [false, null]) assert.deepEqual(await like(CAROL, code, off), { liked: false, likes: 1 });
  await call(db, BOB, 'padhai_block', [ALICE]);
  await assert.rejects(like(BOB, code, false), /isn’t here any more/);
  await assert.rejects(like(ALICE, other), /isn’t here any more/);
});

test('updates says when templates changed, and leaves out any the caller can’t open', async () => {
  const code = await publish(ALICE);
  const gone = await publish(ALICE, { name: 'Gone' });
  const before = await updates(CAROL, [code, gone, 'NOTACODE']);
  assert.deepEqual(before.map(item => Object.keys(item).sort()), [['code', 'edited'], ['code', 'edited']]);
  assert.equal(before.find(item => item.code === code).edited, (await open(CAROL, code)).edited, 'the same words as opening it');
  await call(db, ALICE, 'padhai_template_remove', [gone]);
  await update(ALICE, code);
  const after = await updates(CAROL, [code, gone]);
  assert.deepEqual(after.map(item => item.code), [code]);
  assert.notEqual(after[0].edited, before.find(item => item.code === code).edited);
  await call(db, BOB, 'padhai_block', [ALICE]);
  assert.deepEqual(await updates(BOB, [code]), []);
  for (const user of [BOB, CAROL, DAVE]) if (user !== BOB) await report(user, code);
  await report(ERIN, code);
  assert.deepEqual(await updates(CAROL, [code]), [], 'hidden by reports');
  for (const codes of [[], null]) assert.deepEqual(await updates(CAROL, codes), []);
  assert.deepEqual(await updates(CAROL, [...Array(50).fill('x'), code]), [], 'at most 50 at a time');
});

test('ten reports a day each', async () => {
  const code = await publish(ALICE);
  await asOwner(db, "insert into public.pd_template_reports (template, name, who) select gen_random_uuid(), 'x', $1 from generate_series(1, 10)", [BOB]);
  await assert.rejects(report(BOB, code), /10 reports today/);
});

test('people who blocked each other don’t see each other’s templates', async () => {
  const code = await publish(ALICE);
  const other = await publish(BOB, { name: 'Bob’s' });
  await call(db, BOB, 'padhai_block', [ALICE]);
  assert.deepEqual(await names(BOB), ['Bob’s']);
  assert.deepEqual(await names(ALICE), ['Class 12']);
  await assert.rejects(open(BOB, code), /isn’t here any more/);
  await assert.rejects(open(ALICE, other), /isn’t here any more/);
  assert.equal((await names(CAROL)).length, 2);
});

test('Delete everything about me removes your templates and adds, and your name from reports', async () => {
  const gone = await publish(ALICE);
  const stays = await publish(BOB, { name: 'Bob’s' });
  await added(ALICE, stays);
  await like(ALICE, stays);
  await report(ALICE, stays);
  await report(BOB, gone);
  await call(db, ALICE, 'padhai_forget');
  await db.exec(await readSchema());
  const { items } = await list(CAROL);
  assert.deepEqual(items.map(item => [item.name, item.adds, item.likes]), [['Bob’s', 0, 0]]);
  assert.deepEqual(await asOwner(db, 'select who, author from public.pd_template_reports order by id'), [{ who: null, author: BOB }, { who: BOB, author: null }]);
});
