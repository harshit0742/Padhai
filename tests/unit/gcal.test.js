import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarListUrl, errorMessage, eventsUrl, fetchRange, readCache, readCalendars, readEvent, readEvents, shownEvents, MAX_GOOGLE_EVENTS } from '../../js/gcal.js';

const localHHMM = date => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
const localYMD = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

test('fetchRange and request addresses', () => {
  assert.deepEqual(fetchRange('2026-12-16'), { from: '2026-12-02', to: '2027-03-18' });
  const url = new URL(eventsUrl('class#timetable@group.calendar.google.com', { from: '2026-12-02', to: '2027-03-18' }));
  assert.equal(url.pathname, '/calendar/v3/calendars/class%23timetable%40group.calendar.google.com/events');
  assert.equal(url.searchParams.get('singleEvents'), 'true');
  assert.equal(url.searchParams.get('timeMin'), new Date(2026, 11, 2).toISOString());
  assert.match(calendarListUrl(), /calendarList\?minAccessRole=reader/);
});

test('readCalendars ticks the calendars ticked in Google, and keeps earlier choices', () => {
  const body = { items: [{ id: 'me@x', summary: 'Harshit', primary: true }, { id: 'tt', summary: 'Timetable', selected: true }, { id: 'hol', summary: 'Holidays in India' }, { nope: 1 }] };
  assert.deepEqual(readCalendars(body), [
    { id: 'me@x', name: 'Harshit', on: true },
    { id: 'tt', name: 'Timetable', on: true },
    { id: 'hol', name: 'Holidays in India', on: false },
  ]);
  assert.deepEqual(readCalendars(body, [{ id: 'me@x', on: false }, { id: 'hol', on: true }]).map(item => item.on), [false, true, true]);
  assert.deepEqual(readCalendars(null), []);
});

test('readEvent turns Google events into local Padhai events', () => {
  const timed = readEvent({ id: 'a1', summary: 'DSA lecture', location: 'Room 5', start: { dateTime: '2026-12-16T09:00:00+05:30' }, end: { dateTime: '2026-12-16T10:00:00+05:30' } }, 'cal');
  const start = new Date('2026-12-16T09:00:00+05:30');
  assert.deepEqual(timed, { uid: 'g:cal:a1', title: 'DSA lecture', location: 'Room 5', calendarId: 'cal', date: localYMD(start), start: localHHMM(start), end: localHHMM(new Date('2026-12-16T10:00:00+05:30')), allDay: false });
  assert.deepEqual(readEvent({ id: 'h', summary: 'Christmas', start: { date: '2026-12-25' }, end: { date: '2026-12-26' } }, 'hol'), {
    uid: 'g:hol:h', title: 'Christmas', location: '', calendarId: 'hol', date: '2026-12-25', start: '', end: '', allDay: true,
  });
  assert.equal(readEvent({ id: 'x', status: 'cancelled', start: { date: '2026-12-25' } }, 'c'), null);
  assert.equal(readEvent({ id: 'x', start: {} }, 'c'), null);
  assert.equal(readEvent({ id: 'x', start: { date: '2026-12-25' } }, 'c').title, 'Busy', 'private events have no title');
  assert.equal(readEvent({ id: 'x', summary: 'y'.repeat(500), start: { date: '2026-12-25' } }, 'c').title.length, 120);
});

test('readEvents joins calendars in date order and keeps the newest', () => {
  const answers = [
    { calendarId: 'a', body: { items: [{ id: '2', summary: 'Later', start: { date: '2026-12-20' } }] } },
    { calendarId: 'b', body: { items: [{ id: '1', summary: 'Sooner', start: { date: '2026-12-18' } }] } },
    { calendarId: 'c', body: { error: 'oops' } },
  ];
  assert.deepEqual(readEvents(answers).map(event => event.title), ['Sooner', 'Later']);
  const many = [{ calendarId: 'a', body: { items: Array.from({ length: MAX_GOOGLE_EVENTS + 5 }, (_, index) => ({ id: `${index}`, start: { date: `2027-01-${String(1 + (index % 28)).padStart(2, '0')}` } })) } }];
  assert.equal(readEvents(many).length, MAX_GOOGLE_EVENTS);
});

test('shownEvents and readCache', () => {
  const cache = { calendars: [{ id: 'a', on: true }, { id: 'b', on: false }], events: [{ uid: '1', calendarId: 'a', date: '2026-12-16' }, { uid: '2', calendarId: 'b', date: '2026-12-16' }] };
  assert.deepEqual(shownEvents(cache).map(event => event.uid), ['1']);
  assert.deepEqual(shownEvents(null), []);
  assert.equal(readCache('not json').connected, false);
  assert.equal(readCache('null').connected, false);
  const back = readCache(JSON.stringify({ ...cache, connected: true, fetchedAt: 5, events: [...cache.events, { broken: true }] }));
  assert.equal(back.connected, true);
  assert.equal(back.events.length, 2);
});

test('errorMessage explains each problem and what to do', () => {
  assert.match(errorMessage({ kind: 'popup', type: 'popup_failed_to_open' }), /blocked the Google window. Allow pop-ups/);
  assert.match(errorMessage({ kind: 'popup', type: 'popup_closed' }), /closed before you finished/);
  assert.match(errorMessage({ kind: 'denied' }), /didn’t give Padhai access/);
  assert.match(errorMessage({ kind: 'http', status: 401 }), /expired. Press Refresh/);
  assert.match(errorMessage({ kind: 'http', status: 403, reason: 'PERMISSION_DENIED accessNotConfigured' }), /API isn’t switched on/);
  assert.match(errorMessage({ kind: 'http', status: 403, reason: 'insufficientPermissions' }), /refused/);
  assert.match(errorMessage({ kind: 'http', status: 500 }), /error 500/);
  assert.match(errorMessage({ kind: 'offline' }), /offline/);
  assert.match(errorMessage({ kind: 'script' }), /couldn’t reach Google/);
  assert.match(errorMessage(undefined), /Something went wrong/);
});
