/* ---------- like-button: the heart on a published template, on its card and in its window ----------
   The count comes from the server after each press; nobody is ever shown who liked what. */
import { esc, toast } from '../ui.js';
import { icon } from '../icons.js';
import { likesText } from '../templates.js';
import { setLike } from './explore.js';

// Nobody has liked it yet: an invitation reads better than a zero
const words = item => (item.likes ? likesText(item.likes) : 'Like');

export const likeButton = (item, id = `like-${item.code}`) => `
  <button type="button" class="btn small tpl-like" id="${esc(id)}" data-like="${esc(item.code)}" aria-pressed="${item.liked}">
    ${icon('heart')}<span class="tpl-like-count">${words(item)}</span><span class="sr-only"> for ${esc(item.name)}</span>
  </button>`;

/** Make the hearts inside `root` work. `find(code)` returns the template a button belongs to. */
export const bindLike = (root, find) =>
  root.addEventListener('click', async event => {
    const button = event.target.closest('[data-like]');
    const item = button && find(button.dataset.like);
    if (!item || button.getAttribute('aria-busy') === 'true') return;
    button.setAttribute('aria-busy', 'true');
    try {
      await setLike(item, !item.liked);
    } catch (error) {
      toast(error.message, { duration: 8000 });
    }
    // The list may have been drawn again meanwhile, so find the button by its id
    const now = document.getElementById(button.id) ?? button;
    now.removeAttribute('aria-busy');
    now.setAttribute('aria-pressed', String(item.liked));
    now.querySelector('.tpl-like-count').textContent = words(item);
  });
