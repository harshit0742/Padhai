/* ---------- search: what Ctrl K finds ----------
   Pure logic with no DOM access, unit-tested in tests/unit/search.test.js.
   Every word typed must appear somewhere in an item's title or its line underneath. */

const KIND_LABELS = { subject: 'Subject', topic: 'Topic', chapter: 'Chapter', task: 'Task', exam: 'Exam', note: 'Note', link: 'Link', book: 'Book', card: 'Flashcard', page: 'Page' };
export const kindLabel = kind => KIND_LABELS[kind] ?? 'Item';

const words = text =>
  String(text ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/\s+/)
    .filter(Boolean);

/** Everything worth finding: [{ kind, title, sub, href }]. `pages` is [{ route, title }] for page names. */
export const searchIndex = (state, pages = []) => {
  const subjectName = new Map(state.subjects.map(subject => [subject.id, subject.name]));
  const items = [];
  for (const page of pages) items.push({ kind: 'page', title: page.title, sub: '', href: `#${page.route}` });
  for (const subject of state.subjects) {
    items.push({ kind: 'subject', title: subject.name, sub: '', href: `#subject/${subject.id}` });
    for (const chapter of subject.chapters ?? []) {
      items.push({ kind: 'chapter', title: chapter.title, sub: subject.name, href: `#subject/${subject.id}` });
      for (const topic of chapter.topics ?? []) {
        items.push({ kind: 'topic', title: topic.title, sub: `${subject.name} · ${chapter.title}`, href: `#topic/${subject.id}/${topic.id}`, text: topic.notes });
      }
    }
  }
  for (const task of state.tasks ?? []) {
    items.push({ kind: task.kind === 'exam' ? 'exam' : 'task', title: task.title, sub: subjectName.get(task.subjectId) ?? '', href: '#tasks', id: task.id });
  }
  for (const note of state.notes ?? []) {
    items.push({ kind: 'note', title: note.title || String(note.body ?? '').trim().split('\n')[0].slice(0, 60) || 'Untitled note', sub: subjectName.get(note.subjectId) ?? '', href: `#note/${note.id}`, text: note.body });
  }
  for (const link of state.res ?? []) items.push({ kind: 'link', title: link.title, sub: subjectName.get(link.subjectId) ?? '', href: link.url, external: true });
  for (const book of state.books ?? []) items.push({ kind: 'book', title: book.title, sub: book.author ?? '', href: '#books' });
  for (const card of state.cards ?? []) items.push({ kind: 'card', title: card.front, sub: subjectName.get(card.subjectId) ?? '', href: '#flashcards' });
  return items.filter(item => item.title);
};

/**
 * The items matching `query`, best first: a title that starts with the query, then a title that
 * contains every word, then a match in the line underneath or the item's own text (note bodies,
 * topic notes). Capped at `limit`.
 */
export const searchItems = (items, query, limit = 20) => {
  const wanted = words(query);
  if (!wanted.length) return [];
  const phrase = wanted.join(' ');
  const scored = [];
  for (const item of items) {
    const title = words(item.title).join(' ');
    const rest = `${words(item.sub).join(' ')} ${words(item.text).join(' ')}`;
    if (!wanted.every(word => title.includes(word) || rest.includes(word))) continue;
    const score = title.startsWith(phrase) ? 0 : wanted.every(word => title.includes(word)) ? 1 : 2;
    scored.push({ item, score });
  }
  return scored
    .sort((a, b) => a.score - b.score || a.item.title.length - b.item.title.length)
    .slice(0, limit)
    .map(entry => entry.item);
};
