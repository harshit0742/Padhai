/* ---------- ui: escaping, page layout, toasts ---------- */
// Small helpers every page uses. Nothing runs at import time, so Node can test esc().
import { icon } from './icons.js';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Make any text safe to put inside HTML. Use it on everything that didn't come from our own code. */
export const esc = (value = '') => String(value ?? '').replace(/[&<>"']/g, char => ESCAPES[char]);

/**
 * The standard page: banner, then a title row (round icon over the banner's edge, the title,
 * at most one primary button on the right), an optional `lead` line, then the content.
 * `help` isn't shown on the page: the ? button in the top bar opens it in the help panel.
 * `action` is { label, id, href? } or omitted.
 * `tools` is HTML from our own code (such as the term picker), shown on the right of the title row.
 */
// Every page wears v1's graduation cap beside its title; iconName is only for the sidebar.
export const pageLayout = ({ title, help, lead, action, tools }, content) => `
  <div class="banner"></div>
  <div class="page-body"${help ? ` data-help="${esc(help)}"` : ''}>
    <div class="page-head">
      <div class="page-icon" aria-hidden="true">${icon('cap')}</div>
      <h1 class="page-title" tabindex="-1">${esc(title)}</h1>
      ${tools ? `<div class="page-tools">${tools}</div>` : ''}
      ${action ? primaryButton(action) : ''}
    </div>
    ${lead ? `<p class="page-lead">${esc(lead)}</p>` : ''}
    <div class="page-content">${content}</div>
  </div>`;

const primaryButton = ({ label, id, href }) =>
  href
    ? `<a class="btn primary page-action" id="${esc(id)}" href="${esc(href)}">${esc(label)}</a>`
    : `<button type="button" class="btn primary page-action" id="${esc(id)}" data-action="${esc(id)}">${esc(label)}</button>`;

/**
 * A section card with a header bar, as in v1: the title in spaced capitals on the left,
 * `right` (a link or small button, HTML from our own code) on the right.
 */
export const section = ({ title, id, right = '', className = '', testId = '' }, body) => `
  <section class="card sec${className ? ` ${className}` : ''}" aria-labelledby="${esc(id)}"${testId ? ` data-testid="${esc(testId)}"` : ''}>
    <div class="sec-bar"><h2 class="section-label" id="${esc(id)}">${esc(title)}</h2>${right}</div>
    <div class="sec-body">${body}</div>
  </section>`;

/** A progress bar with a text alternative. `color` is a CSS value such as 'var(--h2)'. */
export const progressBar = (done, total, label, color) => {
  const percent = total ? Math.round((done / total) * 100) : 0;
  return `<div class="progress" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}" aria-valuetext="${done} of ${total} done"${color ? ` style="--fill: ${esc(color)}"` : ''}><span style="width: ${percent}%"></span></div>`;
};

let dialogCount = 0;

/**
 * Open a modal form. `body` is the fields' HTML; every field needs a <label>.
 * onSubmit(form, api) and onDelete(form, api) return false to keep the dialog open
 * (for example after api.showError(...) or fieldError(...)). Esc or Cancel closes it.
 */
export const dialog = ({ title, body, submitLabel = 'Save', onSubmit, deleteLabel = 'Delete', onDelete, mount }) => {
  // Remember the button that opened it by id: the page may redraw while the dialog is open
  const openerId = document.activeElement?.id;
  const element = document.createElement('dialog');
  const titleId = `dialog-title-${++dialogCount}`;
  element.className = 'dialog';
  element.setAttribute('aria-labelledby', titleId);
  element.innerHTML = `
    <form class="dialog-form" novalidate>
      <h2 class="dialog-title" id="${titleId}">${esc(title)}</h2>
      <div class="dialog-body">${body}</div>
      <p class="dialog-error" role="alert" hidden></p>
      <div class="dialog-actions">
        ${onDelete ? `<button type="button" class="btn danger" data-dialog="delete">${esc(deleteLabel)}</button>` : ''}
        <button type="button" class="btn" data-dialog="cancel">Cancel</button>
        <button type="submit" class="btn primary" data-dialog="submit">${esc(submitLabel)}</button>
      </div>
    </form>`;
  document.body.append(element);
  const form = element.querySelector('form');
  const errorBox = element.querySelector('.dialog-error');
  const api = {
    element,
    form,
    // Removed straight away, not when the close event arrives a moment later, so a dialog
    // that opens the next one never has two on the page with the same field ids
    close: () => {
      element.close();
      element.remove();
    },
    showError: message => {
      errorBox.textContent = message;
      errorBox.hidden = !message;
    },
  };
  // Esc closes it the same way as Cancel. (A file picker inside the dialog sends "cancel" too.)
  element.addEventListener('cancel', event => {
    if (event.target !== element) return;
    event.preventDefault();
    api.close();
  });
  element.addEventListener('close', () => {
    element.remove();
    if (openerId) document.getElementById(openerId)?.focus();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    api.showError('');
    if (onSubmit(form, api) === false) form.querySelector('[aria-invalid="true"]')?.focus();
    else api.close();
  });
  element.querySelector('[data-dialog=cancel]').addEventListener('click', api.close);
  element.querySelector('[data-dialog=delete]')?.addEventListener('click', () => {
    api.showError('');
    if (onDelete(form, api) !== false) api.close();
  });
  mount?.(form, api);
  element.showModal();
  return api;
};

/**
 * Show or clear the error under one field. The field needs an id, and an element with
 * the id `<field id>-error`. Returns true when there is no error, so checks can be chained.
 */
export const fieldError = (form, name, message) => {
  const field = form.elements[name];
  const box = field && form.querySelector(`#${field.id}-error`);
  if (!field || !box) return !message;
  box.textContent = message;
  box.hidden = !message;
  if (message) {
    field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-describedby', box.id);
  } else {
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-describedby');
  }
  return !message;
};

/** A labelled text or number field with a place for its error. */
export const field = ({ id, name, label, value = '', type = 'text', attrs = '' }) => `
  <div class="field">
    <label for="${esc(id)}">${esc(label)}</label>
    <input id="${esc(id)}" name="${esc(name)}" type="${esc(type)}" value="${esc(value)}" autocomplete="off" ${attrs}>
    <p class="field-error" id="${esc(id)}-error" hidden></p>
  </div>`;

// When a field on the page last changed. A redraw would wipe a choice that isn't saved yet
// (pick 2 h, then click elsewhere), so background redraws wait a few seconds after it.
const FIELD_QUIET_MS = 4000;
let lastFieldChange = 0;
if (typeof document !== 'undefined') {
  const mark = () => { lastFieldChange = Date.now(); };
  document.addEventListener('input', mark, true);
  document.addEventListener('change', mark, true);
}

// Each change of address is a new visit to a page. Friends and groups data is fetched once per
// visit: a page's own redraws reuse it, and opening the page again always fetches fresh data.
// (ui.js loads before app.js adds its own hashchange listener, so this counts first.)
let visit = 0;
if (typeof window !== 'undefined') window.addEventListener('hashchange', () => { visit += 1; });
export const currentVisit = () => visit;

/**
 * Draw the page again once no dialog is open, nobody is typing in a field and no field has
 * changed for a few seconds, so an answer that arrives mid-dialog still shows. Keeps waiting
 * (twice a second, for up to 10 minutes) until stillWanted() says the page has changed.
 */
export const redrawWhenFree = (stillWanted = () => true, tries = 1200) => {
  if (!stillWanted()) return;
  const typing = document.activeElement?.matches?.('input, textarea, select, [contenteditable]')
    || Date.now() - lastFieldChange < FIELD_QUIET_MS;
  if (!typing && !document.querySelector('dialog[open]')) {
    window.dispatchEvent(new Event('padhai:redraw'));
    return;
  }
  if (tries > 0) setTimeout(() => redrawWhenFree(stillWanted, tries - 1), 500);
};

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
