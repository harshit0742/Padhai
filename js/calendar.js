/* ---------- calendar: pure month-grid maths and what's on each day ---------- */
// No DOM. Dates are local 'YYYY-MM-DD' strings.
import { addDays, parseYmd, weekStart, ymd } from './dates.js';
import { monthEnd, monthStart } from './tasks.js';

/** The weeks of a month grid, Monday first: whole weeks from the week of the 1st to the week of the last day. */
export const monthGrid = date => {
  const first = weekStart(monthStart(date));
  const lastDay = monthEnd(date);
  const weeks = [];
  for (let start = first; start <= lastDay; start = addDays(start, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, index) => addDays(start, index)));
  }
  return weeks;
};

/** The 1st of the month before or after. */
export const shiftMonth = (date, months) => {
  const day = parseYmd(monthStart(date));
  return ymd(new Date(day.getFullYear(), day.getMonth() + months, 1));
};

/**
 * What's on each day between start and end: day tasks and exams on their date, topics on
 * their due date, and calendar events (imported ones in state.ev, plus any passed in).
 * Returns { 'YYYY-MM-DD': { tasks: [task], topics: [{ subject, topic }], events: [event] } }.
 * Week and month tasks don't belong to one day, so they stay on the Tasks page.
 */
export const itemsByDay = (state, start, end, extraEvents = []) => {
  const days = {};
  const dayOf = date => (days[date] ??= { tasks: [], topics: [], events: [] });
  for (const task of state.tasks ?? []) {
    if (task.scope === 'day' && task.date >= start && task.date <= end) dayOf(task.date).tasks.push(task);
  }
  for (const subject of state.subjects ?? []) {
    for (const chapter of subject.chapters ?? []) {
      for (const topic of chapter.topics ?? []) {
        if (topic.due && topic.due >= start && topic.due <= end) dayOf(topic.due).topics.push({ subject, topic });
      }
    }
  }
  for (const event of [...(state.ev ?? []), ...extraEvents]) {
    if (event.date >= start && event.date <= end) dayOf(event.date).events.push(event);
  }
  // Events in time order, all-day ones first
  for (const day of Object.values(days)) day.events.sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  return days;
};
