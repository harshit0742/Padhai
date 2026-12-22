/* ---------- syllabus: every chapter and topic in the current term, filtered by status ---------- */
import { esc, illustration, pageLayout, progressBar, section } from '../ui.js';
import { STATUSES, progress } from '../chapters.js';
import { bindSyllabus, chapterCard } from '../features/syllabus.js';
import { currentTerm, termSelect } from '../features/terms.js';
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

/**
 * v1's Completion card: a donut where each subject's arc is its share of all the term's topics done,
 * and a legend with each subject's count. The legend is the text alternative.
 */
const completion = subjects => {
  const counts = subjects.map(subject => ({ subject, ...progress(subject) }));
  const total = counts.reduce((sum, item) => sum + item.total, 0);
  const done = counts.reduce((sum, item) => sum + item.done, 0);
  let offset = 0;
  const arcs = counts
    .map(item => {
      const share = total ? (item.done / total) * 100 : 0;
      const start = offset;
      offset += share;
      // A 0.6 gap between arcs so neighbouring colours stay apart
      return share ? `<circle class="donut-arc" cx="95" cy="95" r="74" pathLength="100" style="stroke: var(--h${hueOf(item.subject)})" stroke-dasharray="${Math.max(0.1, share - 0.6).toFixed(2)} 100" stroke-dashoffset="${(-start).toFixed(2)}" transform="rotate(-90 95 95)"/>` : '';
    })
    .join('');
  const percent = total ? Math.round((done / total) * 100) : 0;
  return section(
    { title: 'Completion', id: 'syllabus-completion', testId: 'syllabus-completion' },
    `<div class="donut-row">
       <svg class="donut" viewBox="0 0 190 190" width="170" height="170" role="img" aria-label="${done} of ${total} topics done, ${percent}%">
         <circle class="donut-track" cx="95" cy="95" r="74"/>${arcs}
         <text class="donut-text" x="95" y="104" text-anchor="middle">${percent}%</text>
       </svg>
       <div class="donut-legend">
         <p class="home-big">${done} of ${total} topic${total === 1 ? '' : 's'} done</p>
         <ul>${counts.map(item => `<li style="--dot: var(--h${hueOf(item.subject)})"><span class="subject-dot" aria-hidden="true"></span>${esc(item.subject.name)} <span class="soft">${item.done}/${item.total}</span></li>`).join('')}</ul>
       </div>
     </div>`,
  );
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
        tools: termSelect(state),
        help: `Every chapter and topic in ${term.name}. Change a status here, or open a topic for its notes.`,
      },
      `${subjects.length ? completion(subjects) + chips : ''}${sections.trim() ? sections : empty}`,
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
