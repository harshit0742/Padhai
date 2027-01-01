/* ---------- templates-ui: look at a template, add it, and share your own ----------
   Everything shown here may come from a stranger's link or file, so it has been through
   readTemplate() (templates.js) and every piece of text goes through esc(). */
import { S, edit, newId } from '../store.js';
import { dialog, esc, field, fieldError, toast } from '../ui.js';
import { creditsText } from '../marks.js';
import {
  LONG_LINK, MAX_TEMPLATE_ABOUT, MAX_TEMPLATE_NAME, MAX_TEMPLATE_SUBJECTS, applyTemplate, countsOf, countsText, makeTemplate, outline,
  packTemplate, readTemplate, readTemplateFile, templateFile, templateInAddress, templateUrl, unpackTemplate,
} from '../templates.js';
import { STARTER_TEMPLATES } from '../starter-templates.js';
import { withoutQuery } from '../invite.js';
import { dropExample } from './example.js';
import { currentTerm, termOptions } from './terms.js';
import { download } from './data-ui.js';
import { openFeedback } from './feedback.js';

const MAX_FILE = 1024 * 1024;

// ---------- looking at a template and adding it ----------
const subjectRow = (template, subject, index) => {
  const chapters = outline(subject);
  const scheme = template.schemes.find(item => item.id === subject.schemeId);
  const facts = [countsText({ ...countsOf([subject]), subjects: 0 }) || 'No chapters', scheme?.name, creditsText(subject)].filter(Boolean).join(' · ');
  return `
    <div class="tpl-subject" data-testid="template-subject">
      <label class="choice tpl-pick" for="tpl-pick-${index}"><input type="checkbox" id="tpl-pick-${index}" name="pick" value="${index}" checked> <span>${esc(subject.name)}</span></label>
      ${chapters.length
        ? `<details class="tpl-more"><summary>${esc(facts)}</summary>
            <ol class="tpl-chapters">${chapters.map(chapter => `<li><strong>${esc(chapter.title)}</strong>${chapter.topics.length ? `<span>${esc(chapter.topics.join(', '))}</span>` : ''}</li>`).join('')}</ol>
          </details>`
        : `<p class="tpl-more">${esc(facts)}</p>`}
    </div>`;
};

/**
 * Show what's inside a template, with a button to add it. `starter` is the ready-made template it
 * came from (only those carry Padhai's own note); otherwise it came from a link or file.
 */
export const openTemplate = (template, { starter = null } = {}) => {
  const oneSubject = template.subjects.length === 1;
  const terms = S.example ? '' : termOptions(S, oneSubject ? currentTerm().id : null);
  const api = dialog({
    title: template.name,
    submitLabel: 'Add to Padhai',
    body: `
      ${template.about ? `<p class="section-note dialog-note">${esc(template.about)}</p>` : ''}
      <p class="field-hint">${starter ? esc(starter.check) : 'Someone shared this template with you. Padhai hasn’t checked it, so look through it first.'}</p>
      <fieldset class="field tpl-subjects">
        <legend>Subjects to add</legend>
        ${template.subjects.map((subject, index) => subjectRow(template, subject, index)).join('')}
      </fieldset>
      ${terms
        ? `<div class="field">
            <label for="tpl-term">Add to</label>
            <select id="tpl-term" name="term"><option value="">A new term: ${esc(template.term.name)}</option>${terms}</select>
          </div>`
        : ''}
      <p class="field-hint">${S.example ? 'Adding this clears the example data first. Undo brings it back.' : 'You get your own copy, so you can change anything afterwards.'}</p>
      <p class="dialog-switch"><button type="button" class="link-btn" id="tpl-report">Report a mistake in this template</button></p>`,
    mount: (form, { close }) => {
      form.querySelector('#tpl-report').addEventListener('click', () => {
        close();
        openFeedback({ kind: 'template', about: template.name });
      });
    },
    onSubmit: (form, { showError }) => {
      const picked = [...form.querySelectorAll('[name=pick]:checked')].map(box => Number(box.value));
      if (!picked.length) {
        showError('Tick at least one subject to add.');
        return false;
      }
      const termId = form.elements.term?.value || null;
      edit(state => {
        if (state.example) dropExample(state, newId);
        applyTemplate(state, template, { picked, termId, makeId: newId });
      }, `Added ${oneSubject || picked.length > 1 ? template.name : template.subjects[picked[0]].name}`);
      location.hash = '#subjects';
    },
  });
  // A template from a link has done its job once its window closes: reloading shouldn't open it again
  api.element.addEventListener('close', () => {
    if (templateInAddress(location.hash)) history.replaceState(history.state, '', `${location.pathname}${location.search}${withoutQuery(location.hash)}`);
  });
  return api;
};

export const openStarter = id => {
  const starter = STARTER_TEMPLATES.find(item => item.id === id);
  if (starter) openTemplate(readTemplate(starter).template, { starter });
  return Boolean(starter);
};

// The link being opened, so a redraw of the page doesn't open it twice
let opening = '';
/** Open the template in the address, if there is one. The Templates page calls this each time it's drawn. */
export const openFromAddress = async () => {
  const found = templateInAddress(location.hash);
  const hash = location.hash;
  if (!found || opening === hash || document.querySelector('dialog[open]')) return;
  opening = hash;
  try {
    const { template, error } = found.packed === undefined ? {} : await unpackTemplate(found.packed);
    // They may have moved on while it was being unpacked
    if (location.hash !== hash || document.querySelector('dialog[open]')) return;
    if (template) openTemplate(template);
    else if (!(found.starter && openStarter(found.starter))) {
      toast(error ?? 'That template isn’t here any more. These are the ones Padhai has now.', { duration: 8000 });
      history.replaceState(history.state, '', `${location.pathname}${location.search}${withoutQuery(hash)}`);
    }
  } finally {
    opening = '';
  }
};

/** Read a file the student picked and show what's in it. */
export const openTemplateFile = async file => {
  if (!file) return;
  let result;
  try {
    result = file.size > MAX_FILE ? { error: 'That file is too big to be a Padhai template.' } : readTemplateFile(await file.text());
  } catch {
    result = { error: 'Padhai couldn’t read that file. Save it on this device and try again.' };
  }
  if (result.error) toast(result.error, { duration: 8000 });
  else openTemplate(result.template);
};

// ---------- sharing your own ----------
// On phones the share sheet (WhatsApp, Telegram…); on laptops, Copy
const canShare = () => typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches;

const shareRows = (termId, ticked) => {
  const subjects = S.subjects.filter(subject => subject.termId === termId);
  if (!subjects.length) return '<p class="empty-note">This term has no subjects yet.</p>';
  return subjects
    .map(subject => `<label class="choice" for="share-sub-${esc(subject.id)}"><input type="checkbox" id="share-sub-${esc(subject.id)}" name="subject" value="${esc(subject.id)}"${!ticked || ticked === subject.id ? ' checked' : ''}> <span>${esc(subject.name)}</span></label>`)
    .join('');
};

const showLink = url =>
  dialog({
    title: 'Your template link',
    submitLabel: 'Done',
    body: `
      <div class="field">
        <label for="template-link">Template link</label>
        <input id="template-link" type="text" readonly value="${esc(url)}">
        <p class="field-hint">Select the link and copy it into a message.</p>
      </div>`,
    mount: form => setTimeout(() => form.querySelector('#template-link')?.select()),
    onSubmit: () => true,
  });

/** Share subjects as a template: one of them when `subjectId` is given, else the whole term shown. */
export const openShareTemplate = ({ subjectId = null } = {}) => {
  const subject = S.subjects.find(item => item.id === subjectId);
  const term = S.terms.find(item => item.id === subject?.termId) ?? currentTerm();
  let ready = null; // { template, url } for what's ticked and typed now
  let turn = 0;
  dialog({
    title: 'Share as a template',
    submitLabel: canShare() ? 'Share link' : 'Copy link',
    body: `
      <p class="section-note dialog-note">Anyone who opens it can add a copy of these subjects, with their chapters, topics, credits and marking schemes. <strong>Your marks, targets, progress, dates, notes and tasks are never included.</strong></p>
      ${field({ id: 'share-name', name: 'name', label: 'Name', value: (subject ?? term).name.slice(0, MAX_TEMPLATE_NAME), attrs: `maxlength="${MAX_TEMPLATE_NAME}" placeholder="Class 12 Science"` })}
      ${field({ id: 'share-about', name: 'about', label: 'What is it for? (optional)', attrs: `maxlength="${MAX_TEMPLATE_ABOUT}" placeholder="CBSE, 2026–27"` })}
      ${S.terms.length > 1 ? `<div class="field"><label for="share-term">Term</label><select id="share-term" name="term">${termOptions(S, term.id)}</select></div>` : ''}
      <fieldset class="field"><legend>Subjects</legend><div class="tpl-share-list" id="share-list">${shareRows(term.id, subject?.id)}</div></fieldset>
      <p class="field-hint" id="share-size" role="status"></p>
      <p class="tt-actions"><button type="button" class="btn" id="share-file">Save as a file</button></p>`,
    mount: (form, { showError }) => {
      const size = form.querySelector('#share-size');
      // The link is made ahead of time, because browsers only allow copying straight after a press
      const prepare = async () => {
        const mine = (turn += 1);
        ready = null;
        showError('');
        const subjectIds = [...form.querySelectorAll('[name=subject]:checked')].map(box => box.value);
        const name = form.elements.name.value.trim();
        if (!subjectIds.length || !name) {
          size.textContent = '';
          return;
        }
        const { template } = makeTemplate(S, { subjectIds, name, about: form.elements.about.value });
        if (!template) return;
        const url = templateUrl(location.href, await packTemplate(template));
        if (mine !== turn) return;
        ready = { template, url };
        const counts = countsText(countsOf(template.subjects));
        size.textContent = url.length > LONG_LINK
          ? `${counts}. This link is long, and some chat apps may cut it. Save as a file is safer.`
          : `${counts}.`;
      };
      form.prepare = prepare;
      form.addEventListener('input', event => {
        if (event.target.name === 'name') fieldError(form, 'name', '');
        if (event.target.name !== 'term') prepare();
      });
      form.addEventListener('change', event => {
        if (event.target.name !== 'term') return;
        form.querySelector('#share-list').innerHTML = shareRows(event.target.value);
        prepare();
      });
      form.querySelector('#share-file').addEventListener('click', async () => {
        if (!checkShare(form, showError)) return;
        if (!ready) await prepare();
        if (!ready) return;
        download(templateFile(ready.template));
        toast('Saved the template. The file is in your downloads, ready to send.');
      });
      prepare();
    },
    onSubmit: (form, api) => {
      if (!checkShare(form, api.showError)) return false;
      (async () => {
        if (!ready) await form.prepare();
        if (!ready) return;
        const { template, url } = ready;
        if (canShare()) {
          try {
            await navigator.share({ title: 'Padhai', text: `“${template.name}” is a Padhai template. Open this link to look at it and add it:`, url });
            api.close();
            return;
          } catch (error) {
            if (error?.name === 'AbortError') return;
            // Otherwise fall through to Copy
          }
        }
        try {
          await navigator.clipboard.writeText(url);
          api.close();
          toast('Copied the template link. Paste it in a message.');
        } catch {
          api.close();
          showLink(url);
        }
      })();
      return false;
    },
  });
};

const checkShare = (form, showError) => {
  if (!fieldError(form, 'name', form.elements.name.value.trim() ? '' : 'Give the template a name.')) {
    form.elements.name.focus();
    return false;
  }
  const count = form.querySelectorAll('[name=subject]:checked').length;
  if (count && count <= MAX_TEMPLATE_SUBJECTS) return true;
  showError(count ? `A template can hold up to ${MAX_TEMPLATE_SUBJECTS} subjects. Untick ${count - MAX_TEMPLATE_SUBJECTS}.` : 'Tick at least one subject to share.');
  return false;
};
