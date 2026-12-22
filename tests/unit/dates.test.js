// Run every date test in India's time zone, where the UTC-date bug bit v1.
process.env.TZ = 'Asia/Kolkata';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ymd, today, parseYmd, addDays, weekStart, nice, daysBetween, countdown } from '../../js/dates.js';

test('the time zone is really India for these tests', () => {
  assert.equal(new Date(2026, 0, 1).getTimezoneOffset(), -330);
});

test('before 5:30 am in India, today() is still today (toISOString would say yesterday)', () => {
  const earlyMorning = new Date(2026, 11, 19, 4, 0);
  assert.equal(earlyMorning.toISOString().slice(0, 10), '2026-12-18');
  assert.equal(today(earlyMorning), '2026-12-19');
});

test('ymd pads months and days', () => {
  assert.equal(ymd(new Date(2027, 0, 5)), '2027-01-05');
});

test('parseYmd gives local midnight', () => {
  const date = parseYmd('2026-12-19');
  assert.deepEqual([date.getFullYear(), date.getMonth(), date.getDate(), date.getHours()], [2026, 11, 19, 0]);
});

test('addDays crosses months, years and leap days', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(addDays('2026-12-19', 0), '2026-12-19');
});

test('weekStart is the Monday of the week', () => {
  assert.equal(weekStart('2026-12-19'), '2026-12-14'); // Saturday
  assert.equal(weekStart('2026-12-20'), '2026-12-14'); // Sunday belongs to the week before
  assert.equal(weekStart('2026-12-14'), '2026-12-14'); // Monday stays put
  assert.equal(weekStart('2027-01-01'), '2026-12-28'); // across a new year
});

test('nice gives friendly labels', () => {
  const now = new Date(2026, 11, 19, 10, 0);
  assert.equal(nice('2026-12-19', now), 'Today');
  assert.equal(nice('2026-12-20', now), 'Tomorrow');
  assert.equal(nice('2026-12-18', now), 'Yesterday');
  assert.equal(nice('2026-12-25', now), 'Fri, 25 Dec');
  assert.equal(nice('2027-01-04', now), 'Mon, 4 Jan 2027');
});

test('shortDate gives a short axis label, with the year only when it is not this year', async () => {
  const { shortDate } = await import('../../js/dates.js');
  const now = new Date(2026, 11, 19);
  assert.equal(shortDate('2026-08-28', now), '28 Aug');
  assert.equal(shortDate('2025-01-05', now), '5 Jan 2025');
});

test('daysBetween counts whole days, across months and years', () => {
  assert.equal(daysBetween('2026-12-16', '2026-12-19'), 3);
  assert.equal(daysBetween('2026-12-30', '2027-01-02'), 3);
  assert.equal(daysBetween('2026-12-19', '2026-12-16'), -3);
});

test('countdown words for exam cards', () => {
  assert.equal(countdown('2026-12-16', '2026-12-16'), 'Today');
  assert.equal(countdown('2026-12-17', '2026-12-16'), 'Tomorrow');
  assert.equal(countdown('2026-12-21', '2026-12-16'), 'In 5 days');
  assert.equal(countdown('2026-12-13', '2026-12-16'), '3 days ago');
});
