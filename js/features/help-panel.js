/* ---------- help panel: the ? button opens help for the page you're on ----------
   Each page passes its one-line help to pageLayout(), which keeps it on .page-body as data-help. */
import { esc } from '../ui.js';
import { openSetup } from './setup-ui.js';
import { startTour } from './tour.js';
import { latestWhatsNew, markWhatsNewSeen, unseenWhatsNew } from './whatsnew-ui.js';

const SHORTCUTS = 'N to add a task, + to add anything else, Ctrl K to search, Esc to close a window.';

export const openHelpPanel = () => {
  document.getElementById('help-panel')?.remove();
  const body = document.querySelector('#main .page-body');
  const title = document.querySelector('#main h1')?.textContent.trim() || 'Padhai';
  const help = body?.dataset.help || 'Add, change or remove things here. Everything saves by itself.';
  // Something new since this device last looked: say what, once, then the dot goes
  const fresh = unseenWhatsNew() > 0 ? latestWhatsNew() : null;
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
      ${fresh ? `<h3 class="side-panel-heading">New in Padhai</h3><p data-testid="help-new">${esc(fresh.title)}. <a href="#help/new" id="help-new">See what’s new</a></p>` : ''}
      <div class="tt-actions">
        <button type="button" class="btn" id="help-tour">Take the tour</button>
        <button type="button" class="btn" id="help-setup">Guided setup</button>
      </div>
      <h3 class="side-panel-heading">Shortcuts</h3>
      <p>${esc(SHORTCUTS)}</p>
    </div>`;
  document.body.append(panel);
  const close = () => panel.close();
  panel.addEventListener('close', () => {
    panel.remove();
    if (!panel.dataset.handedOn) document.getElementById('help-btn')?.focus();
  });
  panel.querySelector('#help-close').addEventListener('click', close);
  panel.querySelector('#help-guide').addEventListener('click', close);
  panel.querySelector('#help-new')?.addEventListener('click', close);
  // Close the panel first, so focus doesn't go back to the ? button after the next one opens
  panel.querySelector('#help-tour').addEventListener('click', () => {
    panel.dataset.handedOn = '1';
    panel.close();
    startTour();
  });
  panel.querySelector('#help-setup').addEventListener('click', () => {
    panel.dataset.handedOn = '1';
    panel.close();
    openSetup();
  });
  // A click on the dimmed page outside the panel closes it
  panel.addEventListener('click', event => {
    if (event.target === panel) close();
  });
  panel.showModal();
  markWhatsNewSeen();
};
