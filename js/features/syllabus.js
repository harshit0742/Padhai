/* ---------- syllabus: chapter and topic rows, their dialogs and actions ---------- */
// Shared by the Subject page and the Syllabus page. bindSyllabus(root) handles every
// [data-action] below, so both pages behave the same way.
import { S, edit, newId } from '../store.js';
import { dialog, esc, field, fieldError } from '../ui.js';
import { icon } from '../icons.js';
import { bindReorder, grip } from './reorder.js';
import { DIFFICULTIES, MAX_TITLE, MAX_TOPICS, STATUSES, chapterChanges, makeChapter, move, parseChapters, parseTopics, progress, statusChanges } from '../chapters.js';
import { nice, today } from '../dates.js';

// ---------- finding things (in a given state, so edit() callbacks can use their own copy) ----------
export const findSubject = (subjectId, state = S) => state.subjects.find(subject => subject.id === subjectId);
export const findChapter = (subjectId, chapterId, state = S) => findSubject(subjectId, state)?.chapters.find(chapter => chapter.id === chapterId);
export const findTopic = (subjectId, topicId, state = S) => {
  for (const chapter of findSubject(subjectId, state)?.chapters ?? []) {
    const topic = chapter.topics.find(item => item.id === topicId);
    if (topic) return { chapter, topic };
  }
  return null;
};

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
const data = (subjectId, chapterId, topicId) =>
  `data-subject="${esc(subjectId)}"${chapterId ? ` data-chapter="${esc(chapterId)}"` : ''}${topicId ? ` data-topic="${esc(topicId)}"` : ''}`;

// ---------- small pieces ----------
export const statusSelect = (subjectId, topic) => `
  <select class="status-select" data-status="${esc(topic.status)}" id="status-${esc(topic.id)}" aria-label="Status of ${esc(topic.title)}" data-action="topic-status" ${data(subjectId, null, topic.id)}>
    ${STATUSES.map(status => `<option value="${status.id}"${status.id === topic.status ? ' selected' : ''}>${status.label}</option>`).join('')}
  </select>`;

/** Due date and difficulty as small badges. */
export const topicBadges = topic => {
  const badges = [];
  if (topic.due) {
    const overdue = topic.status !== 'done' && topic.due < today();
    badges.push(`<span class="badge${overdue ? ' overdue' : ''}">${overdue ? 'Overdue · ' : 'Due '}${esc(nice(topic.due))}</span>`);
  }
  const difficulty = DIFFICULTIES.find(item => item.id === topic.difficulty);
  if (difficulty) badges.push(`<span class="badge">${difficulty.label}</span>`);
  return badges.join('');
};

const arrows = (kind, id, label, index, count, dataAttrs) => `
  <button type="button" class="icon-btn small" id="${kind}-up-${esc(id)}" data-action="${kind}-up" ${dataAttrs} aria-label="Move ${esc(label)} up"${index === 0 ? ' disabled' : ''}>${icon('up')}</button>
  <button type="button" class="icon-btn small" id="${kind}-down-${esc(id)}" data-action="${kind}-down" ${dataAttrs} aria-label="Move ${esc(label)} down"${index === count - 1 ? ' disabled' : ''}>${icon('down')}</button>`;

/** One topic: status, title (a link to its page), badges, and optional up/down buttons. */
export const topicRow = (subjectId, chapter, topic, index, { tools = true } = {}) => `
  <li class="topic-row" data-testid="topic" data-id="${esc(topic.id)}">
    ${statusSelect(subjectId, topic)}
    <a class="topic-title" href="#topic/${esc(subjectId)}/${esc(topic.id)}">${esc(topic.title)}</a>
    <span class="topic-badges">${topicBadges(topic)}</span>
    ${tools ? `<span class="row-tools">${arrows('topic', topic.id, topic.title, index, chapter.topics.length, data(subjectId, chapter.id, topic.id))}</span>` : ''}
  </li>`;

/** One chapter card with its topics. `tools` adds reordering, renaming and adding topics. */
export const chapterCard = (subject, chapter, index, { tools = true, topics = chapter.topics } = {}) => {
  const { done, total } = progress({ chapters: [chapter] });
  const ids = data(subject.id, chapter.id);
  return `
    <section class="card chapter" data-testid="chapter" data-id="${esc(chapter.id)}"${tools ? ` data-reorder="chapter" data-subject="${esc(subject.id)}"` : ''}>
      <div class="chapter-head">
        ${
          chapter.topics.length
            ? ''
            : `<input type="checkbox" class="chapter-check" id="chapter-done-${esc(chapter.id)}" data-action="chapter-done" ${ids} aria-label="${esc(chapter.title)} is finished"${chapter.done ? ' checked' : ''}>`
        }
        <h2 class="chapter-title">${esc(chapter.title)}</h2>
        <span class="chapter-count">${chapter.topics.length ? `${done} of ${total}` : chapter.done ? 'Done' : ''}</span>
        ${
          tools
            ? `<span class="row-tools">
                ${grip('chapter', chapter.id, chapter.title)}
                ${arrows('chapter', chapter.id, chapter.title, index, subject.chapters.length, ids)}
                <button type="button" class="icon-btn small" id="chapter-edit-${esc(chapter.id)}" data-action="chapter-edit" ${ids} aria-label="Rename or delete ${esc(chapter.title)}">${icon('edit')}</button>
              </span>`
            : ''
        }
      </div>
      ${topics.length ? `<ul class="topic-list">${topics.map(topic => topicRow(subject.id, chapter, topic, chapter.topics.indexOf(topic), { tools })).join('')}</ul>` : ''}
      ${tools ? `<button type="button" class="link-btn add-topics" id="add-topics-${esc(chapter.id)}" data-action="add-topics" ${ids}>Add topics</button>` : ''}
    </section>`;
};

// ---------- dialogs ----------
const PASTE_HELP = 'One chapter per line. Start a line with - to add a topic to the chapter above it.';

export const openAddChapters = subjectId => {
  dialog({
    title: 'Add chapters',
    submitLabel: 'Add chapters',
    body: `
      <div class="field">
        <label for="chapters-text">Chapters and topics</label>
        <textarea id="chapters-text" name="text" rows="9" aria-describedby="chapters-hint" placeholder="Complex Numbers&#10;- De Moivre's theorem&#10;- Roots of complex numbers&#10;Matrices&#10;- Rank of a matrix"></textarea>
        <p class="field-hint" id="chapters-hint">${PASTE_HELP}</p>
        <p class="field-error" id="chapters-text-error" hidden></p>
      </div>`,
    onSubmit: form => {
      const { chapters, topicCount, skipped } = parseChapters(form.elements.text.value, newId);
      if (!fieldError(form, 'text', chapters.length ? '' : 'Paste at least one chapter, one per line.')) return false;
      const parts = [plural(chapters.length, 'chapter')];
      if (topicCount) parts.push(plural(topicCount, 'topic'));
      edit(state => {
        findSubject(subjectId, state).chapters.push(...chapters);
      }, `Added ${parts.join(' and ')}${skipped ? `. ${plural(skipped, 'line')} left out: one paste holds up to 60 chapters of 80 topics` : ''}`);
    },
  });
};

export const openAddTopics = (subjectId, chapterId) => {
  const chapter = findChapter(subjectId, chapterId);
  dialog({
    title: `Add topics to ${chapter.title}`,
    submitLabel: 'Add topics',
    body: `
      <div class="field">
        <label for="topics-text">Topics</label>
        <textarea id="topics-text" name="text" rows="6" aria-describedby="topics-hint"></textarea>
        <p class="field-hint" id="topics-hint">One topic per line.</p>
        <p class="field-error" id="topics-text-error" hidden></p>
      </div>`,
    onSubmit: form => {
      const room = MAX_TOPICS - chapter.topics.length;
      const { topics, skipped } = parseTopics(form.elements.text.value, newId, room);
      if (!fieldError(form, 'text', topics.length ? '' : room > 0 ? 'Type at least one topic.' : `This chapter already has ${MAX_TOPICS} topics. Split it into two chapters.`)) return false;
      edit(state => {
        findChapter(subjectId, chapterId, state).topics.push(...topics);
      }, `Added ${plural(topics.length, 'topic')}${skipped ? `. ${plural(skipped, 'line')} left out: a chapter holds up to ${MAX_TOPICS} topics` : ''}`);
    },
  });
};

export const openEditChapter = (subjectId, chapterId) => {
  const chapter = findChapter(subjectId, chapterId);
  dialog({
    title: 'Edit chapter',
    deleteLabel: 'Delete chapter',
    body: field({ id: 'chapter-name', name: 'title', label: 'Name', value: chapter.title, attrs: `maxlength="${MAX_TITLE}"` }),
    onSubmit: form => {
      const title = form.elements.title.value.trim().slice(0, MAX_TITLE);
      if (!fieldError(form, 'title', title ? '' : 'Give the chapter a name.')) return false;
      edit(state => {
        findChapter(subjectId, chapterId, state).title = title;
      }, 'Saved');
    },
    onDelete: () =>
      edit(state => {
        const subject = findSubject(subjectId, state);
        subject.chapters = subject.chapters.filter(item => item.id !== chapterId);
      }, `Deleted ${chapter.title}`),
  });
};

export const openEditTopic = (subjectId, topicId, { afterDelete } = {}) => {
  const { topic } = findTopic(subjectId, topicId);
  dialog({
    title: 'Rename topic',
    deleteLabel: 'Delete topic',
    body: field({ id: 'topic-name', name: 'title', label: 'Name', value: topic.title, attrs: `maxlength="${MAX_TITLE}"` }),
    onSubmit: form => {
      const title = form.elements.title.value.trim().slice(0, MAX_TITLE);
      if (!fieldError(form, 'title', title ? '' : 'Give the topic a name.')) return false;
      edit(state => {
        findTopic(subjectId, topicId, state).topic.title = title;
      }, 'Saved');
    },
    onDelete: () => {
      edit(state => {
        const found = findTopic(subjectId, topicId, state);
        found.chapter.topics = found.chapter.topics.filter(item => item.id !== topicId);
      }, `Deleted ${topic.title}`);
      afterDelete?.();
    },
  });
};

// ---------- changes ----------
export const setTopic = (subjectId, topicId, changes) =>
  edit(state => {
    const { topic } = findTopic(subjectId, topicId, state);
    // A new status also sets or clears the day it was finished, for Reports
    Object.assign(topic, changes, 'status' in changes ? statusChanges(topic, changes.status, today()) : {});
  });

/** Move a chapter or topic, keeping keyboard focus on an arrow that can still be pressed. */
const moveItem = (kind, button, step) => {
  const { subject: subjectId, chapter: chapterId, topic: topicId } = button.dataset;
  edit(state => {
    const subject = findSubject(subjectId, state);
    if (kind === 'chapter') move(subject.chapters, subject.chapters.findIndex(item => item.id === chapterId), step);
    else {
      const topics = findChapter(subjectId, chapterId, state).topics;
      move(topics, topics.findIndex(item => item.id === topicId), step);
    }
  });
  const id = kind === 'chapter' ? chapterId : topicId;
  const same = document.getElementById(`${kind}-${step < 0 ? 'up' : 'down'}-${id}`);
  const other = document.getElementById(`${kind}-${step < 0 ? 'down' : 'up'}-${id}`);
  (same && !same.disabled ? same : other)?.focus();
};

/** Handle syllabus clicks and changes inside a page. Call from the page's mount(). */
export const bindSyllabus = root => {
  // Chapter grips: drag, or the arrow keys, to move a chapter
  bindReorder(root);
  root.addEventListener('click', event => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const { subject, chapter } = button.dataset;
    switch (button.dataset.action) {
      case 'add-topics': return openAddTopics(subject, chapter);
      case 'chapter-edit': return openEditChapter(subject, chapter);
      case 'chapter-up': return moveItem('chapter', button, -1);
      case 'chapter-down': return moveItem('chapter', button, 1);
      case 'topic-up': return moveItem('topic', button, -1);
      case 'topic-down': return moveItem('topic', button, 1);
      default: return undefined;
    }
  });
  root.addEventListener('change', event => {
    const target = event.target;
    const { subject, chapter, topic } = target.dataset;
    if (target.dataset.action === 'topic-status') setTopic(subject, topic, { status: target.value });
    if (target.dataset.action === 'chapter-done') {
      edit(state => {
        Object.assign(findChapter(subject, chapter, state), chapterChanges(target.checked, today()));
      });
    }
  });
};
