/* ---------- tasks-ui: task rows and the add and edit task dialog (Tasks, Home, Goals, quick add) ---------- */
import { S, edit, newId } from '../store.js';
import { dialog, esc, field, fieldError } from '../ui.js';
import { icon } from '../icons.js';
import { nice, parseYmd, today, weekStart, shortDate } from '../dates.js';
import { MAX_STARS, MAX_TASKS, MAX_TASK_TITLE, checkTask, dueDate, isOverdue, makeTask, moveToTomorrow, setDone } from '../tasks.js';
import { currentTerm } from './terms.js';
import { hueOf } from '../pages/subjects.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** When a task is due, in words: 'Today', 'Fri, 18 Dec', 'This week', 'Week of 21 Dec', 'December'. */
export const whenText = (task, day = today()) => {
  if (task.scope === 'week') return weekStart(task.date) === weekStart(day) ? 'This week' : `Week of ${shortDate(weekStart(task.date))}`;
  if (task.scope === 'month') {
    const date = parseYmd(task.date);
    return task.date.slice(0, 7) === day.slice(0, 7) ? 'This month' : `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
  }
  return nice(task.date);
};

const stars = count => `${'★'.repeat(count)}${'☆'.repeat(MAX_STARS - count)}`;

/** One task in a list: tick box, title, details, star, edit; overdue ones offer Move to tomorrow. */
export const taskRow = (task, state = S, day = today()) => {
  const subject = state.subjects.find(item => item.id === task.subjectId);
  const late = isOverdue(task, day);
  const id = `task-done-${task.id}`;
  const details = [
    task.kind === 'exam' ? '<span class="badge">Exam</span>' : '',
    subject ? `<span class="task-subject" style="--dot: var(--h${hueOf(subject)})"><span class="subject-dot" aria-hidden="true"></span>${esc(subject.name)}</span>` : '',
    late ? '' : `<span>${esc(whenText(task, day))}</span>`,
    task.repeat ? `<span>${task.repeat === 'daily' ? 'Repeats daily' : 'Repeats weekly'}</span>` : '',
  ].filter(Boolean);
  const starCount = task.star ?? 0;
  return `
    <li class="task-row${task.done ? ' is-done' : ''}${late ? ' is-overdue' : ''}" data-testid="task-row" data-id="${esc(task.id)}">
      <input type="checkbox" class="task-check" id="${esc(id)}" data-task-action="done" data-id="${esc(task.id)}"${task.done ? ' checked' : ''}>
      <div class="task-main">
        <label class="task-title" for="${esc(id)}">${esc(task.title)}</label>
        ${details.length ? `<span class="task-meta">${details.join('<span aria-hidden="true">·</span>')}</span>` : ''}
        ${
          late
            ? `<span class="task-late"><span class="badge overdue">Overdue</span> Was due ${esc(nice(dueDate(task)).replace(/^(Today|Tomorrow|Yesterday)$/, word => word.toLowerCase()))}
                <button type="button" class="link-btn" id="task-tomorrow-${esc(task.id)}" data-task-action="tomorrow" data-id="${esc(task.id)}">Move to tomorrow</button></span>`
            : ''
        }
      </div>
      <button type="button" class="star-btn${starCount ? ' is-starred' : ''}" id="task-star-${esc(task.id)}" data-task-action="star" data-id="${esc(task.id)}"
        aria-label="Priority ${starCount} of ${MAX_STARS} stars for ${esc(task.title)}. Press to change">${stars(starCount)}</button>
      <button type="button" class="icon-btn" id="task-edit-${esc(task.id)}" data-task-action="edit" data-id="${esc(task.id)}" aria-label="Edit ${esc(task.title)}">${icon('edit')}</button>
    </li>`;
};

/** A list of task rows, or nothing. */
export const taskList = (tasks, state = S, day = today()) =>
  tasks.length ? `<ul class="task-list">${tasks.map(task => taskRow(task, state, day)).join('')}</ul>` : '';

/** Tick boxes, stars, Move to tomorrow and edit buttons inside a page root. */
export const bindTasks = root => {
  root.addEventListener('change', event => {
    const box = event.target.closest('[data-task-action=done]');
    if (!box) return;
    const task = S.tasks.find(item => item.id === box.dataset.id);
    if (!task) return;
    const done = box.checked;
    let next = null;
    edit(
      state => {
        next = setDone(state.tasks, task.id, done, { today: today(), newId });
      },
      done ? `Done: ${task.title}` : `Not done: ${task.title}`,
    );
    if (next) announce(`The next one is on ${nice(next.date)}.`);
  });
  root.addEventListener('click', event => {
    const button = event.target.closest('button[data-task-action]');
    if (!button) return;
    const task = S.tasks.find(item => item.id === button.dataset.id);
    if (!task) return;
    const action = button.dataset.taskAction;
    if (action === 'edit') openTaskDialog({ taskId: task.id });
    if (action === 'star') {
      edit(state => {
        const target = state.tasks.find(item => item.id === task.id);
        target.star = ((target.star ?? 0) + 1) % (MAX_STARS + 1);
      });
    }
    if (action === 'tomorrow') {
      edit(state => {
        const index = state.tasks.findIndex(item => item.id === task.id);
        state.tasks[index] = moveToTomorrow(state.tasks[index], today());
      }, `Moved to tomorrow: ${task.title}`);
    }
  });
};

// A polite screen-reader message for changes that aren't visible where focus is
const announce = message => {
  let box = document.getElementById('task-announce');
  if (!box) {
    box = document.createElement('p');
    box.id = 'task-announce';
    box.className = 'sr-only';
    box.setAttribute('aria-live', 'polite');
    document.body.append(box);
  }
  box.textContent = message;
};

// ---------- the dialog ----------

const DATE_LABELS = { day: 'Date', week: 'Any day in that week', month: 'Any day in that month' };

const subjectOptions = (state, chosenId) => {
  const term = currentTerm(state);
  const subjects = state.subjects.filter(subject => subject.termId === term.id || subject.id === chosenId);
  return `<option value="">No subject</option>${subjects
    .map(subject => `<option value="${esc(subject.id)}"${subject.id === chosenId ? ' selected' : ''}>${esc(subject.name)}</option>`)
    .join('')}`;
};

const radios = (name, options, chosen) =>
  options
    .map(([value, label]) => `<label class="segment"><input class="sr-only" type="radio" name="${name}" value="${value}"${value === chosen ? ' checked' : ''}><span>${label}</span></label>`)
    .join('');

const taskForm = (task, state) => `
  ${field({ id: 'task-title', name: 'title', label: 'What needs doing', value: task.title, attrs: `maxlength="${MAX_TASK_TITLE}" placeholder="Finish the physics lab journal"` })}
  <fieldset class="field">
    <legend>Kind</legend>
    <div class="segmented">${radios('kind', [['task', 'Task'], ['exam', 'Exam']], task.kind)}</div>
  </fieldset>
  <fieldset class="field" id="task-scope-field"${task.kind === 'exam' ? ' hidden' : ''}>
    <legend>For</legend>
    <div class="segmented">${radios('scope', [['day', 'A day'], ['week', 'A week'], ['month', 'A month']], task.scope)}</div>
  </fieldset>
  <div class="field">
    <label for="task-date" id="task-date-label">${DATE_LABELS[task.kind === 'exam' ? 'day' : task.scope]}</label>
    <input id="task-date" name="date" type="date" value="${esc(task.date ?? '')}">
    <p class="field-error" id="task-date-error" hidden></p>
  </div>
  <div class="field">
    <label for="task-subject">Subject</label>
    <select id="task-subject" name="subjectId">${subjectOptions(state, task.subjectId)}</select>
  </div>
  <div class="field-row">
    <div class="field">
      <label for="task-star">Priority</label>
      <select id="task-star" name="star">
        ${[0, 1, 2, 3].map(count => `<option value="${count}"${count === (task.star ?? 0) ? ' selected' : ''}>${count ? `${'★'.repeat(count)} ${['', 'Low', 'Medium', 'High'][count]}` : 'No star'}</option>`).join('')}
      </select>
    </div>
    <div class="field" id="task-repeat-field"${task.scope === 'day' && task.kind !== 'exam' ? '' : ' hidden'}>
      <label for="task-repeat">Repeat</label>
      <select id="task-repeat" name="repeat">
        ${[['none', 'Doesn’t repeat'], ['daily', 'Every day'], ['weekly', 'Every week']].map(([value, label]) => `<option value="${value}"${value === (task.repeat ?? 'none') ? ' selected' : ''}>${label}</option>`).join('')}
      </select>
    </div>
  </div>`;

/**
 * Open the add task dialog, or the edit dialog for one task.
 * defaults: starting values for a new task, like { scope: 'month' } or { subjectId }.
 */
export const openTaskDialog = ({ taskId, defaults = {} } = {}) => {
  const existing = S.tasks.find(item => item.id === taskId);
  const start = existing ?? makeTask({ title: '', date: today(), ...defaults }, null);
  if (!existing && defaults.scope && defaults.scope !== 'day') start.date = today();
  dialog({
    title: existing ? 'Edit task' : start.scope === 'month' ? 'Add a goal for the month' : 'Add task',
    submitLabel: existing ? 'Save' : 'Add task',
    deleteLabel: 'Delete task',
    body: taskForm(start, S),
    mount: form => {
      const sync = () => {
        const exam = form.elements.kind.value === 'exam';
        const scope = exam ? 'day' : form.elements.scope.value;
        form.querySelector('#task-scope-field').hidden = exam;
        form.querySelector('#task-repeat-field').hidden = scope !== 'day' || exam;
        form.querySelector('#task-date-label').textContent = DATE_LABELS[scope];
      };
      form.addEventListener('change', event => {
        if (event.target.name === 'kind' || event.target.name === 'scope') sync();
      });
    },
    onSubmit: form => {
      const values = Object.fromEntries(['title', 'kind', 'scope', 'date', 'subjectId', 'star', 'repeat'].map(name => [name, form.elements[name]?.value ?? '']));
      const task = makeTask({ ...existing, ...values, done: existing?.done, doneAt: existing?.doneAt }, existing?.id ?? newId());
      const errors = checkTask(task);
      const ok = [fieldError(form, 'title', errors.find(error => error.field === 'title')?.message ?? ''), fieldError(form, 'date', errors.find(error => error.field === 'date')?.message ?? '')];
      if (ok.includes(false)) return false;
      if (!existing) {
        if (S.tasks.length >= MAX_TASKS) {
          fieldError(form, 'title', `You have ${MAX_TASKS} tasks. Delete some finished ones to add more.`);
          return false;
        }
        edit(state => {
          state.tasks.push(task);
        }, `Added ${task.title}`);
        return;
      }
      edit(state => {
        state.tasks[state.tasks.findIndex(item => item.id === existing.id)] = task;
      }, 'Saved');
    },
    onDelete: existing
      ? () => {
          edit(state => {
            state.tasks = state.tasks.filter(item => item.id !== existing.id);
          }, `Deleted ${existing.title}`);
        }
      : null,
  });
};

/** Defaults for quick add, from the page you're on: a subject page picks that subject. */
export const quickAddDefaults = (hash = location.hash) => {
  const [route, subjectId] = hash.replace(/^#/, '').split('/');
  if ((route === 'subject' || route === 'topic') && S.subjects.some(subject => subject.id === subjectId)) return { subjectId };
  return {};
};
