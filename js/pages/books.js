/* ---------- books: textbooks and other reading, with a status each ---------- */
import { esc, illustration, pageLayout } from '../ui.js';
import { S, edit } from '../store.js';
import { BOOK_STATUSES, bookCounts } from '../materials.js';
import { openBookDialog, subjectTag } from '../features/materials-ui.js';

let shownStatus = 'reading';
let picked = false;

const bookRow = (state, book) => `
  <li class="material-row book-row" data-testid="book-row">
    <div class="material-main">
      <span class="material-title">${esc(book.title)}</span>
      <span class="material-meta">${book.author ? `<span>${esc(book.author)}</span>` : ''}${subjectTag(state, book.subjectId)}</span>
    </div>
    <div class="field book-status">
      <label class="sr-only" for="book-status-${esc(book.id)}">Status of ${esc(book.title)}</label>
      <select id="book-status-${esc(book.id)}" data-book-status="${esc(book.id)}">
        ${BOOK_STATUSES.map(item => `<option value="${item.id}"${item.id === book.status ? ' selected' : ''}>${item.label}</option>`).join('')}
      </select>
    </div>
    <button type="button" class="icon-btn" id="book-edit-${esc(book.id)}" data-book-edit="${esc(book.id)}" aria-label="Edit ${esc(book.title)}">
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>
    </button>
  </li>`;

const EMPTY = {
  reading: 'Nothing on the go. Move a book to Reading when you start it.',
  want: 'Books you mean to read, like the textbook a senior recommended.',
  done: 'Books you finish land here.',
};

export default {
  title: 'Books',
  iconName: 'books',
  render: state => {
    const counts = bookCounts(state.books);
    // Until the student picks a list, open on the first one with something in it
    if (!picked) shownStatus = BOOK_STATUSES.find(item => counts[item.id])?.id ?? 'reading';
    const shown = state.books.filter(book => book.status === shownStatus);
    const chips = `
      <div class="chips" role="group" aria-label="Show books">
        ${BOOK_STATUSES.map(item => `<button type="button" class="chip" id="books-${item.id}" data-status="${item.id}" aria-pressed="${item.id === shownStatus}">${item.label} <span class="chip-count">${counts[item.id]}</span></button>`).join('')}
      </div>`;
    const list = !state.books.length
      ? `<section class="card empty-state" data-testid="books-empty">
          ${illustration()}
          <p class="empty-text">Keep track of textbooks and what you’re reading.</p>
        </section>`
      : shown.length
        ? `<ul class="material-list">${shown.map(book => bookRow(state, book)).join('')}</ul>`
        : `<p class="empty-note" data-testid="books-none">${esc(EMPTY[shownStatus])}</p>`;
    return pageLayout(
      {
        title: 'Books',
        iconName: 'books',
        help: 'Textbooks and other reading, each marked Reading, Want to read or Finished.',
        action: { label: 'Add book', id: 'add-book' },
      },
      `<div class="page-toolbar">${chips}</div>${list}`,
    );
  },
  mount: root => {
    root.addEventListener('click', event => {
      const chip = event.target.closest('[data-status]');
      if (chip) {
        shownStatus = chip.dataset.status;
        picked = true;
        window.dispatchEvent(new Event('padhai:redraw'));
        return;
      }
      const editButton = event.target.closest('[data-book-edit]');
      if (editButton) return openBookDialog({ bookId: editButton.dataset.bookEdit });
      if (event.target.closest('[data-action=add-book]')) openBookDialog({ status: shownStatus });
    });
    root.addEventListener('change', event => {
      const id = event.target.dataset?.bookStatus;
      if (!id) return;
      const book = S.books.find(item => item.id === id);
      const status = BOOK_STATUSES.find(item => item.id === event.target.value);
      if (!book || !status) return;
      picked = true;
      edit(state => {
        state.books.find(item => item.id === id).status = status.id;
      }, `Moved ${book.title} to ${status.label}`);
    });
  },
};
