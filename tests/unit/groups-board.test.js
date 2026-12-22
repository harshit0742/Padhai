import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupExams, groupProgress, sharedSubjects, weekStrip } from '../../js/groups.js';
import { avatarHue, initialOf, syllabusAverage } from '../../js/social.js';

const TODAY = '2026-12-16'; // a Wednesday

test('weekStrip runs Monday to Sunday with the minutes checked in each day', () => {
  const strip = weekStrip([{ day: '2026-12-16', minutes: 120 }, { day: '2026-12-14', minutes: 0 }, { day: '2026-12-10', minutes: 60 }], TODAY);
  assert.deepEqual(strip.map(item => item.day), ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
  assert.deepEqual(strip.map(item => item.minutes), [0, null, 120, null, null, null, null]);
  assert.deepEqual(strip.map(item => item.future), [false, false, false, true, true, true, true]);
});

test('groupProgress counts every tick possible, and is 0 with nothing to tick', () => {
  assert.equal(groupProgress([], 3), 0);
  assert.equal(groupProgress([{ done: ['a'] }], 0), 0);
  assert.equal(groupProgress([{ done: ['a', 'b'] }, { done: [] }], 2), 50);
  assert.equal(groupProgress([{ done: ['a', 'b', 'c'] }], 2), 100); // someone who left still counted: capped
});

test('sharedSubjects lines up subjects two or more people share, matched by name', () => {
  const card = subjects => ({ progress: { subjects } });
  const rows = sharedSubjects([
    { id: 'r', name: 'Riya', card: card([{ name: 'Maths I', pct: 40, hue: 0 }, { name: 'Physics', pct: 10, hue: 1 }]) },
    { id: 'a', name: 'Aman', card: card([{ name: ' maths i', pct: 70, hue: 2 }]) },
    { id: 's', name: 'Sana', card: {} },
  ]);
  assert.deepEqual(rows, [{ name: 'Maths I', people: [{ id: 'r', name: 'Riya', pct: 40, hue: 0 }, { id: 'a', name: 'Aman', pct: 70, hue: 2 }] }]);
});

test('groupExams lists upcoming shared exams soonest first, with whose they are', () => {
  const exams = groupExams(
    [
      { id: 'r', name: 'Riya', card: { exams: [{ title: 'Maths End sem', date: '2026-12-30', subject: 'Maths' }, { title: 'Old', date: '2026-12-01', subject: '' }] } },
      { id: 'a', name: 'Aman', card: { exams: [{ title: 'Physics IE', date: '2026-12-18', subject: 'Physics' }] } },
    ],
    TODAY,
  );
  assert.deepEqual(exams.map(item => [item.title, item.who]), [['Physics IE', 'Aman'], ['Maths End sem', 'Riya']]);
});

test('avatars get a steady colour and an initial; the syllabus average needs shared subjects', () => {
  assert.equal(avatarHue('abc'), avatarHue('abc'));
  assert.ok(avatarHue('some-uuid') >= 0 && avatarHue('some-uuid') <= 5);
  assert.equal(initialOf(' riya'), 'R');
  assert.equal(initialOf(''), 'S');
  assert.equal(syllabusAverage({}), null);
  assert.equal(syllabusAverage({ progress: { subjects: [{ pct: 40 }, { pct: 71 }] } }), 56);
});
