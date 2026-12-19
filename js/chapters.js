/* ---------- chapters: topic statuses and syllabus progress ---------- */
// Pure logic with no DOM access, unit-tested in tests/unit/chapters.test.js.
// Phase 1 step B adds parsing of pasted chapters here.

export const STATUSES = [
  { id: 'todo', label: 'Not started' },
  { id: 'doing', label: 'In progress' },
  { id: 'done', label: 'Completed' },
  { id: 'revise', label: 'Revision needed' },
];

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
