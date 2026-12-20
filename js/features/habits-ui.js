/* ---------- habits-ui: the habits card on Home and the Journal page ---------- */
import { S, edit, newId } from '../store.js';
import { dialog, esc, field, fieldError } from '../ui.js';
import { parseYmd, today } from '../dates.js';
import { MAX_HABITS, MAX_HABIT_NAME, isDone, makeHabit, recentDays, streak, streakText, toggleHabit } from '../habits.js';

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const habitRow = (habit, day) => {
  const count = streak(habit, day);
  const week = recentDays(habit, day)
    .map(({ date, done }) => {
      const weekday = parseYmd(date).getDay();
      return `<span class="habit-day${done ? ' is-done' : ''}" title="${DAY_NAMES[weekday]}: ${done ? 'done' : 'not done'}">${DAY_LETTERS[weekday]}</span>`;
    })
    .join('');
  const doneDays = recentDays(habit, day).filter(item => item.done).length;
  return `
    <li class="habit-row" data-testid="habit-row">
      <input type="checkbox" class="task-check" id="habit-${esc(habit.id)}" data-habit-toggle="${esc(habit.id)}"${isDone(habit, day) ? ' checked' : ''}>
      <div class="habit-main">
        <label class="habit-name" for="habit-${esc(habit.id)}">${esc(habit.name)}</label>
        <span class="habit-meta">
          <span class="habit-week" role="img" aria-label="Done on ${doneDays} of the last 7 days">${week}</span>
          ${count ? `<span class="habit-streak" data-testid="habit-streak">${esc(streakText(count))}</span>` : ''}
        </span>
      </div>
      <button type="button" class="icon-btn" id="habit-edit-${esc(habit.id)}" data-habit-edit="${esc(habit.id)}" aria-label="Edit ${esc(habit.name)}">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>
      </button>
    </li>`;
};

/** The habits card: today's tick for each habit, its streak and the last week. */
export const habitsCard = state => {
  const day = today();
  const habits = state.habits ?? [];
  const doneToday = habits.filter(habit => isDone(habit, day)).length;
  return `
    <section class="card home-card habits-card" aria-labelledby="habits-heading" data-testid="habits-card">
      <div class="section-head">
        <h2 class="section-label" id="habits-heading">Habits</h2>
        ${habits.length ? `<span class="home-note">${doneToday} of ${habits.length} today</span>` : ''}
      </div>
      ${habits.length
        ? `<ul class="habit-list">${habits.map(habit => habitRow(habit, day)).join('')}</ul>`
        : '<p class="empty-note home-empty" data-testid="habits-empty">Small things you do every day, like “Revise 30 min” or “No phone for the first hour”. Tick them off and keep a streak going.</p>'}
      ${habits.length < MAX_HABITS ? '<button type="button" class="btn habit-add" id="add-habit" data-habit-add>Add habit</button>' : ''}
    </section>`;
};

/** Add or edit a habit. Deleting has Undo. */
export const openHabitDialog = habitId => {
  const existing = S.habits.find(habit => habit.id === habitId);
  dialog({
    title: existing ? 'Edit habit' : 'Add habit',
    submitLabel: existing ? 'Save' : 'Add habit',
    deleteLabel: 'Delete habit',
    body: field({ id: 'habit-name', name: 'name', label: 'Habit', value: existing?.name ?? '', attrs: `maxlength="${MAX_HABIT_NAME}" placeholder="Revise 30 min"` }),
    onSubmit: form => {
      const habit = makeHabit(form.elements.name.value, existing?.id ?? newId());
      if (!fieldError(form, 'name', habit.name ? '' : 'Give the habit a short name.')) return false;
      if (existing) {
        edit(state => {
          state.habits.find(item => item.id === existing.id).name = habit.name;
        }, 'Saved');
        return;
      }
      if (S.habits.length >= MAX_HABITS) {
        fieldError(form, 'name', `You have ${MAX_HABITS} habits, the most Padhai keeps. A few good ones beat many.`);
        return false;
      }
      edit(state => {
        state.habits.push(habit);
      }, `Added ${habit.name}`);
    },
    onDelete: existing
      ? () => {
          edit(state => {
            state.habits = state.habits.filter(item => item.id !== existing.id);
          }, `Deleted ${existing.name}`);
        }
      : null,
  });
};

/** Ticks, edit buttons and Add habit inside a page root. */
export const bindHabits = root => {
  root.addEventListener('change', event => {
    const id = event.target.dataset?.habitToggle;
    if (!id) return;
    const habit = S.habits.find(item => item.id === id);
    if (!habit) return;
    const done = event.target.checked;
    edit(state => {
      toggleHabit(state.habits.find(item => item.id === id), today(), done);
    }, done ? `Done: ${habit.name}` : `Not done: ${habit.name}`);
  });
  root.addEventListener('click', event => {
    if (event.target.closest('[data-habit-add]')) openHabitDialog();
    const edit = event.target.closest('[data-habit-edit]');
    if (edit) openHabitDialog(edit.dataset.habitEdit);
  });
};
