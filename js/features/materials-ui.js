/* ---------- materials-ui: dialogs and rows for flashcards, notes, links and books ---------- */
// Shared by the Flashcards, Notes, Resources and Books pages and the subject page.
import { S, edit, newId } from '../store.js';
import { keepDraft } from './drafts.js';
import { dialog, esc, field, fieldError } from '../ui.js';
import { today } from '../dates.js';
import { currentTerm } from './terms.js';
import { hueOf } from '../pages/subjects.js';
import { MAX_CARDS, MAX_SIDE, checkCard, makeCard } from '../cards.js';
import {
  BOOK_STATUSES, MAX_BOOKS, MAX_BOOK_TEXT, MAX_NOTES, MAX_NOTE_TITLE, MAX_RESOURCES, MAX_RESOURCE_TITLE, RESOURCE_KINDS,
  checkBook, checkResource, hostOf, makeBook, makeNote, makeResource, noteTitle,
} from '../materials.js';

/** Options for a subject <select>: this term's subjects (plus the chosen one), and none. */
export const subjectOptions = (state, chosenId, noneLabel = 'No subject') => {
  const term = currentTerm(state);
  const subjects = state.subjects.filter(subject => subject.termId === term.id || subject.id === chosenId);
  return `<option value="">${esc(noneLabel)}</option>${subjects
    .map(subject => `<option value="${esc(subject.id)}"${subject.id === chosenId ? ' selected' : ''}>${esc(subject.name)}</option>`)
    .join('')}`;
};

/** A subject filter <select> for a page toolbar. 'all' and 'none' are the two extra choices. */
export const subjectFilter = (state, id, chosen) => {
  const term = currentTerm(state);
  const subjects = state.subjects.filter(subject => subject.termId === term.id);
  return `
    <div class="field page-filter">
      <label for="${id}">Subject</label>
      <select id="${id}" data-filter>
        <option value="all"${chosen === 'all' ? ' selected' : ''}>All subjects</option>
        ${subjects.map(subject => `<option value="${esc(subject.id)}"${chosen === subject.id ? ' selected' : ''}>${esc(subject.name)}</option>`).join('')}
        <option value="none"${chosen === 'none' ? ' selected' : ''}>No subject</option>
      </select>
    </div>`;
};

/** Keep a page's subject filter valid if the subject was deleted. */
export const validFilter = (state, chosen) => (chosen === 'all' || chosen === 'none' || state.subjects.some(subject => subject.id === chosen) ? chosen : 'all');

export const matchesSubject = (item, chosen) => chosen === 'all' || (chosen === 'none' ? !item.subjectId : item.subjectId === chosen);

/** A subject's name with its colour dot, or ''. */
export const subjectTag = (state, subjectId) => {
  const subject = state.subjects.find(item => item.id === subjectId);
  return subject ? `<span class="task-subject" style="--dot: var(--h${hueOf(subject)})"><span class="subject-dot" aria-hidden="true"></span>${esc(subject.name)}</span>` : '';
};

const subjectField = (id, chosenId) => `
  <div class="field">
    <label for="${id}">Subject</label>
    <select id="${id}" name="subjectId">${subjectOptions(S, chosenId)}</select>
  </div>`;

const textArea = ({ id, name, label, value, max, rows = 3, placeholder = '' }) => `
  <div class="field">
    <label for="${id}">${esc(label)}</label>
    <textarea id="${id}" name="${name}" rows="${rows}" maxlength="${max}" placeholder="${esc(placeholder)}">${esc(value)}</textarea>
    <p class="field-error" id="${id}-error" hidden></p>
  </div>`;

const errorFor = (errors, name) => errors.find(error => error.field === name)?.message ?? '';

/* ---------- flashcards ---------- */

export const openCardDialog = ({ cardId, subjectId = null } = {}) => {
  const existing = S.cards.find(card => card.id === cardId);
  const start = existing ?? { front: '', back: '', subjectId };
  dialog({
    title: existing ? 'Edit card' : 'Add card',
    submitLabel: existing ? 'Save' : 'Add card',
    deleteLabel: 'Delete card',
    body: `
      ${subjectField('card-subject', start.subjectId)}
      ${textArea({ id: 'card-front', name: 'front', label: 'Front', value: start.front, max: MAX_SIDE, placeholder: 'Rank of a matrix' })}
      ${textArea({ id: 'card-back', name: 'back', label: 'Back', value: start.back, max: MAX_SIDE, placeholder: 'The largest number of linearly independent rows' })}`,
    onSubmit: form => {
      const values = { subjectId: form.elements.subjectId.value, front: form.elements.front.value, back: form.elements.back.value };
      const card = makeCard({ ...existing, ...values }, existing?.id ?? newId(), today());
      const errors = checkCard(card);
      if ([fieldError(form, 'front', errorFor(errors, 'front')), fieldError(form, 'back', errorFor(errors, 'back'))].includes(false)) return false;
      if (existing) {
        edit(state => {
          state.cards[state.cards.findIndex(item => item.id === existing.id)] = card;
        }, 'Saved');
        return;
      }
      if (S.cards.length >= MAX_CARDS) {
        fieldError(form, 'front', `You have ${MAX_CARDS} cards, the most Padhai keeps. Delete some you know well to add more.`);
        return false;
      }
      edit(state => {
        state.cards.push(card);
      }, 'Added a card');
    },
    onDelete: existing
      ? () => {
          edit(state => {
            state.cards = state.cards.filter(item => item.id !== existing.id);
          }, 'Deleted a card');
        }
      : null,
  });
};

/* ---------- notes ---------- */

/** Ask for a title and subject, make the note, then open it to write. */
export const openNoteDialog = ({ subjectId = null } = {}) => {
  let draft = null;
  return dialog({
    title: 'Add note',
    submitLabel: 'Add note',
    body: `
      ${field({ id: 'note-new-title', name: 'title', label: 'Title', attrs: `maxlength="${MAX_NOTE_TITLE}" placeholder="Rank and systems of equations"` })}
      ${subjectField('note-new-subject', subjectId)}`,
    // What was typed is kept as a draft on this device; a subject chosen by the page wins over it
    mount: form => {
      draft = keepDraft(form, 'note', { names: ['title', 'subjectId'], keep: subjectId ? ['subjectId'] : [] });
    },
    onSubmit: form => {
      const note = makeNote({ title: form.elements.title.value, subjectId: form.elements.subjectId.value }, newId(), today());
      if (!fieldError(form, 'title', note.title ? '' : 'Give the note a title.')) return false;
      if (S.notes.length >= MAX_NOTES) {
        fieldError(form, 'title', `You have ${MAX_NOTES} notes, the most Padhai keeps. Join a few short ones together to make room.`);
        return false;
      }
      draft?.saved();
      edit(state => {
        state.notes.push(note);
      }, `Added ${note.title}`);
      location.hash = `#note/${note.id}`;
    },
  });
};

export const noteRow = (state, note) => `
  <li class="material-row" data-testid="note-row">
    <a class="material-title" href="#note/${esc(note.id)}">${esc(noteTitle(note))}</a>
    <span class="material-meta">${subjectTag(state, note.subjectId)}</span>
  </li>`;

/* ---------- resources ---------- */

export const openResourceDialog = ({ resourceId, subjectId = null } = {}) => {
  const existing = S.res.find(item => item.id === resourceId);
  const start = existing ?? { url: '', title: '', subjectId, kind: '' };
  dialog({
    title: existing ? 'Edit link' : 'Add link',
    submitLabel: existing ? 'Save' : 'Add link',
    deleteLabel: 'Delete link',
    body: `
      ${field({ id: 'res-url', name: 'url', label: 'Link', type: 'url', value: start.url, attrs: 'placeholder="https://www.youtube.com/watch?v=…" inputmode="url"' })}
      ${field({ id: 'res-title', name: 'title', label: 'Title (optional)', value: start.title, attrs: `maxlength="${MAX_RESOURCE_TITLE}" placeholder="Rank of a matrix, explained"` })}
      ${subjectField('res-subject', start.subjectId)}
      <div class="field">
        <label for="res-kind">Kind</label>
        <select id="res-kind" name="kind">
          <option value=""${existing ? '' : ' selected'}>Work it out from the link</option>
          ${RESOURCE_KINDS.map(kind => `<option value="${kind.id}"${existing?.kind === kind.id ? ' selected' : ''}>${kind.label}</option>`).join('')}
        </select>
      </div>`,
    onSubmit: form => {
      const typed = form.elements.url.value;
      const resource = makeResource({ url: typed, title: form.elements.title.value, subjectId: form.elements.subjectId.value, kind: form.elements.kind.value }, existing?.id ?? newId());
      if (!fieldError(form, 'url', errorFor(checkResource(resource, typed), 'url'))) return false;
      if (existing) {
        edit(state => {
          state.res[state.res.findIndex(item => item.id === existing.id)] = resource;
        }, 'Saved');
        return;
      }
      if (S.res.length >= MAX_RESOURCES) {
        fieldError(form, 'url', `You have ${MAX_RESOURCES} links, the most Padhai keeps. Delete a few old ones to add more.`);
        return false;
      }
      edit(state => {
        state.res.push(resource);
      }, `Added ${resource.title}`);
    },
    onDelete: existing
      ? () => {
          edit(state => {
            state.res = state.res.filter(item => item.id !== existing.id);
          }, `Deleted ${existing.title}`);
        }
      : null,
  });
};

const kindLabel = id => RESOURCE_KINDS.find(kind => kind.id === id)?.label ?? 'Link';

export const resourceRow = (state, resource, { edit: editable = true } = {}) => `
  <li class="material-row resource-row" data-testid="resource-row">
    <span class="badge resource-kind">${esc(kindLabel(resource.kind))}</span>
    <div class="material-main">
      <a class="material-title" href="${esc(resource.url)}" target="_blank" rel="noopener noreferrer">${esc(resource.title)}<span class="sr-only"> (opens in a new tab)</span></a>
      <span class="material-meta"><span>${esc(hostOf(resource.url))}</span>${subjectTag(state, resource.subjectId)}</span>
    </div>
    ${editable ? `<button type="button" class="icon-btn" id="res-edit-${esc(resource.id)}" data-res-edit="${esc(resource.id)}" aria-label="Edit ${esc(resource.title)}"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg></button>` : ''}
  </li>`;

/* ---------- books ---------- */

export const openBookDialog = ({ bookId, status = 'want' } = {}) => {
  const existing = S.books.find(item => item.id === bookId);
  const start = existing ?? { title: '', author: '', subjectId: null, status, pages: null, page: 0 };
  dialog({
    title: existing ? 'Edit book' : 'Add book',
    submitLabel: existing ? 'Save' : 'Add book',
    deleteLabel: 'Delete book',
    body: `
      ${field({ id: 'book-title', name: 'title', label: 'Title', value: start.title, attrs: `maxlength="${MAX_BOOK_TEXT}" placeholder="Higher Engineering Mathematics"` })}
      ${field({ id: 'book-author', name: 'author', label: 'Author (optional)', value: start.author, attrs: `maxlength="${MAX_BOOK_TEXT}" placeholder="B. S. Grewal"` })}
      ${subjectField('book-subject', start.subjectId)}
      <div class="field">
        <label for="book-status">Status</label>
        <select id="book-status" name="status">${BOOK_STATUSES.map(item => `<option value="${item.id}"${item.id === start.status ? ' selected' : ''}>${item.label}</option>`).join('')}</select>
      </div>
      <div class="field-row">
        ${field({ id: 'book-page', name: 'page', label: 'Page you’re on', type: 'number', value: start.page || '', attrs: 'min="0" step="1" inputmode="numeric" placeholder="0"' })}
        ${field({ id: 'book-pages', name: 'pages', label: 'Pages in all (optional)', type: 'number', value: start.pages ?? '', attrs: 'min="1" step="1" inputmode="numeric"' })}
      </div>`,
    onSubmit: form => {
      const book = makeBook(Object.fromEntries(['title', 'author', 'subjectId', 'status', 'page', 'pages'].map(name => [name, form.elements[name].value])), existing?.id ?? newId());
      if (!fieldError(form, 'title', errorFor(checkBook(book), 'title'))) return false;
      if (existing) {
        edit(state => {
          state.books[state.books.findIndex(item => item.id === existing.id)] = book;
        }, 'Saved');
        return;
      }
      if (S.books.length >= MAX_BOOKS) {
        fieldError(form, 'title', `You have ${MAX_BOOKS} books, the most Padhai keeps.`);
        return false;
      }
      edit(state => {
        state.books.push(book);
      }, `Added ${book.title}`);
    },
    onDelete: existing
      ? () => {
          edit(state => {
            state.books = state.books.filter(item => item.id !== existing.id);
          }, `Deleted ${existing.title}`);
        }
      : null,
  });
};

/** Edit buttons for links inside a page root. */
export const bindResources = root =>
  root.addEventListener('click', event => {
    const button = event.target.closest('[data-res-edit]');
    if (button) openResourceDialog({ resourceId: button.dataset.resEdit });
  });
