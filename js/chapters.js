/* ---------- chapters: topic statuses, syllabus progress, reading pasted chapters ---------- */
// Pure logic with no DOM access, unit-tested in tests/unit/chapters.test.js.

export const STATUSES = [
  { id: 'todo', label: 'Not started' },
  { id: 'doing', label: 'In progress' },
  { id: 'done', label: 'Completed' },
  { id: 'revise', label: 'Revision needed' },
];

export const DIFFICULTIES = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Hard' },
];

export const statusLabel = id => STATUSES.find(status => status.id === id)?.label ?? 'Not started';

// Limits for one paste, so a huge accidental paste can't flood the save
export const MAX_TITLE = 120;
export const MAX_CHAPTERS = 60;
export const MAX_TOPICS = 80;

/**
 * How much of a subject's syllabus is finished. Each topic counts once; a chapter with
 * no topics counts as one item, finished when the chapter is ticked.
 * Only "Completed" counts as done ("Revision needed" means it still needs work).
 */
export const progress = subject => {
  let done = 0;
  let total = 0;
  for (const chapter of subject?.chapters ?? []) {
    const topics = chapter.topics ?? [];
    if (!topics.length) {
      total += 1;
      if (chapter.done) done += 1;
      continue;
    }
    for (const topic of topics) {
      total += 1;
      if (topic.status === 'done') done += 1;
    }
  }
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
};

export const makeTopic = (id, title) => ({ id, title, status: 'todo', due: null, difficulty: null, notes: '', doneAt: null });
export const makeChapter = (id, title) => ({ id, title, done: false, doneAt: null, topics: [] });

/**
 * The changes for a new status: Completed records today as `doneAt` (kept if it was already
 * Completed), and any other status clears it.
 */
export const statusChanges = (topic, status, today) => ({
  status,
  doneAt: status !== 'done' ? null : topic.status === 'done' && topic.doneAt ? topic.doneAt : today,
});

/** Tick or untick a chapter with no topics, recording the day it was ticked. */
export const chapterChanges = (done, today) => ({ done, doneAt: done ? today : null });

// A bullet at the start of a line: - – • or *
const BULLET = /^[-–•*]\s*/;
const clean = text => text.replace(BULLET, '').replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE);

/**
 * Read pasted chapters: one chapter per line, and a line starting with "-" is a topic
 * of the chapter above it. Topics before any chapter go into a "General" chapter.
 * `makeId` gives each new chapter and topic its id.
 * Returns { chapters, topicCount, skipped } where skipped counts lines over the limits.
 */
export const parseChapters = (text, makeId) => {
  const chapters = [];
  let topicCount = 0;
  let skipped = 0;
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const line = rawLine.trim();
    const title = clean(line);
    if (!title) continue;
    if (BULLET.test(line)) {
      if (!chapters.length) chapters.push(makeChapter(makeId(), 'General'));
      const chapter = chapters[chapters.length - 1];
      if (chapter.topics.length >= MAX_TOPICS) {
        skipped += 1;
        continue;
      }
      chapter.topics.push(makeTopic(makeId(), title));
      topicCount += 1;
    } else {
      if (chapters.length >= MAX_CHAPTERS) {
        skipped += 1;
        continue;
      }
      chapters.push(makeChapter(makeId(), title));
    }
  }
  return { chapters, topicCount, skipped };
};

/** Read pasted topics: one per line, bullets optional. Returns { topics, skipped }. */
export const parseTopics = (text, makeId, room = MAX_TOPICS) => {
  const topics = [];
  let skipped = 0;
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const title = clean(rawLine.trim());
    if (!title) continue;
    if (topics.length >= room) skipped += 1;
    else topics.push(makeTopic(makeId(), title));
  }
  return { topics, skipped };
};

/** Move list[index] by `step` places (-1 up, +1 down). Returns false when it can't move. */
export const move = (list, index, step) => {
  const target = index + step;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return false;
  const [item] = list.splice(index, 1);
  list.splice(target, 0, item);
  return true;
};
