/* ---------- social: handles, sharing choices and the shared card ---------- */
// Pure logic with no DOM or network access, unit-tested in tests/unit/social.test.js.
// The "card" is the small set of numbers a student may share with friends: never notes,
// task names or anything else from their save. Each kind has its own audience (prefs.share),
// and only kinds set to Friends or Everyone are ever sent. The database filters again per viewer.
import { addDays } from './dates.js';
import { buildReport, weekOf } from './reports.js';
import { dueDate, inTab } from './tasks.js';

export const KINDS = [
  { key: 'progress', label: 'Syllabus progress', hint: 'Each subject’s percentage, and topics finished this week' },
  { key: 'streak', label: 'Study streak', hint: 'Days in a row you studied, and focus time this week' },
  { key: 'tasks', label: 'Tasks', hint: 'How many tasks you finished today and this week (not their names)' },
  { key: 'exams', label: 'Upcoming exams', hint: 'Exam names and dates in the next 30 days' },
  { key: 'marks', label: 'Marks', hint: 'Each subject’s percentage and grade so far' },
];
const KEYS = KINDS.map(kind => kind.key);

export const AUDIENCES = [
  { value: 'me', label: 'Only me' },
  { value: 'friends', label: 'Friends' },
  { value: 'everyone', label: 'Everyone' },
];

/** Nothing is shared until the student chooses to. */
export const DEFAULT_SHARE = Object.freeze({ progress: 'me', streak: 'me', tasks: 'me', exams: 'me', marks: 'me' });
/** What the profile form ticks to begin with, in plain view: progress, streak and exams with friends. Marks stay private. */
export const SUGGESTED_SHARE = Object.freeze({ progress: 'friends', streak: 'friends', tasks: 'me', exams: 'friends', marks: 'me' });

/** A sharing choice from a save, with anything unknown turned into Only me. */
export const readShare = raw =>
  Object.fromEntries(KEYS.map(key => [key, AUDIENCES.some(item => item.value === raw?.[key]) ? raw[key] : 'me']));

export const sharesAnything = share => KEYS.some(key => readShare(share)[key] !== 'me');

/** '@Riya_K ' → 'riya_k', the way handles are stored. */
export const cleanHandle = text => String(text ?? '').trim().replace(/^@+/, '').toLowerCase();

/** The problem with a handle, or '' when it's fine. */
export const checkHandle = text => {
  const handle = cleanHandle(text);
  if (!handle) return 'Choose a handle, like riya_k.';
  if (!/^[a-z0-9_]{3,20}$/.test(handle)) return 'A handle has 3 to 20 letters, numbers or _, like riya_k.';
  return '';
};

export const checkName = text => (String(text ?? '').trim() ? '' : 'Type the name your friends know you by.');

const isDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** Every day the student studied: a focus session, a topic finished or a task done. */
export const studyDays = state => {
  const days = new Set();
  for (const entry of state.focus ?? []) if (isDate(entry.date) && entry.minutes > 0) days.add(entry.date);
  for (const task of state.tasks ?? []) if (task.done && isDate(task.doneAt)) days.add(task.doneAt);
  for (const subject of state.subjects ?? []) {
    for (const chapter of subject.chapters ?? []) {
      if (isDate(chapter.doneAt)) days.add(chapter.doneAt);
      for (const topic of chapter.topics ?? []) if (isDate(topic.doneAt)) days.add(topic.doneAt);
    }
  }
  return days;
};

/** Days in a row with some study, up to today. Today not studied yet doesn't break it. */
export const streakOf = (state, today) => {
  const days = studyDays(state);
  let day = days.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (days.has(day) && count < 3650) {
    count += 1;
    day = addDays(day, -1);
  }
  return count;
};

const cut = (text, length) => String(text ?? '').trim().slice(0, length);

/**
 * Everything the student could share, for today. Example data shares nothing: friends
 * would only see made-up numbers. Returns {} or { progress, streak, tasks, exams, marks }.
 */
export const buildCard = (state, today) => {
  if (state.example) return {};
  const term = state.terms?.find(item => item.id === state.prefs?.termId) ?? state.terms?.[0];
  if (!term) return {};
  const week = buildReport(state, term.id, weekOf(today));
  const subjectName = id => state.subjects.find(subject => subject.id === id)?.name ?? '';
  const tasks = (state.tasks ?? []).filter(task => task.kind !== 'exam');
  const last = addDays(today, 30);
  return {
    progress: {
      term: cut(term.name, 60),
      subjects: week.subjects.slice(0, 12).map(row => ({ name: cut(row.name, 60), hue: row.hue ?? 0, pct: row.syllabus.percent })),
      topicsWeek: week.totals.finished,
    },
    streak: { days: streakOf(state, today), focusWeek: week.totals.focus },
    tasks: {
      doneToday: tasks.filter(task => task.done && task.doneAt === today).length,
      doneWeek: week.totals.tasks,
      openToday: tasks.filter(task => !task.done && inTab(task, 'today', today)).length,
    },
    exams: (state.tasks ?? [])
      .filter(task => task.kind === 'exam' && !task.done && dueDate(task) >= today && dueDate(task) <= last)
      .sort((a, b) => dueDate(a).localeCompare(dueDate(b)))
      .slice(0, 8)
      .map(task => ({ title: cut(task.title, 80), date: dueDate(task), subject: cut(subjectName(task.subjectId), 60) })),
    marks: {
      subjects: week.subjects
        .filter(row => row.standing)
        .slice(0, 12)
        .map(row => ({ name: cut(row.name, 60), pct: Math.round(row.standing.percent * 10) / 10, grade: cut(row.standing.grade?.letter ?? '', 4) })),
      overall: week.overall ? { kind: week.overall.kind, value: Math.round(week.overall.value * 100) / 100 } : null,
    },
  };
};

/**
 * The part of a card someone may see. who: 'friend' (Friends and Everyone kinds) or
 * 'everyone' (Everyone kinds only). Also what gets sent: only kinds that aren't Only me.
 */
export const visibleTo = (card, share, who = 'friend') => {
  const choice = readShare(share);
  const allowed = who === 'everyone' ? ['everyone'] : ['friends', 'everyone'];
  return Object.fromEntries(KEYS.filter(key => card?.[key] !== undefined && allowed.includes(choice[key])).map(key => [key, card[key]]));
};

// ---- Reading someone else's card: it came from outside, so check every value ----

const whole = (value, max) => (Number.isFinite(Number(value)) ? Math.min(max, Math.max(0, Math.round(Number(value)))) : 0);
const number = (value, max) => (Number.isFinite(Number(value)) ? Math.min(max, Math.max(0, Number(value))) : 0);
const list = (value, max) => (Array.isArray(value) ? value.filter(item => item && typeof item === 'object').slice(0, max) : []);
const object = value => (value && typeof value === 'object' && !Array.isArray(value) ? value : null);

/** A friend's card with every value checked and capped. Kinds that are missing or broken are left out. */
export const readCard = raw => {
  const card = {};
  const progress = object(raw?.progress);
  if (progress) {
    card.progress = {
      term: cut(progress.term, 60),
      subjects: list(progress.subjects, 12).map(item => ({ name: cut(item.name, 60), hue: whole(item.hue, 5), pct: whole(item.pct, 100) })),
      topicsWeek: whole(progress.topicsWeek, 9999),
    };
  }
  const streak = object(raw?.streak);
  if (streak) card.streak = { days: whole(streak.days, 3650), focusWeek: whole(streak.focusWeek, 10080) };
  const tasks = object(raw?.tasks);
  if (tasks) card.tasks = { doneToday: whole(tasks.doneToday, 999), doneWeek: whole(tasks.doneWeek, 9999), openToday: whole(tasks.openToday, 999) };
  if (Array.isArray(raw?.exams)) {
    card.exams = list(raw.exams, 8)
      .filter(item => isDate(item.date))
      .map(item => ({ title: cut(item.title, 80), date: item.date, subject: cut(item.subject, 60) }));
  }
  const marks = object(raw?.marks);
  if (marks) {
    const overall = object(marks.overall);
    card.marks = {
      subjects: list(marks.subjects, 12).map(item => ({ name: cut(item.name, 60), pct: number(item.pct, 100), grade: cut(item.grade, 4) })),
      overall: overall && ['gpa', 'pct'].includes(overall.kind) ? { kind: overall.kind, value: number(overall.value, overall.kind === 'gpa' ? 10 : 100) } : null,
    };
  }
  return card;
};

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** 'just now', '5 min ago', '3 h ago', 'yesterday', '4 days ago' for an ISO time. '' if unknown. */
export const ago = (iso, now = Date.now()) => {
  const time = Date.parse(iso ?? '');
  if (!Number.isFinite(time)) return '';
  const minutes = Math.max(0, Math.floor((now - time) / 60000));
  if (minutes < 2) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
};

/** One line for a friend in the list: '5-day streak · 3 topics this week'. */
export const summaryLine = card => {
  const parts = [];
  if (card.streak) parts.push(card.streak.days ? `${card.streak.days}-day streak` : 'No streak yet');
  if (card.progress) parts.push(`${plural(card.progress.topicsWeek, 'topic')} this week`);
  if (card.tasks) parts.push(`${plural(card.tasks.doneToday, 'task')} done today`);
  if (!parts.length && card.exams) parts.push(card.exams.length ? `${plural(card.exams.length, 'exam')} coming up` : 'No exams coming up');
  if (!parts.length && card.marks) parts.push('Shares marks');
  return parts.join(' · ');
};

/** A steady colour (0–5) for someone's avatar, from their id, so it's the same on every page. */
export const avatarHue = id => {
  let sum = 0;
  for (const char of String(id ?? '')) sum = (sum + char.charCodeAt(0)) % 997;
  return sum % 6;
};

/** The first letter of a name for an avatar, or S for a student with no name. */
export const initialOf = name => (String(name ?? '').trim().charAt(0) || 'S').toUpperCase();

/** The average syllabus percent across the subjects someone shares, or null if they share none. */
export const syllabusAverage = card => {
  const subjects = card?.progress?.subjects ?? [];
  if (!subjects.length) return null;
  return Math.round(subjects.reduce((sum, item) => sum + item.pct, 0) / subjects.length);
};

/* ---------- Cheers: one of five kind messages for a friend or groupmate, once a day ---------- */
// The server stores only the message's number, so nobody can send their own words.
export const CHEERS = Object.freeze(['👏 Nice work', '🌱 Steady progress', '☕ Enjoy a well-earned break', '💛 Rooting for you', '✨ You’ve got this']);
export const CHEER_HINT = 'One each day, so it always feels kind.';
export const cheerText = msg => CHEERS[msg] ?? '';

const isUuid = value => typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value);

/** Cheers from the server, checked: known messages only, short names, newest first, at most 20. */
export const readCheers = raw =>
  (Array.isArray(raw) ? raw : [])
    .filter(item => item && isUuid(item.id) && Number.isInteger(item.msg) && cheerText(item.msg) && Number.isFinite(Date.parse(item.at ?? '')))
    .map(item => ({ id: item.id, name: String(item.name ?? '').slice(0, 40), handle: String(item.handle ?? '').slice(0, 20), msg: item.msg, at: item.at }))
    .sort((x, y) => Date.parse(y.at) - Date.parse(x.at))
    .slice(0, 20);
