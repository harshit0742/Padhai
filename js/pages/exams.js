/* ---------- exams: Exams & Grades, every subject's marks in the current term ---------- */
import { esc, illustration, pageLayout } from '../ui.js';
import { gpa, averagePercent, formatNumber } from '../marks.js';
import { currentTerm, formatTarget, switchTerm, termOptions } from '../features/terms.js';
import { bindMarks, marksBlock, resultFor, standing } from '../features/marks-ui.js';
import { hueOf } from './subjects.js';
import { bindSchemes, schemeList } from '../features/scheme-editor.js';

/** The term's overall figure: SGPA for GPA terms, credit-weighted average % otherwise. */
const termSummary = (term, subjects, state) => {
  const rows = subjects.map(subject => ({ subject, now: standing(resultFor(subject, state)) }));
  const counted = rows.filter(row => row.now);
  const isGpa = term.kind === 'gpa';
  const overall = isGpa
    ? gpa(counted.map(({ subject, now }) => ({ credits: Number(subject.credits) || 0, points: now.grade?.points })))
    : averagePercent(counted.map(({ subject, now }) => ({ credits: Number(subject.credits) || 0, percent: now.percent })));
  const label = isGpa ? 'SGPA so far' : 'Average so far';
  const value = overall ? (isGpa ? formatNumber(overall.gpa) : `${formatNumber(overall.percent)}%`) : '–';
  const note = overall
    ? `From ${overall.count} of ${subjects.length} subject${subjects.length === 1 ? '' : 's'} with marks, weighted by credits. Target ${formatTarget(term)}.`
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
    <p class="subject-meta">${esc(subject.credits)} credit${subject.credits === 1 ? '' : 's'} · Target ${esc(subject.target)}%</p>
    ${marksBlock(subject, state)}
  </section>`;

export default {
  title: 'Exams & Grades',
  iconName: 'exams',
  render: state => {
    const term = currentTerm(state);
    const subjects = state.subjects.filter(subject => subject.termId === term.id);
    const picker = `
      <div class="term-bar">
        <div class="field term-field">
          <label for="exams-term">Term</label>
          <select id="exams-term">${termOptions(state, term.id)}</select>
        </div>
      </div>`;
    const body = subjects.length
      ? `${termSummary(term, subjects, state)}<div class="exam-list">${subjects.map(subject => subjectMarks(subject, state)).join('')}</div>`
      : `<section class="card empty-state" data-testid="exams-empty">
          ${illustration()}
          <p class="empty-text">Enter your ISE, IE and End sem marks and see exactly where you stand.</p>
          <p class="empty-note">${esc(term.name)} has no subjects yet. Add them on the Subjects page.</p>
        </section>`;
    return pageLayout(
      {
        title: 'Exams & Grades',
        iconName: 'exams',
        help: 'Type each mark as it comes in and leave the rest blank. Padhai works out your grade under each subject’s marking scheme and the marks you still need. Change a scheme with its pencil button.',
        action: subjects.length ? null : { label: 'Go to Subjects', id: 'go-subjects', href: '#subjects' },
      },
      picker + body + schemeList(state),
    );
  },
  mount: root => {
    bindMarks(root);
    bindSchemes(root);
    root.addEventListener('change', event => {
      if (event.target.id === 'exams-term') switchTerm(event.target.value);
    });
  },
};
