/* ---------- tour: v1's short spotlight tour of where things are ---------- */
// Five stops: the page list, the page's main button, search, the + button and Help. Each
// stop rings its target and shows a small card beside it, never on top of it. The card is
// not modal: Next, Back and Skip move through it, Esc ends it, and focus goes back after.
import { esc } from '../ui.js';

const visible = selector => {
  const element = document.querySelector(selector);
  return element && element.getClientRects().length && getComputedStyle(element).visibility !== 'hidden' ? element : null;
};

export const TOUR_STOPS = [
  { find: () => visible('#sidebar-nav') ?? visible('#bottombar'), title: 'Find your way', text: 'Every page is here. More holds the rest, like Timetable, Notes and Reports.' },
  { find: () => visible('#main .page-action'), title: 'One main button', text: 'Each page’s main action is always in this spot.' },
  { find: () => visible('#search-btn'), title: 'Search anything', text: 'Press Ctrl K to jump to a subject, topic, task, note or page.' },
  { find: () => visible('#quick-add') ?? visible('#fab'), title: 'Add from anywhere', text: 'Tap + to add a task, exam, class, note or more. Press N to add a task straight away.' },
  { find: () => visible('#help-btn'), title: 'Need a hand?', text: 'Help for the page you’re on, with a link to the full guide.' },
];

let state = null; // { stops, index, returnTo }

const clearRing = () => document.querySelectorAll('.toured').forEach(element => element.classList.remove('toured'));

const place = (card, target) => {
  const gap = 12;
  const rect = target.getBoundingClientRect();
  const width = card.offsetWidth;
  const height = card.offsetHeight;
  const room = { below: innerHeight - rect.bottom, above: rect.top, right: innerWidth - rect.right };
  let top;
  let left;
  // A tall target (the sidebar) gets the card beside it; others above or below
  if (rect.height > innerHeight / 2 && room.right > width + gap * 2) {
    left = rect.right + gap;
    top = Math.min(rect.top + 80, innerHeight - height - gap);
  } else {
    top = room.below >= height + gap * 2 || room.below > room.above ? rect.bottom + gap : rect.top - height - gap;
    left = rect.left + rect.width / 2 - width / 2;
  }
  card.style.left = `${Math.round(Math.max(gap, Math.min(left, innerWidth - width - gap)))}px`;
  card.style.top = `${Math.round(Math.max(gap, Math.min(top, innerHeight - height - gap)))}px`;
};

const reposition = () => {
  if (!state) return;
  const card = document.getElementById('tour');
  const target = state.stops[state.index]?.find();
  if (!card || !target) return;
  // A redraw makes a new page, so the ring goes on the new button
  if (!target.classList.contains('toured')) {
    clearRing();
    target.classList.add('toured');
  }
  place(card, target);
};

const show = index => {
  clearRing();
  document.getElementById('tour')?.remove();
  if (!state || index < 0 || index >= state.stops.length) {
    endTour();
    return;
  }
  state.index = index;
  const stop = state.stops[index];
  const target = stop.find();
  if (!target) {
    endTour();
    return;
  }
  target.classList.add('toured');
  const last = index === state.stops.length - 1;
  const card = document.createElement('div');
  card.id = 'tour';
  card.className = 'tour-card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-labelledby', 'tour-title');
  card.setAttribute('aria-describedby', 'tour-text');
  card.innerHTML = `
    <h2 class="tour-title" id="tour-title">${esc(stop.title)}</h2>
    <p class="tour-text" id="tour-text">${esc(stop.text)}</p>
    <div class="tour-foot">
      <span class="tour-count" data-testid="tour-count">${index + 1} of ${state.stops.length}</span>
      <span class="tour-buttons">
        <button type="button" class="link-btn" id="tour-skip" data-tour="end">${last ? 'Close' : 'Skip'}</button>
        ${index ? '<button type="button" class="btn" id="tour-back" data-tour="back">Back</button>' : ''}
        <button type="button" class="btn primary" id="tour-next" data-tour="next">${last ? 'Done' : 'Next'}</button>
      </span>
    </div>`;
  document.body.append(card);
  place(card, target);
  card.querySelector('#tour-next').focus({ preventScroll: true });
};

const onKey = event => {
  if (event.key === 'Escape' && state && !document.querySelector('dialog[open]')) {
    event.preventDefault();
    endTour();
  }
};

const onClick = event => {
  const action = event.target.closest('#tour [data-tour]')?.dataset.tour;
  if (!action || !state) return;
  if (action === 'next') show(state.index + 1);
  else if (action === 'back') show(state.index - 1);
  else endTour();
};

/** Start the tour on the page you're on. Stops whose target isn't on screen are left out. */
export const startTour = () => {
  endTour({ quiet: true });
  window.scrollTo(0, 0);
  const stops = TOUR_STOPS.filter(stop => stop.find());
  if (!stops.length) return;
  state = { stops, index: 0, returnTo: document.activeElement?.id || '' };
  document.addEventListener('keydown', onKey);
  document.addEventListener('click', onClick);
  window.addEventListener('resize', reposition);
  window.addEventListener('scroll', reposition, { passive: true });
  window.addEventListener('padhai:painted', reposition);
  show(0);
};

/** End the tour and put focus back where it was (or on the page title). */
export const endTour = ({ quiet = false } = {}) => {
  clearRing();
  document.getElementById('tour')?.remove();
  if (!state) return;
  const { returnTo } = state;
  state = null;
  document.removeEventListener('keydown', onKey);
  document.removeEventListener('click', onClick);
  window.removeEventListener('resize', reposition);
  window.removeEventListener('scroll', reposition);
  window.removeEventListener('padhai:painted', reposition);
  if (quiet) return;
  const back = (returnTo && document.getElementById(returnTo)) || document.querySelector('#main h1');
  back?.focus({ preventScroll: true });
};

// A page change ends the tour: its targets may be gone
if (typeof window !== 'undefined') window.addEventListener('hashchange', () => endTour({ quiet: true }));
