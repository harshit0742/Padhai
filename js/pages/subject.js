/* ---------- subject: one subject's chapters and topics (#subject/<id>) ---------- */
import { esc, illustration, pageLayout, progressBar } from '../ui.js';
import { S, edit } from '../store.js';
import { inlineEdit } from '../features/inline-edit.js';
import { icon } from '../icons.js';
import { progress } from '../chapters.js';
import { creditsText, hasCredits } from '../marks.js';
import { bindSyllabus, chapterCard, findSubject, openAddChapters } from '../features/syllabus.js';
import { formatTarget } from '../features/terms.js';
import { hueOf, openSubjectDialog } from './subjects.js';
import { bindMarks, marksBlock, planBlock } from '../features/marks-ui.js';
import { bindSchemes } from '../features/scheme-editor.js';
import { openShareTemplate } from '../features/templates-ui.js';
import { bindResources, noteRow, openNoteDialog, openResourceDialog, resourceRow } from '../features/materials-ui.js';

/** This subject's notes and links, with buttons to add more. */
const materials = (state, subject) => {
  const notes = state.notes.filter(note => note.subjectId === subject.id).sort((a, b) => b.updated.localeCompare(a.updated));
  const links = state.res.filter(item => item.subjectId === subject.id);
  return `
    <section class="card material-card" aria-labelledby="materials-heading" data-testid="subject-materials">
      <h2 class="section-label" id="materials-heading">Notes and links</h2>
      ${notes.length ? `<ul class="material-list">${notes.map(note => noteRow(state, note)).join('')}</ul>` : ''}
      ${links.length ? `<ul class="material-list">${links.map(item => resourceRow(state, item)).join('')}</ul>` : ''}
      ${notes.length || links.length ? '' : '<p class="empty-note">Notes and links for this subject show up here.</p>'}
      <div class="tt-actions">
        <button type="button" class="btn" id="subject-add-note" data-action="subject-add-note">Add note</button>
        <button type="button" class="btn" id="subject-add-link" data-action="subject-add-link">Add link</button>
      </div>
    </section>`;
};

const missing = () =>
  pageLayout(
    { title: 'Subject not found', iconName: 'subjects', help: 'It may have been deleted, or the link is from another device.', action: { label: 'Go to Subjects', id: 'go-subjects', href: '#subjects' } },
    `<section class="card empty-state">${illustration()}<p class="empty-text">Pick a subject from the Subjects page or the Library in the menu.</p></section>`,
  );

export default {
  title: (state, [subjectId]) => findSubject(subjectId, state)?.name ?? 'Subject not found',
  iconName: 'subjects',
  render: (state, [subjectId]) => {
    const subject = findSubject(subjectId, state);
    if (!subject) return missing();
    const term = state.terms.find(item => item.id === subject.termId);
    const { done, total, percent } = progress(subject);
    const hue = `var(--h${hueOf(subject)})`;
    const summary = `
      <div class="card subject-summary" style="--dot: ${hue}">
        <a class="back-link" href="#subjects">${icon('back')}<span>Subjects</span></a>
        <p class="subject-meta"><span class="subject-dot" aria-hidden="true"></span>${hasCredits(subject) ? `${esc(creditsText(subject))} · ` : ''}Target ${esc(subject.target)}%${term ? ` · ${esc(term.name)} (target ${esc(formatTarget(term))})` : ''}</p>
        ${total ? `${progressBar(done, total, `${subject.name} syllabus`, hue)}<p class="subject-progress">${done} of ${total} done · ${percent}%</p>` : ''}
        <div class="tt-actions">
          <button type="button" class="btn" id="edit-subject" data-action="edit-subject">Edit subject</button>
          <button type="button" class="btn" id="share-subject" data-action="share-subject">Share as a template</button>
        </div>
      </div>
      <section class="card marks-card" aria-labelledby="marks-heading">
        <h2 class="section-label" id="marks-heading">Marks</h2>
        ${marksBlock(subject, state)}
      </section>
      ${planBlock(subject, state)}`;
    const chapters = subject.chapters.length
      ? `<div class="chapter-list">${subject.chapters.map((chapter, index) => chapterCard(subject, chapter, index)).join('')}</div>`
      : `<section class="card empty-state" data-testid="chapters-empty">
          ${illustration()}
          <p class="empty-text">Paste your syllabus once and tick topics off as you go.</p>
          <p class="empty-note">Press Add chapters: one chapter per line, and start a line with - for a topic.</p>
        </section>`;
    return pageLayout(
      {
        title: subject.name,
        iconName: 'subjects',
        help: 'Marks for each exam, and chapters and topics for this subject. Leave an exam blank until it has happened, and Padhai shows the marks you still need.',
        action: { label: 'Add chapters', id: 'add-chapters' },
      },
      summary + chapters + materials(state, subject),
    );
  },
  mount: (root, [subjectId]) => {
    bindSyllabus(root);
    // As in v1, click the subject's name (or press Enter on it) to rename it where it is
    const title = root.querySelector('.page-title');
    const subject = S.subjects.find(item => item.id === subjectId);
    if (title && subject) {
      title.id = 'subject-title';
      title.tabIndex = 0;
      title.title = 'Click to rename';
      title.classList.add('is-renamable');
      const rename = () =>
        inlineEdit(title, {
          value: subject.name,
          label: 'Subject name',
          max: 80,
          returnTo: 'subject-title',
          onSave: name => edit(state => {
            const target = state.subjects.find(item => item.id === subjectId);
            if (target) target.name = name;
          }, 'Renamed'),
        });
      title.addEventListener('click', rename);
      title.addEventListener('keydown', event => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        rename();
      });
    }
    bindMarks(root);
    bindSchemes(root);
    bindResources(root);
    root.addEventListener('click', event => {
      const action = event.target.closest('button[data-action]')?.dataset.action;
      if (action === 'share-subject') openShareTemplate({ subjectId });
      if (action === 'add-chapters') openAddChapters(subjectId);
      if (action === 'subject-add-note') openNoteDialog({ subjectId });
      if (action === 'subject-add-link') openResourceDialog({ subjectId });
      if (action === 'edit-subject') {
        openSubjectDialog(subjectId, {
          afterDelete: () => {
            location.hash = '#subjects';
          },
        });
      }
    });
  },
};

