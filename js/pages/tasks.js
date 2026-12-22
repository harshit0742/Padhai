/* ---------- tasks: Today, This week and This month ---------- */
import { esc, illustration, pageLayout, toast } from '../ui.js';
import { today } from '../dates.js';
import { S, edit, newId } from '../store.js';
import { MAX_TASKS, MAX_TASK_TITLE, TABS, carryToToday, inTab, isOverdue, makeTask, sortTasks } from '../tasks.js';
import { currentTerm } from '../features/terms.js';
import { bindTasks, openTaskDialog, taskList } from '../features/tasks-ui.js';

// The tab and subject filter are part of the view, not saved data
let tab = 'today';
let subjectFilter = 'all';

const EMPTY = {
  today: 'Nothing planned for today. Add what you want to get done, and tick it off as you go.',
  week: 'Nothing planned this week yet. Add tasks for a day or for the whole week.',
  month: 'Nothing planned this month yet. Add tasks, exams or a goal for the month.',
};

const matchesSubject = task => subjectFilter === 'all' || (subjectFilter === 'none' ? !task.subjectId : task.subjectId === subjectFilter);

const section = (title, tasks, state, day, testId, extra = '') =>
  tasks.length
    ? `<section class="task-section" data-testid="${testId}" aria-label="${esc(title)}">
        <div class="section-head"><h2 class="section-label">${esc(title)} <span class="count">${tasks.length}</span></h2>${extra}</div>
        ${taskList(tasks, state, day, { reorder: testId !== 'tasks-done' })}
      </section>`
    : '';

const QUICK_HINTS = { today: 'Add a task for today', week: 'Add a task for this week', month: 'Add a goal for this month' };

// v1's quick add: type a task and press Enter. It lands in the tab you're on, with the subject you've filtered by.
const quickAdd = () => `
  <form class="quick-add" id="task-quick" novalidate>
    <label class="sr-only" for="task-quick-title">${esc(QUICK_HINTS[tab])}</label>
    <input id="task-quick-title" name="title" maxlength="${MAX_TASK_TITLE}" autocomplete="off" placeholder="${esc(QUICK_HINTS[tab])} and press Enter">
    <button type="submit" class="btn">Add</button>
  </form>`;

const addQuick = form => {
  const input = form.elements.title;
  const title = input.value.trim();
  if (!title) {
    input.focus();
    return;
  }
  if (S.tasks.length >= MAX_TASKS) {
    toast(`You have ${MAX_TASKS} tasks. Delete some finished ones to add more.`);
    return;
  }
  const subjectId = subjectFilter !== 'all' && subjectFilter !== 'none' ? subjectFilter : null;
  const task = makeTask({ title, scope: tab === 'today' ? 'day' : tab, date: today(), subjectId }, newId());
  edit(state => {
    state.tasks.push(task);
  }, 'Added');
  // The page redraws; keep typing in the same box
  document.getElementById('task-quick-title')?.focus();
};

const carry = () => {
  const day = today();
  const count = S.tasks.filter(task => !task.done && isOverdue(task, day)).length;
  edit(state => {
    state.tasks = carryToToday(state.tasks, day);
  }, `Moved ${count} task${count === 1 ? '' : 's'} to today`);
};

export default {
  title: 'Tasks',
  iconName: 'tasks',
  render: state => {
    const day = today();
    const term = currentTerm(state);
    const subjects = state.subjects.filter(subject => subject.termId === term.id);
    if (subjectFilter !== 'all' && subjectFilter !== 'none' && !state.subjects.some(subject => subject.id === subjectFilter)) subjectFilter = 'all';
    const counts = Object.fromEntries(TABS.map(item => [item.id, state.tasks.filter(task => !task.done && inTab(task, item.id, day)).length]));
    const shown = sortTasks(state.tasks.filter(task => inTab(task, tab, day) && matchesSubject(task)), day);
    const late = shown.filter(task => isOverdue(task, day));
    const open = shown.filter(task => !task.done && !isOverdue(task, day));
    const done = shown.filter(task => task.done);

    const tabs = `
      <div class="chips" role="group" aria-label="Show tasks for">
        ${TABS.map(item => `<button type="button" class="chip" id="tab-${item.id}" data-tab="${item.id}" aria-pressed="${item.id === tab}">${esc(item.label)}${counts[item.id] ? ` <span class="chip-count">${counts[item.id]}</span>` : ''}</button>`).join('')}
      </div>`;
    const filter = `
      <div class="field task-filter">
        <label for="task-filter">Subject</label>
        <select id="task-filter">
          <option value="all"${subjectFilter === 'all' ? ' selected' : ''}>All subjects</option>
          ${subjects.map(subject => `<option value="${esc(subject.id)}"${subjectFilter === subject.id ? ' selected' : ''}>${esc(subject.name)}</option>`).join('')}
          <option value="none"${subjectFilter === 'none' ? ' selected' : ''}>No subject</option>
        </select>
      </div>`;
    const carryButton = '<span class="sec-right"><span class="home-note">No rush. Bring these in when you’re ready.</span><button type="button" class="link-btn" id="carry-today" data-action="carry">Move to today</button></span>';
    const lists = shown.length
      ? section('Overdue', late, state, day, 'tasks-overdue', carryButton) + section('To do', open, state, day, 'tasks-open') + section('Done', done, state, day, 'tasks-done')
      : `<section class="card empty-state" data-testid="tasks-empty">
          ${illustration()}
          <p class="empty-text">${esc(subjectFilter === 'all' ? EMPTY[tab] : 'No tasks for this subject here.')}</p>
        </section>`;
    return pageLayout(
      {
        title: 'Tasks',
        iconName: 'tasks',
        help: 'To-dos for today, this week and this month. Star what matters most, and move anything overdue to tomorrow with one tap.',
        action: { label: 'New task', id: 'add-task' },
      },
      `<div class="task-toolbar">${tabs}${filter}</div>${quickAdd()}${lists}${tab === 'month' ? '<p class="section-note"><a href="#calendar">See this month on the calendar</a></p>' : ''}`,
    );
  },
  mount: root => {
    bindTasks(root);
    root.addEventListener('click', event => {
      const tabButton = event.target.closest('[data-tab]');
      if (tabButton) {
        tab = tabButton.dataset.tab;
        window.dispatchEvent(new Event('padhai:redraw'));
        return;
      }
      if (event.target.closest('[data-action=carry]')) {
        carry();
        return;
      }
      if (event.target.closest('[data-action=add-task]')) {
        const scope = tab === 'today' ? 'day' : tab;
        const subjectId = subjectFilter !== 'all' && subjectFilter !== 'none' ? subjectFilter : undefined;
        openTaskDialog({ defaults: { scope, subjectId } });
      }
    });
    root.addEventListener('submit', event => {
      if (event.target.id !== 'task-quick') return;
      event.preventDefault();
      addQuick(event.target);
    });
    root.addEventListener('change', event => {
      if (event.target.id !== 'task-filter') return;
      subjectFilter = event.target.value;
      window.dispatchEvent(new Event('padhai:redraw'));
    });
  },
};
