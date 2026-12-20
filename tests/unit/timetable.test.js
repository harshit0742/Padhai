import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkSlot, clashes, dayIndex, firstDayOnOrAfter, gridOf, makeSlot, matchSubject, mergeImport, MAX_EVENTS,
  niceTime, slotTitle, sortSlots, timetableEvents, weekDays,
} from '../../js/timetable.js';
import { readDateTime, readIcs, unescapeText, unfold, parseLine, writeIcs } from '../../js/ics.js';

const subjects = [
  { id: 'maths', name: 'Engineering Mathematics I' },
  { id: 'phys', name: 'Engineering Physics' },
  { id: 'c', name: 'C Programming' },
];
const slot = (values, id = values.id ?? 'x') => makeSlot(values, id);

test('niceTime and dayIndex', () => {
  assert.equal(niceTime('09:15'), '9:15 am');
  assert.equal(niceTime('13:00'), '1 pm');
  assert.equal(niceTime('00:30'), '12:30 am');
  assert.equal(niceTime('12:00'), '12 pm');
  assert.equal(niceTime('9'), '');
  assert.equal(dayIndex('2026-12-14'), 0, '14 Dec 2026 is a Monday');
  assert.equal(dayIndex('2026-12-20'), 6);
  assert.equal(firstDayOnOrAfter('2026-12-16', 2), '2026-12-16');
  assert.equal(firstDayOnOrAfter('2026-12-16', 0), '2026-12-21');
});

test('makeSlot cleans values and checkSlot explains problems', () => {
  const made = makeSlot({ day: '3', start: '10:00', end: 'later', name: '  Lab  ', room: 'x'.repeat(50) }, 'a');
  assert.deepEqual(made, { id: 'a', day: 3, start: '10:00', end: null, subjectId: null, name: 'Lab', room: 'x'.repeat(30), uid: null });
  assert.equal(makeSlot({ day: 9 }, 'b').day, 0);
  assert.deepEqual(checkSlot(made), []);
  assert.deepEqual(checkSlot(makeSlot({ start: '' }, 'c')).map(error => error.field), ['name', 'start']);
  assert.deepEqual(checkSlot(makeSlot({ name: 'A', start: '10:00', end: '09:00' }, 'd')).map(error => error.field), ['end']);
  assert.deepEqual(checkSlot(makeSlot({ subjectId: 'maths', start: '10:00', end: '10:00' }, 'e')).map(error => error.field), ['end']);
});

test('slotTitle uses the subject name, then the typed name', () => {
  assert.equal(slotTitle(slot({ subjectId: 'phys', start: '09:00' }), subjects), 'Engineering Physics');
  assert.equal(slotTitle(slot({ name: 'Library', start: '09:00' }), subjects), 'Library');
  assert.equal(slotTitle(slot({ subjectId: 'gone', start: '09:00' }), subjects), 'Class');
});

test('clashes finds overlapping classes on the same day only', () => {
  const slots = [
    slot({ id: 'a', day: 0, start: '09:00', end: '10:00', name: 'A' }),
    slot({ id: 'b', day: 0, start: '10:00', end: '11:00', name: 'B' }),
    slot({ id: 'c', day: 1, start: '09:30', end: '10:30', name: 'C' }),
    slot({ id: 'd', day: 0, start: '09:30', name: 'D' }),
  ];
  assert.deepEqual(clashes(slots, slots[0]).map(item => item.id), ['d']);
  assert.deepEqual(clashes(slots, slots[3]).map(item => item.id).sort(), ['a', 'b'], 'no end time counts as an hour');
  assert.deepEqual(clashes(slots, slots[2]), []);
});

test('sortSlots and gridOf lay classes out by day and start time', () => {
  const slots = [
    slot({ id: 'a', day: 2, start: '11:00', name: 'A' }),
    slot({ id: 'b', day: 0, start: '09:00', name: 'B' }),
    slot({ id: 'c', day: 2, start: '09:00', name: 'C' }),
  ];
  assert.deepEqual(sortSlots(slots).map(item => item.id), ['b', 'c', 'a']);
  const grid = gridOf(slots);
  assert.deepEqual(grid.days, [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(grid.rows.map(row => row.start), ['09:00', '11:00']);
  assert.deepEqual(grid.rows[0].cells.map(cell => cell.map(item => item.id)), [['b'], [], ['c'], [], [], []]);
  assert.deepEqual(gridOf([...slots, slot({ id: 's', day: 6, start: '08:00', name: 'S' })]).days, [0, 1, 2, 3, 4, 5, 6]);
});

test('matchSubject links class names to subjects', () => {
  assert.equal(matchSubject('engineering physics', subjects)?.id, 'phys');
  assert.equal(matchSubject('C-Programming', subjects)?.id, 'c');
  assert.equal(matchSubject('Physics', subjects)?.id, 'phys');
  assert.equal(matchSubject('Engineering Mathematics I (Lecture)', subjects)?.id, 'maths');
  assert.equal(matchSubject('C', subjects), null, 'too short to guess');
  assert.equal(matchSubject('Workshop', subjects), null);
});

test('weekDays puts classes, events and tasks on the right days in time order', () => {
  const state = {
    slots: [slot({ id: 'm', day: 0, start: '10:00', end: '11:00', name: 'Maths' }), slot({ id: 'w', day: 2, start: '09:00', name: 'Lab' })],
    tasks: [
      { id: 't1', title: 'Exam', scope: 'day', date: '2026-12-16', kind: 'exam' },
      { id: 't2', title: 'Read', scope: 'day', date: '2026-12-16', kind: 'task' },
      { id: 't3', title: 'Week goal', scope: 'week', date: '2026-12-14', kind: 'task' },
    ],
    ev: [
      { uid: 'e1', title: 'Seminar', date: '2026-12-16', start: '08:30', end: '09:30', allDay: false },
      { uid: 'e2', title: 'Fest', date: '2026-12-19', start: '', end: '', allDay: true },
      { uid: 'e3', title: 'Other week', date: '2026-12-23', start: '08:30', end: '', allDay: false },
    ],
  };
  const week = weekDays(state, '2026-12-14', [{ uid: 'g1', title: 'Google', date: '2026-12-14', start: '10:00', end: '10:30', allDay: false }]);
  assert.equal(week.length, 7);
  assert.equal(week[0].date, '2026-12-14');
  assert.deepEqual(week[0].timed.map(item => item.kind), ['class', 'event'], 'a class comes before an event at the same time');
  assert.deepEqual(week[2].timed.map(item => item.start), ['08:30', '09:00']);
  assert.deepEqual(week[2].allDay.map(item => item.kind), ['exam', 'task']);
  assert.deepEqual(week[5].allDay.map(item => item.event.title), ['Fest']);
  assert.equal(week.flatMap(day => day.timed).filter(item => item.event?.uid === 'e3').length, 0);
});

test('mergeImport adds classes and events once, linked to subjects', () => {
  let count = 0;
  const newId = () => `n${++count}`;
  const state = { subjects, slots: [slot({ id: 'old', day: 0, start: '09:00', subjectId: 'maths' })], ev: [] };
  const imported = {
    classes: [
      { uid: 'u1#0', day: 0, start: '09:00', end: '10:00', name: 'Engineering Mathematics I', room: '' }, // same as old
      { uid: 'u2#1', day: 1, start: '10:00', end: '11:00', name: 'Physics', room: 'Lab 2' },
      { uid: 'u3#2', day: 2, start: '11:00', end: null, name: 'Workshop', room: '' },
    ],
    events: [{ uid: 'e1', title: 'Fest', date: '2026-12-19', start: '', end: '', allDay: true, location: '' }],
  };
  assert.deepEqual(mergeImport(state, imported, newId), { classes: 2, events: 1, skipped: 1 });
  assert.equal(state.slots[1].subjectId, 'phys');
  assert.equal(state.slots[1].name, '');
  assert.equal(state.slots[1].room, 'Lab 2');
  assert.equal(state.slots[2].name, 'Workshop');
  assert.deepEqual(mergeImport(state, imported, newId), { classes: 0, events: 0, skipped: 4 }, 'importing again adds nothing');
});

test('mergeImport keeps only the newest events', () => {
  const state = { subjects: [], slots: [], ev: [] };
  const events = Array.from({ length: MAX_EVENTS + 10 }, (_, index) => ({ uid: `e${index}`, title: 'x', date: `2026-${String(1 + (index % 12)).padStart(2, '0')}-01` }));
  mergeImport(state, { classes: [], events }, () => 'id');
  assert.equal(state.ev.length, MAX_EVENTS);
});

test('timetableEvents repeat weekly from the first matching day', () => {
  const state = { subjects, slots: [slot({ id: 'b', day: 4, start: '14:00', subjectId: 'c', room: 'L3' }), slot({ id: 'a', day: 0, start: '09:00', end: '10:00', name: 'Maths' })] };
  const events = timetableEvents(state, '2026-12-16', '2027-04-30');
  assert.deepEqual(events.map(event => [event.title, event.date, event.start, event.end, event.location]), [
    ['Maths', '2026-12-21', '09:00', '10:00', ''],
    ['C Programming', '2026-12-18', '14:00', '15:00', 'L3'],
  ]);
  const text = writeIcs(events, { now: new Date(Date.UTC(2026, 11, 16)) });
  assert.match(text, /DTSTART:20261221T090000\r\nDTEND:20261221T100000\r\nRRULE:FREQ=WEEKLY;UNTIL=20270430T235959/);
  assert.match(text, /LOCATION:L3/);
});

/* ---------- reading .ics ---------- */

const calendar = body => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${body}END:VCALENDAR\r\n`;
const localTime = instant => `${String(instant.getHours()).padStart(2, '0')}:${String(instant.getMinutes()).padStart(2, '0')}`;

test('unfold, unescape and parseLine', () => {
  assert.equal(unfold('SUMMARY:Long\r\n  title\r\n\tagain'), 'SUMMARY:Long title\tagain'.replace('\t', ''));
  assert.equal(unescapeText('a\\, b\\; c\\nd\\\\'), 'a, b; c\nd\\');
  assert.deepEqual(parseLine('DTSTART;TZID="Zone:Odd";VALUE=DATE-TIME:20261216T090000'), { name: 'DTSTART', params: { TZID: 'Zone:Odd', VALUE: 'DATE-TIME' }, value: '20261216T090000' });
  assert.equal(parseLine('no colon here'), null);
});

test('readDateTime handles dates, floating times, UTC and time zones', () => {
  assert.deepEqual(readDateTime('20261216', { VALUE: 'DATE' }), { date: '2026-12-16', time: '' });
  assert.deepEqual(readDateTime('20261216T091500'), { date: '2026-12-16', time: '09:15' });
  const utc = new Date(Date.UTC(2026, 11, 16, 3, 30));
  assert.deepEqual(readDateTime('20261216T033000Z'), { date: `2026-12-${String(utc.getDate()).padStart(2, '0')}`, time: localTime(utc) });
  // 09:00 in Kolkata is 03:30 UTC, whatever zone this machine is in
  assert.deepEqual(readDateTime('20261216T090000', { TZID: 'Asia/Kolkata' }), readDateTime('20261216T033000Z'));
  // New York in summer is UTC−4, in winter UTC−5
  assert.deepEqual(readDateTime('20260701T080000', { TZID: 'America/New_York' }), readDateTime('20260701T120000Z'));
  assert.deepEqual(readDateTime('20261216T080000', { TZID: 'America/New_York' }), readDateTime('20261216T130000Z'));
  assert.deepEqual(readDateTime('20261216T090000', { TZID: 'Not/AZone' }), { date: '2026-12-16', time: '09:00' });
  assert.equal(readDateTime('tomorrow'), null);
});

test('readIcs turns weekly events into classes and keeps one-off events', () => {
  const text = calendar(
    [
      'BEGIN:VEVENT', 'UID:maths-1', 'DTSTART:20260720T091500', 'DTEND:20260720T101500', 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE', 'SUMMARY:Engineering Mathematics I', 'LOCATION:Room 402', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:lab', 'DTSTART:20260724T140000', 'DTEND:20260724T160000', 'RRULE:FREQ=WEEKLY', 'SUMMARY:C Programming Lab', 'BEGIN:VALARM', 'TRIGGER:-PT10M', 'SUMMARY:Alarm text', 'END:VALARM', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:fest', 'DTSTART;VALUE=DATE:20261219', 'DTEND;VALUE=DATE:20261220', 'SUMMARY:College fest\\, day 1', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:talk', 'DTSTART:20261217T163000', 'DTEND:20261217T173000', 'SUMMARY:Guest', '  lecture', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:gone', 'DTSTART:20261218T100000', 'STATUS:CANCELLED', 'SUMMARY:Cancelled', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:maths-1', 'RECURRENCE-ID:20260722T091500', 'DTSTART:20260722T111500', 'SUMMARY:Moved once', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:old', 'DTSTART:20250106T090000', 'RRULE:FREQ=WEEKLY;UNTIL=20250430T000000Z', 'SUMMARY:Last term', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:fortnight', 'DTSTART:20261216T090000', 'RRULE:FREQ=WEEKLY;INTERVAL=2', 'SUMMARY:Every other week', 'END:VEVENT',
      '',
    ].join('\r\n'),
  ).replace('SUMMARY:Guest\r\n  lecture', 'SUMMARY:Guest\r\n  lecture');
  const result = readIcs(text, { today: '2026-12-16' });
  assert.equal(result.error, undefined);
  assert.deepEqual(result.classes, [
    { uid: 'maths-1#0', day: 0, start: '09:15', end: '10:15', name: 'Engineering Mathematics I', room: 'Room 402' },
    { uid: 'maths-1#2', day: 2, start: '09:15', end: '10:15', name: 'Engineering Mathematics I', room: 'Room 402' },
    { uid: 'lab#4', day: 4, start: '14:00', end: '16:00', name: 'C Programming Lab', room: '' },
  ]);
  assert.deepEqual(result.events, [
    { uid: 'fest', title: 'College fest, day 1', date: '2026-12-19', start: '', end: '', allDay: true, location: '' },
    { uid: 'talk', title: 'Guest lecture', date: '2026-12-17', start: '16:30', end: '17:30', allDay: false, location: '' },
    { uid: 'fortnight', title: 'Every other week', date: '2026-12-16', start: '09:00', end: '', allDay: false, location: '' },
  ]);
  assert.equal(result.skipped, 3, 'cancelled, a moved copy, and last term');
});

test('readIcs explains files it cannot read', () => {
  assert.match(readIcs('name,date\nfest,today').error, /isn't a calendar file/);
  assert.match(readIcs(`BEGIN:VCALENDAR\n${'x'.repeat(3 * 1024 * 1024)}`).error, /too big/);
  assert.deepEqual(readIcs(calendar('BEGIN:VEVENT\r\nSUMMARY:No date\r\nEND:VEVENT\r\n')), { classes: [], events: [], skipped: 1 });
});

test('a timetable written by Padhai reads back as the same classes', () => {
  const state = { subjects, slots: [slot({ id: 'a', day: 1, start: '11:00', end: '12:00', subjectId: 'phys', room: 'Lab, 2' })] };
  const back = readIcs(writeIcs(timetableEvents(state, '2026-12-16', '2027-04-30')), { today: '2026-12-16' });
  assert.deepEqual(back.classes, [{ uid: 'a@padhai-timetable#1', day: 1, start: '11:00', end: '12:00', name: 'Engineering Physics', room: 'Lab, 2' }]);
});

test('importSummary says what was added and skipped', async () => {
  const { importSummary } = await import('../../js/timetable.js');
  assert.equal(importSummary({ classes: 18, events: 4, skipped: 2 }), 'Added 18 classes and 4 events, skipped 2 already here or cancelled');
  assert.equal(importSummary({ classes: 1, events: 0, skipped: 0 }), 'Added 1 class');
  assert.equal(importSummary({ classes: 0, events: 1, skipped: 0 }), 'Added 1 event');
  assert.match(importSummary({ classes: 0, events: 0, skipped: 3 }), /^Nothing new to add/);
  assert.equal(importSummary({ classes: 0, events: 0, skipped: 0 }), 'That file has no events to add.');
});
