/* ---------- reminders: which deadlines to remind about, and when the card shows ---------- */
// No DOM and no storage: the device-only reminder state is passed in.
import { addDays } from './dates.js';
import { deadlines } from './tasks.js';

export const WINDOWS = [1, 3, 7, 14, 30];
export const MAX_MUTED = 300;

/** A fresh device-only reminder state. */
export const emptyLocal = () => ({ gotIt: null, snoozedUntil: 0, muted: [] });

/** Read the device-only state from its JSON, repairing anything odd. */
export const readLocal = text => {
  try {
    const value = JSON.parse(text ?? 'null') ?? {};
    return {
      gotIt: /^\d{4}-\d{2}-\d{2}$/.test(value.gotIt ?? '') ? value.gotIt : null,
      snoozedUntil: Number.isFinite(value.snoozedUntil) ? value.snoozedUntil : 0,
      muted: Array.isArray(value.muted) ? value.muted.filter(id => typeof id === 'string').slice(-MAX_MUTED) : [],
    };
  } catch {
    return emptyLocal();
  }
};

/**
 * What to remind about, soonest first (overdue first of all): exams, starred tasks,
 * tasks due today or tomorrow, and topics due, within the look-ahead window. Muted items are left out.
 */
export const reminderItems = (state, { today, local = emptyLocal() }) => {
  const settings = state.prefs?.reminders ?? { on: true, days: 3, kinds: { exams: true, tasks: true, topics: true } };
  if (!settings.on) return [];
  const tomorrow = addDays(today, 1);
  const muted = new Set(local.muted);
  return deadlines(state, { today, days: settings.days, kinds: settings.kinds }).filter(
    item => !muted.has(item.id) && (item.type !== 'task' || item.overdue || item.star > 0 || item.date <= tomorrow),
  );
};

/** Should the card open by itself when the app starts? Not after Got it today, while snoozed, or with nothing to say. */
export const shouldOpen = (items, { today, now, local = emptyLocal() }) =>
  items.length > 0 && local.gotIt !== today && now >= local.snoozedUntil;

/** How long Remind me later waits. */
export const SNOOZE_MS = 3 * 60 * 60 * 1000;
