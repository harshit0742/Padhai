// Run in India's time zone, like the date tests.
process.env.TZ = 'Asia/Kolkata';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moveTo, neighbour, readOrder, taskOrder } from '../../js/order.js';
import { makeTask, sortTasks } from '../../js/tasks.js';

const ids = list => list.map(item => item.id);
const list = () => ['a', 'b', 'c', 'd'].map(id => ({ id }));

test('moveTo puts an item in the place of the one it was dropped on', () => {
  const down = list();
  assert.equal(moveTo(down, 'a', 'c'), true);
  assert.deepEqual(ids(down), ['b', 'c', 'a', 'd'], 'dragged down, it lands just after the target');
  const up = list();
  moveTo(up, 'd', 'b');
  assert.deepEqual(ids(up), ['a', 'd', 'b', 'c'], 'dragged up, it lands just before the target');
  const same = list();
  assert.equal(moveTo(same, 'b', 'b'), false);
  assert.equal(moveTo(same, 'b', 'gone'), false);
  assert.equal(moveTo(same, 'gone', 'b'), false);
  assert.deepEqual(ids(same), ['a', 'b', 'c', 'd'], 'nothing moves for an unknown or same id');
});

test('neighbour finds the item one place up or down, or null at the ends', () => {
  assert.equal(neighbour(['a', 'b', 'c'], 'b', -1), 'a');
  assert.equal(neighbour(['a', 'b', 'c'], 'b', 1), 'c');
  assert.equal(neighbour(['a', 'b', 'c'], 'a', -1), null);
  assert.equal(neighbour(['a', 'b', 'c'], 'c', 1), null);
  assert.equal(neighbour(['a', 'b', 'c'], 'x', 1), null);
});

test('taskOrder numbers the tasks shown, in their new order', () => {
  assert.deepEqual(taskOrder(['a', 'b', 'c'], 'c', 'a'), { c: 1, a: 2, b: 3 });
  assert.deepEqual(taskOrder(['a', 'b', 'c'], 'a', 'b'), { b: 1, a: 2, c: 3 });
});

test('readOrder keeps whole numbers from 1 and turns anything else into null', () => {
  assert.deepEqual([1, 42, 0, -3, 2.5, '3', null, undefined, 1e9].map(readOrder), [1, 42, null, null, null, null, null, null, null]);
});

test('tasks arranged by hand keep their order, before the others; overdue still comes first and done last', () => {
  const TODAY = '2026-12-16';
  const task = (id, values) => makeTask({ title: id, date: TODAY, ...values }, id);
  const tasks = [
    task('auto-early', { date: '2026-12-16' }),
    task('placed-2', { date: '2026-12-16', order: 2 }),
    task('late', { date: '2026-12-10' }),
    task('placed-1', { date: '2026-12-18', order: 1 }),
    task('done', { done: true, order: 1 }),
  ];
  assert.deepEqual(ids(sortTasks(tasks, TODAY)), ['late', 'placed-1', 'placed-2', 'auto-early', 'done']);
  assert.equal(makeTask({ title: 'x', date: TODAY }, 'x').order, null, 'a new task follows the automatic order');
  assert.equal(makeTask({ title: 'x', date: TODAY, order: 3 }, 'x').order, 3, 'editing a task keeps its place');
});
