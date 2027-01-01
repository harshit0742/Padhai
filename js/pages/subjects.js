/* ---------- subjects: Subjects page, and the add and edit subject dialog ---------- */
import { S, edit, newId } from '../store.js';
import { dialog, esc, field, fieldError, illustration, pageLayout, section } from '../ui.js';
import { icon } from '../icons.js';
import { progress } from '../chapters.js';
import { currentTerm, formatTarget, openTermDialog, termOptions, termSelect } from '../features/terms.js';
import { schemeOptions } from '../features/marks-ui.js';
import { DEFAULT_SCHEME, adoptScheme, libraryScheme } from '../marks.js';
import { subjectTile } from '../features/subject-card.js';
import { bindReorder } from '../features/reorder.js';
import { openShareTemplate } from '../features/templates-ui.js';
import { mountUpdates, updateNotes } from '../features/template-updates.js';

// The six subject colours from design/themes.css (--h0 … --h5)
export const HUES = ['Copper', 'Rose', 'Sage', 'Blue', 'Gold', 'Lilac'];
export const hueOf = subject => (Number.isInteger(subject.hue) && subject.hue >= 0 && subject.hue < HUES.length ? subject.hue : 0);

const termTools = state => `
  ${termSelect(state)}
  <button type="button" class="btn" id="add-term" data-action="add-term">Add term</button>`;

// The term's name heads the section card, with its target and Edit term in the bar
const termRight = (term, hasSubjects) => `
  <span class="sec-right"><span class="term-target">Target ${esc(formatTarget(term))}</span>
  ${hasSubjects ? '<button type="button" class="link-btn" id="share-term" data-action="share-term">Share term</button>' : ''}
  <button type="button" class="link-btn" id="edit-term" data-action="edit-term">Edit term</button></span>`;

const emptyState = term => `
  <section class="card empty-state" data-testid="subjects-empty">
    ${illustration()}
    <p class="empty-text">Add your subjects once and see how far along each one is.</p>
    <p class="empty-note">${esc(term.name)} has no subjects yet. Press Add subject, or <a href="#templates" id="empty-templates">start from a template</a> like JEE or NEET.</p>
  </section>`;

const subjectForm = (subject, state) => `
  ${field({ id: 'subject-name', name: 'name', label: 'Name', value: subject.name, attrs: 'maxlength="80" placeholder="Mathematics"' })}
  <fieldset class="field">
    <legend>Colour</legend>
    <div class="hue-picker">
      ${HUES.map(
        (name, index) => `
        <label class="hue">
          <input class="sr-only" type="radio" name="hue" value="${index}"${index === hueOf(subject) ? ' checked' : ''}>
          <span class="hue-dot" style="background: var(--h${index})" aria-hidden="true"></span>
          <span class="sr-only">${name}</span>
        </label>`,
      ).join('')}
    </div>
  </fieldset>
  <div class="field-row">
    ${field({ id: 'subject-credits', name: 'credits', label: 'Credits (optional)', value: subject.credits ?? '', type: 'number', attrs: 'min="0" max="40" step="0.5" inputmode="decimal"' })}
    ${field({ id: 'subject-target', name: 'target', label: 'Target %', value: subject.target, type: 'number', attrs: 'min="0" max="100" step="1" inputmode="decimal"' })}
  </div>
  <p class="field-hint" id="subject-credits-hint">Leave credits blank if your course doesn’t use them. If none of your subjects has credits, they all count equally.</p>
  <div class="field">
    <label for="subject-term">Term</label>
    <select id="subject-term" name="termId">${termOptions(state, subject.termId)}</select>
  </div>
  <div class="field">
    <label for="subject-scheme">Marking scheme</label>
    <select id="subject-scheme" name="schemeId" aria-describedby="subject-scheme-hint">${schemeOptions(state, subject.schemeId, { library: true })}</select>
    <p class="field-hint" id="subject-scheme-hint">How your college, board or exam turns marks into a final %. The list also has school boards and exams like JEE, NEET, CAT, GATE, CA and UPSC. Marks you've entered are kept if you switch.</p>
  </div>`;

/** Read and check the form. Returns the values, or null after showing errors. */
const readSubjectForm = form => {
  const name = form.elements.name.value.trim().slice(0, 80);
  const creditsRaw = form.elements.credits.value.trim();
  const targetRaw = form.elements.target.value.trim();
  // Left blank means no credits, which isn't the same as 0 (a subject that never counts)
  const credits = creditsRaw === '' ? null : Number(creditsRaw);
  const target = Number(targetRaw);
  const checks = [
    fieldError(form, 'name', name ? '' : 'Give the subject a name.'),
    fieldError(form, 'credits', !form.elements.credits.validity.badInput && (credits === null || (credits >= 0 && credits <= 40)) ? '' : 'Enter credits between 0 and 40, or leave it blank.'),
    fieldError(form, 'target', targetRaw !== '' && target >= 0 && target <= 100 ? '' : 'Enter a target between 0 and 100.'),
  ];
  if (checks.includes(false)) return null;
  const termId = S.terms.some(term => term.id === form.elements.termId.value) ? form.elements.termId.value : currentTerm().id;
  // A scheme from the library is copied into the save when the subject is saved
  const picked = form.elements.schemeId.value;
  const schemeId = S.schemes.some(scheme => scheme.id === picked) || libraryScheme(picked) ? picked : S.schemes[0].id;
  return { name, credits, target, termId, schemeId, hue: Number(form.elements.hue.value) || 0 };
};

/** Open the add subject dialog (no id) or the edit dialog for one subject. */
export const openSubjectDialog = (subjectId, { afterDelete } = {}) => {
  const existing = S.subjects.find(item => item.id === subjectId);
  const term = currentTerm();
  const start = existing ?? {
    name: '',
    hue: S.subjects.length % HUES.length,
    credits: null,
    target: term.kind === 'pct' ? term.target : 75,
    termId: term.id,
    // A new subject starts with the scheme of the last subject in this term
    schemeId: S.subjects.filter(item => item.termId === term.id).at(-1)?.schemeId ?? DEFAULT_SCHEME,
  };
  dialog({
    title: existing ? 'Edit subject' : 'Add subject',
    submitLabel: existing ? 'Save' : 'Add subject',
    deleteLabel: 'Delete subject',
    body: subjectForm(start, S),
    onSubmit: form => {
      const values = readSubjectForm(form);
      if (!values) return false;
      if (!existing) {
        edit(state => {
          adoptScheme(state, values.schemeId);
          state.subjects.push({ id: newId(), scores: {}, scoreDates: {}, chapters: [], from: null, ...values });
        }, `Added ${values.name}`);
        return;
      }
      const moved = values.termId !== existing.termId;
      edit(
        state => {
          adoptScheme(state, values.schemeId);
          Object.assign(state.subjects.find(item => item.id === subjectId), values);
        },
        moved ? `Moved ${values.name} to ${S.terms.find(item => item.id === values.termId).name}` : 'Saved',
      );
    },
    onDelete: existing
      ? () => {
          edit(state => {
            state.subjects = state.subjects.filter(item => item.id !== subjectId);
          }, `Deleted ${existing.name}`);
          afterDelete?.();
        }
      : null,
  });
};

export default {
  title: 'Subjects',
  iconName: 'subjects',
  render: state => {
    const term = currentTerm(state);
    const subjects = state.subjects.filter(subject => subject.termId === term.id);
    return pageLayout(
      {
        title: 'Subjects',
        iconName: 'subjects',
        help: 'Every subject in the selected term, with your marks so far and how much of its syllabus you have finished.',
        action: { label: 'Add subject', id: 'add-subject' },
        tools: termTools(state),
      },
      updateNotes(state) + section(
        { title: term.name, id: 'subjects-term-title', right: termRight(term, subjects.length > 0) },
        subjects.length ? `<div class="tile-grid">${subjects.map(subject => subjectTile(subject, state, { hue: hueOf(subject), editable: true })).join('')}</div>` : emptyState(term),
      ),
    );
  },
  mount: root => {
    // Drag a tile by its grip, or move it with the arrow keys, to change the order
    bindReorder(root);
    mountUpdates(root);
    root.addEventListener('click', event => {
      const button = event.target.closest('[data-action]');
      if (!button) {
        // A tap anywhere on a tile opens its subject, like the name does. (A script and not one big
        // link, because the tile has buttons in it and Hide scores needs to know what you point at.)
        const tile = event.target.closest('.tile');
        if (tile && !event.target.closest('a, button') && !String(getSelection())) tile.querySelector('.subject-link').click();
        return;
      }
      if (button.dataset.action === 'add-subject') openSubjectDialog();
      if (button.dataset.action === 'edit-subject') openSubjectDialog(button.dataset.id);
      if (button.dataset.action === 'edit-term') openTermDialog(currentTerm().id);
      if (button.dataset.action === 'add-term') openTermDialog();
      if (button.dataset.action === 'share-term') openShareTemplate();
    });
  },
};
