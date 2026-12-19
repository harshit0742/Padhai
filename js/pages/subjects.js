/* ---------- subjects: Subjects page, and the add and edit subject dialog ---------- */
import { S, edit, newId } from '../store.js';
import { dialog, esc, field, fieldError, illustration, pageLayout, progressBar } from '../ui.js';
import { icon } from '../icons.js';
import { progress } from '../chapters.js';
import { currentTerm, formatTarget, openTermDialog, switchTerm, termOptions } from '../features/terms.js';
import { schemeOptions, scoreLine } from '../features/marks-ui.js';

// The six subject colours from design/themes.css (--h0 … --h5)
export const HUES = ['Copper', 'Rose', 'Sage', 'Blue', 'Gold', 'Lilac'];
export const hueOf = subject => (Number.isInteger(subject.hue) && subject.hue >= 0 && subject.hue < HUES.length ? subject.hue : 0);

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

const subjectCard = subject => {
  const { done, total, percent } = progress(subject);
  const hue = `var(--h${hueOf(subject)})`;
  return `
    <article class="card subject-card" data-testid="subject-card" data-id="${esc(subject.id)}" style="--dot: ${hue}">
      <div class="subject-head">
        <span class="subject-dot" aria-hidden="true"></span>
        <h2 class="subject-name"><a class="subject-link" href="#subject/${esc(subject.id)}">${esc(subject.name)}</a></h2>
        <button type="button" class="icon-btn" id="edit-subject-${esc(subject.id)}" data-action="edit-subject" data-id="${esc(subject.id)}" aria-label="Edit ${esc(subject.name)}">${icon('edit')}</button>
      </div>
      <p class="subject-meta">${esc(plural(subject.credits, 'credit'))} · Target ${esc(subject.target)}%</p>
      <p class="subject-score score-zone" data-testid="subject-score"><span class="score">${esc(scoreLine(subject))}</span></p>
      ${
        total
          ? `${progressBar(done, total, `${subject.name} syllabus`, hue)}
             <p class="subject-progress">${done} of ${plural(total, 'topic')} done · ${percent}%</p>`
          : '<p class="subject-progress">No chapters yet</p>'
      }
    </article>`;
};

const termBar = (state, term) => `
  <div class="term-bar">
    <div class="field term-field">
      <label for="subjects-term">Term</label>
      <select id="subjects-term">${termOptions(state, term.id)}</select>
    </div>
    <p class="term-target">Target ${esc(formatTarget(term))}</p>
    <div class="term-actions">
      <button type="button" class="btn" id="edit-term" data-action="edit-term">Edit term</button>
      <button type="button" class="btn" id="add-term" data-action="add-term">Add term</button>
    </div>
  </div>`;

const emptyState = term => `
  <section class="card empty-state" data-testid="subjects-empty">
    ${illustration()}
    <p class="empty-text">Add your subjects once and see how far along each one is.</p>
    <p class="empty-note">${esc(term.name)} has no subjects yet. Press Add subject to start.</p>
  </section>`;

const subjectForm = (subject, state) => `
  ${field({ id: 'subject-name', name: 'name', label: 'Name', value: subject.name, attrs: 'maxlength="80" placeholder="Engineering Mathematics-I"' })}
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
    ${field({ id: 'subject-credits', name: 'credits', label: 'Credits', value: subject.credits, type: 'number', attrs: 'min="0" max="40" step="0.5" inputmode="decimal"' })}
    ${field({ id: 'subject-target', name: 'target', label: 'Target %', value: subject.target, type: 'number', attrs: 'min="0" max="100" step="1" inputmode="decimal"' })}
  </div>
  <div class="field">
    <label for="subject-term">Term</label>
    <select id="subject-term" name="termId">${termOptions(state, subject.termId)}</select>
  </div>
  <div class="field">
    <label for="subject-scheme">Marking scheme</label>
    <select id="subject-scheme" name="schemeId" aria-describedby="subject-scheme-hint">${schemeOptions(state, subject.schemeId)}</select>
    <p class="field-hint" id="subject-scheme-hint">How your college turns exam marks into a final %. Marks you've entered are kept if you switch.</p>
  </div>`;

/** Read and check the form. Returns the values, or null after showing errors. */
const readSubjectForm = form => {
  const name = form.elements.name.value.trim().slice(0, 80);
  const creditsRaw = form.elements.credits.value.trim();
  const targetRaw = form.elements.target.value.trim();
  const credits = Number(creditsRaw);
  const target = Number(targetRaw);
  const checks = [
    fieldError(form, 'name', name ? '' : 'Give the subject a name.'),
    fieldError(form, 'credits', creditsRaw !== '' && credits >= 0 && credits <= 40 ? '' : 'Enter credits between 0 and 40.'),
    fieldError(form, 'target', targetRaw !== '' && target >= 0 && target <= 100 ? '' : 'Enter a target between 0 and 100.'),
  ];
  if (checks.includes(false)) return null;
  const termId = S.terms.some(term => term.id === form.elements.termId.value) ? form.elements.termId.value : currentTerm().id;
  const schemeId = S.schemes.some(scheme => scheme.id === form.elements.schemeId.value) ? form.elements.schemeId.value : S.schemes[0].id;
  return { name, credits, target, termId, schemeId, hue: Number(form.elements.hue.value) || 0 };
};

/** Open the add subject dialog (no id) or the edit dialog for one subject. */
export const openSubjectDialog = (subjectId, { afterDelete } = {}) => {
  const existing = S.subjects.find(item => item.id === subjectId);
  const term = currentTerm();
  const start = existing ?? {
    name: '',
    hue: S.subjects.length % HUES.length,
    credits: 3,
    target: term.kind === 'pct' ? term.target : 75,
    termId: term.id,
    // A new subject starts with the scheme of the last subject in this term
    schemeId: S.subjects.filter(item => item.termId === term.id).at(-1)?.schemeId ?? 'eng-theory',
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
          state.subjects.push({ id: newId(), scores: {}, scoreDates: {}, chapters: [], ...values });
        }, `Added ${values.name}`);
        return;
      }
      const moved = values.termId !== existing.termId;
      edit(
        state => {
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
      },
      `${termBar(state, term)}
       ${subjects.length ? `<div class="subject-grid">${subjects.map(subjectCard).join('')}</div>` : emptyState(term)}`,
    );
  },
  mount: root => {
    root.addEventListener('click', event => {
      const button = event.target.closest('[data-action]');
      if (!button) return;
      if (button.dataset.action === 'add-subject') openSubjectDialog();
      if (button.dataset.action === 'edit-subject') openSubjectDialog(button.dataset.id);
      if (button.dataset.action === 'edit-term') openTermDialog(currentTerm().id);
      if (button.dataset.action === 'add-term') openTermDialog();
    });
    root.addEventListener('change', event => {
      if (event.target.id === 'subjects-term') switchTerm(event.target.value);
    });
  },
};
