/* ---------- templates-ui: look at a template, add it, and share your own ----------
   Everything shown here may come from a stranger's link or file, so it has been through
   readTemplate() (templates.js) and every piece of text goes through esc(). */
import { S, edit, newId } from '../store.js';
import { dialog, esc, toast } from '../ui.js';
import { creditsText } from '../marks.js';
import {
  LONG_LINK, applyTemplate, countsOf, countsText, outline,
  packTemplate, readTemplate, readTemplateFile, templateFile, templateInAddress, templateUrl, unpackTemplate,
} from '../templates.js';
import { STARTER_TEMPLATES } from '../starter-templates.js';
import { withoutQuery } from '../invite.js';
import { dropExample } from './example.js';
import { currentTerm, termOptions } from './terms.js';
import { download } from './data-ui.js';
import { openFeedback } from './feedback.js';
import { cloudReady } from './cloud.js';
import { countAdded } from './explore.js';
import { rememberSource } from '../template-updates.js';
import { bindLike, likeButton } from './like-button.js';
import { openPublish, openReportTemplate } from './publish-ui.js';
import { bindPicker, checkPicked, pickedIds, pickedTemplate, pickerFields } from './template-picker.js';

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

/** Where a template came from, as HTML. */
const origin = (starter, published) => {
  if (starter) return esc(starter.check);
  if (!published) return 'Someone shared this template with you. Padhai hasn’t checked it, so look through it first.';
  if (published.mine) return 'You published this. It looks like this to everyone else.';
  const { id, name, handle } = published.by;
  return `Made by ${id ? `<a href="#friend/${esc(id)}" id="tpl-author">${esc(name)}</a>` : esc(name)}${handle ? ` (@${esc(handle)})` : ''}. Padhai hasn’t checked it, so look through it first.`;
};

/**
 * Show what's inside a template, with a button to add it. `starter` is the ready-made template it
 * came from (only those carry Padhai's own note) and `published` its entry in Explore; otherwise it
 * came from a link or file.
 */
export const openTemplate = (template, { starter = null, published = null } = {}) => {
  const oneSubject = template.subjects.length === 1;
  const source = starter
    ? { id: starter.id, at: starter.updated, name: template.name }
    : published && !published.mine ? { id: published.code, at: published.edited, name: template.name } : null;
  // One shared subject usually belongs in this term. A ready-made exam like GATE gets its own,
  // so its marks don't count in a semester's average
  const terms = S.example ? '' : termOptions(S, oneSubject && !starter ? currentTerm().id : null);
  const api = dialog({
    title: template.name,
    submitLabel: 'Add to Padhai',
    body: `
      ${template.about ? `<p class="section-note dialog-note">${esc(template.about)}</p>` : ''}
      <p class="field-hint">${origin(starter, published)}</p>
      ${published && !published.mine ? likeButton(published, 'tpl-like') : ''}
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
      ${published?.mine ? '' : `<p class="dialog-switch"><button type="button" class="link-btn" id="tpl-report">${published ? 'Report this template' : 'Report a mistake in this template'}</button></p>`}`,
    mount: (form, { close }) => {
      if (published) bindLike(form, () => published);
      form.querySelector('#tpl-author')?.addEventListener('click', close);
      form.querySelector('#tpl-report')?.addEventListener('click', () => {
        close();
        if (published) openReportTemplate(published);
        else openFeedback({ kind: 'template', about: template.name });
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
        const { subjects } = applyTemplate(state, template, { picked, termId, makeId: newId });
        // So Padhai can say when there's a newer version. Your own template needs no telling
        if (source) rememberSource(subjects, template, picked, source);
      }, `Added ${oneSubject || picked.length > 1 ? template.name : template.subjects[picked[0]].name}`);
      if (published) countAdded(published.code);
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
      ${pickerFields({ name: (subject ?? term).name, termId: term.id, ticked: item => !subject || item === subject })}
      <p class="field-hint" id="share-size" role="status"></p>
      <p class="tt-actions"><button type="button" class="btn" id="share-file">Save as a file</button>${cloudReady() ? '<button type="button" class="btn" id="share-publish">Publish for everyone</button>' : ''}</p>`,
    mount: (form, { showError, close }) => {
      const size = form.querySelector('#share-size');
      // The link is made ahead of time, because browsers only allow copying straight after a press
      const prepare = async () => {
        const mine = (turn += 1);
        ready = null;
        showError('');
        const template = pickedTemplate(form);
        if (!template) {
          size.textContent = '';
          return;
        }
        const url = templateUrl(location.href, await packTemplate(template));
        if (mine !== turn) return;
        ready = { template, url };
        const counts = countsText(countsOf(template.subjects));
        size.textContent = url.length > LONG_LINK
          ? `${counts}. This link is long, and some chat apps may cut it. Save as a file is safer.`
          : `${counts}.`;
      };
      form.prepare = prepare;
      bindPicker(form, prepare);
      form.querySelector('#share-publish')?.addEventListener('click', () => {
        const typed = { name: form.elements.name.value, about: form.elements.about.value, termId: form.elements.term?.value ?? term.id, subjectIds: pickedIds(form) };
        close();
        openPublish(typed);
      });
      form.querySelector('#share-file').addEventListener('click', async () => {
        if (!checkPicked(form, showError)) return;
        if (!ready) await prepare();
        if (!ready) return;
        download(templateFile(ready.template));
        toast('Saved the template. The file is in your downloads, ready to send.');
      });
      prepare();
    },
    onSubmit: (form, api) => {
      if (!checkPicked(form, api.showError)) return false;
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
