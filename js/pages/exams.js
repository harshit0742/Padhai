/* ---------- exams: Exams & Grades: upcoming exams, every subject's marks in the term, and the trend ---------- */
import { esc, illustration, pageLayout } from '../ui.js';
import { countdown, nice, today } from '../dates.js';
import { sortTasks } from '../tasks.js';
import { openTaskDialog, taskList, bindTasks } from '../features/tasks-ui.js';
import { bindTrend, trendCard } from '../features/trend-chart.js';
import { averagePercent, creditWeights, creditsText, formatNumber, gpa, hasCredits, skippedNote } from '../marks.js';
import { currentTerm, formatTarget, termSelect } from '../features/terms.js';
import { bindMarks, marksBlock, resultFor, standing } from '../features/marks-ui.js';
import { hueOf } from './subjects.js';
import { bindSchemes, schemeList } from '../features/scheme-editor.js';

/** The term's overall figure: SGPA for GPA terms, credit-weighted average % otherwise. */
const termSummary = (term, subjects, state) => {
  const rows = subjects.map(subject => ({ subject, now: standing(resultFor(subject, state)) }));
  const counted = rows.filter(row => row.now);
  const isGpa = term.kind === 'gpa';
  const { weighted, weightOf, skipped } = creditWeights(subjects);
  const overall = isGpa
    ? gpa(counted.map(({ subject, now }) => ({ credits: weightOf(subject), points: now.grade?.points })))
    : averagePercent(counted.map(({ subject, now }) => ({ credits: weightOf(subject), percent: now.percent })));
  const label = isGpa ? 'SGPA so far' : 'Average so far';
  const value = overall ? (isGpa ? formatNumber(overall.gpa) : `${formatNumber(overall.percent)}%`) : '–';
  const note = overall
    ? `From ${overall.count} of ${subjects.length} subject${subjects.length === 1 ? '' : 's'} with marks, ${weighted ? 'weighted by credits' : 'each counting equally'}. ${skipped.length ? `${skippedNote(skipped)} ` : ''}Target ${formatTarget(term)}.`
    : `Enter a mark in any subject to see your ${isGpa ? 'SGPA' : 'average'}. Target ${formatTarget(term)}.`;
  return `
    <section class="card term-summary score-zone" data-testid="term-summary">
      <span class="stat-label">${esc(label)}</span>
      <span class="term-figure score">${esc(value)}</span>
      <p class="field-hint">${esc(note)}</p>
    </section>`;
};

const subjectMarks = (subject, state) => `
  <section class="card exam-subject" style="--dot: var(--h${hueOf(subject)})" aria-labelledby="exam-${esc(subject.id)}">
    <h2 class="syllabus-subject-name" id="exam-${esc(subject.id)}">
      <span class="subject-dot" aria-hidden="true"></span>
      <a class="subject-link" href="#subject/${esc(subject.id)}">${esc(subject.name)}</a>
    </h2>
    <p class="subject-meta">${hasCredits(subject) ? `${esc(creditsText(subject))} · ` : ''}Target ${esc(subject.target)}%</p>
    ${marksBlock(subject, state)}
  </section>`;

// Which tab is showing. Part of the view, not saved data. Scores comes first because marks are what most visits are for.
let tab = 'scores';
const TABS = [
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'scores', label: 'Scores' },
  { id: 'trends', label: 'Trends' },
];

const examCard = (task, state, day) => {
  const subject = state.subjects.find(item => item.id === task.subjectId);
  return `
    <button type="button" class="card exam-card" data-action="edit-exam" data-id="${esc(task.id)}" data-testid="exam-card"${subject ? ` style="--dot: var(--h${hueOf(subject)})"` : ''}>
      <span class="exam-when"><span class="exam-countdown">${esc(countdown(task.date, day))}</span> · ${esc(nice(task.date))}</span>
      <span class="exam-title">${esc(task.title)}</span>
      ${subject ? `<span class="exam-subject-name"><span class="subject-dot" aria-hidden="true"></span>${esc(subject.name)}</span>` : ''}
    </button>`;
};

/** v1's Upcoming tab: exam cards with a countdown, and past exams folded away. */
const upcoming = (state, day) => {
  const exams = state.tasks.filter(task => task.kind === 'exam' && task.date);
  const next = exams.filter(task => !task.done && task.date >= day).sort((a, b) => a.date.localeCompare(b.date));
  const past = sortTasks(exams.filter(task => task.done || task.date < day), day).reverse();
  return `
    ${next.length
      ? `<div class="tile-grid exam-grid">${next.map(task => examCard(task, state, day)).join('')}</div>`
      : `<section class="card empty-state" data-testid="exams-none">${illustration()}<p class="empty-text">No exams coming up.</p><p class="empty-note">Add your next exam to see a countdown here, on Home and in your reminders.</p></section>`}
    ${past.length ? `<details class="card past-exams" id="past-exams"><summary>Past exams <span class="count">${past.length}</span></summary>${taskList(past.slice(0, 50), state, day)}</details>` : ''}`;
};

const tabsBar = () => `
  <div class="chips tabs" role="group" aria-label="Show">
    ${TABS.map(item => `<button type="button" class="chip" id="exams-tab-${item.id}" data-tab="${item.id}" aria-pressed="${item.id === tab}">${item.label}</button>`).join('')}
  </div>`;

export default {
  title: 'Exams & Grades',
  iconName: 'exams',
  render: state => {
    const term = currentTerm(state);
    const subjects = state.subjects.filter(subject => subject.termId === term.id);
    const day = today();
    const scores = subjects.length
      ? `<div class="exam-list">${subjects.map(subject => subjectMarks(subject, state)).join('')}</div>${schemeList(state)}`
      : `<section class="card empty-state" data-testid="exams-empty">
          ${illustration()}
          <p class="empty-text">Enter your marks as they come in and see exactly where you stand.</p>
          <p class="empty-note">${esc(term.name)} has no subjects yet. Add them on the Subjects page.</p>
        </section>`;
    const shown = tab === 'upcoming' ? upcoming(state, day) : tab === 'trends' && subjects.length ? trendCard(state, term) : scores;
    return pageLayout(
      {
        title: 'Exams & Grades',
        iconName: 'exams',
        tools: termSelect(state),
        help: 'Upcoming shows your next exams with a countdown. In Scores, type each mark as it comes in and leave the rest blank. Padhai works out your grade under each subject’s marking scheme and the marks you still need. Change a scheme with its pencil button.',
        action: subjects.length ? { label: 'New exam', id: 'add-exam' } : { label: 'Go to Subjects', id: 'go-subjects', href: '#subjects' },
      },
      `${subjects.length ? termSummary(term, subjects, state) : ''}${tabsBar()}${shown}`,
    );
  },
  mount: root => {
    bindMarks(root);
    bindSchemes(root);
    bindTasks(root);
    bindTrend(root);
    root.addEventListener('click', event => {
      const tabButton = event.target.closest('[data-tab]');
      if (tabButton) {
        tab = tabButton.dataset.tab;
        window.dispatchEvent(new Event('padhai:redraw'));
        document.getElementById(`exams-tab-${tab}`)?.focus();
        return;
      }
      if (event.target.closest('[data-action=add-exam]')) openTaskDialog({ defaults: { kind: 'exam' } });
      const exam = event.target.closest('[data-action=edit-exam]');
      if (exam) openTaskDialog({ taskId: exam.dataset.id });
    });
  },
};
