/* ---------- goals: a term goal shared out between subjects, and the trend chart ---------- */
import { S, edit } from '../store.js';
import { esc, field, fieldError, illustration, pageLayout } from '../ui.js';
import { evaluate, formatNumber, gradeFor, planGoal } from '../marks.js';
import { currentTerm, switchTerm, termOptions } from '../features/terms.js';
import { neededText, resultFor, schemeOf, standing } from '../features/marks-ui.js';
import { bindTrend, trendCard } from '../features/trend-chart.js';
import { bindTasks, openTaskDialog, taskList } from '../features/tasks-ui.js';
import { inTab, sortTasks } from '../tasks.js';
import { today } from '../dates.js';
import { hueOf } from './subjects.js';

const LIMITS = { gpa: { max: 10, step: 0.01, unit: 'GPA' }, pct: { max: 100, step: 1, unit: '%' } };
const pct = value => `${formatNumber(value)}%`;
const goalText = (term, value) => (term.kind === 'gpa' ? `${formatNumber(value)} SGPA` : `${pct(value)} average`);

/** The plan for the current term, worked out from its target. */
const planFor = (state, term) => {
  const subjects = state.subjects.filter(subject => subject.termId === term.id);
  const plan = planGoal(
    { kind: term.kind, target: Number(term.target) },
    subjects.map(subject => ({ id: subject.id, credits: subject.credits, scheme: schemeOf(subject, state), scores: subject.scores })),
  );
  return { subjects, plan };
};

/** The subjects whose target the plan would change. */
const changes = (state, term) => {
  const { subjects, plan } = planFor(state, term);
  return plan.subjects
    .filter(row => row.state === 'aim')
    .map(row => ({ subject: subjects.find(item => item.id === row.id), target: Math.ceil(row.target - 1e-9) }))
    .filter(({ subject, target }) => subject && Number(subject.target) !== target);
};

const headline = (term, plan) => {
  if (plan.status === 'secured') return `Your goal of ${goalText(term, term.target)} is already secured with the marks you have.`;
  if (plan.status === 'out-of-reach') return `${goalText(term, term.target)} is out of reach now. The most still possible is ${goalText(term, plan.best)}.`;
  if (plan.status === 'empty') return 'Add subjects with credits to this term to plan a goal.';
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
        <span class="goal-meta">${esc(subject.credits)} credit${subject.credits === 1 ? '' : 's'} · <span class="score">${esc(nowText)}</span> · Target ${esc(subject.target)}%${differs ? ` → ${esc(Math.ceil(row.target - 1e-9))}%` : ''}</span>
        <span class="goal-plan score">${esc(plan)}</span>
      </div>
    </li>`;
};

const goalCard = (state, term) => {
  const { subjects, plan } = planFor(state, term);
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
      ${goals.length ? taskList(goals, state, day) : '<p class="empty-note home-empty">Goals for the whole month, like “Finish Matrices before the End sem”. They show on the Tasks page too.</p>'}
    </section>`;
};

export default {
  title: 'Goals',
  iconName: 'goals',
  render: state => {
    const term = currentTerm(state);
    const subjects = state.subjects.filter(subject => subject.termId === term.id);
    const picker = `
      <div class="term-bar">
        <div class="field term-field">
          <label for="goals-term">Term</label>
          <select id="goals-term">${termOptions(state, term.id)}</select>
        </div>
      </div>`;
    const body = subjects.length
      ? goalCard(state, term) + monthGoals(state) + trendCard(state, term)
      : `<section class="card empty-state" data-testid="goals-empty">
          ${illustration()}
          <p class="empty-text">Pick a target, like 8.5 GPA, and see what each subject needs.</p>
          <p class="empty-note">${esc(term.name)} has no subjects yet. Add them on the Subjects page.</p>
        </section>`;
    const pending = subjects.length ? changes(state, term) : [];
    return pageLayout(
      {
        title: 'Goals',
        iconName: 'goals',
        help: 'Set a goal for the term and Padhai shares it out: the % to aim for in each subject still open, counting credits and the marks you already have.',
        action: !subjects.length
          ? { label: 'Go to Subjects', id: 'go-subjects', href: '#subjects' }
          : pending.length
            ? { label: 'Set these as subject targets', id: 'apply-targets' }
            : null,
      },
      picker + body,
    );
  },
  mount: root => {
    bindTrend(root);
    bindTasks(root);
    root.addEventListener('change', event => {
      if (event.target.id === 'goals-term') switchTerm(event.target.value);
      if (event.target.id === 'goal-target') saveGoal(event.target.form);
    });
    root.addEventListener('submit', event => {
      if (event.target.id !== 'goal-form') return;
      event.preventDefault();
      saveGoal(event.target);
    });
    root.addEventListener('click', event => {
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
