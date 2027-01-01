/* ---------- publish-ui: publish, update, remove and report a template (Explore) ---------- */
import { S } from '../store.js';
import { dialog, esc, fieldError, toast } from '../ui.js';
import { TEMPLATE_KINDS, webAddress } from '../templates.js';
import { busy, openSignIn } from './account-ui.js';
import { currentUser } from './cloud.js';
import { publishTemplate, removeTemplate, reportTemplate, updateTemplate } from './explore.js';
import { shareInvite } from './invite.js';
import { loadSocial, socialState } from './social.js';
import { confirmAction, openProfileDialog } from './social-ui.js';
import { bindPicker, checkPicked, pickedTemplate, pickerFields } from './template-picker.js';
import { currentTerm } from './terms.js';

const redraw = () => window.dispatchEvent(new Event('padhai:redraw'));

const published = (name, code) =>
  dialog({
    title: 'Published',
    submitLabel: 'Copy link',
    body: `<p class="section-note dialog-note">Anyone signed in to Padhai can now find <strong>${esc(name)}</strong> in Explore. You can also send its short link. To change or remove it, go to Your templates on the Templates page.</p>`,
    onSubmit: () => {
      shareInvite({ kind: 'template', value: code, name });
    },
  });

/** The fields start from what was typed in the share window, or from `item` when updating it. */
const openForm = ({ item, name, about, termId, subjectIds }) => {
  const names = new Set(item?.subjects);
  // Updating: the term that holds most of the template's subjects, with those ticked
  const matches = id => S.subjects.filter(subject => subject.termId === id && names.has(subject.name)).length;
  const term = item
    ? S.terms.reduce((best, next) => (matches(next.id) > matches(best.id) ? next : best), currentTerm())
    : S.terms.find(next => next.id === termId) ?? currentTerm();
  const ticked = item ? subject => names.has(subject.name) : subject => !subjectIds || subjectIds.includes(subject.id);
  const me = socialState().profile;
  dialog({
    title: item ? `Update ${item.name}` : 'Publish a template',
    submitLabel: item ? 'Update' : 'Publish',
    body: `
      <p class="section-note dialog-note">${item
        ? 'This replaces what’s published with your subjects as they are now. The link stays the same, and people who already added it keep their copy.'
        : `Anyone signed in to Padhai can see this, with your name and <strong>@${esc(me.handle)}</strong> on it. You can update or remove it at any time.`}
        <strong>Your marks, targets, progress, dates, notes and tasks are never included.</strong></p>
      ${pickerFields({ name: item?.name ?? name ?? term.name, about: item?.about ?? about, termId: term.id, ticked })}
      <div class="field">
        <label for="publish-kind">Who is it for?</label>
        <select id="publish-kind" name="kind"><option value="">Choose one</option>${TEMPLATE_KINDS.map(kind => `<option value="${kind.id}"${kind.id === item?.kind ? ' selected' : ''}>${esc(kind.label)}</option>`).join('')}</select>
        <p class="field-error" id="publish-kind-error" hidden></p>
      </div>`,
    mount: (form, { showError }) => bindPicker(form, () => showError('')),
    onSubmit: (form, api) => {
      if (form.getAttribute('aria-busy') === 'true') return false;
      const kind = form.elements.kind.value;
      if (!checkPicked(form, api.showError)) return false;
      if (!fieldError(form, 'kind', kind ? '' : 'Choose who it’s for, so the right people find it.')) return false;
      const template = pickedTemplate(form);
      const address = webAddress(`${template.name} ${template.about} ${template.subjects.map(subject => `${subject.name} ${subject.chapters}`).join(' ')}`);
      if (address) {
        api.showError(`Templates can’t hold web addresses. Take out “${address.slice(0, 60)}” and try again.`);
        return false;
      }
      busy(api, item ? 'Updating…' : 'Publishing…');
      (item ? updateTemplate(item.code, template, kind) : publishTemplate(template, kind))
        .then(code => {
          api.close();
          redraw();
          if (item) toast(`Updated ${template.name}`);
          else published(template.name, code);
        })
        .catch(error => {
          busy(api, '');
          api.showError(error.message);
        });
      return false;
    },
  });
};

/** Publish (or update `item`), after making sure there's an account and a profile to publish under. */
export const openPublish = async (options = {}) => {
  if (!currentUser()) {
    toast('Sign in first, then publish. Your handle goes on the template.');
    openSignIn();
    return;
  }
  if (S.example) {
    toast('These are example subjects. Add your own first, then publish them.');
    return;
  }
  const social = socialState();
  if (social.status !== 'ready' || social.userId !== currentUser().id) await loadSocial({ force: true });
  if (document.querySelector('dialog[open]')) return;
  if (socialState().status !== 'ready') {
    toast(socialState().error || 'Padhai couldn’t load your profile. Try again in a minute.');
    return;
  }
  if (socialState().profile) openForm(options);
  else openProfileDialog({ onDone: () => openForm(options) });
};

export const openRemove = item =>
  confirmAction({
    title: `Remove ${item.name}?`,
    note: 'It leaves Explore and its link stops working. This can’t be undone. People who already added it keep their copy, and your own subjects stay.',
    submitLabel: 'Remove',
    working: 'Removing…',
    run: () => removeTemplate(item.code),
    done: `Removed ${item.name}`,
  });

export const openReportTemplate = item =>
  dialog({
    title: 'Report this template',
    submitLabel: 'Send report',
    body: `
      <p class="section-note dialog-note">Tell us what’s wrong with <strong>${esc(item.name)}</strong>, such as spam, something rude, or a wrong syllabus. Padhai’s owner reads every report. Its author isn’t told who reported it.</p>
      <div class="field">
        <label for="template-why">What’s wrong?</label>
        <textarea id="template-why" name="why" rows="3" maxlength="500"></textarea>
        <p class="field-error" id="template-why-error" hidden></p>
      </div>`,
    onSubmit: (form, api) => {
      const why = form.elements.why.value.trim();
      if (!fieldError(form, 'why', why ? '' : 'Say what’s wrong in a few words.')) return false;
      busy(api, 'Sending…');
      reportTemplate(item.code, why)
        .then(() => {
          api.close();
          toast('Report sent. Thank you for telling us.');
        })
        .catch(error => {
          busy(api, '');
          api.showError(error.message);
        });
      return false;
    },
  });
