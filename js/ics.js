/* ---------- ics: write and read calendar files (.ics) ---------- */
// Pure, no DOM. Writing: exams and the weekly timetable. Reading: classes and
// events from a file exported by Google Calendar, Outlook or a college portal.
import { addDays, ymd } from './dates.js';

const LINE_LIMIT = 75;

/** Escape text for an .ics field: backslash, semicolon, comma and line breaks. */
export const escapeText = value =>
  String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');

/** Fold a line to at most 75 bytes, continuing with a space, as the .ics standard asks. */
export const foldLine = line => {
  const encoder = new TextEncoder();
  const parts = [];
  let current = '';
  for (const char of line) {
    const limit = parts.length ? LINE_LIMIT - 1 : LINE_LIMIT;
    if (encoder.encode(current + char).length > limit) {
      parts.push(current);
      current = char;
    } else current += char;
  }
  parts.push(current);
  return parts.join('\r\n ');
};

const compactDate = date => date.replaceAll('-', '');
const stamp = now => now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

const compactTime = time => `${time.replace(':', '')}00`;

/**
 * Write events as an .ics file.
 * events: [{ uid, title, date: 'YYYY-MM-DD', start?: 'HH:MM', end?: 'HH:MM', until?: 'YYYY-MM-DD',
 *            location?, description?, alarms?: ['-P2D', '-PT6H'] }]
 * Without a start the event is all-day, and alarms count from the start of the day, so -PT6H
 * is 6 pm the evening before. With a start the times are the phone's own local time, and
 * `until` makes the event repeat every week up to and including that date.
 */
export const writeIcs = (events, { now = new Date(), name = 'Padhai' } = {}) => {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Padhai//Padhai v2//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${escapeText(name)}`];
  for (const event of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${escapeText(event.uid)}`,
      `DTSTAMP:${stamp(now)}`,
    );
    if (event.start) {
      lines.push(`DTSTART:${compactDate(event.date)}T${compactTime(event.start)}`);
      if (event.end) lines.push(`DTEND:${compactDate(event.date)}T${compactTime(event.end)}`);
      if (event.until) lines.push(`RRULE:FREQ=WEEKLY;UNTIL=${compactDate(event.until)}T235959`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${compactDate(event.date)}`, `DTEND;VALUE=DATE:${compactDate(addDays(event.date, 1))}`);
    }
    lines.push(`SUMMARY:${escapeText(event.title)}`);
    if (event.location) lines.push(`LOCATION:${escapeText(event.location)}`);
    if (event.description) lines.push(`DESCRIPTION:${escapeText(event.description)}`);
    for (const trigger of event.alarms ?? []) {
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(event.title)}`, `TRIGGER:${trigger}`, 'END:VALARM');
    }
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
};

/** Exams and starred tasks from today on, as events with alarms 2 days and 6 hours before. */
export const examEvents = (state, today) =>
  (state.tasks ?? [])
    .filter(task => !task.done && task.scope === 'day' && task.date >= today && (task.kind === 'exam' || task.star > 0))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(task => {
      const subject = (state.subjects ?? []).find(item => item.id === task.subjectId);
      return {
        uid: `${task.id}@padhai`,
        title: task.kind === 'exam' ? `Exam: ${task.title}` : task.title,
        date: task.date,
        description: subject ? subject.name : '',
        alarms: ['-P2D', '-PT6H'],
      };
    });

/* ---------- reading ---------- */

export const MAX_FILE_BYTES = 3 * 1024 * 1024;
export const MAX_READ_EVENTS = 5000;
const MAX_TITLE = 120;
const MAX_PLACE = 60;
const WEEKDAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

/** Undo escapeText: \n is a line break, \, \; and \\ are the characters themselves. */
export const unescapeText = value => String(value ?? '').replace(/\\([\\;,nN])/g, (_, char) => (char === 'n' || char === 'N' ? '\n' : char));

/** Join folded lines back together (a line starting with a space or tab continues the one before). */
export const unfold = text => String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n[ \t]/g, '');

/** 'DTSTART;TZID="Asia/Kolkata":20261216T090000' → { name, params: { TZID }, value }. Quoted params may hold colons. */
export const parseLine = line => {
  let quoted = false;
  let split = -1;
  for (let index = 0; index < line.length; index++) {
    if (line[index] === '"') quoted = !quoted;
    else if (line[index] === ':' && !quoted) {
      split = index;
      break;
    }
  }
  if (split < 0) return null;
  const [name, ...rawParams] = line.slice(0, split).split(';');
  const params = {};
  for (const param of rawParams) {
    const equals = param.indexOf('=');
    if (equals > 0) params[param.slice(0, equals).toUpperCase()] = param.slice(equals + 1).replace(/^"|"$/g, '');
  }
  return { name: name.toUpperCase(), params, value: line.slice(split + 1) };
};

// The offset of a time zone from UTC at an instant, in minutes, using the browser's time-zone data
const zoneOffset = (instant, timeZone) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(instant)
      .map(part => [part.type, Number(part.value)]),
  );
  return (Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour % 24, parts.minute, parts.second) - instant) / 60000;
};

/**
 * An .ics date or date-time as the student's local { date, time }. time is '' for an all-day date.
 * '…Z' is UTC; a TZID is converted from that zone; anything else (floating) is already local.
 */
export const readDateTime = (value, params = {}) => {
  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(String(value).trim());
  if (!match) return null;
  const [, year, month, day, hour, minute, , utc] = match;
  if (hour === undefined || params.VALUE === 'DATE') return { date: `${year}-${month}-${day}`, time: '' };
  let local;
  const wall = Date.UTC(+year, +month - 1, +day, +hour, +minute);
  if (utc) local = new Date(wall);
  else if (params.TZID) {
    try {
      // Two passes find the right offset even on a daylight-saving changeover day
      let instant = wall - zoneOffset(wall, params.TZID) * 60000;
      instant = wall - zoneOffset(instant, params.TZID) * 60000;
      local = new Date(instant);
    } catch {
      local = new Date(+year, +month - 1, +day, +hour, +minute); // an unknown zone name: keep the wall time
    }
  } else local = new Date(+year, +month - 1, +day, +hour, +minute);
  return { date: ymd(local), time: `${String(local.getHours()).padStart(2, '0')}:${String(local.getMinutes()).padStart(2, '0')}` };
};

const parseRule = value => Object.fromEntries(String(value).split(';').map(part => part.split('=')).filter(pair => pair.length === 2).map(([key, val]) => [key.toUpperCase(), val]));
const mondayIndex = date => (new Date(`${date}T12:00:00`).getDay() + 6) % 7;

/**
 * Read an .ics file into Padhai classes and events.
 * A timed event that repeats every week becomes a class on each of its days (uid '<uid>#<day>');
 * every other event is kept once, on its first date. Cancelled events, changed single copies of
 * a repeating event, and weekly classes that ended before `today` are skipped.
 * Returns { classes: [{ uid, day, start, end, name, room }],
 *           events: [{ uid, title, date, start, end, allDay, location }], skipped }
 * or { error } with a message to show when the file isn't a calendar.
 */
export const readIcs = (text, { today = ymd(new Date()) } = {}) => {
  const raw = String(text ?? '');
  if (raw.length > MAX_FILE_BYTES) return { error: 'That calendar file is too big (over 3 MB). Export a single calendar, or a shorter date range, and try again.' };
  if (!/BEGIN:VCALENDAR/i.test(raw)) return { error: "That isn't a calendar file. Choose an .ics file, like the one Google Calendar exports." };
  const result = { classes: [], events: [], skipped: 0 };
  let current = null;
  let depth = 0; // inside a VALARM or other block within the event
  let seen = 0;
  for (const line of unfold(raw).split('\n')) {
    if (!line) continue;
    const upper = line.toUpperCase();
    if (upper === 'BEGIN:VEVENT') {
      current = {};
      depth = 0;
      continue;
    }
    if (!current) continue;
    if (upper.startsWith('BEGIN:')) depth += 1;
    else if (upper.startsWith('END:') && upper !== 'END:VEVENT') depth -= 1;
    else if (upper === 'END:VEVENT') {
      seen += 1;
      if (seen > MAX_READ_EVENTS) {
        result.skipped += 1;
      } else addEvent(current, result, today, seen);
      current = null;
    } else if (depth === 0) {
      const property = parseLine(line);
      if (property && !(property.name in current)) current[property.name] = property;
    }
  }
  return result;
};

const addEvent = (props, result, today, position) => {
  const start = props.DTSTART && readDateTime(props.DTSTART.value, props.DTSTART.params);
  const status = props.STATUS?.value.toUpperCase();
  if (!start || status === 'CANCELLED' || props['RECURRENCE-ID']) {
    result.skipped += 1;
    return;
  }
  const end = props.DTEND && readDateTime(props.DTEND.value, props.DTEND.params);
  const title = unescapeText(props.SUMMARY?.value ?? '').trim().slice(0, MAX_TITLE) || 'Untitled event';
  const place = unescapeText(props.LOCATION?.value ?? '').trim().slice(0, MAX_PLACE);
  const uid = (props.UID?.value ? unescapeText(props.UID.value) : `${start.date}-${start.time}-${title}-${position}`).slice(0, 200);
  const endTime = end && end.date === start.date && end.time > start.time ? end.time : '';
  const rule = props.RRULE ? parseRule(props.RRULE.value) : null;
  if (rule && rule.FREQ === 'WEEKLY' && (!rule.INTERVAL || rule.INTERVAL === '1') && start.time) {
    const until = rule.UNTIL && readDateTime(rule.UNTIL.slice(0, 8));
    if (until && until.date < today) {
      result.skipped += 1; // a timetable from a term that has ended
      return;
    }
    // BYDAY is in the file's own zone; a time-zone change can move the class to another day
    const wall = props.DTSTART.value;
    const fileDay = mondayIndex(`${wall.slice(0, 4)}-${wall.slice(4, 6)}-${wall.slice(6, 8)}`);
    const shift = (mondayIndex(start.date) - fileDay + 7) % 7;
    const listed = (rule.BYDAY ?? '').split(',').map(code => WEEKDAYS.indexOf(code.replace(/^[+-]?\d+/, '').toUpperCase())).filter(day => day >= 0);
    const days = [...new Set((listed.length ? listed : [fileDay]).map(day => (day + shift) % 7))];
    for (const day of days) result.classes.push({ uid: `${uid}#${day}`, day, start: start.time, end: endTime || null, name: title.slice(0, 60), room: place.slice(0, 30) });
    return;
  }
  result.events.push({ uid, title, date: start.date, start: start.time, end: endTime, allDay: !start.time, location: place });
};
