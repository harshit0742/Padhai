/* ---------- template-updates: what's new in a template since you added it (pure, no DOM) ----------
   A subject added from a template remembers it in `from`:
     { id, at, name, subject, marks, chapters: { print: chapterId }, topics: 'print print …' }
   id is a ready-made template's id ('jee-main') or a published one's code ('K7MQ2XRP'), and at says
   which version. A print is a short fingerprint of a title, so remembering a syllabus takes little room.
   chapters says which of the student's chapters each one became ('' if they left it out), so a renamed
   chapter is still found and a deleted one isn't offered again.
   Updating only ever adds chapters and topics. It never removes, renames, moves or unticks anything. */
import { makeChapter, makeTopic, parseChapters } from './chapters.js';
import { schemePrint } from './templates.js';

const CODE = /^[A-Z0-9]{8}$/;
const ID = /^(?:[A-Z0-9]{8}|[a-z0-9][a-z0-9-]{1,39})$/;
const PRINT = /^[0-9a-z]{1,11}$/;
const MAX_CHAPTER_PRINTS = 600;
const MAX_TOPIC_PRINTS = 12_000;

/** Is this the code of a published template, rather than a ready-made one's id? */
export const isCode = id => CODE.test(id);

const plain = text => String(text ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

/** A 53-bit fingerprint (cyrb53) in letters and digits. Not a secret, only a short way to compare. */
const print = text => {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let at = 0; at < text.length; at += 1) {
    const code = text.charCodeAt(at);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
};
const chapterPrint = title => print(plain(title));
const topicPrint = (chapter, title) => print(`${chapter}\n${plain(title)}`);
const marksPrint = (template, subject) => print(schemePrint(template.schemes.find(scheme => scheme.id === subject.schemeId)) ?? '');

/** A subject's `from` rebuilt from known fields (a save can come from a backup), or null. */
export const readFrom = raw => {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !ID.test(raw.id)) return null;
  const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
  const chapters = raw.chapters && typeof raw.chapters === 'object' ? Object.entries(raw.chapters) : [];
  return {
    id: raw.id,
    at: text(raw.at, 40),
    name: text(raw.name, 60) || 'Template',
    subject: text(raw.subject, 80),
    marks: text(raw.marks, 11),
    chapters: Object.fromEntries(chapters.filter(([key, id]) => PRINT.test(key) && typeof id === 'string').slice(0, MAX_CHAPTER_PRINTS).map(([key, id]) => [key, id.slice(0, 40)])),
    topics: text(raw.topics, MAX_TOPIC_PRINTS * 12).split(' ').filter(item => PRINT.test(item)).slice(0, MAX_TOPIC_PRINTS).join(' '),
  };
};

/** The template's chapters for one subject: [{ title, print, topics: [title] }], each title once. */
const chaptersOf = subject => {
  const found = new Map();
  for (const chapter of parseChapters(subject.chapters, () => '').chapters) {
    const key = chapterPrint(chapter.title);
    if (!found.has(key)) found.set(key, { title: chapter.title, print: key, topics: new Map() });
    for (const topic of chapter.topics) if (!found.get(key).topics.has(plain(topic.title))) found.get(key).topics.set(plain(topic.title), topic.title);
  }
  return [...found.values()].map(chapter => ({ ...chapter, topics: [...chapter.topics.values()] }));
};

/** `from` for this version of the template. `ids` holds the student's chapter id for each print. */
const stamp = (source, template, latest, ids, before = null) => {
  const chapters = chaptersOf(latest);
  const topics = new Set(before?.topics.split(' ').filter(Boolean));
  for (const chapter of chapters) for (const topic of chapter.topics) topics.add(topicPrint(chapter.print, topic));
  return readFrom({
    id: source.id, at: source.at, name: source.name ?? template.name, subject: latest.name, marks: marksPrint(template, latest),
    chapters: { ...before?.chapters, ...Object.fromEntries(chapters.map(chapter => [chapter.print, ids.get(chapter.print) ?? ''])) },
    topics: [...topics].join(' '),
  });
};

/** Remember where subjects just added came from. `picked` are their places in the template, in the same order. */
export const rememberSource = (subjects, template, picked, source) => {
  const chosen = template.subjects.filter((subject, index) => picked.includes(index));
  subjects.forEach((subject, index) => {
    const ids = new Map();
    for (const chapter of subject.chapters) if (!ids.has(chapterPrint(chapter.title))) ids.set(chapterPrint(chapter.title), chapter.id);
    subject.from = stamp(source, template, chosen[index], ids);
  });
};

/** The same subject in the newest version: by name, or the one sharing at least half its chapters. */
const latestOf = (from, template) => {
  const same = template.subjects.find(subject => plain(subject.name) === plain(from.subject));
  if (same) return same;
  const had = Object.keys(from.chapters);
  const [best] = template.subjects
    .map(subject => ({ subject, shared: chaptersOf(subject).filter(chapter => chapter.print in from.chapters).length }))
    .sort((a, b) => b.shared - a.shared);
  return had.length && best?.shared * 2 >= had.length ? best.subject : null;
};

/**
 * Every chapter of the newest version beside the student's own:
 * { title, print, topics, home (their chapter), gone (they left it out or deleted it), add: [new topics] }
 */
const compare = (subject, latest) => {
  const { from } = subject;
  const had = new Set(from.topics.split(' '));
  const now = chaptersOf(latest);
  const nowPrints = new Set(now.map(chapter => chapter.print));
  const dropped = Object.keys(from.chapters).filter(key => !nowPrints.has(key));
  const stillThere = new Set(now.flatMap(chapter => chapter.topics.map(topic => topicPrint(chapter.print, topic))));
  const byTitle = title => subject.chapters.find(chapter => plain(chapter.title) === plain(title));
  return now.map(chapter => {
    // A chapter the author renamed: its old name is gone, and it held at least half of these topics
    const renamed = chapter.print in from.chapters || !chapter.topics.length
      ? null
      : dropped.find(key => chapter.topics.filter(topic => had.has(topicPrint(key, topic))).length * 2 >= chapter.topics.length);
    const known = chapter.print in from.chapters ? chapter.print : renamed;
    const home = (known && subject.chapters.find(item => item.id === from.chapters[known])) || byTitle(chapter.title);
    const own = new Set((home?.topics ?? []).map(topic => plain(topic.title)));
    // The author moved it here from another chapter, where the student already has it
    const moved = topic => Object.keys(from.chapters).some(key => key !== known && had.has(topicPrint(key, topic)) && !stillThere.has(topicPrint(key, topic)));
    const add = chapter.topics.filter(topic => !own.has(plain(topic)) && !(known && had.has(topicPrint(known, topic))) && !moved(topic));
    return { ...chapter, home, gone: Boolean(known) && !home, add };
  });
};
// Worth offering: new topics, or a whole new chapter (unless all its topics only moved there)
const isNew = row => !row.gone && (row.add.length > 0 || (!row.home && !row.topics.length));

/**
 * What a newer version of a template would add to these subjects:
 * [{ subjectId, subject, marksChanged, items: [{ key, title, chapter (true for a whole new one), topics }] }]
 * Only subjects with something to add are listed.
 */
export const updatesFor = (subjects, template, id) =>
  subjects.filter(subject => subject.from?.id === id).flatMap(subject => {
    const latest = latestOf(subject.from, template);
    if (!latest) return [];
    const items = compare(subject, latest).filter(isNew).map(row => ({ key: `${subject.id} ${row.print}`, title: row.home?.title ?? row.title, chapter: !row.home, topics: row.add }));
    return items.length ? [{ subjectId: subject.id, subject: subject.name, marksChanged: marksPrint(template, latest) !== subject.from.marks, items }] : [];
  });

/** Put new items in a list where the template has them: after the nearest earlier one that's there. */
const weave = (own, rows, match, make) => {
  let after = -1;
  let started = false;
  const later = rows.some(row => match(row) >= 0);
  for (const row of rows) {
    const at = match(row);
    if (at >= 0) {
      after = at;
      started = true;
      continue;
    }
    const item = make(row);
    if (!item) continue;
    after = started || later ? after + 1 : own.length;
    started = true;
    own.splice(after, 0, item);
  }
};

/**
 * Add the picked items (their keys) to the subjects, and remember this version for all of them, so
 * what was left out isn't offered again. With nothing picked, it only skips the update.
 * Returns how many chapters and topics were added.
 */
export const applyUpdate = (state, template, { source, subjectIds, picked, makeId }) => {
  const count = { chapters: 0, topics: 0 };
  for (const subject of state.subjects) {
    if (!subjectIds.includes(subject.id) || subject.from?.id !== source.id) continue;
    const latest = latestOf(subject.from, template);
    if (!latest) continue;
    const rows = compare(subject, latest);
    const wanted = row => isNew(row) && picked.includes(`${subject.id} ${row.print}`);
    const newTopic = title => {
      count.topics += 1;
      return makeTopic(makeId(), title);
    };
    for (const row of rows.filter(item => item.home && wanted(item))) {
      weave(row.home.topics, row.topics, title => row.home.topics.findIndex(topic => plain(topic.title) === plain(title)), title => (row.add.includes(title) ? newTopic(title) : null));
    }
    const ids = new Map(rows.filter(row => row.home).map(row => [row.print, row.home.id]));
    weave(subject.chapters, rows, row => subject.chapters.findIndex(chapter => chapter.id === ids.get(row.print)), row => {
      if (row.home || !wanted(row)) return null;
      count.chapters += 1;
      const chapter = { ...makeChapter(makeId(), row.title), topics: row.add.map(newTopic) };
      ids.set(row.print, chapter.id);
      return chapter;
    });
    subject.from = stamp(source, template, latest, ids, subject.from);
  }
  return count;
};
