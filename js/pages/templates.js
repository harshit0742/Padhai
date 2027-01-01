/* ---------- templates: ready-made syllabuses to add, and sharing your own (#templates) ----------
   #templates?t=<packed> opens a shared template, #templates?open=<id> a ready-made one and
   #templates?id=<code> a published one (kept by features/invite.js until they're signed in). */
import { esc, pageLayout, section } from '../ui.js';
import { STARTER_TEMPLATES } from '../starter-templates.js';
import { countsOf, countsText } from '../templates.js';
import { openFeedback } from '../features/feedback.js';
import { exploreSection, mountExplore } from '../features/explore-ui.js';
import { mountUpdates, updateNotes } from '../features/template-updates.js';
import { openFromAddress, openShareTemplate, openStarter, openTemplateFile } from '../features/templates-ui.js';

const starterCard = item => `
  <article class="card tpl-card" data-testid="template-card" aria-labelledby="tpl-name-${item.id}">
    <h3 class="tpl-name" id="tpl-name-${item.id}">${esc(item.name)}</h3>
    <p class="tpl-about">${esc(item.about)}</p>
    <p class="tile-meta">${esc(countsText(countsOf(item.subjects)))}</p>
    <button type="button" class="btn" id="tpl-open-${item.id}" data-action="open-starter" data-id="${item.id}">Look inside<span class="sr-only"> ${esc(item.name)}</span></button>
  </article>`;

export default {
  title: 'Templates',
  iconName: 'templates',
  render: state =>
    pageLayout(
      {
        title: 'Templates',
        help: 'A template is a ready-made syllabus: subjects, chapters, topics and how marks count. Add one to start quickly, share your own subjects by link or file, or publish them in Explore for everyone. Your marks and notes are never shared.',
        lead: 'Add a whole syllabus in one tap, or share yours so nobody else has to type it.',
        action: { label: 'Share a template', id: 'share-template' },
      },
      updateNotes(state) + section({ title: 'Ready-made', id: 'starters-title' }, `<div class="tpl-grid">${STARTER_TEMPLATES.map(starterCard).join('')}</div>`) +
        exploreSection() +
        section(
          { title: 'From a friend', id: 'friend-template-title' },
          `<p class="section-note">If someone sent you a link, open it and the template shows up here. If they sent a file, open it with this button. Nothing is added until you say so.</p>
          <button type="button" class="btn" id="open-template-file" data-action="open-template-file">Open a template file</button>
          <input type="file" id="template-file" accept=".json,application/json" aria-label="Template file" hidden>`,
        ) +
        section(
          { title: 'Something wrong or missing?', id: 'template-feedback-title' },
          `<p class="section-note">Tell us about a mistake in a template, or which exam or course you’d like next.</p>
          <button type="button" class="btn" id="template-feedback" data-action="template-feedback">Send feedback</button>`,
        ),
    ),
  mount: root => {
    root.addEventListener('click', event => {
      const button = event.target.closest('[data-action]');
      const action = button?.dataset.action;
      if (action === 'share-template') openShareTemplate();
      if (action === 'open-starter') openStarter(button.dataset.id);
      if (action === 'open-template-file') root.querySelector('#template-file').click();
      if (action === 'template-feedback') openFeedback({ kind: 'template' });
    });
    root.addEventListener('change', event => {
      if (event.target.id !== 'template-file') return;
      openTemplateFile(event.target.files?.[0]);
      event.target.value = '';
    });
    openFromAddress();
    mountExplore(root);
    mountUpdates(root);
  },
};
