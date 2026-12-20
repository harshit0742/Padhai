/* ---------- habits and journal: pure logic ---------- */
// No DOM. A habit keeps the dates it was done on, newest last, capped so it can't grow forever.
import { addDays } from './dates.js';

export const MAX_HABITS = 12;
export const MAX_HABIT_NAME = 50;
export const MAX_HABIT_DAYS = 400;
export const MAX_JOURNAL_TEXT = 1000;
export const JOURNAL_DAYS = 14;

export const makeHabit = (name, id) => ({ id, name: String(name ?? '').trim().slice(0, MAX_HABIT_NAME), done: [] });

export const isDone = (habit, date) => habit.done.includes(date);

/** Tick or untick a habit for a date (inside an edit()). */
export const toggleHabit = (habit, date, done = !isDone(habit, date)) => {
  const days = new Set(habit.done);
  if (done) days.add(date);
  else days.delete(date);
  habit.done = [...days].sort().slice(-MAX_HABIT_DAYS);
};

/**
 * Days in a row the habit was done, up to today. If today isn't ticked yet, the streak
 * still counts up to yesterday: a day only breaks the streak once it's over.
 */
export const streak = (habit, today) => {
  const days = new Set(habit.done);
  let day = days.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (days.has(day)) {
    count += 1;
    day = addDays(day, -1);
  }
  return count;
};

/** The last seven days, oldest first: [{ date, done }]. */
export const recentDays = (habit, today, count = 7) => Array.from({ length: count }, (_, index) => addDays(today, index - count + 1)).map(date => ({ date, done: isDone(habit, date) }));

/** "5-day streak", "1-day streak" or "" for none. */
export const streakText = count => (count ? `${count}-day streak` : '');

/* ---------- journal ---------- */

export const PROMPTS = {
  intent: 'What is one thing I’d like to give my attention to?',
  grateful: 'What am I grateful for?',
};

/** Save one field of a day's entry (inside an edit()); an empty day is removed. */
export const writeJournal = (state, date, field, text) => {
  state.journal ??= {};
  const entry = { intent: '', grateful: '', ...state.journal[date] };
  delete entry.example; // once the student writes in it, it's theirs
  entry[field] = String(text ?? '').slice(0, MAX_JOURNAL_TEXT);
  if (!entry.intent.trim() && !entry.grateful.trim()) delete state.journal[date];
  else state.journal[date] = entry;
};

/** The last JOURNAL_DAYS days before today that have an entry, newest first: [{ date, intent, grateful }]. */
export const pastEntries = (journal, today) =>
  Array.from({ length: JOURNAL_DAYS }, (_, index) => addDays(today, -index - 1))
    .filter(date => journal?.[date] && (journal[date].intent?.trim() || journal[date].grateful?.trim()))
    .map(date => ({ date, intent: journal[date].intent ?? '', grateful: journal[date].grateful ?? '' }));
