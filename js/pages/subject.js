/* ---------- subject: one subject's chapters and topics (#subject/<id>) ---------- */
import { esc, illustration, pageLayout, progressBar } from '../ui.js';
import { icon } from '../icons.js';
import { progress } from '../chapters.js';
import { bindSyllabus, chapterCard, findSubject, openAddChapters } from '../features/syllabus.js';
import { formatTarget } from '../features/terms.js';
import { hueOf, openSubjectDialog } from './subjects.js';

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
        <p class="subject-meta"><span class="subject-dot" aria-hidden="true"></span>${esc(subject.credits)} credit${subject.credits === 1 ? '' : 's'} · Target ${esc(subject.target)}%${term ? ` · ${esc(term.name)} (target ${esc(formatTarget(term))})` : ''}</p>
        ${total ? `${progressBar(done, total, `${subject.name} syllabus`, hue)}<p class="subject-progress">${done} of ${total} done · ${percent}%</p>` : ''}
        <button type="button" class="btn" id="edit-subject" data-action="edit-subject">Edit subject</button>
      </div>`;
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
        help: 'Chapters and topics for this subject. Set each topic’s status as you study, and open a topic for its due date and notes.',
        action: { label: 'Add chapters', id: 'add-chapters' },
      },
      summary + chapters,
    );
  },
  mount: (root, [subjectId]) => {
    bindSyllabus(root);
    root.addEventListener('click', event => {
      const action = event.target.closest('button[data-action]')?.dataset.action;
      if (action === 'add-chapters') openAddChapters(subjectId);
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

