/* ---------- topic: one topic's status, due date, difficulty and notes (#topic/<subject>/<topic>) ---------- */
import { esc, illustration, pageLayout } from '../ui.js';
import { icon } from '../icons.js';
import { DIFFICULTIES, STATUSES } from '../chapters.js';
import { findSubject, findTopic, openEditTopic, setTopic, topicBadges } from '../features/syllabus.js';
import { hueOf } from './subjects.js';

export const MAX_NOTES = 20000;

// When the student switches tabs or closes the app, leave the notes box so its
// change event fires and the notes are saved. Runs once, when this module loads.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && document.activeElement?.id === 'topic-notes') document.activeElement.blur();
});

const missing = subjectId =>
  pageLayout(
    {
      title: 'Topic not found',
      iconName: 'syllabus',
      help: 'It may have been deleted.',
      action: { label: 'Back to the subject', id: 'go-subject', href: subjectId ? `#subject/${subjectId}` : '#subjects' },
    },
    `<section class="card empty-state">${illustration()}<p class="empty-text">Pick a topic from its subject page.</p></section>`,
  );

const radios = (name, options, chosen, legend) => `
  <fieldset class="field">
    <legend>${legend}</legend>
    <div class="segmented">
      ${options
        .map(
          option => `
        <label class="segment">
          <input class="sr-only" type="radio" name="${name}" id="${name}-${option.id}" value="${option.id}"${option.id === chosen ? ' checked' : ''}>
          <span>${option.label}</span>
        </label>`,
        )
        .join('')}
    </div>
  </fieldset>`;

export default {
  title: (state, [subjectId, topicId]) => findTopic(subjectId, topicId, state)?.topic.title ?? 'Topic not found',
  iconName: 'syllabus',
  render: (state, [subjectId, topicId]) => {
    const subject = findSubject(subjectId, state);
    const found = findTopic(subjectId, topicId, state);
    if (!subject || !found) return missing(subject && subjectId);
    const { chapter, topic } = found;
    return pageLayout(
      { title: topic.title, iconName: 'syllabus', help: 'Track this topic: its status, when it’s due, how hard it is, and your notes. Changes save by themselves.' },
      `<div class="card topic-card" style="--dot: var(--h${hueOf(subject)})">
        <a class="back-link" href="#subject/${esc(subject.id)}">${icon('back')}<span>${esc(subject.name)}</span></a>
        <p class="subject-meta"><span class="subject-dot" aria-hidden="true"></span>${esc(chapter.title)}<span class="topic-badges">${topicBadges(topic)}</span></p>
        ${radios('status', STATUSES, topic.status, 'Status')}
        <div class="field-row">
          <div class="field">
            <label for="topic-due">Due date</label>
            <input type="date" id="topic-due" name="due" value="${esc(topic.due ?? '')}">
          </div>
          <div class="field">
            <label for="topic-difficulty">Difficulty</label>
            <select id="topic-difficulty" name="difficulty">
              <option value=""${topic.difficulty ? '' : ' selected'}>Not set</option>
              ${DIFFICULTIES.map(item => `<option value="${item.id}"${item.id === topic.difficulty ? ' selected' : ''}>${item.label}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="field">
          <label for="topic-notes">Notes</label>
          <textarea id="topic-notes" name="notes" rows="8" maxlength="${MAX_NOTES}" placeholder="Formulas, doubts to ask, page numbers…">${esc(topic.notes)}</textarea>
        </div>
        <div class="topic-actions">
          <button type="button" class="btn" id="edit-topic" data-action="edit-topic">Rename or delete</button>
        </div>
      </div>`,
    );
  },
  mount: (root, [subjectId, topicId]) => {
    root.addEventListener('change', event => {
      const { name, value } = event.target;
      if (name === 'status') setTopic(subjectId, topicId, { status: value });
      if (name === 'due') setTopic(subjectId, topicId, { due: /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null });
      if (name === 'difficulty') setTopic(subjectId, topicId, { difficulty: value || null });
      if (name === 'notes') setTopic(subjectId, topicId, { notes: value.slice(0, MAX_NOTES) });
    });
    root.addEventListener('click', event => {
      if (event.target.closest('#edit-topic')) {
        openEditTopic(subjectId, topicId, {
          afterDelete: () => {
            location.hash = `#subject/${subjectId}`;
          },
        });
      }
    });
  },
};
