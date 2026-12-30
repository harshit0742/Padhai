/* ---------- reports: what a week or a term added up to ---------- */
// Pure logic with no DOM access, unit-tested in tests/unit/reports.test.js.
// A week runs Monday to Sunday. A term has no dates of its own, so the term report
// counts everything for the term's subjects, whenever it happened.
import { addDays, weekStart } from './dates.js';
import { averagePercent, creditWeights, evaluate, gpa } from './marks.js';
import { progress } from './chapters.js';

/** The Monday-to-Sunday week holding `day`: { from, to }. */
export const weekOf = day => {
  const from = weekStart(day);
  return { from, to: addDays(from, 6) };
};

const inRange = (date, range) => typeof date === 'string' && (!range || (date >= range.from && date <= range.to));

/** The percentage and grade that count now: the final one once every exam is in, else so far. */
export const standingOf = (subject, schemes) => {
  const scheme = schemes.find(item => item.id === subject.schemeId) ?? schemes[0];
  if (!scheme) return null;
  const result = evaluate(scheme, subject.scores ?? {}, subject.target);
  if (result.error) return null;
  if (result.final !== null) return { percent: result.final, grade: result.finalGrade, final: true };
  if (result.current !== null) return { percent: result.current, grade: result.grade, final: false };
  return null;
};

/** Topics marked Completed, and ticked chapters with no topics, in the range (or all of them). */
const finishedItems = (subject, range) =>
  subject.chapters.flatMap(chapter => {
    const items = chapter.topics.length
      ? chapter.topics.filter(topic => topic.status === 'done').map(topic => ({ title: topic.title, chapter: chapter.title, doneAt: topic.doneAt ?? null }))
      : chapter.done
        ? [{ title: chapter.title, chapter: null, doneAt: chapter.doneAt ?? null }]
        : [];
    return range ? items.filter(item => inRange(item.doneAt, range)) : items;
  });

/** Marks entered in the range, from each subject's `scoreDates`. */
const marksEntered = (subject, scheme, range) =>
  (scheme?.parts ?? [])
    .filter(part => typeof subject.scores?.[part.id] === 'number' && inRange(subject.scoreDates?.[part.id], range))
    .map(part => ({ part: part.name, score: subject.scores[part.id], max: part.max, date: subject.scoreDates[part.id] }));

/**
 * The report for one term. `range` is { from, to } for a week, or null for the whole term.
 * Returns {
 *   range, term,
 *   subjects: [{ id, name, hue, credits, finished, syllabus, focus, tasks, standing }],
 *   topics:   [{ subjectId, title, chapter, doneAt }]   (newest first; dated ones only for a week)
 *   marks:    [{ subjectId, part, score, max, date }]  (a week only)
 *   totals:   { finished, tasks, focus, otherFocus }
 *   overall:  { kind: 'gpa', value } | { kind: 'pct', value } | null
 *   skipped:  [{ id, name }]  (left out of overall: no credits when other subjects have them)
 * }
 */
export const buildReport = (state, termId, range = null) => {
  const term = state.terms.find(item => item.id === termId) ?? state.terms[0];
  const subjects = state.subjects.filter(subject => subject.termId === term?.id);
  const ids = new Set(subjects.map(subject => subject.id));
  const doneTasks = (state.tasks ?? []).filter(task => task.done && task.kind !== 'exam' && (range ? inRange(task.doneAt, range) : ids.has(task.subjectId)));
  const focusLog = (state.focus ?? []).filter(entry => inRange(entry.date, range));

  const { weightOf, skipped } = creditWeights(subjects);
  const rows = subjects.map(subject => {
    const scheme = state.schemes.find(item => item.id === subject.schemeId) ?? state.schemes[0];
    const finished = finishedItems(subject, range);
    return {
      id: subject.id,
      name: subject.name,
      hue: subject.hue,
      credits: weightOf(subject),
      finished: finished.length,
      finishedItems: finished,
      syllabus: progress(subject),
      focus: focusLog.filter(entry => entry.subjectId === subject.id).reduce((sum, entry) => sum + entry.minutes, 0),
      tasks: doneTasks.filter(task => task.subjectId === subject.id).length,
      standing: standingOf(subject, state.schemes),
      marks: range ? marksEntered(subject, scheme, range) : [],
    };
  });

  const topics = rows
    .flatMap(row => row.finishedItems.map(item => ({ subjectId: row.id, ...item })))
    .sort((a, b) => String(b.doneAt ?? '').localeCompare(String(a.doneAt ?? '')));
  const marks = rows.flatMap(row => row.marks.map(mark => ({ subjectId: row.id, ...mark }))).sort((a, b) => b.date.localeCompare(a.date));
  const subjectFocus = rows.reduce((sum, row) => sum + row.focus, 0);
  // A week counts every task and focus minute; a term only those tied to its subjects
  const otherFocus = range ? focusLog.filter(entry => !ids.has(entry.subjectId)).reduce((sum, entry) => sum + entry.minutes, 0) : 0;

  const counted = rows.filter(row => row.standing);
  let overall = null;
  if (term?.kind === 'gpa') {
    const result = gpa(counted.map(row => ({ credits: row.credits, points: row.standing.grade?.points })));
    if (result) overall = { kind: 'gpa', value: result.gpa, count: result.count };
  } else {
    const result = averagePercent(counted.map(row => ({ credits: row.credits, percent: row.standing.percent })));
    if (result) overall = { kind: 'pct', value: result.percent, count: result.count };
  }

  return {
    range,
    term,
    subjects: rows.map(({ finishedItems: _items, marks: _marks, ...row }) => row),
    topics: range ? topics : [],
    marks,
    totals: { finished: topics.length, tasks: doneTasks.length, focus: subjectFocus + otherFocus, otherFocus },
    overall,
    skipped: skipped.map(subject => ({ id: subject.id, name: subject.name })),
  };
};

/**
 * v1's Recent activity: the newest finished topics (and ticked chapters) in the term, and tasks you
 * ticked, by the date they were done. Undated items are left out. [{ date, title, where, kind }]
 */
export const recentActivity = (state, termId, limit = 10) => {
  const subjects = state.subjects.filter(subject => subject.termId === termId);
  const topics = subjects.flatMap(subject =>
    finishedItems(subject, null)
      .filter(item => typeof item.doneAt === 'string')
      .map(item => ({ date: item.doneAt, title: item.title, where: subject.name, kind: 'topic' })),
  );
  const names = new Map(state.subjects.map(subject => [subject.id, subject.name]));
  const tasks = (state.tasks ?? [])
    .filter(task => task.done && typeof task.doneAt === 'string')
    .map(task => ({ date: task.doneAt, title: task.title, where: names.get(task.subjectId) ?? 'Task', kind: task.kind === 'exam' ? 'exam' : 'task' }));
  return [...topics, ...tasks].sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit);
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** '14–20 December 2026', or '28 December 2026 – 3 January 2027' across a month or year. */
export const weekTitle = range => {
  const [fromYear, fromMonth, fromDay] = range.from.split('-').map(Number);
  const [toYear, toMonth, toDay] = range.to.split('-').map(Number);
  if (fromYear !== toYear) return `${fromDay} ${MONTHS[fromMonth - 1]} ${fromYear} – ${toDay} ${MONTHS[toMonth - 1]} ${toYear}`;
  if (fromMonth !== toMonth) return `${fromDay} ${MONTHS[fromMonth - 1]} – ${toDay} ${MONTHS[toMonth - 1]} ${toYear}`;
  return `${fromDay}–${toDay} ${MONTHS[toMonth - 1]} ${toYear}`;
};
