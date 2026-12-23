/* ---------- tasks: pure task logic (ranges, overdue, repeats, sorting, deadlines) ---------- */
// No DOM. Every date is a local 'YYYY-MM-DD' string from dates.js, and "today" is always
// passed in, so tests can use any date.
import { addDays, parseYmd, weekStart, ymd } from './dates.js';
import { readOrder } from './order.js';

export const SCOPES = ['day', 'week', 'month'];
export const KINDS = ['task', 'exam'];
export const REPEATS = ['none', 'daily', 'weekly'];
export const TABS = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This week' },
  { id: 'month', label: 'This month' },
];
export const MAX_TASK_TITLE = 120;
export const MAX_TASKS = 3000;
export const MAX_STARS = 3;

export const monthStart = date => `${date.slice(0, 8)}01`;
export const monthEnd = date => {
  const first = parseYmd(monthStart(date));
  return ymd(new Date(first.getFullYear(), first.getMonth() + 1, 0));
};

/** The first and last day a task covers: one day, its Monday–Sunday week, or its month. */
export const taskRange = task => {
  if (task.scope === 'week') {
    const start = weekStart(task.date);
    return { start, end: addDays(start, 6) };
  }
  if (task.scope === 'month') return { start: monthStart(task.date), end: monthEnd(task.date) };
  return { start: task.date, end: task.date };
};

/** The last day a task can be done on time. */
export const dueDate = task => taskRange(task).end;

export const isOverdue = (task, today) => !task.done && dueDate(task) < today;

/** The days each tab covers. */
export const tabRange = (tab, today) => {
  if (tab === 'week') return taskRange({ scope: 'week', date: today });
  if (tab === 'month') return taskRange({ scope: 'month', date: today });
  return { start: today, end: today };
};

// Today shows day tasks; This week adds week tasks; This month shows all three
const TAB_SCOPES = { today: ['day'], week: ['day', 'week'], month: ['day', 'week', 'month'] };

/**
 * Does a task belong in a tab? Tasks whose days overlap the tab's days, plus every
 * overdue task (so nothing slips away unseen). Done tasks stay in the tab they were due in.
 */
export const inTab = (task, tab, today) => {
  if (!TAB_SCOPES[tab]?.includes(task.scope)) return false;
  if (isOverdue(task, today)) return true;
  const range = tabRange(tab, today);
  const own = taskRange(task);
  return own.start <= range.end && own.end >= range.start;
};

/** Order for a list: overdue first, then the ones you arranged by hand, then by due date, starred before plain, exams before tasks; done last. */
export const sortTasks = (tasks, today) =>
  [...tasks].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (a.done) return String(b.doneAt ?? '').localeCompare(String(a.doneAt ?? ''));
    const overdue = Number(isOverdue(b, today)) - Number(isOverdue(a, today));
    if (overdue) return overdue;
    // Tasks you arranged by hand come first, in your order; the rest follow by date
    const placed = (a.order ?? Infinity) - (b.order ?? Infinity);
    if (placed) return placed;
    const due = dueDate(a).localeCompare(dueDate(b));
    if (due) return due;
    if ((b.star ?? 0) !== (a.star ?? 0)) return (b.star ?? 0) - (a.star ?? 0);
    if (a.kind !== b.kind) return a.kind === 'exam' ? -1 : 1;
    return a.title.localeCompare(b.title);
  });

/**
 * The next copy of a repeating day task, dated on or after today, or null if it doesn't repeat.
 * A daily task finished late comes back today, not on a day that's already gone.
 */
export const nextRepeat = (task, today, id) => {
  if (task.scope !== 'day' || !['daily', 'weekly'].includes(task.repeat)) return null;
  const step = task.repeat === 'daily' ? 1 : 7;
  let date = addDays(task.date, step);
  while (date < today) date = addDays(date, step);
  return { ...task, id, date, done: false, doneAt: null, series: task.series ?? task.id };
};

/**
 * Tick a task off (or back on) inside an edit(). Ticking a repeating task adds its next copy,
 * unless that copy already exists, so ticking, unticking and ticking again adds only one.
 * Returns the copy that was added, if any.
 */
export const setDone = (tasks, taskId, done, { today, newId }) => {
  const task = tasks.find(item => item.id === taskId);
  if (!task) return null;
  task.done = done;
  task.doneAt = done ? today : null;
  if (!done) return null;
  const next = nextRepeat(task, today, newId());
  if (!next || tasks.some(item => (item.series ?? item.id) === next.series && item.date === next.date)) return null;
  task.series = next.series;
  tasks.push(next);
  return next;
};

/** "Move to tomorrow": an overdue task becomes a day task for tomorrow. Nothing else changes. */
export const moveToTomorrow = (task, today) => ({ ...task, scope: 'day', date: addDays(today, 1) });

/** v1's Move to today: every overdue task that isn't done becomes a task for today. Others are untouched. */
export const carryToToday = (tasks, today) => tasks.map(task => (!task.done && isOverdue(task, today) ? { ...task, scope: 'day', date: today } : task));

/** A clean task from form values (title trimmed and capped, unknown values replaced). */
/** A task's reminder time as stored: 'HH:MM' (00:00 to 23:59), or null for no reminder. */
export const readRemind = value => (/^([01]\d|2[0-3]):[0-5]\d$/.test(value ?? '') ? value : null);

export const makeTask = (values, id) => {
  const kind = KINDS.includes(values.kind) ? values.kind : 'task';
  // An exam happens on one day
  const scope = kind === 'exam' ? 'day' : SCOPES.includes(values.scope) ? values.scope : 'day';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(values.date ?? '') ? values.date : null;
  return {
    id,
    title: String(values.title ?? '').trim().slice(0, MAX_TASK_TITLE),
    subjectId: values.subjectId || null,
    scope,
    date: date && scope !== 'day' ? taskRange({ scope, date }).start : date,
    kind,
    star: Math.min(MAX_STARS, Math.max(0, Math.round(Number(values.star) || 0))),
    repeat: scope === 'day' && REPEATS.includes(values.repeat) && values.repeat !== 'none' ? values.repeat : null,
    // A reminder time only makes sense on one day
    remind: scope === 'day' ? readRemind(values.remind) : null,
    done: Boolean(values.done),
    doneAt: values.done ? values.doneAt ?? null : null,
    series: values.series ?? null,
    // Where you dragged it in a list (1, 2, 3…), or null to follow the automatic order
    order: readOrder(values.order),
  };
};

/** Problems with a task from the form: [{ field, message }]. */
export const checkTask = task => {
  const errors = [];
  if (!task.title) errors.push({ field: 'title', message: 'Give the task a name.' });
  if (!task.date) errors.push({ field: 'date', message: 'Pick a date.' });
  return errors;
};

/**
 * Everything due from today up to `days` days ahead, soonest first, for Home and reminders:
 * exams, unfinished tasks and topics with a due date that aren't done.
 * Overdue tasks are included first. Returns [{ type: 'exam' | 'task' | 'topic', id, title, date, star, subjectId, overdue, topicPath? }].
 */
export const deadlines = (state, { today, days = 7, kinds = { exams: true, tasks: true, topics: true } } = {}) => {
  const last = addDays(today, days);
  const items = [];
  for (const task of state.tasks ?? []) {
    if (task.done) continue;
    const due = dueDate(task);
    const overdue = due < today;
    if (!overdue && due > last) continue;
    if (task.kind === 'exam' ? !kinds.exams : !kinds.tasks) continue;
    items.push({ type: task.kind === 'exam' ? 'exam' : 'task', id: task.id, title: task.title, date: due, star: task.star ?? 0, subjectId: task.subjectId, overdue });
  }
  if (kinds.topics) {
    for (const subject of state.subjects ?? []) {
      for (const chapter of subject.chapters ?? []) {
        for (const topic of chapter.topics ?? []) {
          if (!topic.due || topic.status === 'done' || topic.due < today || topic.due > last) continue;
          items.push({ type: 'topic', id: topic.id, title: topic.title, date: topic.due, star: 0, subjectId: subject.id, overdue: false, topicPath: `${subject.id}/${topic.id}` });
        }
      }
    }
  }
  const rank = { exam: 0, task: 1, topic: 2 };
  return items.sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.date.localeCompare(b.date) || rank[a.type] - rank[b.type] || b.star - a.star || a.title.localeCompare(b.title));
};
