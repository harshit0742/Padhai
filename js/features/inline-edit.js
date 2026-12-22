/* ---------- inline-edit: v1's rename in place (a subject's title, a task's name or date) ---------- */
// The text or button is swapped for a box with the same value. Enter or clicking away saves,
// Esc puts things back. Saving goes through the caller's onSave (an edit() with Undo); the page
// then redraws, and focus returns to the element with `returnTo` as its id.

/**
 * @param {HTMLElement} element  what to swap for the box
 * @param {{ type?: 'text' | 'date', value: string, label: string, max?: number, returnTo?: string, onSave: (value: string) => void }} options
 */
export const inlineEdit = (element, { type = 'text', value, label, max = 120, returnTo = element.id, onSave }) => {
  if (!element?.isConnected) return null;
  const input = document.createElement('input');
  input.type = type;
  input.value = value ?? '';
  input.className = `inline-edit inline-edit-${type}`;
  input.id = 'inline-edit';
  input.setAttribute('aria-label', label);
  if (type === 'text') input.maxLength = max;
  element.replaceWith(input);
  input.focus();
  if (type === 'text') input.select();

  let finished = false;
  const finish = keep => {
    if (finished) return;
    finished = true;
    const next = input.value.trim();
    if (keep && next && next !== value) onSave(next.slice(0, max));
    // Nothing to save: draw the page again so the text comes back
    else window.dispatchEvent(new Event('padhai:redraw'));
    if (returnTo) document.getElementById(returnTo)?.focus();
  };
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      finish(true);
    } else if (event.key === 'Escape') {
      // Esc here means "cancel the rename", not "close whatever is open"
      event.preventDefault();
      event.stopPropagation();
      finish(false);
    }
  });
  // A date saves on Enter or when you move on, not on each change: arrow keys step through days
  input.addEventListener('blur', () => finish(true));
  return input;
};
