/* ---------- terms: current term, term picker, add and edit term dialogs ---------- */
import { S, edit, newId } from '../store.js';
import { dialog, esc, field, fieldError } from '../ui.js';

/** The term every page is showing. Falls back to the first term if the saved one is gone. */
export const currentTerm = (state = S) => state.terms.find(term => term.id === state.prefs.termId) ?? state.terms[0];

/** '8.5 GPA' or '75%'. */
export const formatTarget = term => (term.kind === 'gpa' ? `${term.target} GPA` : `${term.target}%`);

export const termOptions = (state, selectedId) =>
  state.terms
    .map(term => `<option value="${esc(term.id)}"${term.id === selectedId ? ' selected' : ''}>${esc(term.name)}</option>`)
    .join('');

export const switchTerm = termId =>
  edit(state => {
    state.prefs.termId = termId;
  });

/** Draw the sidebar's term picker. Call after every change, since terms can be added or renamed. */
export const renderTermPicker = state => {
  const host = document.getElementById('term-picker');
  const hadFocus = document.activeElement?.id === 'term-select';
  host.innerHTML = `
    <label class="term-label" for="term-select">Term</label>
    <select id="term-select">${termOptions(state, currentTerm(state).id)}</select>`;
  if (hadFocus) document.getElementById('term-select').focus();
};

/** Listen to the sidebar's term picker. Call once. */
export const initTermPicker = () =>
  document.getElementById('term-picker').addEventListener('change', event => {
    if (event.target.id === 'term-select') switchTerm(event.target.value);
  });

const LIMITS = { pct: { max: 100, step: 1 }, gpa: { max: 10, step: 0.1 } };

/** Open the add term dialog (no id) or the edit term dialog. */
export const openTermDialog = termId => {
  const term = S.terms.find(item => item.id === termId);
  const isNew = !term;
  const value = term ?? { name: '', kind: 'pct', target: 75 };
  dialog({
    title: isNew ? 'Add term' : 'Edit term',
    submitLabel: isNew ? 'Add term' : 'Save',
    deleteLabel: 'Delete term',
    body: `
      ${field({ id: 'term-name', name: 'name', label: 'Name', value: value.name, attrs: 'maxlength="60" placeholder="Semester 2"' })}
      <fieldset class="field">
        <legend>Target measured in</legend>
        <div class="choice-row">
          <label class="choice"><input type="radio" name="kind" value="pct"${value.kind === 'pct' ? ' checked' : ''}> Percentage</label>
          <label class="choice"><input type="radio" name="kind" value="gpa"${value.kind === 'gpa' ? ' checked' : ''}> GPA (out of 10)</label>
        </div>
      </fieldset>
      ${field({ id: 'term-target', name: 'target', label: 'Target', value: value.target, type: 'number', attrs: `min="0" max="${LIMITS[value.kind].max}" step="${LIMITS[value.kind].step}" inputmode="decimal"` })}`,
    mount: form => {
      // Switching between % and GPA swaps in a sensible target
      form.addEventListener('change', event => {
        if (event.target.name !== 'kind') return;
        const kind = event.target.value;
        const target = form.elements.target;
        Object.assign(target, { max: LIMITS[kind].max, step: LIMITS[kind].step });
        const current = Number(target.value);
        if (kind === 'gpa' && current > 10) target.value = 8;
        if (kind === 'pct' && current <= 10) target.value = 75;
      });
    },
    onSubmit: form => {
      const name = form.elements.name.value.trim().slice(0, 60);
      const kind = form.elements.kind.value === 'gpa' ? 'gpa' : 'pct';
      const raw = form.elements.target.value.trim();
      const target = Number(raw);
      const max = LIMITS[kind].max;
      const nameOk = fieldError(form, 'name', name ? '' : 'Give the term a name, like "Semester 2".');
      const targetOk = fieldError(form, 'target', raw !== '' && target >= 0 && target <= max ? '' : `Enter a target between 0 and ${max}.`);
      if (!nameOk || !targetOk) return false;
      if (isNew) {
        const id = newId();
        edit(state => {
          state.terms.push({ id, name, kind, target });
          state.prefs.termId = id;
        }, `Added ${name}`);
      } else {
        edit(state => {
          Object.assign(state.terms.find(item => item.id === termId), { name, kind, target });
        }, 'Saved');
      }
    },
    onDelete: isNew
      ? null
      : (form, api) => {
          const count = S.subjects.filter(item => item.termId === termId).length;
          if (S.terms.length === 1) {
            api.showError('Keep at least one term. Rename this one instead.');
            return false;
          }
          if (count) {
            api.showError(`This term still has ${count} subject${count === 1 ? '' : 's'}. Move or delete ${count === 1 ? 'it' : 'them'} first.`);
            return false;
          }
          edit(state => {
            state.terms = state.terms.filter(item => item.id !== termId);
            if (state.prefs.termId === termId) state.prefs.termId = state.terms[0].id;
          }, `Deleted ${term.name}`);
        },
  });
};
