/* ---------- timetable: pure class and week maths ---------- */
// No DOM. Times are 'HH:MM' (24-hour) strings, days are 0 = Monday … 6 = Sunday,
// dates are local 'YYYY-MM-DD' strings.
import { addDays } from './dates.js';

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const SHORT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const MAX_SLOTS = 120;
export const MAX_EVENTS = 1500;
export const MAX_CLASS_NAME = 60;
export const MAX_ROOM = 30;
const DEFAULT_LENGTH = 60;

export const isTime = value => /^([01]\d|2[0-3]):[0-5]\d$/.test(value ?? '');
export const toMinutes = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const fromMinutes = minutes => {
  const clamped = Math.max(0, Math.min(minutes, 23 * 60 + 59));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
};

/** '09:15' → '9:15 am', '13:00' → '1 pm'. */
export const niceTime = time => {
  if (!isTime(time)) return '';
  const minutes = toMinutes(time);
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const twelve = hour % 12 || 12;
  return `${twelve}${minute ? `:${String(minute).padStart(2, '0')}` : ''} ${hour < 12 ? 'am' : 'pm'}`;
};

/** Monday = 0 for a 'YYYY-MM-DD' date. */
export const dayIndex = date => {
  const [year, month, day] = date.split('-').map(Number);
  return (new Date(year, month - 1, day).getDay() + 6) % 7;
};

/** A clean class from form or import values. */
export const makeSlot = (values, id) => ({
  id,
  day: Number.isInteger(Number(values.day)) && Number(values.day) >= 0 && Number(values.day) <= 6 ? Number(values.day) : 0,
  start: isTime(values.start) ? values.start : '',
  end: isTime(values.end) ? values.end : null,
  subjectId: values.subjectId || null,
  name: String(values.name ?? '').trim().slice(0, MAX_CLASS_NAME),
  room: String(values.room ?? '').trim().slice(0, MAX_ROOM),
  uid: values.uid ? String(values.uid).slice(0, 200) : null,
});

/** Problems with a class: [{ field, message }]. */
export const checkSlot = slot => {
  const errors = [];
  if (!slot.subjectId && !slot.name) errors.push({ field: 'name', message: 'Pick a subject or type a name for the class.' });
  if (!slot.start) errors.push({ field: 'start', message: 'Enter the time the class starts.' });
  else if (slot.end && toMinutes(slot.end) <= toMinutes(slot.start)) errors.push({ field: 'end', message: 'The class should end after it starts.' });
  return errors;
};

/** The class's name: its subject's name, or the name typed in. */
export const slotTitle = (slot, subjects = []) => subjects.find(subject => subject.id === slot.subjectId)?.name ?? (slot.name || 'Class');

const endMinutes = slot => (slot.end ? toMinutes(slot.end) : toMinutes(slot.start) + DEFAULT_LENGTH);

export const sortSlots = slots => [...slots].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start) || (a.end ?? '').localeCompare(b.end ?? ''));

/** Other classes on the same day whose times overlap this one (a class with no end counts as an hour). */
export const clashes = (slots, slot) =>
  slots.filter(other => other.id !== slot.id && other.day === slot.day && toMinutes(other.start) < endMinutes(slot) && toMinutes(slot.start) < endMinutes(other));

/** The weekly grid: the days to show (Monday to Saturday, plus Sunday if a class is on it) and one row per start time. */
export const gridOf = slots => {
  const days = [0, 1, 2, 3, 4, 5];
  if (slots.some(slot => slot.day === 6)) days.push(6);
  const starts = [...new Set(slots.map(slot => slot.start))].sort();
  return {
    days,
    rows: starts.map(start => ({ start, cells: days.map(day => sortSlots(slots.filter(slot => slot.day === day && slot.start === start))) })),
  };
};

/** Does a class name match a subject? Same words, ignoring case, spacing and punctuation, or one inside the other. */
export const matchSubject = (name, subjects) => {
  const clean = text => String(text ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const wanted = clean(name);
  if (!wanted) return null;
  return (
    subjects.find(subject => clean(subject.name) === wanted) ??
    subjects.find(subject => wanted.length >= 4 && (clean(subject.name).includes(wanted) || wanted.includes(clean(subject.name)))) ??
    null
  );
};

/**
 * One week, day by day: { date, allDay: [{ kind, … }], timed: [{ kind, start, end, … }] }.
 * Classes repeat every week; tasks and exams are day tasks on that date; events are imported
 * or Google events (each { uid, title, date, start, end, allDay, location }).
 */
export const weekDays = (state, mondayDate, extraEvents = []) => {
  const events = [...(state.ev ?? []), ...extraEvents];
  return Array.from({ length: 7 }, (_, day) => {
    const date = addDays(mondayDate, day);
    const allDay = [
      ...(state.tasks ?? []).filter(task => task.scope === 'day' && task.date === date).map(task => ({ kind: task.kind === 'exam' ? 'exam' : 'task', task })),
      ...events.filter(event => event.date === date && (event.allDay || !isTime(event.start))).map(event => ({ kind: 'event', event })),
    ];
    const timed = [
      ...(state.slots ?? []).filter(slot => slot.day === day && slot.start).map(slot => ({ kind: 'class', start: slot.start, end: slot.end, slot })),
      ...events.filter(event => event.date === date && !event.allDay && isTime(event.start)).map(event => ({ kind: 'event', start: event.start, end: event.end, event })),
    ].sort((a, b) => a.start.localeCompare(b.start) || (a.kind === 'class' ? -1 : 1));
    return { date, day, allDay, timed };
  });
};

/**
 * Add imported classes and events to the state (inside an edit()). Nothing is added twice:
 * a class or event with a uid already here is skipped, and so is a class at the same day,
 * time and name. Classes are linked to a subject when the name matches.
 * Returns { classes, events, skipped } counts.
 */
export const mergeImport = (state, imported, newId) => {
  const counts = { classes: 0, events: 0, skipped: 0 };
  state.slots ??= [];
  state.ev ??= [];
  const subjects = state.subjects ?? [];
  const knownSlots = new Set(state.slots.map(slot => slot.uid).filter(Boolean));
  const sameClass = (a, b) => a.day === b.day && a.start === b.start && slotTitle(a, subjects).toLowerCase() === slotTitle(b, subjects).toLowerCase();
  for (const item of imported.classes) {
    const subject = matchSubject(item.name, subjects);
    const slot = makeSlot({ ...item, subjectId: subject?.id ?? null, name: subject ? '' : item.name }, newId());
    if (knownSlots.has(slot.uid) || state.slots.some(other => sameClass(other, slot)) || state.slots.length >= MAX_SLOTS) {
      counts.skipped += 1;
      continue;
    }
    state.slots.push(slot);
    knownSlots.add(slot.uid);
    counts.classes += 1;
  }
  const knownEvents = new Set(state.ev.map(event => event.uid));
  for (const event of imported.events) {
    if (knownEvents.has(event.uid)) {
      counts.skipped += 1;
      continue;
    }
    state.ev.push(event);
    knownEvents.add(event.uid);
    counts.events += 1;
  }
  // Keep the list bounded: drop the oldest events first
  if (state.ev.length > MAX_EVENTS) state.ev = [...state.ev].sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX_EVENTS);
  return counts;
};

/** The first date on or after `from` that falls on a weekday (0 = Monday). */
export const firstDayOnOrAfter = (from, day) => addDays(from, (day - dayIndex(from) + 7) % 7);

/**
 * The weekly classes as events for writeIcs(): each starts on its first day on or after `from`
 * and repeats every week until `until`. A class with no end time gets an hour.
 */
export const timetableEvents = (state, from, until) =>
  sortSlots(state.slots ?? [])
    .filter(slot => isTime(slot.start))
    .map(slot => ({
      uid: `${slot.id}@padhai-timetable`,
      title: slotTitle(slot, state.subjects ?? []),
      date: firstDayOnOrAfter(from, slot.day),
      start: slot.start,
      end: slot.end ?? fromMinutes(toMinutes(slot.start) + DEFAULT_LENGTH),
      until,
      location: slot.room,
    }));

const count = (number, one, many) => `${number} ${number === 1 ? one : many}`;

/** The toast after an import: 'Added 18 classes and 4 events, skipped 2 already here or cancelled'. */
export const importSummary = ({ classes, events, skipped }) => {
  if (!classes && !events) return skipped ? 'Nothing new to add. Everything in that file is already here, cancelled or from an earlier term.' : 'That file has no events to add.';
  const added = [classes && count(classes, 'class', 'classes'), events && count(events, 'event', 'events')].filter(Boolean).join(' and ');
  return `Added ${added}${skipped ? `, skipped ${skipped} already here or cancelled` : ''}`;
};
