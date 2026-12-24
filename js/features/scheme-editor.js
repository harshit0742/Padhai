/* ---------- scheme-editor: add, edit and delete marking schemes ---------- */
import { S, edit, newId } from '../store.js';
import { dialog, esc, field, fieldError, toast } from '../ui.js';
import { icon } from '../icons.js';
import { GRADE_TABLES, MAX_PARTS, checkScheme, compileFormula, formatNumber, gradeTableId, keyFor, libraryScheme } from '../marks.js';
import { libraryOptions } from './marks-ui.js';

const usersOf = (schemeId, state = S) => state.subjects.filter(subject => subject.schemeId === schemeId);
const names = subjects => {
  const list = subjects.slice(0, 3).map(subject => subject.name);
  if (subjects.length > 3) list.push(`${subjects.length - 3} more`);
  return list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0] ?? '';
};

/** One exam row. Weight shows in weighted mode, the formula name in formula mode. */
const partRow = (item, index, mode, count) => `
  <fieldset class="part-row" data-index="${index}">
    <legend class="sr-only">Exam ${index + 1}</legend>
    <input type="hidden" name="part-${index}-id" value="${esc(item.id)}">
    ${field({ id: `scheme-part-${index}-name`, name: `part-${index}-name`, label: 'Exam', value: item.name, attrs: 'maxlength="40" placeholder="Midterm"' })}
    ${field({ id: `scheme-part-${index}-max`, name: `part-${index}-max`, label: 'Out of', value: formatNumber(item.max), type: 'number', attrs: 'min="1" max="1000" step="any" inputmode="decimal"' })}
    ${
      mode === 'formula'
        ? field({ id: `scheme-part-${index}-key`, name: `part-${index}-key`, label: 'In formula', value: item.key, attrs: 'maxlength="16" spellcheck="false" autocapitalize="off"' })
        : field({ id: `scheme-part-${index}-weight`, name: `part-${index}-weight`, label: 'Counts for', value: formatNumber(item.weight), type: 'number', attrs: 'min="0" max="1000" step="any" inputmode="decimal"' })
    }
    <button type="button" class="icon-btn part-remove" data-part-action="remove" data-index="${index}" aria-label="Remove exam ${index + 1}"${count <= 1 ? ' disabled' : ''}>${icon('close')}</button>
  </fieldset>`;

const partRows = (parts, mode) => parts.map((item, index) => partRow(item, index, mode, parts.length)).join('');

const gradeOptions = grades => {
  const chosen = gradeTableId(grades);
  return `${chosen ? '' : '<option value="custom" selected>Custom (kept as it is)</option>'}${GRADE_TABLES.map(
    table => `<option value="${table.id}"${table.id === chosen ? ' selected' : ''}>${esc(table.name)}</option>`,
  ).join('')}`;
};

/** A new scheme starts as a copy of one from the library: school boards, JEE, NEET, CA and more. */
const startField = chosen => `
  <div class="field">
    <label for="scheme-start">Start from</label>
    <select id="scheme-start" name="startFrom" aria-describedby="scheme-start-hint">${libraryOptions(chosen)}</select>
    <p class="field-hint" id="scheme-start-hint">Pick the closest one, then change any number to match your college, board or exam.</p>
  </div>`;

/** A fresh copy of a library scheme to edit as a new one. */
const startingPoint = (id, named) => ({ ...libraryScheme(id), id: newId(), name: named ? libraryScheme(id).name : '', ...(named ? {} : { note: '' }) });

const schemeForm = (scheme, { sharedWith, subject }) => `
  ${field({ id: 'scheme-name', name: 'name', label: 'Scheme name', value: scheme.name, attrs: 'maxlength="60" placeholder="Theory with practicals"' })}
  <fieldset class="field">
    <legend>How the final % is worked out</legend>
    <div class="choice-row">
      <label class="choice"><input type="radio" name="mode" value="weighted"${scheme.mode !== 'formula' ? ' checked' : ''}> Add up the exams</label>
      <label class="choice"><input type="radio" name="mode" value="formula"${scheme.mode === 'formula' ? ' checked' : ''}> Use a formula</label>
    </div>
    <p class="field-hint" id="scheme-mode-hint">${modeHint(scheme.mode)}</p>
  </fieldset>
  <div class="field">
    <span class="field-label" id="scheme-parts-label">Exams</span>
    <div class="part-rows" data-testid="part-rows" role="group" aria-labelledby="scheme-parts-label">${partRows(scheme.parts, scheme.mode)}</div>
    <input type="hidden" name="parts" id="scheme-parts">
    <p class="field-error" id="scheme-parts-error" hidden></p>
    <button type="button" class="btn add-part" id="add-part" data-part-action="add"${scheme.parts.length >= MAX_PARTS ? ' disabled' : ''}>Add exam</button>
  </div>
  <div class="field" id="formula-field"${scheme.mode === 'formula' ? '' : ' hidden'}>
    <label for="scheme-formula">Formula</label>
    <textarea id="scheme-formula" name="formula" rows="3" maxlength="300" spellcheck="false" autocapitalize="off" aria-describedby="scheme-formula-check">${esc(scheme.formula ?? '')}</textarea>
    <p class="field-error" id="scheme-formula-error" hidden></p>
    <p class="field-hint" id="scheme-formula-check" aria-live="polite"></p>
  </div>
  <div class="field">
    <label for="scheme-grades">Grades</label>
    <select id="scheme-grades" name="grades">${gradeOptions(scheme.grades)}</select>
  </div>
  ${
    sharedWith.length
      ? `<label class="choice">
          <input type="checkbox" name="onlyThis" id="scheme-only-this" checked>
          Only change it for ${esc(subject.name)}
        </label>
        <p class="field-hint">${esc(names(sharedWith))} also use${sharedWith.length === 1 ? 's' : ''} this scheme. Untick to change it for them too.</p>`
      : ''
  }`;

const modeHint = mode =>
  mode === 'formula'
    ? 'Each exam’s name in the formula stands for its score as a %. Use + - * / ( ) and max() or min(), like 0.4*F + 0.6*max(Qz1, Qz2).'
    : 'Each exam counts its share of the final %. A midterm counting for 20 means 16 out of 20 adds 16.';

/** Read the exam rows as they stand in the form. */
const readParts = form =>
  [...form.querySelectorAll('.part-row')].map(row => {
    const index = row.dataset.index;
    const value = name => form.elements[`part-${index}-${name}`]?.value ?? '';
    const number = name => (value(name).trim() === '' ? NaN : Number(value(name)));
    return {
      id: value('id'),
      name: value('name').trim().slice(0, 40),
      max: number('max'),
      weight: form.elements[`part-${index}-weight`] ? number('weight') : undefined,
      key: form.elements[`part-${index}-key`] ? value('key').trim() : undefined,
    };
  });

/** The scheme the form describes, with any missing weights or keys filled from the original. */
const readScheme = (form, original) => {
  const mode = form.elements.mode.value === 'formula' ? 'formula' : 'weighted';
  const before = new Map(original.parts.map(item => [item.id, item]));
  const parts = readParts(form);
  const keys = [];
  for (const item of parts) {
    item.weight ??= before.get(item.id)?.weight ?? item.max;
    item.key ??= before.get(item.id)?.key ?? '';
    // Weighted schemes still need keys, in case someone switches to a formula later
    if (mode === 'weighted' && !item.key) item.key = keyFor(item.name, keys);
    keys.push(item.key);
  }
  const table = GRADE_TABLES.find(item => item.id === form.elements.grades.value);
  return {
    ...original,
    name: form.elements.name.value.trim().slice(0, 60),
    mode,
    formula: (form.elements.formula?.value ?? '').trim(),
    parts,
    grades: table ? structuredClone(table.grades) : structuredClone(original.grades),
  };
};

/** Show the scheme check's errors next to their fields. Returns true when there are none. */
const showErrors = (form, errors) => {
  const fields = ['name', 'parts', 'formula', ...[...form.querySelectorAll('[name^="part-"]')].map(input => input.name)];
  for (const name of fields) fieldError(form, name, errors.find(error => error.field === name)?.message ?? '');
  return !errors.length;
};

/** The live line under the formula: does it work, and what do full marks give? */
const checkFormula = form => {
  const box = form.querySelector('#scheme-formula-check');
  if (!box || form.elements.mode.value !== 'formula') return;
  const parts = readParts(form);
  const keys = parts.map(item => item.key).filter(Boolean);
  try {
    const run = compileFormula(form.elements.formula.value, keys);
    const top = run(Object.fromEntries(keys.map(key => [key, 100])));
    box.textContent = Number.isFinite(top) ? `Works. Full marks in every exam gives ${formatNumber(top)}%.` : 'The formula divides by zero.';
  } catch (error) {
    box.textContent = error.message;
  }
};

/**
 * Open the scheme editor.
 * schemeId: the scheme to edit, or none for a new one (a copy of the general one).
 * subjectId: the subject it was opened from. If others share the scheme, the change can be kept to this subject.
 */
export const openSchemeDialog = ({ schemeId, subjectId } = {}) => {
  const existing = S.schemes.find(scheme => scheme.id === schemeId);
  const subject = S.subjects.find(item => item.id === subjectId);
  let original = existing ? structuredClone(existing) : startingPoint('general', false);
  const sharedWith = existing && subject ? usersOf(existing.id).filter(item => item.id !== subject.id) : [];
  let mode = original.mode;

  dialog({
    title: existing ? 'Edit marking scheme' : 'New marking scheme',
    submitLabel: existing ? 'Save' : 'Add scheme',
    deleteLabel: 'Delete scheme',
    body: `${existing ? '' : startField('general')}${schemeForm(original, { sharedWith, subject })}`,
    mount: form => {
      const rows = form.querySelector('.part-rows');
      const redrawRows = parts => {
        rows.innerHTML = partRows(parts, mode);
        form.querySelector('#add-part').disabled = parts.length >= MAX_PARTS;
        checkFormula(form);
      };
      form.addEventListener('click', event => {
        const button = event.target.closest('[data-part-action]');
        if (!button) return;
        const scheme = readScheme(form, original);
        if (button.dataset.partAction === 'add') {
          const keys = scheme.parts.map(item => item.key);
          scheme.parts.push({ id: newId(), name: '', max: 20, weight: 20, key: keyFor(`Exam ${scheme.parts.length + 1}`, keys) });
          redrawRows(scheme.parts);
          form.querySelector(`#scheme-part-${scheme.parts.length - 1}-name`)?.focus();
        } else {
          const index = Number(button.dataset.index);
          scheme.parts.splice(index, 1);
          redrawRows(scheme.parts);
          form.querySelector(`#scheme-part-${Math.min(index, scheme.parts.length - 1)}-name`)?.focus();
        }
      });
      form.addEventListener('change', event => {
        // A new starting point fills the whole form in again
        if (event.target.name === 'startFrom') {
          original = startingPoint(event.target.value, true);
          mode = original.mode;
          form.querySelector('.dialog-body').innerHTML = startField(event.target.value) + schemeForm(original, { sharedWith, subject });
          checkFormula(form);
          form.querySelector('#scheme-start').focus();
          return;
        }
        if (event.target.name !== 'mode') return;
        const scheme = readScheme(form, original);
        mode = event.target.value;
        // Starting a formula from scratch: begin with the exams added up, which gives the same result
        if (mode === 'formula' && !form.elements.formula.value.trim()) {
          const total = scheme.parts.reduce((sum, item) => sum + (item.weight > 0 ? item.weight : 0), 0) || 1;
          form.elements.formula.value = scheme.parts
            .filter(item => item.weight > 0)
            .map(item => `${Number((item.weight / total).toFixed(4))}*${item.key}`)
            .join(' + ');
        }
        form.querySelector('#formula-field').hidden = mode !== 'formula';
        form.querySelector('#scheme-mode-hint').textContent = modeHint(mode);
        redrawRows(scheme.parts);
      });
      form.addEventListener('input', event => {
        if (event.target.name === 'formula' || /^part-\d+-key$/.test(event.target.name)) checkFormula(form);
      });
      checkFormula(form);
    },
    onSubmit: form => {
      const scheme = readScheme(form, original);
      if (!showErrors(form, checkScheme(scheme))) return false;
      const onlyThis = form.elements.onlyThis?.checked;
      if (existing && onlyThis) {
        const copy = { ...scheme, id: newId() };
        if (copy.name === existing.name) copy.name = `${existing.name} (${subject.name})`.slice(0, 60);
        edit(state => {
          state.schemes.push(copy);
          state.subjects.find(item => item.id === subject.id).schemeId = copy.id;
        }, `Saved ${copy.name} for ${subject.name}`);
        return;
      }
      if (existing) {
        edit(state => {
          state.schemes[state.schemes.findIndex(item => item.id === existing.id)] = scheme;
        }, `Saved ${scheme.name}`);
        return;
      }
      edit(state => {
        state.schemes.push(scheme);
        if (subject) state.subjects.find(item => item.id === subject.id).schemeId = scheme.id;
      }, `Added ${scheme.name}`);
    },
    onDelete: existing
      ? (form, api) => {
          const users = usersOf(existing.id);
          if (users.length) {
            api.showError(`${names(users)} use${users.length === 1 ? 's' : ''} this scheme. Choose another scheme for ${users.length === 1 ? 'it' : 'them'} first, in Edit subject.`);
            return false;
          }
          if (S.schemes.length <= 1) {
            api.showError('Keep at least one marking scheme.');
            return false;
          }
          edit(state => {
            state.schemes = state.schemes.filter(item => item.id !== existing.id);
          }, `Deleted ${existing.name}`);
        }
      : null,
  });
};

/** The list of schemes on the Exams page, each with how many subjects use it. */
/** The schemes as a list with an edit button each, then New scheme. Used by Exams and Settings. */
export const schemeItems = (state = S) => `
    <ul class="scheme-list">
      ${state.schemes
        .map(scheme => {
          const count = usersOf(scheme.id, state).length;
          return `
          <li class="scheme-item">
            <span class="scheme-item-name">${esc(scheme.name)}</span>
            <span class="scheme-item-meta">${esc(scheme.parts.map(item => item.name).join(' · '))} · ${count ? `${count} subject${count === 1 ? '' : 's'}` : 'not used'}</span>
            <button type="button" class="icon-btn" id="edit-scheme-${esc(scheme.id)}" data-action="edit-scheme" data-scheme="${esc(scheme.id)}" aria-label="Edit ${esc(scheme.name)}">${icon('edit')}</button>
          </li>`;
        })
        .join('')}
    </ul>`;

export const schemeList = (state = S) => `
  <section class="settings-section scheme-section" aria-labelledby="schemes-heading">
    <div class="section-head">
      <h2 class="section-label" id="schemes-heading">Marking schemes</h2>
      <button type="button" class="btn" id="new-scheme" data-action="new-scheme">New scheme</button>
    </div>
    <p class="section-note">How each college turns exam marks into a final %. Choose one for a subject in Edit subject.</p>
    ${schemeItems(state)}
  </section>`;

/** Handle New scheme and the edit buttons inside a page root. */
export const bindSchemes = root => {
  root.addEventListener('click', event => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    if (button.dataset.action === 'new-scheme') openSchemeDialog();
    if (button.dataset.action === 'edit-scheme') {
      if (!S.schemes.some(scheme => scheme.id === button.dataset.scheme)) {
        toast('That scheme is gone. It may have been deleted in another tab.');
        return;
      }
      openSchemeDialog({ schemeId: button.dataset.scheme, subjectId: button.dataset.subject });
    }
  });
};
