/* ---------- template-updates: "an updated version is ready" for subjects added from a template ----------
   Ready-made templates are compared on this device. For published ones the server says when each last
   changed (padhai_template_updates), and a changed one is opened to see what's new. Nothing is saved
   until the student presses Add or Skip. The rules are in js/template-updates.js. */
import { S, edit, newId } from '../store.js';
import { dialog, esc } from '../ui.js';
import { readTemplate } from '../templates.js';
import { applyUpdate, isCode, updatesFor } from '../template-updates.js';
import { STARTER_TEMPLATES } from '../starter-templates.js';
import { currentUser, rpc } from './cloud.js';
import { fetchTemplate } from './explore.js';
import { currentTerm } from './terms.js';

const AGAIN_MS = 60 * 60 * 1000;
const RETRY_MS = 5 * 60 * 1000;
const MOST_AT_ONCE = 5;

let published = new Map(); // code → { at, template }, only for ones that changed
let owner = null;
let nextCheck = 0;

const starters = new Map();
const starterOf = id => {
  if (!starters.has(id)) {
    const item = STARTER_TEMPLATES.find(starter => starter.id === id);
    starters.set(id, item ? { at: item.updated, template: readTemplate(item).template } : null);
  }
  return starters.get(id);
};

/** [{ id, name, at, template, subjects }] for the term on show: what each newer version would add. */
const ready = state => {
  const term = currentTerm(state);
  const subjects = state.subjects.filter(subject => subject.termId === term.id && subject.from);
  return [...new Set(subjects.map(subject => subject.from.id))].flatMap(id => {
    const newest = isCode(id) ? published.get(id) : starterOf(id);
    if (!newest) return [];
    const found = updatesFor(subjects, newest.template, id);
    return found.length ? [{ id, name: newest.template.name, ...newest, subjects: found }] : [];
  });
};

const notes = state =>
  ready(state).map(item => `
    <div class="card tpl-update" data-testid="template-update">
      <p class="tpl-update-text"><strong>${esc(item.name)}</strong> has an updated version.</p>
      <button type="button" class="btn small" id="tpl-update-${esc(item.id)}" data-update="${esc(item.id)}">See what’s new<span class="sr-only"> in ${esc(item.name)}</span></button>
    </div>`).join('');

/** The place for these notes, near the top of Subjects and Templates. Empty most of the time. */
export const updateNotes = state => `<div id="tpl-updates" role="status">${notes(state)}</div>`;

const draw = () => {
  const box = document.getElementById('tpl-updates');
  if (box) box.innerHTML = notes(S);
};

/** Ask the server which published templates changed since they were added, at most once an hour. */
const check = async () => {
  const user = currentUser()?.id ?? null;
  if (owner !== user) {
    published = new Map();
    owner = user;
    nextCheck = 0;
  }
  if (!user || Date.now() < nextCheck) return;
  const added = S.subjects.map(subject => subject.from).filter(from => from && isCode(from.id));
  if (!added.length) return;
  nextCheck = Date.now() + AGAIN_MS;
  try {
    const answer = await rpc('padhai_template_updates', { p_codes: [...new Set(added.map(from => from.id))].slice(0, 50) });
    const changed = (Array.isArray(answer) ? answer : []).filter(item =>
      typeof item?.edited === 'string' && published.get(item.code)?.at !== item.edited && added.some(from => from.id === item.code && from.at !== item.edited));
    for (const { code } of changed.slice(0, MOST_AT_ONCE)) {
      const { item, template } = await fetchTemplate(code);
      if (owner !== (currentUser()?.id ?? null)) return;
      if (template) published.set(code, { at: item.edited, template });
    }
    // The rest next time the page is opened
    if (changed.length > MOST_AT_ONCE) nextCheck = 0;
    if (changed.length) draw();
  } catch {
    // Offline, or the template has just been removed: it's only a note, so try again later
    nextCheck = Date.now() + RETRY_MS;
  }
};

const itemRow = (item, index) => `
  <label class="choice tpl-new" for="tpl-new-${index}">
    <input type="checkbox" id="tpl-new-${index}" name="new" value="${esc(item.key)}" checked>
    <span><strong>${esc(item.title)}</strong>${item.chapter ? ' (new chapter)' : ''}${item.topics.length ? `<span class="tpl-new-topics">${item.chapter ? '' : 'New: '}${esc(item.topics.join(', '))}</span>` : ''}</span>
  </label>`;

const openUpdate = id => {
  const item = ready(S).find(found => found.id === id);
  if (!item) {
    draw();
    return;
  }
  const source = { id, at: item.at, name: item.name };
  const apply = (picked, label) =>
    edit(state => {
      applyUpdate(state, item.template, { source, subjectIds: item.subjects.map(subject => subject.subjectId), picked, makeId: newId });
    }, label);
  let index = 0;
  dialog({
    title: `What’s new in ${item.name}`,
    submitLabel: 'Add to my subjects',
    body: `
      <p class="section-note dialog-note">Untick anything you don’t want. This only adds: your marks, progress, notes, dates and everything else stay as they are.</p>
      ${item.subjects.map(subject => `
        <fieldset class="field tpl-news" data-testid="update-subject">
          <legend>${esc(subject.subject)}</legend>
          ${subject.items.map(row => itemRow(row, (index += 1))).join('')}
          ${subject.marksChanged ? '<p class="field-hint">Its marking scheme changed too. Yours stays as it is. You can change it in Edit subject.</p>' : ''}
        </fieldset>`).join('')}
      <p class="dialog-switch"><button type="button" class="link-btn" id="tpl-skip">Skip this update</button></p>`,
    mount: (form, { close }) => {
      form.querySelector('#tpl-skip').addEventListener('click', () => {
        close();
        apply([], `Skipped the update to ${item.name}`);
      });
    },
    onSubmit: (form, { showError }) => {
      const picked = [...form.querySelectorAll('[name=new]:checked')].map(box => box.value);
      if (!picked.length) {
        showError('Tick something to add, or press Skip this update.');
        return false;
      }
      apply(picked, `Updated from ${item.name}`);
    },
  });
};

/** Call each time a page with updateNotes() is drawn. */
export const mountUpdates = root => {
  root.addEventListener('click', event => {
    const button = event.target.closest('[data-update]');
    if (button) openUpdate(button.dataset.update);
  });
  check();
};
