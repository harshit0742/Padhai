/* ---------- syllabus: every chapter and topic in the current term, filtered by status ---------- */
import { esc, illustration, pageLayout, progressBar } from '../ui.js';
import { STATUSES, progress } from '../chapters.js';
import { bindSyllabus, chapterCard } from '../features/syllabus.js';
import { currentTerm } from '../features/terms.js';
import { hueOf } from './subjects.js';

// Which status the student is filtering by. Kept on this device for this visit only.
let filter = 'all';
const FILTERS = [{ id: 'all', label: 'All' }, ...STATUSES];

const subjectSection = (subject, chosen) => {
  // With a filter, show only matching topics, and hide chapters with none left
  const chapters = subject.chapters
    .map(chapter => ({ chapter, topics: chosen === 'all' ? chapter.topics : chapter.topics.filter(topic => topic.status === chosen) }))
    .filter(({ chapter, topics }) => chosen === 'all' || topics.length || (!chapter.topics.length && chosen === (chapter.done ? 'done' : 'todo')));
  if (chosen !== 'all' && !chapters.length) return '';
  const { done, total, percent } = progress(subject);
  const hue = `var(--h${hueOf(subject)})`;
  return `
    <section class="syllabus-subject" data-testid="syllabus-subject" style="--dot: ${hue}">
      <div class="syllabus-subject-head">
        <h2 class="syllabus-subject-name"><span class="subject-dot" aria-hidden="true"></span><a href="#subject/${esc(subject.id)}">${esc(subject.name)}</a></h2>
        <span class="chapter-count">${total ? `${done} of ${total} · ${percent}%` : 'No chapters yet'}</span>
      </div>
      ${total ? progressBar(done, total, `${subject.name} syllabus`, hue) : ''}
      <div class="chapter-list">
        ${chapters.map(({ chapter, topics }) => chapterCard(subject, chapter, 0, { tools: false, topics })).join('')}
      </div>
    </section>`;
};

export default {
  title: 'Syllabus',
  iconName: 'syllabus',
  render: state => {
    const term = currentTerm(state);
    const subjects = state.subjects.filter(subject => subject.termId === term.id);
    const sections = subjects.map(subject => subjectSection(subject, filter)).join('');
    const chips = `
      <div class="chips" role="group" aria-label="Show topics">
        ${FILTERS.map(item => `<button type="button" class="chip" id="filter-${item.id}" data-filter="${item.id}" aria-pressed="${item.id === filter}">${item.label}</button>`).join('')}
      </div>`;
    const empty = subjects.length
      ? `<p class="empty-note" data-testid="syllabus-none">No topics are ${esc(STATUSES.find(item => item.id === filter)?.label.toLowerCase() ?? '')} right now.</p>`
      : `<section class="card empty-state" data-testid="syllabus-empty">${illustration()}<p class="empty-text">Paste your chapters and track each topic from not started to done.</p><p class="empty-note">Add a subject first, then add its chapters.</p></section>`;
    return pageLayout(
      {
        title: 'Syllabus',
        iconName: 'syllabus',
        help: `Every chapter and topic in ${term.name}. Change a status here, or open a topic for its notes.`,
      },
      `${subjects.length ? chips : ''}${sections.trim() ? sections : empty}`,
    );
  },
  mount: root => {
    bindSyllabus(root);
    root.addEventListener('click', event => {
      const chip = event.target.closest('[data-filter]');
      if (!chip) return;
      filter = chip.dataset.filter;
      // Only this page's view changes and nothing is saved, so ask the app to redraw
      window.dispatchEvent(new Event('padhai:redraw'));
    });
  },
};
