/* ---------- notes: notes for each subject, plus every topic's notes in one place ---------- */
import { esc, illustration, pageLayout } from '../ui.js';
import { nice } from '../dates.js';
import { excerpt, noteTitle } from '../materials.js';
import { currentTerm, termSelect } from '../features/terms.js';
import { matchesSubject, openNoteDialog, subjectFilter, subjectTag, validFilter } from '../features/materials-ui.js';

let filter = 'all';

const noteCard = (state, note) => `
  <li class="note-card" data-testid="note-card">
    <a class="note-link" href="#note/${esc(note.id)}">
      <span class="material-title">${esc(noteTitle(note))}</span>
      ${excerpt(note) ? `<span class="note-excerpt">${esc(excerpt(note))}</span>` : ''}
      <span class="material-meta"><span>Edited ${esc(nice(note.updated))}</span>${subjectTag(state, note.subjectId)}</span>
    </a>
  </li>`;

/** Topics in this term that have notes, as links to the topic page. */
const topicNotes = (state, chosen) => {
  const term = currentTerm(state);
  const rows = [];
  for (const subject of state.subjects.filter(item => item.termId === term.id && (chosen === 'all' || item.id === chosen))) {
    for (const chapter of subject.chapters) {
      for (const topic of chapter.topics) {
        if (topic.notes?.trim()) rows.push({ subject, chapter, topic });
      }
    }
  }
  if (!rows.length || chosen === 'none') return '';
  return `
    <section class="material-section" aria-labelledby="topic-notes-heading">
      <h2 class="section-label" id="topic-notes-heading">Notes on topics <span class="count">${rows.length}</span></h2>
      <ul class="note-grid">${rows
        .map(
          ({ subject, chapter, topic }) => `
          <li class="note-card" data-testid="topic-note">
            <a class="note-link" href="#topic/${esc(subject.id)}/${esc(topic.id)}">
              <span class="material-title">${esc(topic.title)}</span>
              <span class="note-excerpt">${esc(topic.notes.replace(/\s+/g, ' ').trim().slice(0, 140))}</span>
              <span class="material-meta"><span>${esc(chapter.title)}</span>${subjectTag(state, subject.id)}</span>
            </a>
          </li>`,
        )
        .join('')}</ul>
    </section>`;
};

export default {
  title: 'Notes',
  iconName: 'notes',
  render: state => {
    filter = validFilter(state, filter);
    const notes = state.notes.filter(note => matchesSubject(note, filter)).sort((a, b) => b.updated.localeCompare(a.updated));
    const topics = topicNotes(state, filter);
    const list = notes.length
      ? `<section class="material-section" aria-labelledby="notes-heading">
          <h2 class="section-label" id="notes-heading">Your notes <span class="count">${notes.length}</span></h2>
          <ul class="note-grid">${notes.map(note => noteCard(state, note)).join('')}</ul>
        </section>`
      : topics
        ? ''
        : `<section class="card empty-state" data-testid="notes-empty">
            ${illustration()}
            <p class="empty-text">Keep notes next to the subject they belong to.</p>
          </section>`;
    return pageLayout(
      {
        title: 'Notes',
        iconName: 'notes',
        tools: state.terms.length > 1 ? termSelect(state) : '',
        help: 'Notes for each subject, plus the notes you’ve written on topics. Everything saves by itself.',
        action: { label: 'New note', id: 'add-note' },
      },
      `<div class="page-toolbar">${subjectFilter(state, 'notes-filter', filter)}</div>${list}${topics}`,
    );
  },
  mount: root => {
    root.addEventListener('click', event => {
      if (event.target.closest('[data-action=add-note]')) openNoteDialog({ subjectId: filter === 'all' || filter === 'none' ? null : filter });
    });
    root.addEventListener('change', event => {
      if (event.target.id !== 'notes-filter') return;
      filter = event.target.value;
      window.dispatchEvent(new Event('padhai:redraw'));
    });
  },
};
