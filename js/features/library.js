/* ---------- library: the sidebar list of subjects, opening out to chapters and topics ---------- */
import { esc } from '../ui.js';
import { icon } from '../icons.js';
import { statusLabel } from '../chapters.js';
import { currentTerm } from './terms.js';
import { bindReorder } from './reorder.js';

// Which subjects are open in the sidebar. A device-only view choice, so it isn't saved.
const open = new Set();
let lastState = null;
let lastRoute = { name: '', params: [] };

const topicLink = (subject, topic, currentTopicId) => `
  <li><a class="lib-topic" href="#topic/${esc(subject.id)}/${esc(topic.id)}" data-status="${esc(topic.status)}"${topic.id === currentTopicId ? ' aria-current="page"' : ''}>
    <span class="lib-status" aria-hidden="true"></span><span class="lib-text">${esc(topic.title)}</span><span class="sr-only">, ${esc(statusLabel(topic.status))}</span>
  </a></li>`;

const subjectItem = (subject, { name, params }) => {
  const isCurrent = (name === 'subject' || name === 'topic') && params[0] === subject.id;
  const expanded = open.has(subject.id);
  const listId = `lib-${subject.id}`;
  return `
    <li class="lib-item" data-reorder="subject" data-id="${esc(subject.id)}" style="--dot: var(--h${Number.isInteger(subject.hue) ? subject.hue : 0})">
      <div class="lib-row">
        <button type="button" class="lib-toggle" data-lib-toggle="${esc(subject.id)}" aria-expanded="${expanded}" aria-controls="${esc(listId)}" aria-label="${expanded ? 'Hide' : 'Show'} chapters of ${esc(subject.name)}">${icon('chevron')}</button>
        <a class="nav-link lib-link" href="#subject/${esc(subject.id)}" draggable="false" data-drag-row${name === 'subject' && isCurrent ? ' aria-current="page"' : ''}>
          <span class="subject-dot" aria-hidden="true"></span><span class="lib-text">${esc(subject.name)}</span>
        </a>
      </div>
      <ul class="lib-chapters" id="${esc(listId)}"${expanded ? '' : ' hidden'}>
        ${
          subject.chapters.length
            ? subject.chapters
                .map(
                  chapter => `
          <li class="lib-chapter">
            <span class="lib-chapter-title">${esc(chapter.title)}</span>
            ${chapter.topics.length ? `<ul>${chapter.topics.map(topic => topicLink(subject, topic, name === 'topic' ? params[1] : null)).join('')}</ul>` : ''}
          </li>`,
                )
                .join('')
            : '<li class="lib-chapter"><span class="lib-chapter-title">No chapters yet</span></li>'
        }
      </ul>
    </li>`;
};

/** Draw the Library for the current term. Call after every change and every page change. */
export const renderLibrary = (state, route) => {
  lastState = state;
  lastRoute = route;
  // The subject you're looking at opens by itself
  if ((route.name === 'subject' || route.name === 'topic') && route.params[0]) open.add(route.params[0]);
  const term = currentTerm(state);
  const subjects = state.subjects.filter(subject => subject.termId === term.id);
  const host = document.getElementById('library');
  const focusedToggle = document.activeElement?.dataset?.libToggle;
  host.innerHTML = subjects.length
    ? `<ul class="library">${subjects.map(subject => subjectItem(subject, route)).join('')}</ul>`
    : '<p class="nav-empty">Your subjects will appear here.</p>';
  if (focusedToggle) host.querySelector(`[data-lib-toggle="${CSS.escape(focusedToggle)}"]`)?.focus();
};

/** Listen for the open and close buttons. Call once. */
export const initLibrary = () => {
  // As in v1, drag a subject up or down the Library with the mouse to change the order
  bindReorder(document.getElementById('library'));
  document.getElementById('library').addEventListener('click', event => {
    const toggle = event.target.closest('[data-lib-toggle]');
    if (!toggle) return;
    const id = toggle.dataset.libToggle;
    if (open.has(id)) open.delete(id);
    else open.add(id);
    renderLibrary(lastState, lastRoute);
  });
};
