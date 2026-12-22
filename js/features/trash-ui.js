/* ---------- trash-ui: Settings → Recently deleted ---------- */
// Lists what was deleted in the last 30 days (js/trash.js), with Restore for each and a way
// to empty the list. Names came from the student's own data, so they're still escaped.
import { S, edit } from '../store.js';
import { today } from '../dates.js';
import { esc, toast } from '../ui.js';
import { currentTerm } from './terms.js';
import { daysLeft, restoreEntry, tidy, whereFrom } from '../trash.js';

const SHOWN = 30;

/** The Recently deleted section for Settings. */
export const trashSection = state => {
  const day = today();
  const entries = tidy(state.trash, day);
  const rows = entries
    .slice(0, SHOWN)
    .map(entry => {
      const where = whereFrom(entry);
      return `<li class="trash-row" data-testid="trash-row">
        <span class="trash-text">
          <span class="trash-name">${esc(entry.name)}</span>
          <span class="trash-meta">${esc(entry.kind)}${where ? ` in ${esc(where)}` : ''} · ${esc(daysLeft(entry, day))}</span>
        </span>
        <button type="button" class="btn small" id="restore-${esc(entry.id)}" data-trash="restore" data-id="${esc(entry.id)}" aria-label="Restore ${esc(entry.name)}">Restore</button>
      </li>`;
    })
    .join('');
  return `
    <section class="settings-section" aria-labelledby="trash-heading" data-testid="recently-deleted">
      <h2 class="section-label" id="trash-heading">Recently deleted</h2>
      ${
        rows
          ? `<p class="section-note">Things you delete wait here for 30 days, so you can bring them back.</p>
             <ul class="trash-list">${rows}</ul>
             ${entries.length > SHOWN ? `<p class="section-note">Showing the newest ${SHOWN} of ${entries.length}.</p>` : ''}
             <p class="account-remove"><button type="button" class="link-btn danger" id="empty-trash" data-trash="empty">Empty recently deleted</button></p>`
          : '<p class="section-note" data-testid="trash-empty">Nothing deleted in the last 30 days.</p>'
      }
    </section>`;
};

/** Restore and Empty, with delegation on the Settings page root. */
export const bindTrash = root =>
  root.addEventListener('click', event => {
    const target = event.target.closest('[data-trash]');
    if (!target) return;
    if (target.dataset.trash === 'empty') {
      edit(state => {
        state.trash = [];
      }, 'Emptied recently deleted');
      return;
    }
    const entry = (S.trash ?? []).find(item => item.id === target.dataset.id);
    if (!entry) return;
    const termId = currentTerm(S).id;
    // Try it on a copy first, so a refusal doesn't leave an empty Undo step behind
    const problem = restoreEntry(structuredClone(S), entry.id, termId);
    if (problem) {
      toast(problem);
      return;
    }
    edit(state => {
      restoreEntry(state, entry.id, termId);
    }, `Restored ${entry.name}`);
  });
