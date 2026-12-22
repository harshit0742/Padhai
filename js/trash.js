/* ---------- trash: Recently deleted, as v1 had it ---------- */
// Pure logic with no DOM, unit-tested in tests/unit/trash.test.js.
// After a "Deleted …" edit, store.js compares the state before and after and files whatever
// vanished here for 30 days. Each entry keeps the whole item, so Restore puts it back as it was.
import { daysBetween } from './dates.js';
import { noteTitle } from './materials.js';
import { slotTitle } from './timetable.js';

export const KEEP_DAYS = 30;
export const MAX_ITEMS = 100;
// The trash travels with the synced save, so it stays small
export const MAX_CHARS = 60_000;

// The top-level lists that can be deleted from, with the name each kind shows
const LISTS = {
  subjects: { kind: 'Subject', name: item => item.name },
  terms: { kind: 'Term', name: item => item.name },
  schemes: { kind: 'Grading scheme', name: item => item.name },
  tasks: { kind: item => (item.kind === 'exam' ? 'Exam' : 'Task'), name: item => item.title },
  notes: { kind: 'Note', name: item => noteTitle({ title: item.title ?? '', body: item.body ?? '' }) },
  res: { kind: 'Link', name: item => item.title },
  books: { kind: 'Book', name: item => item.title },
  cards: { kind: 'Flashcard', name: item => item.front },
  slots: { kind: 'Class', name: (item, state) => slotTitle(item, state.subjects ?? []) },
  habits: { kind: 'Habit', name: item => item.name },
};

/** Example items (fixed ex- ids) while the example is on show. Once kept as yours, they count. */
const isExample = (item, state) => state.example === true && String(item?.id ?? '').startsWith('ex-');

const label = text => String(text ?? '').trim().slice(0, 80) || 'Untitled';

/**
 * What vanished between `before` and `after`, as trash entries dated `today`.
 * Example items are skipped while the example is on show. A deleted subject is one entry with its chapters inside; chapters and topics deleted from
 * a subject that's still there are entries of their own. `makeId` gives each entry an id.
 */
export const vanished = (before, after, today, makeId) => {
  const entries = [];
  const add = (list, item, index, name, kind, parent = {}) => {
    if (isExample(item, before)) return;
    entries.push({ id: makeId(), at: today, list, kind, name: label(name), index, ...parent, item: structuredClone(item) });
  };
  for (const [list, how] of Object.entries(LISTS)) {
    const left = new Set((after[list] ?? []).map(item => item.id));
    (before[list] ?? []).forEach((item, index) => {
      if (left.has(item.id)) return;
      add(list, item, index, how.name(item, before), typeof how.kind === 'function' ? how.kind(item) : how.kind);
    });
  }
  // Chapters and topics, inside subjects that are still there
  for (const subject of before.subjects ?? []) {
    const now = (after.subjects ?? []).find(item => item.id === subject.id);
    if (!now) continue;
    (subject.chapters ?? []).forEach((chapter, index) => {
      const nowChapter = now.chapters?.find(item => item.id === chapter.id);
      if (!nowChapter) return add('chapters', chapter, index, chapter.title, 'Chapter', { subjectId: subject.id, subjectName: label(subject.name) });
      const left = new Set((nowChapter.topics ?? []).map(item => item.id));
      (chapter.topics ?? []).forEach((topic, topicIndex) => {
        if (!left.has(topic.id)) add('topics', topic, topicIndex, topic.title, 'Topic', { subjectId: subject.id, subjectName: label(subject.name), chapterId: chapter.id, chapterName: label(chapter.title) });
      });
    });
  }
  return entries;
};

/** Drop entries older than 30 days, keep the newest 100, and keep the whole list under the size cap. */
export const tidy = (trash, today) => {
  const kept = (Array.isArray(trash) ? trash : []).filter(entry => entry && daysBetween(entry.at, today) < KEEP_DAYS).slice(0, MAX_ITEMS);
  while (kept.length && JSON.stringify(kept).length > MAX_CHARS) kept.pop();
  return kept;
};

/** File new entries at the front of the trash (newest first), tidied. */
export const fileAway = (trash, entries, today) => tidy([...entries, ...(trash ?? [])], today);

/** Where an entry came from, for chapters and topics: 'Maths' or 'Maths · Unit 2'. */
export const whereFrom = entry => [entry.subjectName, entry.chapterName].filter(Boolean).join(' · ');

/** "12 days left", or "Last day" for an entry. */
export const daysLeft = (entry, today) => {
  const left = KEEP_DAYS - daysBetween(entry.at, today);
  if (left <= 1) return 'Last day';
  return `${left} days left`;
};

const putBack = (list, item, index) => {
  if (list.some(existing => existing.id === item.id)) return;
  list.splice(Math.min(Math.max(index ?? list.length, 0), list.length), 0, item);
};

/**
 * Put an entry back where it came from (inside an edit()). Returns '' when it worked, or a
 * sentence saying what to restore first. A subject whose term is gone joins `termId`; an
 * item whose subject is gone stays, without a subject.
 */
export const restoreEntry = (state, entryId, termId) => {
  const entry = (state.trash ?? []).find(item => item.id === entryId);
  if (!entry) return 'That item is no longer in Recently deleted.';
  const item = structuredClone(entry.item);
  if (entry.list === 'chapters' || entry.list === 'topics') {
    const subject = state.subjects.find(found => found.id === entry.subjectId);
    if (!subject) return `Restore the subject ${entry.subjectName ?? ''} first.`.replace('  ', ' ');
    if (entry.list === 'chapters') putBack(subject.chapters, item, entry.index);
    else {
      const chapter = subject.chapters.find(found => found.id === entry.chapterId);
      if (!chapter) return `Restore the chapter ${entry.chapterName ?? ''} first.`.replace('  ', ' ');
      putBack(chapter.topics, item, entry.index);
    }
  } else {
    if (!Array.isArray(state[entry.list])) return 'That item can’t be restored.';
    if (entry.list === 'subjects') {
      if (!state.terms.some(term => term.id === item.termId)) item.termId = termId ?? state.terms[0]?.id;
      if (!state.schemes.some(scheme => scheme.id === item.schemeId)) item.schemeId = state.schemes[0]?.id ?? null;
    } else if ('subjectId' in item && item.subjectId && !state.subjects.some(subject => subject.id === item.subjectId)) {
      item.subjectId = null;
    }
    putBack(state[entry.list], item, entry.index);
  }
  state.trash = state.trash.filter(found => found.id !== entryId);
  return '';
};

/** Check a saved trash list (migration 13, a backup or another device): only well-formed entries. */
export const readTrash = raw =>
  (Array.isArray(raw) ? raw : [])
    .filter(entry => entry && typeof entry.id === 'string' && typeof entry.list === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entry.at ?? '') && entry.item && typeof entry.item === 'object' && typeof entry.item.id === 'string')
    .slice(0, MAX_ITEMS);
