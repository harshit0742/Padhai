/* ---------- home-cards: v1's Home sections (Timetable, Upcoming assessments, Tasks, habits and notes) ---------- */
import { S, edit, newId } from '../store.js';
import { esc, section, toast } from '../ui.js';
import { countdown, nice, today } from '../dates.js';
import { MAX_TASKS, MAX_TASK_TITLE, inTab, isOverdue, makeTask, sortTasks } from '../tasks.js';
import { gridOf, slotTitle } from '../timetable.js';
import { noteTitle, safeUrl } from '../materials.js';
import { hueOf } from '../pages/subjects.js';
import { openTaskDialog, taskList } from './tasks-ui.js';
import { habitsCard } from './habits-ui.js';

const SHORT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const TASK_LIMIT = 5;
const EXAM_LIMIT = 3;

// What Home shows is part of the view, not saved data: it starts fresh on each visit
let taskTab = 'today';
let showMore = false;

const subjectOf = (state, id) => state.subjects.find(subject => subject.id === id);
const hueStyle = subject => (subject ? ` style="--dot: var(--h${hueOf(subject)})"` : '');

/** The week as a grid: days across, start times down. It scrolls inside its card on a phone. */
export const timetableCard = state => {
  const right = '<a href="#timetable">Edit</a>';
  if (!state.slots.length) {
    return section(
      { title: 'Timetable', id: 'home-timetable', right },
      '<p class="empty-note home-empty" data-testid="home-timetable-empty">Add your classes once and see your week at a glance.</p>',
    );
  }
  const grid = gridOf(state.slots);
  // Monday to Friday, plus a weekend day only when it has classes
  const days = grid.days.filter(day => day < 5 || state.slots.some(slot => slot.day === day));
  const cell = slots =>
    slots
      .map(slot => {
        const subject = subjectOf(state, slot.subjectId);
        return `<span class="tt-pill"${hueStyle(subject)}>${esc(String(slotTitle(slot, state.subjects) ?? '').slice(0, 60))}</span>`;
      })
      .join('');
  return section(
    { title: 'Timetable', id: 'home-timetable', right, testId: 'home-timetable' },
    `<div class="home-tt-wrap" tabindex="0" role="region" aria-label="Weekly timetable, scrolls sideways on a small screen">
       <table class="home-tt">
         <caption class="sr-only">Your weekly classes by day and start time</caption>
         <thead><tr><th scope="col"><span class="sr-only">Starts</span></th>${days.map(day => `<th scope="col" abbr="${DAY_NAMES[day]}">${SHORT_DAYS[day]}</th>`).join('')}</tr></thead>
         <tbody>${grid.rows
           .map(row => `<tr><th scope="row">${esc(row.start)}</th>${days.map(day => `<td>${cell(row.cells[grid.days.indexOf(day)])}</td>`).join('')}</tr>`)
           .join('')}</tbody>
       </table>
     </div>`,
  );
};

/** The next three exams as cards with a countdown chip. A card opens the exam to edit. */
export const examsCard = (state, day) => {
  const exams = state.tasks
    .filter(task => task.kind === 'exam' && !task.done && task.date && task.date >= day)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, EXAM_LIMIT);
  return section(
    { title: 'Upcoming assessments', id: 'home-exams', right: '<a href="#exams">All exams</a>' },
    exams.length
      ? `<div class="home-exam-grid">${exams
          .map(
            task => `
          <button type="button" class="card home-exam" data-home-exam="${esc(task.id)}" data-testid="home-exam"${hueStyle(subjectOf(state, task.subjectId))}>
            <span class="home-exam-title">${esc(task.title)}</span>
            <span class="home-exam-date">${esc(nice(task.date))}</span>
            <span class="chip home-exam-when">${esc(countdown(task.date, day).toLowerCase())}</span>
          </button>`,
          )
          .join('')}</div>`
      : '<p class="empty-note home-empty" data-testid="home-exams-empty">No exams coming up. Add your next exam to see a countdown here.</p>',
  );
};

const TASK_TABS = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This week' },
  { id: 'month', label: 'This month' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'done', label: 'Completed' },
];

const EMPTY = {
  today: 'Nothing planned for today. Add a task above.',
  week: 'Nothing planned this week yet.',
  month: 'Nothing planned this month yet.',
  overdue: 'Nothing overdue. Nicely kept up.',
  done: 'Ticked-off tasks show here.',
};

const tasksFor = (state, tab, day) => {
  if (tab === 'overdue') return sortTasks(state.tasks.filter(task => isOverdue(task, day)), day);
  if (tab === 'done') return state.tasks.filter(task => task.done).sort((a, b) => String(b.doneAt ?? '').localeCompare(String(a.doneAt ?? '')));
  return sortTasks(state.tasks.filter(task => inTab(task, tab, day)), day);
};

/** v1's Tasks card: five tabs, a quick add, and the first five tasks of the tab. */
export const tasksCard = (state, day) => {
  const tasks = tasksFor(state, taskTab, day);
  const done = tasks.filter(task => task.done).length;
  const note = taskTab === 'today' && tasks.length ? `<span class="home-note" data-testid="today-count">${done} of ${tasks.length} done</span>` : '';
  const tabs = `
    <div class="chips tabs" role="group" aria-label="Show tasks for">
      ${TASK_TABS.map(item => `<button type="button" class="chip" id="home-tab-${item.id}" data-home-tab="${item.id}" aria-pressed="${item.id === taskTab}">${item.label}</button>`).join('')}
    </div>`;
  const quick = `
    <form class="quick-add" id="home-quick" novalidate>
      <label class="sr-only" for="home-quick-title">Add a task</label>
      <input id="home-quick-title" name="title" maxlength="${MAX_TASK_TITLE}" autocomplete="off" placeholder="Add a task">
      <button type="submit" class="btn">Add</button>
    </form>`;
  const list = tasks.length
    ? taskList(tasks.slice(0, TASK_LIMIT), state, day, { reorder: taskTab !== 'done' }) + (tasks.length > TASK_LIMIT ? `<a class="link-btn home-more" href="#tasks">See all ${tasks.length} tasks</a>` : '')
    : `<p class="empty-note home-empty" data-testid="${taskTab}-empty">${esc(EMPTY[taskTab])}</p>`;
  return section(
    { title: 'Tasks', id: 'home-tasks', right: `<span class="sec-right">${note}<a href="#tasks">All tasks</a></span>`, testId: 'home-tasks' },
    tabs + quick + list,
  );
};

/** Daily habits and the newest notes and links, behind "Show habits and notes" as in v1. */
export const moreCards = state => {
  if (!showMore) return '<button type="button" class="btn home-show-more" id="home-show-more">Show habits and notes</button>';
  const notes = [...(state.notes ?? [])].sort((a, b) => String(b.updated ?? '').localeCompare(String(a.updated ?? ''))).slice(0, 2);
  // Only http and https links, as everywhere else
  const links = (state.res ?? []).filter(link => safeUrl(link.url)).slice(-1);
  const rows = [
    ...notes.map(note => `<li class="material-row"><a class="material-title" href="#note/${esc(note.id)}">${esc(noteTitle(note))}</a><span class="material-meta">Note</span></li>`),
    ...links.map(link => `<li class="material-row"><a class="material-title" href="${esc(safeUrl(link.url))}" target="_blank" rel="noopener noreferrer">${esc(String(link.title || link.url).slice(0, 120))}</a><span class="material-meta">Link</span></li>`),
  ].join('');
  return `
    <div class="home-more-grid" data-testid="home-more">
      ${habitsCard(state)}
      ${section(
        { title: 'Recent notes and resources', id: 'home-recent', right: '<a href="#notes">Notes</a>' },
        rows ? `<ul class="material-list">${rows}</ul>` : '<p class="empty-note home-empty">Nothing yet.</p>',
      )}
    </div>`;
};

const redraw = () => window.dispatchEvent(new Event('padhai:redraw'));

const addQuick = form => {
  const input = form.elements.title;
  const title = input.value.trim();
  if (!title) return input.focus();
  if (S.tasks.length >= MAX_TASKS) return toast(`You have ${MAX_TASKS} tasks. Delete some finished ones to add more.`);
  // It lands in the tab you're on; Overdue and Completed add a task for today
  const scope = taskTab === 'week' || taskTab === 'month' ? taskTab : 'day';
  const task = makeTask({ title, scope, date: today(), subjectId: null }, newId());
  edit(state => {
    state.tasks.push(task);
  }, 'Added');
  // The page redraws; keep typing in the same box
  document.getElementById('home-quick-title')?.focus();
};

/** Tabs, quick add, exam cards and Show habits and notes, inside the Home page root. */
export const bindHomeCards = root => {
  root.addEventListener('click', event => {
    const tab = event.target.closest('[data-home-tab]');
    if (tab) {
      taskTab = tab.dataset.homeTab;
      redraw();
      document.getElementById(`home-tab-${taskTab}`)?.focus();
      return;
    }
    const exam = event.target.closest('[data-home-exam]');
    if (exam) {
      openTaskDialog({ taskId: exam.dataset.homeExam });
      return;
    }
    if (event.target.closest('#home-show-more')) {
      showMore = true;
      redraw();
      document.getElementById('habits-heading')?.closest('section')?.querySelector('button, a, input')?.focus();
    }
  });
  root.addEventListener('submit', event => {
    if (event.target.id !== 'home-quick') return;
    event.preventDefault();
    addQuick(event.target);
  });
};
