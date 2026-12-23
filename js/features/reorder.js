/* ---------- reorder: v1's drag to reorder, for subjects, chapters and tasks ---------- */
// Built on pointer events, which treat a mouse, a finger and a pen the same way, so it also
// works on phones (v1's HTML drag and drop didn't). Every item to move has
// data-reorder="<kind>" and data-id; a grip button inside it starts the drag, and with the grip
// focused the up and down arrow keys move the item one place. In the sidebar, a mouse can drag a
// whole row (data-drag-row). Only items with the same parent swap places.
import { S, edit } from '../store.js';
import { esc } from '../ui.js';
import { icon } from '../icons.js';
import { moveTo, neighbour, taskOrder } from '../order.js';

const START_DISTANCE = 6; // pixels before a press becomes a drag, so clicks still work
const EDGE = 60; // near the top or bottom of the window, the page scrolls while dragging

/** The grip button for one item. */
export const grip = (kind, id, name) =>
  `<button type="button" class="grip" id="grip-${esc(kind)}-${esc(id)}" data-grip aria-label="Move ${esc(name)}. Drag it, or use the up and down arrow keys" title="Drag to move">${icon('grip')}</button>`;

// Items of the same kind in the same list; chapters also only within their own subject
const siblingsOf = item =>
  [...item.parentElement.children].filter(element => element.dataset.reorder === item.dataset.reorder && element.dataset.subject === item.dataset.subject);

/** Save a move. Dropping says Moved (with Undo); the arrow keys move quietly and announce the place. */
const save = ({ kind, id, targetId, ids, item }, { keyboard = false } = {}) => {
  const label = keyboard ? undefined : 'Moved';
  if (kind === 'task') {
    const orders = taskOrder(ids, id, targetId);
    edit(state => {
      for (const task of state.tasks) if (orders[task.id]) task.order = orders[task.id];
    }, label);
  } else if (kind === 'subject') {
    edit(state => {
      moveTo(state.subjects, id, targetId);
    }, label);
  } else if (kind === 'chapter') {
    const subjectId = item.dataset.subject;
    if (!S.subjects.some(subject => subject.id === subjectId)) return;
    edit(state => {
      moveTo(state.subjects.find(subject => subject.id === subjectId).chapters, id, targetId);
    }, label);
  } else return;
  const place = ids.indexOf(targetId) + 1;
  announce(`Moved to place ${place} of ${ids.length}.`);
  if (keyboard) document.getElementById(`grip-${kind}-${id}`)?.focus();
};

const announce = message => {
  let box = document.getElementById('reorder-announce');
  if (!box) {
    box = Object.assign(document.createElement('p'), { id: 'reorder-announce', className: 'sr-only' });
    box.setAttribute('aria-live', 'polite');
    document.body.append(box);
  }
  box.textContent = message;
};

const clearMarks = () => {
  for (const element of document.querySelectorAll('.drop-before, .drop-after, .is-dragging')) element.classList.remove('drop-before', 'drop-after', 'is-dragging');
  document.body.classList.remove('reordering');
};

/** Make the items inside `root` movable. Call once per root (a page's view, or the sidebar library). */
const bound = new WeakSet();

export const bindReorder = root => {
  // Safe to call more than once for the same root (the tasks code and a page may both ask)
  if (bound.has(root)) return;
  bound.add(root);
  let drag = null;

  const stop = () => {
    if (!drag) return;
    try {
      drag.handle.releasePointerCapture?.(drag.pointerId);
    } catch {}
    document.removeEventListener('keydown', onEscape, true);
    clearMarks();
    drag = null;
  };
  const onEscape = event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    stop();
  };

  root.addEventListener('pointerdown', event => {
    if (event.button !== 0 || drag) return;
    const handle = event.target.closest('[data-grip]') ?? (event.pointerType === 'mouse' ? event.target.closest('[data-drag-row]') : null);
    const item = handle?.closest('[data-reorder]');
    if (!item || !root.contains(item)) return;
    drag = { item, handle, kind: item.dataset.reorder, id: item.dataset.id, x: event.clientX, y: event.clientY, pointerId: event.pointerId, moving: false, target: null };
    // Keep getting moves even when the pointer leaves the grip (a pointer the browser no longer knows can't be captured)
    try {
      handle.setPointerCapture?.(event.pointerId);
    } catch {}
    // A whole row dragged by the mouse: don't start selecting its text (the click still opens it)
    if (!handle.matches('[data-grip]')) event.preventDefault();
    document.addEventListener('keydown', onEscape, true);
  });

  root.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!drag.moving) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < START_DISTANCE) return;
      drag.moving = true;
      drag.item.classList.add('is-dragging');
      document.body.classList.add('reordering');
    }
    event.preventDefault();
    if (event.clientY < EDGE) window.scrollBy(0, -12);
    else if (event.clientY > window.innerHeight - EDGE) window.scrollBy(0, 12);
    const under = document.elementFromPoint(event.clientX, event.clientY)?.closest(`[data-reorder="${drag.kind}"]`);
    const target = under && under !== drag.item && siblingsOf(drag.item).includes(under) ? under : null;
    for (const element of document.querySelectorAll('.drop-before, .drop-after')) element.classList.remove('drop-before', 'drop-after');
    drag.target = target;
    if (target) {
      const siblings = siblingsOf(drag.item);
      target.classList.add(siblings.indexOf(target) < siblings.indexOf(drag.item) ? 'drop-before' : 'drop-after');
    }
  });

  root.addEventListener('pointerup', event => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const { moving, target, item, kind, id } = drag;
    if (moving) {
      // The press was a drag, so the click that follows it shouldn't open or tick anything.
      // That click comes straight after this pointerup, with no press of its own, so the next
      // press ends the swallowing (not a timer: on a busy computer a timer can run late and
      // eat a real click). The timer only tidies up when the browser sends no click at all.
      const done = () => {
        root.removeEventListener('click', swallow, { capture: true });
        root.removeEventListener('pointerdown', done, { capture: true });
      };
      const swallow = click => {
        click.preventDefault();
        click.stopPropagation();
        done();
      };
      root.addEventListener('click', swallow, { capture: true });
      root.addEventListener('pointerdown', done, { capture: true });
      setTimeout(done, 1000);
    }
    const ids = siblingsOf(item).map(element => element.dataset.id);
    stop();
    if (moving && target) save({ kind, id, targetId: target.dataset.id, ids, item });
  });
  root.addEventListener('pointercancel', stop);

  root.addEventListener('keydown', event => {
    const handle = event.target.closest?.('[data-grip]');
    if (!handle || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    const item = handle.closest('[data-reorder]');
    if (!item) return;
    event.preventDefault();
    const ids = siblingsOf(item).map(element => element.dataset.id);
    const targetId = neighbour(ids, item.dataset.id, event.key === 'ArrowUp' ? -1 : 1);
    if (targetId) save({ kind: item.dataset.reorder, id: item.dataset.id, targetId, ids, item }, { keyboard: true });
  });
};
