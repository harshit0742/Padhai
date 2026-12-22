/* ---------- home: your day at a glance, laid out like v1's dashboard ---------- */
import { esc, pageLayout, section } from '../ui.js';
import { nice, today, weekStart } from '../dates.js';
import { progress } from '../chapters.js';
import { deadlines, inTab, sortTasks } from '../tasks.js';
import { niceTime, slotTitle, weekDays } from '../timetable.js';
import { currentTerm, termSelect } from '../features/terms.js';
import { bindTasks, openTaskDialog, quickAddDefaults, taskList } from '../features/tasks-ui.js';
import { subjectTile } from '../features/subject-card.js';
import { hueOf } from './subjects.js';
import { headline, planFor } from './goals.js';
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

const todayCard = (state, day) => {
  const tasks = sortTasks(state.tasks.filter(task => inTab(task, 'today', day)), day);
  const open = tasks.filter(task => !task.done);
  const done = tasks.length - open.length;
  const shown = [...open, ...tasks.filter(task => task.done)].slice(0, TODAY_LIMIT);
  const note = tasks.length ? `${done} of ${tasks.length} done` : '';
  return `
    <section class="card home-card" aria-labelledby="home-today">
      <div class="section-head">
        <h2 class="section-label" id="home-today">Today’s tasks</h2>
        <span class="sec-right">${note ? `<span class="home-note" data-testid="today-count">${esc(note)}</span>` : ''}<a href="#tasks">All tasks</a></span>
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
  return section(
    { title: 'Subjects', id: 'home-subjects', right: '<a href="#subjects">All subjects</a>', className: 'home-subjects' },
    subjects.length
      ? `<div class="tile-grid">${subjects.map(subject => subjectTile(subject, state, { hue: hueOf(subject) })).join('')}</div>`
      : '<p class="empty-note home-empty">A fresh page. Add your subjects on the Subjects page to see their progress here.</p>',
  );
};

/** Today's classes and timed events, from the weekly timetable. */
const classesCard = (state, day) => {
  const week = weekDays(state, weekStart(day));
  const todayRow = week.find(entry => entry.date === day);
  const rows = (todayRow?.timed ?? [])
    .map(item => {
      const subject = item.kind === 'class' ? state.subjects.find(entry => entry.id === item.slot.subjectId) : null;
      const title = item.kind === 'class' ? slotTitle(item.slot, state.subjects) : item.event.title;
      const place = item.kind === 'class' ? item.slot.room : item.event.location;
      return `
        <li class="class-row" data-testid="home-class"${subject ? ` style="--dot: var(--h${hueOf(subject)})"` : ''}>
          <span class="class-time">${esc(niceTime(item.start))}</span>
          <span class="class-title"><span class="subject-dot" aria-hidden="true"></span>${esc(String(title ?? '').slice(0, 120))}</span>
          ${place ? `<span class="class-place">${esc(String(place).slice(0, 80))}</span>` : ''}
        </li>`;
    })
    .join('');
  return section(
    { title: 'Today’s classes', id: 'home-classes', right: '<a href="#timetable">Timetable</a>' },
    rows ? `<ul class="class-list">${rows}</ul>` : '<p class="empty-note home-empty" data-testid="classes-empty">No classes today. Add your week once on the Timetable page.</p>',
  );
};

const targetCard = (state, term) => {
  const { subjects, plan } = planFor(state, term);
  const text = subjects.length ? headline(term, plan) : 'Add subjects with credits to this term to plan a goal.';
  return section(
    { title: 'Target tracker', id: 'home-target', right: '<a href="#goals">Explore what-ifs</a>' },
    `<p class="home-big score-zone" data-testid="home-target"><span class="score">${esc(text)}</span></p>`,
  );
};

/** The subject you're furthest through (and not finished), for a kind word under the greeting. */
const paceLine = (state, term) => {
  const best = state.subjects
    .filter(subject => subject.termId === term.id)
    .map(subject => ({ subject, percent: progress(subject).percent }))
    .filter(item => item.percent > 0 && item.percent < 100)
    .sort((a, b) => b.percent - a.percent)[0];
  return best ? ` You’re ${best.percent}% through ${best.subject.name}. Nice steady pace.` : '';
};

export default {
  title: 'Home',
  iconName: 'home',
  render: state => {
    const day = today();
    const term = currentTerm(state);
    return pageLayout(
      {
        title: 'Home',
        iconName: 'home',
        help: "Your day at a glance: each subject's progress, today's tasks, what's due this week, today's classes, your term goal, a focus timer and your habits.",
        action: { label: 'Add task', id: 'add-task' },
        tools: state.terms.length > 1 ? termSelect(state) : '',
      },
      `<div class="home-hi">
         <h2 class="home-greeting" data-testid="greeting">${esc(greeting(state.prefs.name))}. Here’s a calm look at today.</h2>
         <p class="page-lead">${esc(longDate())}.${esc(paceLine(state, term))}</p>
       </div>
       <div class="dash">
         <div class="dash-main">
           ${subjectsCard(state, term)}
           ${todayCard(state, day)}
           ${comingCard(state, day)}
           ${classesCard(state, day)}
           ${targetCard(state, term)}
         </div>
         <div class="dash-side">${focusCard(state)}${habitsCard(state)}</div>
       </div>`,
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
