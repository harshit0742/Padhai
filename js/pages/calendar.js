/* ---------- calendar: a month of tasks, exams and topic due dates ---------- */
import { esc, pageLayout, toast } from '../ui.js';
import { addDays, parseYmd, today } from '../dates.js';
import { itemsByDay, monthGrid, shiftMonth } from '../calendar.js';
import { monthStart } from '../tasks.js';
import { examEvents, writeIcs } from '../ics.js';
import { S } from '../store.js';
import { bindTasks, openTaskDialog, taskList } from '../features/tasks-ui.js';
import { sortTasks } from '../tasks.js';
import { statusLabel } from '../chapters.js';
import { hueOf } from './subjects.js';
import { niceTime } from '../timetable.js';
import { googleEvents } from '../features/gcal.js';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// The month on show and the picked day are part of the view, not saved data
let shown = null;
let picked = null;

const monthName = date => {
  const day = parseYmd(date);
  return `${MONTHS[day.getMonth()]} ${day.getFullYear()}`;
};
const longDay = date => {
  const day = parseYmd(date);
  return `${WEEKDAY_NAMES[(day.getDay() + 6) % 7]}, ${day.getDate()} ${MONTHS[day.getMonth()]}`;
};

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** What's on a day, in words, for the day button's label. */
const describe = items => {
  if (!items) return 'nothing on';
  const exams = items.tasks.filter(task => task.kind === 'exam').length;
  const tasks = items.tasks.length - exams;
  const events = items.events?.length ?? 0;
  return [exams && plural(exams, 'exam'), tasks && plural(tasks, 'task'), items.topics.length && plural(items.topics.length, 'topic due'), events && plural(events, 'event')].filter(Boolean).join(', ');
};

const dayCell = (date, items, day) => {
  const outside = date.slice(0, 7) !== shown.slice(0, 7);
  const exam = items?.tasks.some(task => task.kind === 'exam' && !task.done);
  const classes = ['cal-day', outside && 'is-outside', date === day && 'is-today', date === picked && 'is-picked'].filter(Boolean).join(' ');
  return `
    <td role="gridcell" aria-selected="${date === picked}">
      <button type="button" class="${classes}" id="day-${date}" data-day="${date}" tabindex="${date === picked ? 0 : -1}"
        aria-label="${esc(longDay(date))}${date === day ? ', today' : ''}: ${esc(describe(items))}">
        <span class="cal-num">${parseYmd(date).getDate()}</span>
        ${items ? `<span class="cal-dot${exam ? ' is-exam' : ''}" aria-hidden="true"></span>` : ''}
      </button>
    </td>`;
};

const dayList = (state, items, day) => {
  const tasks = sortTasks(items?.tasks ?? [], day);
  const topics = items?.topics ?? [];
  const events = items?.events ?? [];
  const eventRows = events
    .map(
      event => `
      <li class="coming-row">
        <span class="coming-date">${esc(event.start ? `${niceTime(event.start)}${event.end ? `–${niceTime(event.end)}` : ''}` : 'All day')}</span>
        <span class="coming-title">${esc(event.title)}</span>
        ${event.location ? `<span class="coming-meta">${esc(event.location)}</span>` : ''}
      </li>`,
    )
    .join('');
  const topicRows = topics
    .map(
      ({ subject, topic }) => `
      <li class="coming-row" style="--dot: var(--h${hueOf(subject)})">
        <span class="coming-date">Topic due</span>
        <a class="coming-title" href="#topic/${esc(subject.id)}/${esc(topic.id)}">${esc(topic.title)}</a>
        <span class="coming-meta"><span class="task-subject"><span class="subject-dot" aria-hidden="true"></span>${esc(subject.name)}</span> · ${esc(statusLabel(topic.status))}</span>
      </li>`,
    )
    .join('');
  return `
    <section class="card cal-list" aria-labelledby="cal-day-heading" data-testid="day-list">
      <div class="section-head">
        <h2 class="section-label" id="cal-day-heading">${esc(longDay(picked))}${picked === day ? ' · Today' : ''}</h2>
        <button type="button" class="btn" id="add-on-day" data-action="add-on-day">Add task for this day</button>
      </div>
      ${tasks.length || topics.length || events.length ? `${eventRows ? `<ul class="coming-list cal-events" data-testid="day-events">${eventRows}</ul>` : ''}${tasks.length ? taskList(tasks, state, day) : ''}${topicRows ? `<ul class="coming-list">${topicRows}</ul>` : ''}` : '<p class="empty-note home-empty" data-testid="day-empty">Nothing on this day.</p>'}
    </section>`;
};

export default {
  title: 'Calendar',
  iconName: 'calendar',
  render: state => {
    const day = today();
    shown ??= monthStart(day);
    picked ??= day;
    const weeks = monthGrid(shown);
    const items = itemsByDay(state, weeks[0][0], weeks.at(-1)[6], googleEvents());
    const grid = `
      <section class="card cal-card" aria-labelledby="cal-month">
        <div class="cal-head">
          <h2 class="cal-month" id="cal-month" aria-live="polite">${esc(monthName(shown))}</h2>
          <div class="cal-nav">
            <button type="button" class="icon-btn" id="cal-prev" data-cal="prev" aria-label="Previous month">‹</button>
            <button type="button" class="btn" id="cal-this" data-cal="this">This month</button>
            <button type="button" class="icon-btn" id="cal-next" data-cal="next" aria-label="Next month">›</button>
          </div>
        </div>
        <table class="cal-grid" role="grid" aria-labelledby="cal-month">
          <thead><tr>${WEEKDAYS.map((name, index) => `<th scope="col" abbr="${WEEKDAY_NAMES[index]}">${name}</th>`).join('')}</tr></thead>
          <tbody>${weeks.map(week => `<tr>${week.map(date => dayCell(date, items[date], day)).join('')}</tr>`).join('')}</tbody>
        </table>
        <p class="field-hint">A dot means something is on; a filled dot means an exam. Use the arrow keys to move between days.</p>
      </section>`;
    return pageLayout(
      {
        title: 'Calendar',
        iconName: 'calendar',
        help: 'Your month at a glance: tasks, exams, topic due dates and calendar events. Pick a day to see what’s on.',
        action: { label: 'Add task', id: 'add-task' },
      },
      `<div class="cal-layout">${grid}${dayList(state, items[picked], day)}</div>
       <section class="settings-section cal-export" aria-labelledby="export-heading">
         <h2 class="section-label" id="export-heading">Add exams to your phone’s calendar</h2>
         <p class="section-note">Downloads a calendar file of your exams and starred tasks, with alerts 2 days and 6 hours before. Open it on your phone, or import it into Google Calendar (Settings → Import &amp; export).</p>
         <button type="button" class="btn" id="download-ics" data-action="download-ics">Download calendar file</button>
       </section>`,
    );
  },
  mount: root => {
    bindTasks(root);
    const go = (date, { focus = false } = {}) => {
      picked = date;
      if (date.slice(0, 7) !== shown.slice(0, 7)) shown = monthStart(date);
      window.dispatchEvent(new Event('padhai:redraw'));
      if (focus) document.getElementById(`day-${date}`)?.focus();
    };
    root.addEventListener('click', event => {
      const dayButton = event.target.closest('[data-day]');
      if (dayButton) {
        go(dayButton.dataset.day, { focus: true });
        return;
      }
      const nav = event.target.closest('[data-cal]')?.dataset.cal;
      if (nav) {
        if (nav === 'this') {
          shown = monthStart(today());
          picked = today();
        } else {
          shown = shiftMonth(shown, nav === 'next' ? 1 : -1);
          picked = shown;
        }
        window.dispatchEvent(new Event('padhai:redraw'));
        document.getElementById(`cal-${nav}`)?.focus();
        return;
      }
      const action = event.target.closest('[data-action]')?.dataset.action;
      if (action === 'add-task' || action === 'add-on-day') openTaskDialog({ defaults: { date: picked } });
      if (action === 'download-ics') downloadCalendar();
    });
    root.addEventListener('keydown', event => {
      const dayButton = event.target.closest('[data-day]');
      if (!dayButton) return;
      const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
      if (moves[event.key]) {
        event.preventDefault();
        go(addDays(dayButton.dataset.day, moves[event.key]), { focus: true });
      } else if (event.key === 'PageUp' || event.key === 'PageDown') {
        event.preventDefault();
        go(shiftMonth(dayButton.dataset.day, event.key === 'PageUp' ? -1 : 1), { focus: true });
      }
    });
  },
};

/** Download exams and starred tasks as an .ics file. Also Settings → Reminders → Add to my calendar. */
export const downloadCalendar = () => {
  const events = examEvents(S, today());
  if (!events.length) {
    toast('No exams or starred tasks coming up yet. Add an exam on the Tasks page first.');
    return;
  }
  const url = URL.createObjectURL(new Blob([writeIcs(events, { name: 'Padhai exams' })], { type: 'text/calendar' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'padhai-exams.ics';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(`Downloaded ${events.length} event${events.length === 1 ? '' : 's'}`);
};
