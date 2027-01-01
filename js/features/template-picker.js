/* ---------- template-picker: the name, description and subjects fields ----------
   Shared by the Share as a template and Publish windows. */
import { S } from '../store.js';
import { esc, field, fieldError } from '../ui.js';
import { MAX_TEMPLATE_ABOUT, MAX_TEMPLATE_NAME, MAX_TEMPLATE_SUBJECTS, makeTemplate } from '../templates.js';
import { termOptions } from './terms.js';

/** The term's subjects as checkboxes. `ticked(subject)` says which start ticked. */
const subjectRows = (termId, ticked = () => true) => {
  const subjects = S.subjects.filter(subject => subject.termId === termId);
  if (!subjects.length) return '<p class="empty-note">This term has no subjects yet.</p>';
  return subjects
    .map(subject => `<label class="choice" for="share-sub-${esc(subject.id)}"><input type="checkbox" id="share-sub-${esc(subject.id)}" name="subject" value="${esc(subject.id)}"${ticked(subject) ? ' checked' : ''}> <span>${esc(subject.name)}</span></label>`)
    .join('');
};

export const pickerFields = ({ name, about = '', termId, ticked }) => `
  ${field({ id: 'share-name', name: 'name', label: 'Name', value: name.slice(0, MAX_TEMPLATE_NAME), attrs: `maxlength="${MAX_TEMPLATE_NAME}" placeholder="Class 12 Science"` })}
  ${field({ id: 'share-about', name: 'about', label: 'What is it for? (optional)', value: about, attrs: `maxlength="${MAX_TEMPLATE_ABOUT}" placeholder="CBSE, 2026–27"` })}
  ${S.terms.length > 1 ? `<div class="field"><label for="share-term">Term</label><select id="share-term" name="term">${termOptions(S, termId)}</select></div>` : ''}
  <fieldset class="field"><legend>Subjects</legend><div class="tpl-share-list" id="share-list">${subjectRows(termId, ticked)}</div></fieldset>`;

/** Call once in the window's mount. `onChange` runs after anything above changes. */
export const bindPicker = (form, onChange) => {
  form.addEventListener('input', event => {
    if (event.target.name === 'name') fieldError(form, 'name', '');
    if (event.target.name !== 'term') onChange();
  });
  form.addEventListener('change', event => {
    if (event.target.name !== 'term') return;
    form.querySelector('#share-list').innerHTML = subjectRows(event.target.value);
    onChange();
  });
};

export const pickedIds = form => [...form.querySelectorAll('[name=subject]:checked')].map(box => box.value);

/** The template as it's filled in now, or null while it has no name or subjects. */
export const pickedTemplate = form => {
  const subjectIds = pickedIds(form);
  const name = form.elements.name.value.trim();
  if (!subjectIds.length || !name) return null;
  return makeTemplate(S, { subjectIds, name, about: form.elements.about.value }).template ?? null;
};

/** True when there's a name and 1 to 12 subjects; otherwise it says what's missing. */
export const checkPicked = (form, showError) => {
  if (!fieldError(form, 'name', form.elements.name.value.trim() ? '' : 'Give the template a name.')) {
    form.elements.name.focus();
    return false;
  }
  const count = pickedIds(form).length;
  if (count && count <= MAX_TEMPLATE_SUBJECTS) return true;
  showError(count ? `A template can hold up to ${MAX_TEMPLATE_SUBJECTS} subjects. Untick ${count - MAX_TEMPLATE_SUBJECTS}.` : 'Tick at least one subject to share.');
  return false;
};
