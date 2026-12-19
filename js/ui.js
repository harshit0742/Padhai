/* ---------- ui: escaping, page layout, toasts ---------- */
// Small helpers every page uses. Nothing runs at import time, so Node can test esc().
import { icon } from './icons.js';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Make any text safe to put inside HTML. Use it on everything that didn't come from our own code. */
export const esc = (value = '') => String(value ?? '').replace(/[&<>"']/g, char => ESCAPES[char]);

/**
 * The standard page: banner, icon, title, one-line help strip, at most one primary
 * button, then the content. `action` is { label, id, href? } or omitted.
 */
export const pageLayout = ({ title, iconName, help, action }, content) => `
  <div class="banner" aria-hidden="true"></div>
  <div class="page-body">
    <div class="page-icon" aria-hidden="true">${icon(iconName ?? 'home')}</div>
    <h1 class="page-title" tabindex="-1">${esc(title)}</h1>
    ${help ? `<p class="help-strip">${icon('help')}<span>${esc(help)}</span></p>` : ''}
    ${action ? primaryButton(action) : ''}
    <div class="page-content">${content}</div>
  </div>`;

const primaryButton = ({ label, id, href }) =>
  href
    ? `<a class="btn primary page-action" id="${esc(id)}" href="${esc(href)}">${esc(label)}</a>`
    : `<button type="button" class="btn primary page-action" id="${esc(id)}">${esc(label)}</button>`;

/** A drawn empty-state picture in theme colours. */
export const illustration = () => `
  <svg class="illustration" viewBox="0 0 160 110" aria-hidden="true" focusable="false">
    <circle class="ill-glow" cx="80" cy="56" r="46"/>
    <path class="ill-page" d="M30 82c16-8 32-8 50 0V40c-18-8-34-8-50 0z"/>
    <path class="ill-page" d="M130 82c-16-8-32-8-50 0V40c18-8 34-8 50 0z"/>
    <path class="ill-line" d="M40 52c9-3 18-3 30 1M40 62c9-3 18-3 30 1M90 53c12-4 21-4 30-1M90 63c12-4 21-4 30-1"/>
    <path class="ill-moon" d="M122 14a11 11 0 1 0 11 14 9 9 0 0 1-11-14z"/>
  </svg>`;

/**
 * Show a short message at the bottom of the screen. With { undo }, it gets an Undo button.
 * Returns a function that hides it early.
 */
export const toast = (message, { undo, duration } = {}) => {
  const host = document.getElementById('toasts');
  if (!host) return () => {};
  // Pressing the same button twice restarts the toast instead of stacking a copy
  for (const old of host.querySelectorAll('.toast')) if (old.dataset.message === message) old.remove();
  const item = document.createElement('div');
  item.className = 'toast';
  item.dataset.message = message;
  item.innerHTML = `<span class="toast-text">${esc(message)}</span>`;
  let timer;
  const dismiss = () => {
    clearTimeout(timer);
    item.remove();
  };
  if (undo) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'toast-undo';
    button.textContent = 'Undo';
    button.addEventListener('click', () => {
      undo();
      dismiss();
    });
    item.append(button);
  }
  host.append(item);
  while (host.children.length > 3) host.firstElementChild.remove();
  timer = setTimeout(dismiss, duration ?? (undo ? 6000 : 4000));
  return dismiss;
};
