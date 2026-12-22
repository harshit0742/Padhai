/* ---------- help panel: the ? button opens help for the page you're on ----------
   Each page passes its one-line help to pageLayout(), which keeps it on .page-body as data-help. */
import { esc } from '../ui.js';

const SHORTCUTS = 'N to add a task, + to add anything else, Ctrl K to search, Esc to close a window.';

export const openHelpPanel = () => {
  document.getElementById('help-panel')?.remove();
  const body = document.querySelector('#main .page-body');
  const title = document.querySelector('#main h1')?.textContent.trim() || 'Padhai';
  const help = body?.dataset.help || 'Add, change or remove things here. Everything saves by itself.';
  const panel = document.createElement('dialog');
  panel.className = 'dialog side-panel';
  panel.id = 'help-panel';
  panel.setAttribute('aria-labelledby', 'help-panel-title');
  panel.innerHTML = `
    <div class="side-panel-inner">
      <div class="side-panel-head">
        <h2 class="dialog-title" id="help-panel-title">Help</h2>
        <button type="button" class="icon-btn" id="help-close" aria-label="Close help">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
        </button>
      </div>
      <h3 class="side-panel-heading">${esc(title)}</h3>
      <p id="help-text">${esc(help)}</p>
      <p><a href="#help" id="help-guide">Read the user guide</a></p>
      <h3 class="side-panel-heading">Shortcuts</h3>
      <p>${esc(SHORTCUTS)}</p>
    </div>`;
  document.body.append(panel);
  const close = () => panel.close();
  panel.addEventListener('close', () => {
    panel.remove();
    document.getElementById('help-btn')?.focus();
  });
  panel.querySelector('#help-close').addEventListener('click', close);
  panel.querySelector('#help-guide').addEventListener('click', close);
  // A click on the dimmed page outside the panel closes it
  panel.addEventListener('click', event => {
    if (event.target === panel) close();
  });
  panel.showModal();
};
