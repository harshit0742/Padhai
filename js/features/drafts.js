/* ---------- drafts: keep what was typed in a new task, exam or note window ----------
   keepDraft() is called from a dialog's mount. It saves the named fields on every change
   (device only, padhai-v2-drafts), puts them back the next time that kind of window opens,
   and forgets them once the window is saved. Start fresh puts the window back as it opened. */
import { DRAFTS_KEY, dropDraft, putDraft, readDrafts, worthKeeping } from '../drafts.js';
import { toast } from '../ui.js';

const load = () => {
  try {
    return readDrafts(localStorage.getItem(DRAFTS_KEY));
  } catch {
    return {};
  }
};

const store = drafts => {
  try {
    if (Object.keys(drafts).length) localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts));
    else localStorage.removeItem(DRAFTS_KEY);
  } catch {
    // Storage full or blocked: a draft is a nice extra, so the window carries on without it
  }
};

const valuesOf = (form, names) => Object.fromEntries(names.map(name => [name, String(form.elements[name]?.value ?? '')]));

/** Signing out and removing this device's data takes the drafts too. */
export const forgetDrafts = () => store({});

/**
 * form: the dialog's form. key: 'task', 'exam' or 'note'. names: the fields to keep.
 * keep: names whose opening value wins over the draft (the opener chose them, like a subject).
 * onChange: run after the fields are filled or reset, so the window can show or hide parts.
 * Returns { saved() } to call once the window has been saved.
 */
export const keepDraft = (form, key, { names, keep = [], onChange = () => {} }) => {
  let done = false;
  // As the window opened. Only what the student changed is kept: the window's own starting date
  // must not come back on a later day and make the task overdue
  const opened = valuesOf(form, names);
  const draft = load()[key];
  if (draft) {
    for (const name of names) {
      if (keep.includes(name) || !(name in draft.values)) continue;
      const field = form.elements[name];
      if (!field) continue;
      field.value = draft.values[name];
    }
    const note = document.createElement('p');
    note.className = 'draft-note';
    note.dataset.testid = 'draft-note';
    note.innerHTML = 'Your draft from last time is back. <button type="button" class="link-btn" data-draft="fresh">Start fresh</button>';
    form.querySelector('.dialog-body').prepend(note);
    note.querySelector('[data-draft=fresh]').addEventListener('click', () => {
      form.reset();
      store(dropDraft(load(), key));
      note.remove();
      onChange();
      form.elements[names[0]]?.focus();
    });
    onChange();
  }
  const remember = () => {
    if (done) return;
    const changed = Object.entries(valuesOf(form, names)).filter(([name, value]) => value !== opened[name]);
    store(putDraft(load(), key, Object.fromEntries(changed)));
  };
  form.addEventListener('input', remember);
  form.addEventListener('change', remember);
  form.closest('dialog')?.addEventListener('close', () => {
    if (!done && worthKeeping(valuesOf(form, names))) toast('Kept as a draft. It’ll be here next time.');
  });
  return {
    saved: () => {
      done = true;
      store(dropDraft(load(), key));
    },
  };
};
