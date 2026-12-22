/* ---------- home: your day at a glance ---------- */
import { esc, pageLayout } from '../ui.js';
import { nice, today } from '../dates.js';
import { progress } from '../chapters.js';
import { deadlines, inTab, sortTasks } from '../tasks.js';
import { currentTerm } from '../features/terms.js';
import { bindTasks, openTaskDialog, quickAddDefaults, taskList } from '../features/tasks-ui.js';
import { scoreLine } from '../features/marks-ui.js';
import { hueOf } from './subjects.js';
import { focusCard } from '../features/focus.js';
import { bindHabits, habitsCard } from '../features/habits-ui.js';

const TODAY_LIMIT = 8;

/** 'Good morning', 'Good afternoon' or 'Good evening', with the name if there is one. */
export const greeting = (name, now = new Date()) => {
  const hour = now.getHours();
  const part = hour < 5 ? 'Good evening' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const clean = String(name ?? '').trim();
  return clean ? `${part}, ${clean}` : part;
};

const longDate = (now = new Date()) => now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

/** A progress ring: a circle that fills as topics get done. */
const ring = (percent, color) => {
  const radius = 22;
  const length = 2 * Math.PI * radius;
  return `
    <svg class="ring" viewBox="0 0 56 56" width="56" height="56" aria-hidden="true" focusable="false">
      <circle class="ring-track" cx="28" cy="28" r="${radius}"/>
      <circle class="ring-fill" cx="28" cy="28" r="${radius}" style="stroke: ${color}" stroke-dasharray="${((percent / 100) * length).toFixed(1)} ${length.toFixed(1)}" transform="rotate(-90 28 28)"/>
      <text class="ring-text" x="28" y="32" text-anchor="middle">${percent}%</text>
    </svg>`;
};

const todayCard = (state, day) => {
  const tasks = sortTasks(state.tasks.filter(task => inTab(task, 'today', day)), day);
  const open = tasks.filter(task => !task.done);
  const done = tasks.length - open.length;
  const shown = [...open, ...tasks.filter(task => task.done)].slice(0, TODAY_LIMIT);
  const note = tasks.length ? `${done} of ${tasks.length} done` : '';
  return `
    <section class="card home-card" aria-labelledby="home-today">
      <div class="section-head">
        <h2 class="section-label" id="home-today">Today</h2>
        ${note ? `<span class="home-note" data-testid="today-count">${esc(note)}</span>` : ''}
      </div>
      ${
        tasks.length
          ? taskList(shown, state, day) + (tasks.length > TODAY_LIMIT ? `<a class="link-btn home-more" href="#tasks">See all ${tasks.length} tasks</a>` : '')
          : '<p class="empty-note home-empty" data-testid="today-empty">Nothing planned for today. Add a task with Add task or the + button.</p>'
      }
    </section>`;
};

const TYPE_LABELS = { exam: 'Exam', task: 'Task', topic: 'Topic' };

const comingCard = (state, day) => {
  // Today's tasks are in the Today card already, so this lists what's after today, plus today's exams and topics
  const items = deadlines(state, { today: day, days: 7 }).filter(item => !item.overdue && (item.type !== 'task' || item.date > day));
  const rows = items
    .slice(0, 8)
    .map(item => {
      const subject = state.subjects.find(entry => entry.id === item.subjectId);
      const href = item.type === 'topic' ? `#topic/${item.topicPath}` : item.subjectId && subject ? `#subject/${item.subjectId}` : '#tasks';
      return `
        <li class="coming-row" data-testid="coming-row"${subject ? ` style="--dot: var(--h${hueOf(subject)})"` : ''}>
          <span class="coming-date">${esc(nice(item.date))}</span>
          <a class="coming-title" href="${esc(href)}">${esc(item.title)}</a>
          <span class="coming-meta">${item.type === 'exam' ? '<span class="badge">Exam</span>' : esc(TYPE_LABELS[item.type])}${subject ? ` · <span class="task-subject"><span class="subject-dot" aria-hidden="true"></span>${esc(subject.name)}</span>` : ''}</span>
        </li>`;
    })
    .join('');
  return `
    <section class="card home-card" aria-labelledby="home-coming">
      <h2 class="section-label" id="home-coming">Coming up this week</h2>
      ${rows ? `<ul class="coming-list">${rows}</ul>` : '<p class="empty-note home-empty" data-testid="coming-empty">Nothing due in the next 7 days. Add exams and deadlines on the Tasks page.</p>'}
    </section>`;
};

const subjectsCard = (state, term) => {
  const subjects = state.subjects.filter(subject => subject.termId === term.id);
  if (!subjects.length) {
    return `
      <section class="card home-card" aria-labelledby="home-subjects">
        <h2 class="section-label" id="home-subjects">Subjects</h2>
        <p class="empty-note home-empty">Add your subjects on the Subjects page to see their progress here.</p>
      </section>`;
  }
  const items = subjects
    .map(subject => {
      const { done, total, percent } = progress(subject);
      return `
        <li>
          <a class="ring-item" href="#subject/${esc(subject.id)}" data-testid="ring" aria-label="${esc(subject.name)}: ${done} of ${total} topics done, ${percent}%">
            ${ring(percent, `var(--h${hueOf(subject)})`)}
            <span class="ring-name">${esc(subject.name)}</span>
            <span class="ring-score score-zone"><span class="score">${esc(scoreLine(subject, state))}</span></span>
          </a>
        </li>`;
    })
    .join('');
  return `
    <section class="card home-card home-subjects" aria-labelledby="home-subjects">
      <h2 class="section-label" id="home-subjects">${esc(term.name)}: syllabus done</h2>
      <ul class="ring-grid">${items}</ul>
    </section>`;
};

export default {
  title: 'Home',
  iconName: 'home',
  render: state => {
    const day = today();
    const term = currentTerm(state);
    return pageLayout(
      {
        title: greeting(state.prefs.name),
        iconName: 'home',
        lead: `${longDate()}. Here’s a calm look at today.`,
        help: "Your day at a glance: today's tasks, what's due this week, a focus timer, your habits, and how far along each subject is.",
        action: { label: 'Add task', id: 'add-task' },
      },
      `<div class="home-grid">${todayCard(state, day)}${comingCard(state, day)}</div>
       <div class="home-grid">${focusCard(state)}${habitsCard(state)}</div>
       ${subjectsCard(state, term)}`,
    );
  },
  mount: root => {
    bindTasks(root);
    bindHabits(root);
    root.addEventListener('click', event => {
      if (event.target.closest('[data-action=add-task]')) openTaskDialog({ defaults: quickAddDefaults() });
    });
  },
};
