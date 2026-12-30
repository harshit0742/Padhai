/* ---------- focus: pure timer maths and the focus log ---------- */
// No DOM and no clock of its own: every function takes `now` in milliseconds. The timer
// remembers when the session ends (endsAt) rather than counting ticks, so it stays right
// when the tab sleeps in the background or the page reloads mid-session.
import { addDays, ymd } from './dates.js';

export const DEFAULT_FOCUS = { study: 25, studySec: 0, break: 5, chime: true };
// Minutes. A study length also has seconds on top (studySec), and is 1 second at the least
export const STUDY_LIMITS = [0, 120];
export const BREAK_LIMITS = [1, 30];
export const MAX_FOCUS_LOG = 3000;
const MINUTE = 60_000;

const clamp = (value, [low, high], fallback) => {
  const number = Math.round(Number(value));
  return Number.isFinite(number) ? Math.min(high, Math.max(low, number)) : fallback;
};

/** Study and break lengths from saved settings, always within limits. */
export const focusSettings = prefs => {
  const study = clamp(prefs?.focus?.study, STUDY_LIMITS, DEFAULT_FOCUS.study);
  const seconds = study === STUDY_LIMITS[1] ? 0 : clamp(prefs?.focus?.studySec, [0, 59], 0);
  return {
    study,
    studySec: study || seconds ? seconds : 1,
    break: clamp(prefs?.focus?.break, BREAK_LIMITS, DEFAULT_FOCUS.break),
    chime: prefs?.focus?.chime !== false,
  };
};

/** The study length in seconds. */
export const studySeconds = settings => settings.study * 60 + (settings.studySec ?? 0);

/** A length in words: '25 min', '30 sec', '1 min 30 sec'. */
export const lengthText = seconds => {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return [minutes ? `${minutes} min` : '', rest || !minutes ? `${rest} sec` : ''].filter(Boolean).join(' ');
};

const phaseLength = (phase, settings) => (phase === 'study' ? studySeconds(settings) * 1000 : settings.break * MINUTE);

/** A timer waiting to start a study session. */
export const newTimer = (settings, { taskId = null, subjectId = null } = {}) => ({
  phase: 'study',
  status: 'idle',
  length: phaseLength('study', settings),
  left: phaseLength('study', settings),
  endsAt: null,
  taskId,
  subjectId,
});

/** Milliseconds left in the current phase. */
export const remaining = (timer, now) => (timer.status === 'running' ? Math.max(0, timer.endsAt - now) : timer.left);

/** Whole minutes studied so far in this phase (0 during a break). */
export const studiedMinutes = (timer, now) => (timer.phase === 'study' ? Math.floor((timer.length - remaining(timer, now)) / MINUTE) : 0);

export const start = (timer, now) => (timer.status === 'running' ? timer : { ...timer, status: 'running', endsAt: now + timer.left });

export const pause = (timer, now) => (timer.status === 'running' ? { ...timer, status: 'paused', left: remaining(timer, now), endsAt: null } : timer);

const breakAfter = (timer, settings, startsAt) => ({
  ...timer,
  phase: 'break',
  status: 'running',
  length: phaseLength('break', settings),
  left: phaseLength('break', settings),
  endsAt: startsAt + phaseLength('break', settings),
});

const nextStudy = (timer, settings) => newTimer(settings, { taskId: timer.taskId, subjectId: timer.subjectId });

/**
 * Move the timer on to now. A finished study session starts the break by itself; a finished
 * break waits for Start. Works across a long sleep: the break counts from when study ended.
 * Returns { timer, sessions: [{ minutes, seconds, endedAt, taskId, subjectId }] } with the study sessions
 * that ended. `minutes` is whole minutes, so it's 0 for a session under a minute.
 */
export const advance = (timer, now, settings) => {
  const sessions = [];
  let current = timer;
  for (let guard = 0; guard < 3 && current.status === 'running' && current.endsAt <= now; guard++) {
    if (current.phase === 'study') {
      sessions.push({ minutes: Math.floor(current.length / MINUTE), seconds: Math.round(current.length / 1000), endedAt: current.endsAt, taskId: current.taskId, subjectId: current.subjectId });
      current = breakAfter(current, settings, current.endsAt);
    } else current = nextStudy(current, settings);
  }
  return { timer: current, sessions };
};

/**
 * Skip: during study, end the session now (the minutes so far count, if at least one) and
 * start the break; during a break, go back to a study session waiting to start.
 */
export const skip = (timer, now, settings) => {
  if (timer.phase === 'break') return { timer: nextStudy(timer, settings), sessions: [] };
  const minutes = studiedMinutes(timer, now);
  const sessions = minutes >= 1 ? [{ minutes, endedAt: now, taskId: timer.taskId, subjectId: timer.subjectId }] : [];
  return { timer: breakAfter(timer, settings, now), sessions };
};

/** Back to a fresh study session, keeping the chosen task (used when the settings change). */
export const reset = (timer, settings) => nextStudy(timer, settings);

/** '24:59'; minutes past an hour show as '1:05:00'. Seconds round up, so 0:00 shows only at the end. */
export const clock = milliseconds => {
  const total = Math.ceil(Math.max(0, milliseconds) / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
};

/** Read a saved timer (device-only), or null if it's missing or broken. */
export const readTimer = text => {
  try {
    const value = JSON.parse(text);
    const ok =
      value && ['study', 'break'].includes(value.phase) && ['idle', 'running', 'paused'].includes(value.status) &&
      Number.isFinite(value.length) && Number.isFinite(value.left) && (value.status !== 'running' || Number.isFinite(value.endsAt));
    return ok ? value : null;
  } catch {
    return null;
  }
};

/* ---------- the focus log (saved) ---------- */

/** A focus log entry for a finished session. */
export const logEntry = (session, id) => ({
  id,
  date: ymd(new Date(session.endedAt)),
  minutes: Math.max(1, Math.min(600, Math.round(session.minutes))),
  taskId: session.taskId ?? null,
  subjectId: session.subjectId ?? null,
});

/** Add entries to the log (inside an edit()), keeping the newest MAX_FOCUS_LOG. */
export const addToLog = (state, entries) => {
  state.focus = [...(state.focus ?? []), ...entries];
  if (state.focus.length > MAX_FOCUS_LOG) state.focus = state.focus.slice(-MAX_FOCUS_LOG);
};

/** Minutes focused between two dates, inclusive. */
export const minutesBetween = (log, from, to) => (log ?? []).filter(entry => entry.date >= from && entry.date <= to).reduce((sum, entry) => sum + entry.minutes, 0);

export const minutesOn = (log, date) => minutesBetween(log, date, date);

/** Minutes per subject id ('' for none) between two dates. */
export const minutesBySubject = (log, from, to) => {
  const totals = {};
  for (const entry of log ?? []) {
    if (entry.date >= from && entry.date <= to) totals[entry.subjectId ?? ''] = (totals[entry.subjectId ?? ''] ?? 0) + entry.minutes;
  }
  return totals;
};

/** '1 h 20 min', '45 min', '0 min'. */
export const duration = minutes => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours} h${rest ? ` ${rest} min` : ''}` : `${rest} min`;
};

/** The last seven days' minutes, oldest first: [{ date, minutes }]. */
export const lastWeek = (log, today) => Array.from({ length: 7 }, (_, index) => addDays(today, index - 6)).map(date => ({ date, minutes: minutesOn(log, date) }));
