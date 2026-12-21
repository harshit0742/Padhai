import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canRemove, checkCode, checkGroup, checkinText, cleanCode, itemDone, kindLabel, kindNames, latestCheckin, peopleCount, readGroup, readGroups, weekMinutes, youAre } from '../../js/groups.js';

const TODAY = '2026-12-16';
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

test('invite codes are cleaned and checked', () => {
  assert.equal(cleanCode(' k7mq 2xrp '), 'K7MQ2XRP');
  assert.equal(cleanCode('K7MQ-2XRP'), 'K7MQ2XRP');
  assert.equal(checkCode('k7mq2xrp'), '');
  assert.match(checkCode('K7MQ'), /8 letters and numbers/);
  assert.match(checkGroup({ name: '  ' }), /Give the group a name/);
  assert.equal(checkGroup({ name: 'Finals' }), '');
  assert.equal(kindLabel('exam'), 'Exam prep');
  assert.equal(kindLabel('???'), 'Study group');
});

test('check-ins read plainly, and the latest one is today’s or yesterday’s', () => {
  assert.equal(checkinText({ day: TODAY, minutes: 120 }, TODAY), 'Studied 2 h today');
  assert.equal(checkinText({ day: '2026-12-15', minutes: 45 }, TODAY), 'Studied 45 min yesterday');
  assert.equal(checkinText({ day: TODAY, minutes: 0 }, TODAY), 'Didn’t study today');
  assert.equal(checkinText(null, TODAY), 'No check-in today');
  const checkins = [{ day: '2026-12-15', minutes: 30 }, { day: '2026-12-10', minutes: 60 }, { day: '2026-12-09', minutes: 60 }];
  assert.equal(latestCheckin(checkins, TODAY).day, '2026-12-15');
  assert.equal(latestCheckin(checkins, '2026-12-20'), null);
  assert.equal(weekMinutes(checkins, TODAY), 90, 'the 9th is more than a week ago');
});

test('who may remove whom, and lists of kinds', () => {
  assert.equal(canRemove('owner', 'admin'), true);
  assert.equal(canRemove('admin', 'member'), true);
  assert.equal(canRemove('admin', 'admin'), false);
  assert.equal(canRemove('member', 'member'), false);
  assert.equal(canRemove('owner', 'owner'), false);
  assert.equal(kindNames(['streak', 'progress']), 'Syllabus progress and Study streak');
  assert.equal(kindNames(['marks']), 'Marks');
  assert.equal(kindNames(['progress', 'streak', 'marks']), 'Syllabus progress, Study streak and Marks');
  assert.equal(kindNames([]), 'nothing');
  assert.equal(itemDone({ done: [1, 2] }, 5), '2 of 5 done');
  assert.equal(youAre('owner'), 'You’re the owner');
  assert.equal(youAre('admin'), 'You’re an admin');
  assert.equal(youAre('member'), 'You’re a member');
  assert.equal(peopleCount(1), '1 person');
  assert.equal(peopleCount(4), '4 people');
});

test('a group from the server is checked: bad ids, roles, kinds, dates and ticks are dropped or fixed', () => {
  const group = readGroup({
    id: id(1),
    name: 'x'.repeat(80),
    kind: 'party',
    code: 'K7MQ2XRP"><b>',
    role: 'boss',
    share: ['marks', 'secrets', 'progress'],
    members: [
      { id: id(2), name: 'Riya', handle: 'riya', role: 'owner', card: { streak: { days: 3 }, junk: 1 }, nudged: 'yes', checkins: [{ day: TODAY, minutes: 9999, note: 'ok' }, { day: 'today', minutes: 5 }] },
      { id: 'not-an-id', name: 'Ghost' },
    ],
    items: [{ id: id(3), kind: 'chore', title: 'Paper', due: 'soon', done: [id(2), id(99)] }, { id: 'bad' }],
  });
  assert.equal(group.name.length, 60);
  assert.equal(group.kind, 'study');
  assert.equal(group.code, 'K7MQ2XRP');
  assert.equal(group.role, 'member');
  assert.deepEqual(group.share, ['progress', 'marks']);
  assert.equal(group.members.length, 1);
  assert.deepEqual(group.members[0].card, { streak: { days: 3, focusWeek: 0 } });
  assert.equal(group.members[0].nudged, false);
  assert.deepEqual(group.members[0].checkins, [{ day: TODAY, minutes: 1440, note: 'ok' }]);
  assert.deepEqual(group.items, [{ id: id(3), kind: 'task', title: 'Paper', due: null, mine: false, done: [id(2)] }]);
  assert.equal(readGroup({ id: 'nope' }), null);
});

test('the groups list and nudges are checked too', () => {
  const list = readGroups({ groups: [{ id: id(1), name: 'Finals', kind: 'exam', role: 'admin', members: '4', share: ['streak'] }, { id: 7 }], pokes: [{ name: 'Riya', gid: id(1), group: 'Finals', at: '2026-12-16T10:00:00Z' }, { name: 'x' }] });
  assert.deepEqual(list.groups, [{ id: id(1), name: 'Finals', kind: 'exam', role: 'admin', members: 4, share: ['streak'] }]);
  assert.equal(list.pokes.length, 1);
  assert.deepEqual(readGroups(null), { groups: [], pokes: [] });
});
