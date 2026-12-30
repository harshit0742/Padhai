/* ---------- goals: a term goal shared out between subjects, and the trend chart ---------- */
import { S, edit } from '../store.js';
import { esc, field, fieldError, illustration, pageLayout } from '../ui.js';
import { creditWeights, creditsText, evaluate, formatNumber, gradeFor, hasCredits, planGoal, skippedNote } from '../marks.js';
import { currentTerm, termSelect } from '../features/terms.js';
import { bindMarks, neededText, planBlock, resultFor, schemeOf, standing } from '../features/marks-ui.js';
import { bindTrend, trendCard } from '../features/trend-chart.js';
import { bindTasks, openTaskDialog, taskList } from '../features/tasks-ui.js';
import { inTab, sortTasks } from '../tasks.js';
import { today } from '../dates.js';
import { hueOf } from './subjects.js';

const LIMITS = { gpa: { max: 10, step: 0.01, unit: 'GPA' }, pct: { max: 100, step: 1, unit: '%' } };
const pct = value => `${formatNumber(value)}%`;
const goalText = (term, value) => (term.kind === 'gpa' ? `${formatNumber(value)} SGPA` : `${pct(value)} average`);

/** The plan for the current term, worked out from its target. */
export const planFor = (state, term) => {
  const subjects = state.subjects.filter(subject => subject.termId === term.id);
  const { weightOf, skipped } = creditWeights(subjects);
  const plan = planGoal(
    { kind: term.kind, target: Number(term.target) },
    subjects.map(subject => ({ id: subject.id, credits: weightOf(subject), scheme: schemeOf(subject, state), scores: subject.scores })),
  );
  return { subjects, plan, skipped };
};

/** The subjects whose target the plan would change. */
const changes = (state, term) => {
  const { subjects, plan } = planFor(state, term);
  return plan.subjects
    .filter(row => row.state === 'aim')
    .map(row => ({ subject: subjects.find(item => item.id === row.id), target: Math.ceil(row.target - 1e-9) }))
    .filter(({ subject, target }) => subject && Number(subject.target) !== target);
};

export const headline = (term, plan) => {
  if (plan.status === 'secured') return `Your goal of ${goalText(term, term.target)} is already secured with the marks you have.`;
  if (plan.status === 'out-of-reach') return `${goalText(term, term.target)} is out of reach now. The most still possible is ${goalText(term, plan.best)}.`;
  if (plan.status === 'empty') return 'Add subjects to this term to plan a goal. A subject with 0 credits doesn’t count.';
  return `Aim for ${pct(Math.ceil(plan.level - 1e-9))} or more in each subject still open. That gives ${goalText(term, plan.result)}.`;
};

const subjectRow = (state, subject, row) => {
  const scheme = schemeOf(subject, state);
  const now = standing(resultFor(subject, state));
  const nowText = now ? `${now.final ? 'Final' : 'Now'} ${pct(now.percent)}${now.grade ? ` · ${now.grade.letter}` : ''}` : 'No marks yet';
  let plan = '';
  if (row.state === 'finished') plan = 'Finished';
  else if (row.state === 'secured') plan = 'Already at this level';
  else if (row.state === 'short') plan = `Can reach at most ${pct(resultFor(subject, state).best)}`;
  else {
    const target = Math.ceil(row.target - 1e-9);
    const grade = gradeFor(target, scheme.grades);
    const needed = neededText(evaluate(scheme, subject.scores ?? {}, target), target);
    plan = `Aim for ${pct(target)}${grade ? ` (${grade.letter})` : ''}. ${needed}`;
  }
  const differs = row.state === 'aim' && Number(subject.target) !== Math.ceil(row.target - 1e-9);
  return `
    <li class="goal-row" data-testid="goal-row" data-id="${esc(subject.id)}" style="--dot: var(--h${hueOf(subject)})">
      <span class="subject-dot" aria-hidden="true"></span>
      <div class="goal-main">
        <a class="goal-name subject-link" href="#subject/${esc(subject.id)}">${esc(subject.name)}</a>
        <span class="goal-meta">${hasCredits(subject) ? `${esc(creditsText(subject))} · ` : ''}<span class="score">${esc(nowText)}</span> · Target ${esc(subject.target)}%${differs ? ` → ${esc(Math.ceil(row.target - 1e-9))}%` : ''}</span>
        <span class="goal-plan score">${esc(plan)}</span>
      </div>
    </li>`;
};

const goalCard = (state, term) => {
  const { subjects, plan, skipped } = planFor(state, term);
  const limits = LIMITS[term.kind] ?? LIMITS.pct;
  const pending = changes(state, term);
  return `
    <section class="card goal-card score-zone" aria-labelledby="goal-heading">
      <h2 class="section-label" id="goal-heading">Your goal for ${esc(term.name)}</h2>
      <form class="goal-form" id="goal-form" novalidate>
        ${field({ id: 'goal-target', name: 'target', label: term.kind === 'gpa' ? 'SGPA goal (out of 10)' : 'Average % goal', value: term.target, type: 'number', attrs: `class="score" min="0" max="${limits.max}" step="${limits.step}" inputmode="decimal"` })}
      </form>
      <p class="goal-headline" data-testid="goal-headline" aria-live="polite"><span class="score">${esc(headline(term, plan))}</span></p>
      ${plan.subjects.length ? `<ul class="goal-list">${plan.subjects.map(row => subjectRow(state, subjects.find(item => item.id === row.id), row)).join('')}</ul>` : ''}
      ${skipped.length ? `<p class="field-hint" data-testid="goal-skipped">${esc(skippedNote(skipped))}</p>` : ''}
      ${
        pending.length
          ? `<p class="field-hint">Setting these changes the target on ${pending.length} subject${pending.length === 1 ? '' : 's'}, so their marks needed follow this plan. Undo is there if you change your mind.</p>`
          : plan.status === 'reachable'
            ? '<p class="field-hint" data-testid="targets-match">Your subject targets already match this plan.</p>'
            : ''
      }
    </section>`;
};

/** Personal goals: this month's month-long tasks, from the Tasks page. */
const monthGoals = state => {
  const day = today();
  const goals = sortTasks(state.tasks.filter(task => task.scope === 'month' && inTab(task, 'month', day)), day);
  return `
    <section class="card goal-card" aria-labelledby="month-goals-heading" data-testid="month-goals">
      <div class="section-head">
        <h2 class="section-label" id="month-goals-heading">This month’s goals</h2>
        <button type="button" class="btn" id="add-month-goal" data-action="add-month-goal">Add a goal</button>
      </div>
      ${goals.length ? taskList(goals, state, day, { reorder: true }) : '<p class="empty-note home-empty">Goals for the whole month, like “Finish Matrices before the End sem”. They show on the Tasks page too.</p>'}
    </section>`;
};

// v1's two tabs, and the subject the what-if block is about. Part of the view, not saved data.
let tab = 'marks';
let whatIfId = null;

/** v1's What if: pick a subject still open and slide its remaining marks. */
const whatIf = (state, subjects) => {
  const open = subjects.filter(subject => resultFor(subject, state).pending?.length);
  if (!open.length) return '';
  const subject = open.find(item => item.id === whatIfId) ?? open[0];
  const picker = `
    <span class="whatif-pick"><label class="sr-only" for="whatif-subject">Subject</label>
    <select id="whatif-subject" class="term-select">${open.map(item => `<option value="${esc(item.id)}"${item.id === subject.id ? ' selected' : ''}>${esc(item.name)}</option>`).join('')}</select></span>`;
  return planBlock(subject, state, picker);
};

const tabsBar = () => `
  <div class="chips tabs" role="group" aria-label="Show">
    <button type="button" class="chip" id="goals-tab-marks" data-tab="marks" aria-pressed="${tab === 'marks'}">Target marks</button>
    <button type="button" class="chip" id="goals-tab-mine" data-tab="mine" aria-pressed="${tab === 'mine'}">My goals</button>
  </div>`;

export default {
  title: 'Goals',
  iconName: 'goals',
  render: state => {
    const term = currentTerm(state);
    const subjects = state.subjects.filter(subject => subject.termId === term.id);
    const marks = subjects.length
      ? goalCard(state, term) + whatIf(state, subjects) + trendCard(state, term)
      : `<section class="card empty-state" data-testid="goals-empty">
          ${illustration()}
          <p class="empty-text">Pick a target, like 8.5 GPA, and see what each subject needs.</p>
          <p class="empty-note">${esc(term.name)} has no subjects yet. Add them on the Subjects page.</p>
        </section>`;
    const body = tabsBar() + (tab === 'mine' ? monthGoals(state) : marks);
    const pending = subjects.length ? changes(state, term) : [];
    return pageLayout(
      {
        title: 'Goals',
        iconName: 'goals',
        tools: termSelect(state),
        help: 'Set a goal for the term and Padhai shares it out: the % to aim for in each subject still open, counting credits and the marks you already have. What if lets you try marks for the exams still to come. My goals holds this month’s goals.',
        action: tab === 'mine'
          ? null
          : !subjects.length
          ? { label: 'Go to Subjects', id: 'go-subjects', href: '#subjects' }
          : pending.length
            ? { label: 'Set these as subject targets', id: 'apply-targets' }
            : null,
      },
      body,
    );
  },
  mount: root => {
    bindTrend(root);
    bindTasks(root);
    bindMarks(root);
    root.addEventListener('change', event => {
      if (event.target.id === 'goal-target') saveGoal(event.target.form);
      if (event.target.id === 'whatif-subject') {
        whatIfId = event.target.value;
        window.dispatchEvent(new Event('padhai:redraw'));
        document.getElementById('whatif-subject')?.focus();
      }
    });
    root.addEventListener('submit', event => {
      if (event.target.id !== 'goal-form') return;
      event.preventDefault();
      saveGoal(event.target);
    });
    root.addEventListener('click', event => {
      const tabButton = event.target.closest('[data-tab]');
      if (tabButton) {
        tab = tabButton.dataset.tab;
        window.dispatchEvent(new Event('padhai:redraw'));
        document.getElementById(`goals-tab-${tab}`)?.focus();
        return;
      }
      if (event.target.closest('[data-action=apply-targets]')) applyTargets();
      if (event.target.closest('[data-action=add-month-goal]')) openTaskDialog({ defaults: { scope: 'month' } });
    });
  },
};

/** Save the goal as the term's target. */
const saveGoal = form => {
  const term = currentTerm();
  const limits = LIMITS[term.kind] ?? LIMITS.pct;
  const raw = form.elements.target.value.trim();
  const value = Number(raw);
  const ok = fieldError(form, 'target', raw !== '' && value >= 0 && value <= limits.max ? '' : `Enter a goal from 0 to ${limits.max}.`);
  if (!ok || value === Number(term.target)) return;
  edit(state => {
    state.terms.find(item => item.id === term.id).target = Math.round(value * 100) / 100;
  }, 'Saved goal');
};

/** Set each open subject's target to the % the plan aims for. */
const applyTargets = () => {
  const pending = changes(S, currentTerm());
  if (!pending.length) return;
  edit(state => {
    for (const { subject, target } of pending) state.subjects.find(item => item.id === subject.id).target = target;
  }, `Set ${pending.length} subject target${pending.length === 1 ? '' : 's'}`);
};
