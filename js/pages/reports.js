/* ---------- reports: a week's or a term's summary, printable to PDF ---------- */
import { esc, illustration, pageLayout, progressBar, section } from '../ui.js';
import { addDays, nice, today } from '../dates.js';
import { formatNumber, skippedNote } from '../marks.js';
import { duration } from '../focus.js';
import { buildReport, recentActivity, weekOf, weekTitle } from '../reports.js';
import { bindTrend, trendCard } from '../features/trend-chart.js';
import { currentTerm, termSelect } from '../features/terms.js';
import { subjectTag } from '../features/materials-ui.js';
import { hueOf } from './subjects.js';

// The view, not saved data: which report, and which week
let view = 'week';
let weekFrom = null;

const redraw = () => window.dispatchEvent(new Event('padhai:redraw'));

const stat = (label, value, testid, scored = false) => `
  <div class="stat report-stat${scored ? ' score-zone' : ''}" data-testid="${testid}">
    <span class="stat-label">${esc(label)}</span>
    <span class="stat-value${scored ? ' score' : ''}">${esc(value)}</span>
  </div>`;

const overallStat = report => {
  const isGpa = report.term.kind === 'gpa';
  const label = isGpa ? 'SGPA so far' : 'Average so far';
  if (!report.overall) return stat(label, '–', 'report-overall', true);
  return stat(label, isGpa ? formatNumber(report.overall.value) : `${formatNumber(report.overall.value)}%`, 'report-overall', true);
};

const subjectTable = (report, isWeek) => `
  <section class="material-section" aria-labelledby="report-subjects-heading">
    <h2 class="section-label" id="report-subjects-heading">By subject</h2>
    <div class="card report-table-card score-zone">
      <table class="report-table">
        <thead>
          <tr>
            <th scope="col">Subject</th>
            <th scope="col">Topics finished</th>
            <th scope="col">Syllabus</th>
            <th scope="col">Focus</th>
            <th scope="col">Tasks done</th>
            <th scope="col">Marks${isWeek ? ' now' : ''}</th>
          </tr>
        </thead>
        <tbody>
          ${report.subjects
            .map(
              row => `
            <tr data-testid="report-row">
              <th scope="row"><span class="task-subject" style="--dot: var(--h${hueOf(row)})"><span class="subject-dot" aria-hidden="true"></span><a class="subject-link" href="#subject/${esc(row.id)}">${esc(row.name)}</a></span></th>
              <td data-label="Topics finished">${row.finished}</td>
              <td data-label="Syllabus">${row.syllabus.total ? `${row.syllabus.percent}% <span class="report-soft">(${row.syllabus.done} of ${row.syllabus.total})</span>` : '–'}</td>
              <td data-label="Focus">${row.focus ? esc(duration(row.focus)) : '–'}</td>
              <td data-label="Tasks done">${row.tasks}</td>
              <td data-label="Marks${isWeek ? ' now' : ''}">${
                row.standing
                  ? `<span class="score">${esc(formatNumber(row.standing.percent))}%${row.standing.grade ? ` · ${esc(row.standing.grade.letter)}` : ''}</span> <span class="report-soft">${row.standing.final ? 'final' : 'so far'}</span>`
                  : '<span class="report-soft">No marks yet</span>'
              }</td>
            </tr>`,
            )
            .join('')}
        </tbody>
      </table>
    </div>
  </section>`;

const finishedList = (state, report) => `
  <section class="material-section" aria-labelledby="report-topics-heading">
    <h2 class="section-label" id="report-topics-heading">Finished this week <span class="count">${report.topics.length}</span></h2>
    ${
      report.topics.length
        ? `<ul class="material-list">${report.topics
            .map(
              topic => `
          <li class="material-row" data-testid="report-topic">
            <div class="material-main">
              <span class="material-title">${esc(topic.title)}</span>
              <span class="material-meta"><span>${esc(nice(topic.doneAt))}</span>${topic.chapter ? `<span>${esc(topic.chapter)}</span>` : ''}${subjectTag(state, topic.subjectId)}</span>
            </div>
          </li>`,
            )
            .join('')}</ul>`
        : '<p class="empty-note" data-testid="report-no-topics">No topics marked Completed this week. Mark one Completed on its subject page and it shows up here.</p>'
    }
  </section>`;

const marksList = (state, report) =>
  report.marks.length
    ? `<section class="material-section score-zone" aria-labelledby="report-marks-heading">
        <h2 class="section-label" id="report-marks-heading">Marks this week</h2>
        <ul class="material-list">${report.marks
          .map(
            mark => `
          <li class="material-row" data-testid="report-mark">
            <div class="material-main">
              <span class="material-title">${esc(mark.part)}: <span class="score">${esc(formatNumber(mark.score))} of ${esc(mark.max)}</span></span>
              <span class="material-meta"><span>${esc(nice(mark.date))}</span>${subjectTag(state, mark.subjectId)}</span>
            </div>
          </li>`,
          )
          .join('')}</ul>
      </section>`
    : '';

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** v1's Summary: one plain sentence for the whole term, whichever report is showing. */
const summary = (state, term) => {
  const whole = buildReport(state, term.id, null);
  const done = whole.subjects.reduce((sum, row) => sum + row.syllabus.done, 0);
  const total = whole.subjects.reduce((sum, row) => sum + row.syllabus.total, 0);
  const heading = whole.overall
    ? `, heading for <span class="score">${esc(whole.overall.kind === 'gpa' ? `${formatNumber(whole.overall.value)} SGPA` : `${formatNumber(whole.overall.value)}%`)}</span>`
    : '';
  const who = state.prefs.name ? `${esc(state.prefs.name)}, ` : '';
  return section(
    { title: 'Summary', id: 'report-summary-heading', className: 'score-zone', testId: 'report-summary' },
    `<p class="report-who">${who}${esc(term.name)}, ${esc(new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }))}</p>
     <p class="home-big">${done} of ${plural(total, 'topic')} done${heading}.</p>`,
  );
};

/** v1's Syllabus completion: one bar per subject. */
const completion = report =>
  section(
    { title: 'Syllabus completion', id: 'report-completion-heading', testId: 'report-completion' },
    `<ul class="report-bars">${report.subjects
      .map(
        row => `
      <li style="--dot: var(--h${hueOf(row)})">
        <span class="report-bar-name"><span class="subject-dot" aria-hidden="true"></span>${esc(row.name)}</span>
        ${progressBar(row.syllabus.done, row.syllabus.total, `${row.name} syllabus`, `var(--h${hueOf(row)})`)}
        <span class="report-bar-figure">${row.syllabus.percent}%</span>
      </li>`,
      )
      .join('')}</ul>`,
  );

/** v1's Recent activity: the last ten things you finished. */
const activity = (state, term) => {
  const items = recentActivity(state, term.id, 10);
  return section(
    { title: 'Recent activity', id: 'report-activity-heading', testId: 'report-activity' },
    items.length
      ? `<ul class="activity-list">${items
          .map(
            item => `
        <li class="activity-row" data-testid="activity-row">
          <span class="activity-title">${esc(item.title)} <span class="report-soft">${esc(item.where)}</span></span>
          <span class="activity-date">${esc(nice(item.date))}</span>
        </li>`,
          )
          .join('')}</ul>`
      : '<p class="empty-note">Finished topics and tasks will show here.</p>',
  );
};

export default {
  title: 'Reports',
  iconName: 'reports',
  render: state => {
    const day = today();
    const term = currentTerm(state);
    const thisWeek = weekOf(day);
    weekFrom ??= thisWeek.from;
    const isWeek = view === 'week';
    const range = isWeek ? { from: weekFrom, to: addDays(weekFrom, 6) } : null;
    const report = buildReport(state, term.id, range);
    const chips = `
      <div class="chips" role="group" aria-label="Report">
        <button type="button" class="chip" id="report-week" data-view="week" aria-pressed="${isWeek}">This week</button>
        <button type="button" class="chip" id="report-term" data-view="term" aria-pressed="${!isWeek}">Whole term</button>
      </div>`;
    const head = isWeek
      ? `<div class="cal-head report-head">
          <h2 class="cal-month" id="report-title" aria-live="polite">${esc(term.name)} · ${esc(weekTitle(range))}</h2>
          <div class="cal-nav report-nav">
            <button type="button" class="icon-btn" id="report-prev" data-week="prev" aria-label="Previous week">‹</button>
            <button type="button" class="btn" id="report-this" data-week="this"${weekFrom === thisWeek.from ? ' disabled' : ''}>This week</button>
            <button type="button" class="icon-btn" id="report-next" data-week="next" aria-label="Next week"${weekFrom >= thisWeek.from ? ' disabled' : ''}>›</button>
          </div>
        </div>`
      : `<div class="cal-head report-head"><h2 class="cal-month" id="report-title">${esc(term.name)} · whole term</h2></div>`;
    const focusNote = isWeek && report.totals.otherFocus ? `<p class="field-hint report-note">Focus time includes ${esc(duration(report.totals.otherFocus))} not tied to a subject in ${esc(term.name)}.</p>` : '';
    const body = report.subjects.length
      ? `${head}
        <div class="report-stats">
          ${stat('Topics finished', String(report.totals.finished), 'report-topics')}
          ${stat('Tasks done', String(report.totals.tasks), 'report-tasks')}
          ${stat('Focus time', report.totals.focus ? duration(report.totals.focus) : '0 min', 'report-focus')}
          ${overallStat(report)}
        </div>
        ${focusNote}
        ${report.overall && report.skipped.length ? `<p class="field-hint report-note" data-testid="report-skipped">${esc(skippedNote(report.skipped))}</p>` : ''}
        ${summary(state, term)}
        ${subjectTable(report, isWeek)}
        ${trendCard(state, term)}
        ${completion(report)}
        ${isWeek ? finishedList(state, report) + marksList(state, report) : '<p class="field-hint report-note">A term has no dates of its own, so this counts everything for its subjects, including topics finished before Padhai kept dates.</p>'}
        ${activity(state, term)}`
      : `<section class="card empty-state" data-testid="reports-empty">
          ${illustration()}
          <p class="empty-text">See what you finished each week: topics, tasks and focus time.</p>
          <p class="empty-note">${esc(term.name)} has no subjects yet. Add them on the Subjects page.</p>
        </section>`;
    return pageLayout(
      {
        title: 'Reports',
        iconName: 'reports',
        tools: termSelect(state),
        help: 'What a week or a whole term added up to: a summary, each subject, how your marks have moved, syllabus bars and what you finished lately. Print it, or save it as a PDF from the print window.',
        action: report.subjects.length ? { label: 'Print or save as PDF', id: 'print-report' } : null,
      },
      `<div class="page-toolbar report-toolbar">${chips}</div>${body}`,
    );
  },
  mount: root => {
    bindTrend(root);
    root.addEventListener('click', event => {
      const chip = event.target.closest('[data-view]');
      if (chip) {
        view = chip.dataset.view;
        redraw();
        return;
      }
      const move = event.target.closest('[data-week]')?.dataset.week;
      if (move) {
        const thisWeek = weekOf(today()).from;
        weekFrom = move === 'this' ? thisWeek : addDays(weekFrom ?? thisWeek, move === 'prev' ? -7 : 7);
        if (weekFrom > thisWeek) weekFrom = thisWeek;
        redraw();
        // A disabled button can't keep focus, so move it to one that still works
        const id = move === 'prev' ? 'report-prev' : 'report-this';
        document.getElementById(document.getElementById(id)?.disabled ? 'report-prev' : id)?.focus();
        return;
      }
      if (event.target.closest('[data-action=print-report]')) window.print();
    });
  },
};
