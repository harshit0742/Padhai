/* ---------- tasks: Today, This week and This month ---------- */
import { esc, illustration, pageLayout } from '../ui.js';
import { today } from '../dates.js';
import { TABS, inTab, isOverdue, sortTasks } from '../tasks.js';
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

const section = (title, tasks, state, day, testId) =>
  tasks.length
    ? `<section class="task-section" data-testid="${testId}" aria-label="${esc(title)}">
        <h2 class="section-label">${esc(title)} <span class="count">${tasks.length}</span></h2>
        ${taskList(tasks, state, day)}
      </section>`
    : '';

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
    const lists = shown.length
      ? section('Overdue', late, state, day, 'tasks-overdue') + section('To do', open, state, day, 'tasks-open') + section('Done', done, state, day, 'tasks-done')
      : `<section class="card empty-state" data-testid="tasks-empty">
          ${illustration()}
          <p class="empty-text">${esc(subjectFilter === 'all' ? EMPTY[tab] : 'No tasks for this subject here.')}</p>
        </section>`;
    return pageLayout(
      {
        title: 'Tasks',
        iconName: 'tasks',
        help: 'To-dos for today, this week and this month. Star what matters most, and move anything overdue to tomorrow with one tap.',
        action: { label: 'Add task', id: 'add-task' },
      },
      `<div class="task-toolbar">${tabs}${filter}</div>${lists}`,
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
      if (event.target.closest('[data-action=add-task]')) {
        const scope = tab === 'today' ? 'day' : tab;
        const subjectId = subjectFilter !== 'all' && subjectFilter !== 'none' ? subjectFilter : undefined;
        openTaskDialog({ defaults: { scope, subjectId } });
      }
    });
    root.addEventListener('change', event => {
      if (event.target.id !== 'task-filter') return;
      subjectFilter = event.target.value;
      window.dispatchEvent(new Event('padhai:redraw'));
    });
  },
};
