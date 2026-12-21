import { test } from 'node:test';
import assert from 'node:assert/strict';
import { afterPush, decide, freshRecord, isBlank, readRecord, sameData, summary, summaryText } from '../../js/sync.js';
import { exampleState } from '../../js/features/example.js';

const mine = (extra = {}) => ({ version: 9, example: false, subjects: [{ id: 's1', name: 'Maths', chapters: [], scores: {} }], tasks: [], ...extra });
const record = (rev, dirty = false, paused = null) => ({ userId: 'u1', rev, dirty, paused });

test('the sync record belongs to one account, and anything odd starts fresh', () => {
  assert.deepEqual(readRecord(JSON.stringify(record(4, true)), 'u1'), record(4, true));
  assert.deepEqual(readRecord(JSON.stringify(record(4, true, 'removed')), 'u1'), record(4, true, 'removed'));
  assert.deepEqual(readRecord(JSON.stringify(record(4, true)), 'u2'), freshRecord('u2'), 'another account starts unlinked');
  assert.deepEqual(readRecord('not json', 'u1'), freshRecord('u1'));
  assert.deepEqual(readRecord(null, 'u1'), freshRecord('u1'));
  assert.deepEqual(readRecord(JSON.stringify({ userId: 'u1', rev: -1 }), 'u1'), freshRecord('u1'));
});

test('blank means nothing of the student’s own: example data or an empty app', () => {
  assert.equal(isBlank(exampleState()), true);
  assert.equal(isBlank({ subjects: [], tasks: [], journal: {} }), true);
  assert.equal(isBlank(mine()), false);
  assert.equal(isBlank({ subjects: [], journal: { '2026-12-16': { intent: 'Revise' } } }), false);
  assert.equal(isBlank({ ...exampleState(), example: false }), false, 'Keep these as mine makes them the student’s own');
});

test('the same data in any key order, saved at any time, is the same', () => {
  assert.equal(sameData({ a: 1, b: { c: [1, { d: 2, e: 3 }] }, updatedAt: 'x' }, { b: { c: [1, { e: 3, d: 2 }] }, a: 1, updatedAt: 'y' }), true);
  assert.equal(sameData({ a: [1, 2] }, { a: [2, 1] }), false, 'order inside a list matters');
  assert.equal(sameData({ a: 1 }, { a: 1, b: null }), false);
  assert.equal(sameData({ a: { updatedAt: 1 } }, { a: { updatedAt: 2 } }), false, 'only the top-level save time is ignored');
});

test('first sign-in on a device: push, pull, link or ask', () => {
  const fresh = freshRecord('u1');
  // No copy in the account yet: this device's copy goes up
  assert.equal(decide(fresh, { rev: 0 }, mine()), 'push');
  // The account has a copy and this device has nothing to lose: take it
  assert.equal(decide(fresh, { rev: 3, data: mine() }, exampleState()), 'pull');
  // Identical already: nothing to choose
  assert.equal(decide(fresh, { rev: 3, data: { ...mine(), updatedAt: 'later' } }, mine()), 'link');
  // Both have their own data: the student chooses, nothing is merged
  assert.equal(decide(fresh, { rev: 3, data: mine({ tasks: [{ id: 't' }] }) }, mine()), 'ask');
});

test('a linked device: nothing new, push, pull, or ask when both changed', () => {
  assert.equal(decide(record(3), { rev: 3 }, mine()), 'nothing');
  assert.equal(decide(record(3, true), { rev: 3 }, mine()), 'push');
  assert.equal(decide(record(3), { rev: 5, data: mine({ tasks: [{ id: 't' }] }) }, mine()), 'pull', 'no changes here, so nothing is lost');
  assert.equal(decide(record(3, true), { rev: 5, data: mine({ tasks: [{ id: 't' }] }) }, mine()), 'ask');
  assert.equal(decide(record(3, true), { rev: 5, data: mine() }, mine()), 'link', 'the same change made on both');
});

test('a copy removed from the account is never quietly brought back', () => {
  assert.equal(decide(record(3), { rev: 0 }, mine()), 'removed');
  assert.equal(decide(record(3, true), { rev: 0 }, mine()), 'removed');
  assert.equal(decide(record(0, true, 'removed'), { rev: 0 }, mine()), 'paused');
  assert.equal(decide(record(3, false, 'removed'), { rev: 3 }, mine()), 'paused');
});

test('after a push: saved, removed, already the same, or ask', () => {
  assert.equal(afterPush({ ok: true, rev: 4 }, mine()), 'saved');
  assert.equal(afterPush({ ok: false, rev: 0, removed: true }, mine()), 'removed');
  assert.equal(afterPush({ ok: false, rev: 6, data: mine() }, mine()), 'link');
  assert.equal(afterPush({ ok: false, rev: 6, data: mine({ tasks: [{ id: 't' }] }) }, mine()), 'ask');
});

test('a summary tells two copies apart', () => {
  const counts = summary(exampleState(new Date(2026, 11, 16, 10)));
  assert.equal(counts.subjects, 9);
  assert.equal(counts.topicsDone, 6);
  assert.equal(counts.tasks, 9);
  assert.equal(counts.marks, 18);
  assert.equal(counts.notes, 10);
  assert.equal(counts.example, true);
  assert.equal(summaryText(counts), '9 subjects · 6 topics done · 9 tasks · 18 marks · 10 notes and cards');
  assert.equal(summaryText(summary({ subjects: [{ chapters: [], scores: { ise: 16 } }], tasks: [] })), '1 subject · 0 topics done · 0 tasks · 1 mark');
});
