/* ---------- gcal: pure helpers for reading Google Calendar ---------- */
// No DOM and no network. js/features/gcal.js does the signing in and fetching;
// this module builds the request addresses, turns Google's answers into Padhai
// events and turns errors into plain messages.
import { addDays, ymd } from './dates.js';

export const SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';
export const API = 'https://www.googleapis.com/calendar/v3';
export const MAX_CALENDARS = 30;
export const MAX_GOOGLE_EVENTS = 1500;
const MAX_TITLE = 120;
const MAX_PLACE = 60;

/** The dates Padhai reads: two weeks ago to three months ahead. */
export const fetchRange = today => ({ from: addDays(today, -14), to: addDays(today, 92) });

/** The address for one calendar's events, with repeats expanded into single events. */
export const eventsUrl = (calendarId, { from, to }) => {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  const params = new URLSearchParams({
    timeMin: new Date(fy, fm - 1, fd).toISOString(),
    timeMax: new Date(ty, tm - 1, td).toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '2500',
  });
  return `${API}/calendars/${encodeURIComponent(calendarId)}/events?${params}`;
};

export const calendarListUrl = () => `${API}/users/me/calendarList?minAccessRole=reader&maxResults=${MAX_CALENDARS}`;

/** Google's calendar list as [{ id, name, on }]; the calendars ticked in Google start ticked here. */
export const readCalendars = (body, previous = []) => {
  const chosen = new Map(previous.map(calendar => [calendar.id, calendar.on]));
  return (Array.isArray(body?.items) ? body.items : [])
    .filter(item => typeof item?.id === 'string')
    .slice(0, MAX_CALENDARS)
    .map(item => ({
      id: item.id.slice(0, 300),
      name: String(item.summaryOverride ?? item.summary ?? 'Calendar').slice(0, 80),
      on: chosen.has(item.id) ? chosen.get(item.id) : Boolean(item.primary || item.selected),
    }));
};

const hhmm = date => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

/**
 * One Google event as a Padhai event { uid, title, date, start, end, allDay, location, calendarId }.
 * Times with an offset ('2026-12-16T09:00:00+05:30') become the student's local time.
 * Cancelled events and ones without a start give null.
 */
export const readEvent = (item, calendarId) => {
  if (!item || item.status === 'cancelled' || typeof item.id !== 'string') return null;
  const base = {
    uid: `g:${calendarId}:${item.id}`.slice(0, 300),
    title: String(item.summary ?? '').trim().slice(0, MAX_TITLE) || 'Busy',
    location: String(item.location ?? '').trim().slice(0, MAX_PLACE),
    calendarId,
  };
  if (typeof item.start?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.start.date)) {
    return { ...base, date: item.start.date, start: '', end: '', allDay: true };
  }
  const start = new Date(item.start?.dateTime ?? '');
  if (Number.isNaN(start.getTime())) return null;
  const end = new Date(item.end?.dateTime ?? '');
  const sameDay = !Number.isNaN(end.getTime()) && ymd(end) === ymd(start) && end > start;
  return { ...base, date: ymd(start), start: hhmm(start), end: sameDay ? hhmm(end) : '', allDay: false };
};

/** Every event from several calendars' answers, newest MAX_GOOGLE_EVENTS kept. */
export const readEvents = answers => {
  const events = answers.flatMap(({ calendarId, body }) => (Array.isArray(body?.items) ? body.items : []).map(item => readEvent(item, calendarId)).filter(Boolean));
  events.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  return events.slice(-MAX_GOOGLE_EVENTS);
};

/** Only the events from ticked calendars. */
export const shownEvents = cache => {
  if (!cache?.events?.length) return [];
  const on = new Set((cache.calendars ?? []).filter(calendar => calendar.on).map(calendar => calendar.id));
  return cache.events.filter(event => on.has(event.calendarId));
};

/** An empty device-only cache. */
export const emptyCache = () => ({ connected: false, calendars: [], events: [], fetchedAt: null });

/** Read the cache from its JSON text, repairing anything broken. */
export const readCache = text => {
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== 'object') return emptyCache();
    return {
      connected: value.connected === true,
      calendars: Array.isArray(value.calendars) ? value.calendars.filter(item => typeof item?.id === 'string') : [],
      events: Array.isArray(value.events) ? value.events.filter(item => typeof item?.uid === 'string' && typeof item.date === 'string').slice(-MAX_GOOGLE_EVENTS) : [],
      fetchedAt: typeof value.fetchedAt === 'number' ? value.fetchedAt : null,
    };
  } catch {
    return emptyCache();
  }
};

/**
 * A plain message for something that went wrong. `problem` is one of:
 * { kind: 'offline' } | { kind: 'script' } | { kind: 'popup', type } | { kind: 'denied' } |
 * { kind: 'http', status, reason } | { kind: 'network' }
 */
export const errorMessage = problem => {
  switch (problem?.kind) {
    case 'offline':
      return 'You’re offline. Connect to the internet and try again. Your calendar from last time still shows.';
    case 'script':
    case 'network':
      return 'Padhai couldn’t reach Google. Check your connection and try again.';
    case 'popup':
      return problem.type === 'popup_closed'
        ? 'The Google window was closed before you finished. Press Connect again when you’re ready.'
        : 'Your browser blocked the Google window. Allow pop-ups for this site and try again.';
    case 'denied':
      return 'Google didn’t give Padhai access, so nothing was read. Press Connect again and choose Allow to see your calendar here.';
    case 'http':
      if (problem.status === 401) return 'Your Google sign-in has expired. Press Refresh to sign in again.';
      if (problem.status === 403 && /accessNotConfigured|SERVICE_DISABLED/i.test(problem.reason ?? ''))
        return 'The Google Calendar API isn’t switched on for this copy of Padhai. Whoever set it up needs to enable it in Google Cloud.';
      if (problem.status === 403) return 'Google refused to share this calendar. Press Connect again and tick the calendar permission.';
      if (problem.status === 429) return 'Google is busy right now. Wait a minute and press Refresh.';
      return `Google Calendar didn’t answer properly (error ${Number(problem.status) || 'unknown'}). Try Refresh in a minute.`;
    default:
      return 'Something went wrong talking to Google. Try again in a minute.';
  }
};
