import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INVITE_DAYS, inviteMessage, inviteUrl, readInvite, readPending, routeQuery, withoutQuery } from '../../js/invite.js';
import { DRAFT_DAYS, MAX_DRAFTS, cleanValues, dropDraft, putDraft, readDrafts, worthKeeping } from '../../js/drafts.js';
import { WHATS_NEW, newestEntry, readSeen, unseenCount } from '../../js/whatsnew.js';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2027-01-11T10:00:00Z');

test('an invite link is read from the address, and anything odd is ignored', () => {
  assert.deepEqual(readInvite('#friends?add=riya_k'), { kind: 'friend', value: 'riya_k' });
  assert.deepEqual(readInvite('#friends?add=%40Riya_K'), { kind: 'friend', value: 'riya_k' });
  assert.deepEqual(readInvite('#groups?join=k7mq-2xrp'), { kind: 'group', value: 'K7MQ2XRP' });
  assert.equal(readInvite('#friends'), null);
  assert.equal(readInvite('#friends?add=a'), null);
  assert.equal(readInvite('#friends?add=<script>'), null);
  assert.equal(readInvite('#groups?join=SHORT'), null);
  assert.equal(readInvite('#home?add=riya_k'), null);
  assert.equal(readInvite('#friends?join=K7MQ2XRP'), null);
  assert.equal(withoutQuery('#friends?add=riya_k'), '#friends');
  assert.equal(routeQuery('#groups?join=K7MQ2XRP&x=1').get('x'), '1');
  assert.equal(routeQuery('#groups').toString(), '');
});

test('invite links point at the site, whatever address it was opened at', () => {
  assert.equal(inviteUrl('https://harshit0742.github.io/Padhai/', { kind: 'friend', value: 'riya_k' }), 'https://harshit0742.github.io/Padhai/#friends?add=riya_k');
  assert.equal(inviteUrl('http://localhost:8300/#group/abc', { kind: 'group', value: 'K7MQ2XRP' }), 'http://localhost:8300/#groups?join=K7MQ2XRP');
  // A link round-trips through readInvite
  const url = inviteUrl('https://example.com/', { kind: 'friend', value: 'aman_99' });
  assert.deepEqual(readInvite(new URL(url).hash), { kind: 'friend', value: 'aman_99' });
  assert.match(inviteMessage({ kind: 'friend', name: 'Riya' }), /^Riya wants to study together/);
  assert.match(inviteMessage({ kind: 'friend' }), /add me as a friend/);
  assert.match(inviteMessage({ kind: 'group', group: 'Exam prep' }), /Join “Exam prep”/);
});

test('a waiting invite is kept for a week, and a broken one is dropped', () => {
  const fresh = { kind: 'friend', value: 'riya_k', at: NOW - DAY };
  assert.deepEqual(readPending(JSON.stringify(fresh), NOW), fresh);
  assert.deepEqual(readPending({ kind: 'group', value: 'k7mq2xrp', at: NOW }, NOW), { kind: 'group', value: 'K7MQ2XRP', at: NOW });
  assert.equal(readPending({ ...fresh, at: NOW - (INVITE_DAYS + 1) * DAY }, NOW), null);
  assert.equal(readPending({ ...fresh, at: NOW + 3 * DAY }, NOW), null);
  assert.equal(readPending({ ...fresh, value: 'no way!' }, NOW), null);
  assert.equal(readPending({ ...fresh, kind: 'admin' }, NOW), null);
  assert.equal(readPending('{broken', NOW), null);
  assert.equal(readPending(null, NOW), null);
});

test('drafts keep only titled windows, as strings, for two weeks', () => {
  assert.equal(worthKeeping({ title: '  ' }), false);
  assert.equal(worthKeeping({ title: 'Revise' }), true);
  assert.deepEqual(cleanValues({ title: 'x'.repeat(3000), star: 2, 'bad name': 'y', _hidden: 'z', date: '2027-01-11' }), { title: 'x'.repeat(2000), date: '2027-01-11' });
  assert.deepEqual(cleanValues(null), {});

  let drafts = putDraft({}, 'task', { title: 'Revise Unit 2', date: '2027-01-12' }, NOW);
  assert.deepEqual(drafts, { task: { values: { title: 'Revise Unit 2', date: '2027-01-12' }, at: NOW } });
  // Clearing the title removes it
  assert.deepEqual(putDraft(drafts, 'task', { title: '' }, NOW), {});
  drafts = putDraft(drafts, 'note', { title: 'Rank' }, NOW + 1);
  assert.deepEqual(Object.keys(dropDraft(drafts, 'task')), ['note']);

  // Reading drops old, broken and extra drafts
  const raw = { task: { values: { title: 'Old' }, at: NOW - (DRAFT_DAYS + 1) * DAY }, exam: { values: { title: 'Maths' }, at: NOW }, 'no good': { values: { title: 'x' }, at: NOW }, note: 'text' };
  assert.deepEqual(readDrafts(JSON.stringify(raw), NOW), { exam: { values: { title: 'Maths' }, at: NOW } });
  assert.deepEqual(readDrafts('[1,2]', NOW), {});
  assert.deepEqual(readDrafts('{oops', NOW), {});
  const many = Object.fromEntries(Array.from({ length: MAX_DRAFTS + 5 }, (_, index) => [`k${index}`, { values: { title: 't' }, at: NOW - index }]));
  const kept = readDrafts(many, NOW);
  assert.equal(Object.keys(kept).length, MAX_DRAFTS);
  assert.ok(kept.k0 && !kept[`k${MAX_DRAFTS}`], 'the newest drafts are the ones kept');
});

test('What’s new: entries are well formed, newest first, and counted against what was seen', () => {
  assert.ok(WHATS_NEW.length > 0);
  for (const entry of WHATS_NEW) {
    assert.match(entry.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(entry.title && entry.items.length);
  }
  const dates = WHATS_NEW.map(entry => entry.date);
  assert.deepEqual(dates, [...dates].sort().reverse(), 'newest first');
  assert.equal(new Set(dates).size, dates.length, 'one entry per date');
  assert.equal(newestEntry(), dates[0]);
  assert.equal(unseenCount(''), WHATS_NEW.length);
  assert.equal(unseenCount(dates[0]), 0);
  assert.equal(unseenCount('not a date'), WHATS_NEW.length);
  assert.equal(readSeen('2026-12-23'), '2026-12-23');
  assert.equal(readSeen('<b>'), '');
});

test('a published template’s link waits like an invite, and other template links are left alone', () => {
  const url = inviteUrl('https://x.test/Padhai/#home', { kind: 'template', value: 'K7MQ2XRP' });
  assert.equal(url, 'https://x.test/Padhai/#templates?id=K7MQ2XRP');
  assert.deepEqual(readInvite(new URL(url).hash), { kind: 'template', value: 'K7MQ2XRP' });
  for (const hash of ['#templates', '#templates?id=no', '#templates?t=zabc', '#templates?open=jee-main']) assert.equal(readInvite(hash), null, hash);
  const now = Date.now();
  assert.deepEqual(readPending({ kind: 'template', value: 'k7mq2xrp', at: now }, now), { kind: 'template', value: 'K7MQ2XRP', at: now });
  assert.match(inviteMessage({ kind: 'template', name: 'Class 12' }), /“Class 12” is a template/);
});
