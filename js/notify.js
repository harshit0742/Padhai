/* ---------- notify: when a task's reminder time comes, and news from friends for the bell ---------- */
// Pure: no DOM, no storage. The time (`now`, a Date) and the device-only records are passed in.
// A task can have a reminder time (`remind`, 'HH:MM') on the day it's due. Each reminder fires
// once per device: its key includes the date and time, so moving the task re-arms it.
import { niceTime } from './timetable.js';
import { cheerText } from './social.js';
import { readRemind } from './tasks.js';

// A reminder missed while Padhai was closed still shows if it was this recent; older ones
// would only be noise (the bell and Home still list the task)
export const LATE_MS = 2 * 60 * 60 * 1000;
export const MAX_NOTIFIED = 300;
const KEEP_MS = 3 * 24 * 60 * 60 * 1000;

const isTime = value => readRemind(value) !== null;
const isDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value ?? '');

/** When a task's reminder goes off, as a local Date, or null (no time, done, or not a one-day task). */
export const reminderMoment = task => {
  if (!task || task.done || !isTime(task.remind) || !isDate(task.date) || (task.scope ?? 'day') !== 'day') return null;
  const [year, month, day] = task.date.split('-').map(Number);
  const [hour, minute] = task.remind.split(':').map(Number);
  return new Date(year, month - 1, day, hour, minute);
};

/** The key that marks a reminder as shown on this device. */
export const reminderKey = task => `${task.id}@${task.date}T${task.remind}`;

/** Read the device-only list of reminders already shown, dropping old and odd entries. */
export const readNotified = (raw, now = new Date()) =>
  (Array.isArray(raw) ? raw : [])
    .filter(item => item && typeof item.key === 'string' && Number.isFinite(item.at) && now.getTime() - item.at < KEEP_MS)
    .slice(-MAX_NOTIFIED);

/** Tasks whose reminder time has come (within LATE_MS) and that weren't shown yet, soonest first. */
export const dueReminders = (state, now, notified = []) => {
  const shown = new Set(notified.map(item => item.key));
  return (state.tasks ?? [])
    .map(task => ({ task, at: reminderMoment(task) }))
    .filter(({ task, at }) => at && at <= now && now - at < LATE_MS && !shown.has(reminderKey(task)))
    .sort((a, b) => a.at - b.at)
    .map(({ task }) => task);
};

/**
 * Reminders that a save just set for a time already past (say 7:30 pm, set at 8 pm). They're
 * marked as shown so they don't go off the moment you press Save. `before` holds the keys
 * from before the save.
 */
export const passedOnSave = (state, now, before) =>
  (state.tasks ?? []).filter(task => {
    const at = reminderMoment(task);
    return at && at <= now && !before.has(reminderKey(task));
  });

/** Every reminder key in the state, to compare before and after a save. */
export const reminderKeys = state => new Set((state.tasks ?? []).filter(reminderMoment).map(reminderKey));

/** What the notification says for a task. */
export const reminderText = (task, state) => {
  const subject = (state.subjects ?? []).find(item => item.id === task.subjectId);
  const what = task.kind === 'exam' ? 'Exam' : 'Reminder';
  return {
    title: task.title,
    body: [`${what} for ${niceTime(task.remind)}`, subject?.name].filter(Boolean).join(' · '),
    line: `${what}: ${task.title} at ${niceTime(task.remind)}`,
    tag: `padhai-${task.id}`,
    url: '#tasks',
  };
};

/**
 * Cheers and nudges newer than `seenAt` (an ISO time or null), newest first, for the bell:
 * [{ kind: 'cheer' | 'nudge', key, name, text, at, url }].
 */
export const newsItems = ({ cheers = [], pokes = [] } = {}, seenAt = null) => {
  const seen = Date.parse(seenAt ?? '') || 0;
  const items = [
    ...cheers.map(item => ({ kind: 'cheer', key: `cheer-${item.id}-${item.at}`, name: item.name, text: `${item.name} cheered for you: ${cheerText(item.msg)}`, at: item.at, url: '#friends' })),
    ...pokes.map(item => ({ kind: 'nudge', key: `nudge-${item.gid}-${item.handle}-${item.at}`, name: item.name, text: `${item.name} nudged you in ${item.group}`, at: item.at, url: `#group/${item.gid}` })),
  ];
  return items.filter(item => (Date.parse(item.at ?? '') || 0) > seen).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
};

/** The newest time among news items, to remember as seen. */
export const newestAt = items => {
  const times = items.map(item => Date.parse(item.at ?? '')).filter(Number.isFinite);
  return times.length ? new Date(Math.max(...times)).toISOString() : null;
};
