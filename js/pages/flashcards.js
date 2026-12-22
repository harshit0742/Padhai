/* ---------- flashcards: cards by subject, and a few minutes of review a day ---------- */
import { esc, illustration, pageLayout } from '../ui.js';
import { today } from '../dates.js';
import { S, edit } from '../store.js';
import { answer, dueCards, dueText, matches, review, startQueue } from '../cards.js';
import { openCardDialog, subjectFilter, subjectTag, validFilter } from '../features/materials-ui.js';

// The view, not saved data: the subject filter, the review in progress and whether the card is turned over
let filter = 'all';
let queue = null;
let flipped = false;

const redraw = () => window.dispatchEvent(new Event('padhai:redraw'));
const focus = id => document.getElementById(id)?.focus();

const reviewCard = (state, day) => {
  if (queue && !queue.ids.length) {
    return `
      <section class="card review-card" aria-labelledby="review-heading" data-testid="review">
        <h2 class="section-label" id="review-heading">Review done</h2>
        <p class="review-done" id="review-done" tabindex="-1">${queue.total} card${queue.total === 1 ? '' : 's'} reviewed. Nice work. The ones you knew come back in a few days.</p>
        <button type="button" class="btn" id="review-close" data-review="close">Back to my cards</button>
      </section>`;
  }
  if (queue) {
    const card = state.cards.find(item => item.id === queue.ids[0]);
    if (!card) {
      queue = { ...queue, ids: queue.ids.slice(1) };
      return reviewCard(state, day);
    }
    return `
      <section class="card review-card" aria-labelledby="review-heading" data-testid="review">
        <div class="section-head">
          <h2 class="section-label" id="review-heading">Review</h2>
          <span class="home-note" id="review-progress">${queue.done} of ${queue.total} known</span>
        </div>
        <div class="review-face${flipped ? ' is-flipped' : ''}">
          <p class="review-side-label">${flipped ? 'Answer' : 'Question'}</p>
          <p class="review-front" data-testid="review-front">${esc(card.front)}</p>
          ${flipped ? `<p class="review-back" data-testid="review-back">${esc(card.back)}</p>` : ''}
          <span class="review-subject">${subjectTag(state, card.subjectId)}</span>
        </div>
        <div class="review-actions" aria-live="polite">
          ${flipped
            ? `<button type="button" class="btn" id="review-again" data-review="again">Again</button>
               <button type="button" class="btn" id="review-knew" data-review="knew">Knew it</button>`
            : '<button type="button" class="btn" id="review-flip" data-review="flip">Show answer</button>'}
          <button type="button" class="link-btn" id="review-stop" data-review="stop">Stop for now</button>
        </div>
        <p class="field-hint">Keys: Space shows the answer, then 1 for Again or 2 for Knew it.</p>
      </section>`;
  }
  const due = dueCards(state.cards, day, filter);
  return `
    <section class="card review-card" aria-labelledby="review-heading" data-testid="review">
      <h2 class="section-label" id="review-heading">Today’s review</h2>
      ${due.length
        ? `<p class="review-summary">${due.length} card${due.length === 1 ? ' is' : 's are'} due. A few minutes now saves an hour before the exam.</p>
           <button type="button" class="btn" id="review-start" data-review="start">Start review (${due.length})</button>`
        : `<p class="review-summary" data-testid="review-nothing">${state.cards.some(card => matches(card, filter)) ? 'Nothing due today. Cards you knew come back in a few days.' : 'Add a few cards, then review them here.'}</p>`}
    </section>`;
};

const cardRow = (state, card, day) => `
  <li class="material-row card-row" data-testid="card-row">
    <div class="material-main">
      <span class="material-title">${esc(card.front)}</span>
      <span class="card-back-preview">${esc(card.back)}</span>
      <span class="material-meta"><span>${esc(dueText(card, day))}</span>${subjectTag(state, card.subjectId)}</span>
    </div>
    <button type="button" class="icon-btn" id="card-edit-${esc(card.id)}" data-card-edit="${esc(card.id)}" aria-label="Edit card: ${esc(card.front)}">
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>
    </button>
  </li>`;

const act = action => {
  const day = today();
  if (action === 'start') {
    queue = startQueue(dueCards(S.cards, day, filter));
    flipped = false;
    redraw();
    focus('review-flip');
  } else if (action === 'flip' && queue && !flipped) {
    flipped = true;
    redraw();
    focus('review-knew');
  } else if ((action === 'knew' || action === 'again') && queue && flipped) {
    const knew = action === 'knew';
    const id = queue.ids[0];
    queue = answer(queue, knew);
    flipped = false;
    edit(state => {
      const index = state.cards.findIndex(card => card.id === id);
      if (index >= 0) state.cards[index] = review(state.cards[index], knew, day);
    });
    focus(queue.ids.length ? 'review-flip' : 'review-done');
  } else if (action === 'stop' || action === 'close') {
    queue = null;
    flipped = false;
    redraw();
    focus('review-start');
  }
};

export default {
  title: 'Flashcards',
  iconName: 'flashcards',
  render: state => {
    const day = today();
    filter = validFilter(state, filter);
    const shown = state.cards.filter(card => matches(card, filter)).sort((a, b) => a.due.localeCompare(b.due));
    const list = shown.length
      ? `<section class="material-section" aria-labelledby="cards-heading">
          <h2 class="section-label" id="cards-heading">Cards <span class="count">${shown.length}</span></h2>
          <ul class="material-list">${shown.map(card => cardRow(state, card, day)).join('')}</ul>
        </section>`
      : `<section class="card empty-state" data-testid="cards-empty">
          ${illustration()}
          <p class="empty-text">Make cards for formulas and definitions, then review them a few minutes a day.</p>
        </section>`;
    return pageLayout(
      {
        title: 'Flashcards',
        iconName: 'flashcards',
        help: 'Question on the front, answer on the back. Review what’s due each day: cards you know come back less often, ones you miss come back soon.',
        action: { label: 'New flashcard', id: 'add-card' },
      },
      `<div class="page-toolbar">${subjectFilter(state, 'cards-filter', filter)}</div>${reviewCard(state, day)}${list}`,
    );
  },
  mount: root => {
    root.addEventListener('click', event => {
      const review = event.target.closest('[data-review]')?.dataset.review;
      if (review) return act(review);
      const editButton = event.target.closest('[data-card-edit]');
      if (editButton) return openCardDialog({ cardId: editButton.dataset.cardEdit });
      if (event.target.closest('[data-action=add-card]')) openCardDialog({ subjectId: filter === 'all' || filter === 'none' ? null : filter });
    });
    root.addEventListener('change', event => {
      if (event.target.id !== 'cards-filter') return;
      filter = event.target.value;
      queue = null;
      flipped = false;
      redraw();
    });
    root.addEventListener('keydown', event => {
      if (!queue || event.target.closest('input, textarea, select') || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === ' ' && !flipped) {
        event.preventDefault();
        act('flip');
      } else if (event.key === '1' && flipped) act('again');
      else if (event.key === '2' && flipped) act('knew');
    });
  },
};
