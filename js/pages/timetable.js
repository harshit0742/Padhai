/* ---------- timetable: this week, the weekly timetable, calendar files ---------- */
import { esc, illustration, pageLayout, toast } from '../ui.js';
import { addDays, parseYmd, today, weekStart } from '../dates.js';
import { S, edit, newId } from '../store.js';
import { DAYS, SHORT_DAYS, gridOf, importSummary, mergeImport, niceTime, slotTitle, sortSlots, timetableEvents, weekDays } from '../timetable.js';
import { MAX_FILE_BYTES, readIcs, writeIcs } from '../ics.js';
import { openClassDialog } from '../features/class-dialog.js';
import { openTaskDialog } from '../features/tasks-ui.js';
import { hueOf } from './subjects.js';
import { bindGcal, gcalSection, googleEvents } from '../features/gcal.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// The tab and the week on show are part of the view, not saved data
let tab = 'week';
let monday = null;

const dayMonth = date => {
  const day = parseYmd(date);
  return `${day.getDate()} ${MONTHS[day.getMonth()]}`;
};
const weekLabel = start => {
  const end = addDays(start, 6);
  const year = parseYmd(end).getFullYear();
  return start.slice(0, 7) === end.slice(0, 7) ? `${parseYmd(start).getDate()}–${dayMonth(end)} ${year}` : `${dayMonth(start)} – ${dayMonth(end)} ${year}`;
};
const timeRange = (start, end) => `${niceTime(start)}${end ? `–${niceTime(end)}` : ''}`;

const subjectOf = (state, id) => state.subjects.find(subject => subject.id === id);
const dotStyle = subject => (subject ? ` style="--dot: var(--h${hueOf(subject)})"` : '');

/** One class, as a button that opens its edit dialog. */
const classItem = (state, slot, { showTime = true } = {}) => {
  const subject = subjectOf(state, slot.subjectId);
  const title = slotTitle(slot, state.subjects);
  return `
    <li class="tt-item tt-class"${dotStyle(subject)}>
      ${showTime ? `<span class="tt-time">${esc(timeRange(slot.start, slot.end))}</span>` : ''}
      <button type="button" class="tt-title" data-slot="${esc(slot.id)}" aria-label="Edit ${esc(title)}, ${esc(DAYS[slot.day])} ${esc(timeRange(slot.start, slot.end))}">
        ${subject ? '<span class="subject-dot" aria-hidden="true"></span>' : ''}${esc(title)}
      </button>
      ${slot.room ? `<span class="tt-meta">${esc(slot.room)}</span>` : ''}
    </li>`;
};

const eventItem = event => `
  <li class="tt-item tt-event">
    ${event.start ? `<span class="tt-time">${esc(timeRange(event.start, event.end))}</span>` : ''}
    <span class="tt-title-text">${esc(event.title)}</span>
    ${event.location ? `<span class="tt-meta">${esc(event.location)}</span>` : ''}
  </li>`;

const dayCard = (state, day, current) => {
  const allDay = day.allDay
    .map(item =>
      item.kind === 'event'
        ? eventItem(item.event)
        : `<li class="tt-item tt-task${item.task.done ? ' is-done' : ''}">
            ${item.kind === 'exam' ? '<span class="badge">Exam</span>' : ''}
            <button type="button" class="tt-title" data-open-task="${esc(item.task.id)}">${esc(item.task.title)}</button>
          </li>`,
    )
    .join('');
  const timed = day.timed.map(item => (item.kind === 'class' ? classItem(state, item.slot) : eventItem(item.event))).join('');
  const isToday = day.date === current;
  return `
    <section class="tt-day${isToday ? ' is-today' : ''}" aria-labelledby="tt-day-${day.date}" data-testid="week-day">
      <h3 class="tt-day-head" id="tt-day-${day.date}">
        <span class="tt-day-name">${SHORT_DAYS[day.day]}</span> <span class="tt-day-date">${esc(dayMonth(day.date))}</span>${isToday ? ' <span class="badge">Today</span>' : ''}
      </h3>
      ${allDay || timed ? `${allDay ? `<ul class="tt-list tt-allday">${allDay}</ul>` : ''}${timed ? `<ul class="tt-list">${timed}</ul>` : ''}` : '<p class="tt-empty">Nothing on</p>'}
    </section>`;
};

const weekView = (state, current) => {
  const days = weekDays(state, monday, googleEvents());
  return `
    <section class="tt-week" aria-labelledby="tt-week-label">
      <div class="cal-head">
        <h2 class="cal-month" id="tt-week-label" aria-live="polite">${esc(weekLabel(monday))}</h2>
        <div class="cal-nav">
          <button type="button" class="icon-btn" id="week-prev" data-week="prev" aria-label="Previous week">‹</button>
          <button type="button" class="btn" id="week-this" data-week="this">This week</button>
          <button type="button" class="icon-btn" id="week-next" data-week="next" aria-label="Next week">›</button>
        </div>
      </div>
      ${state.slots.length ? '' : '<p class="section-note">No classes yet. Add your classes once with Add class, or import a calendar file below, and they’ll show here every week.</p>'}
      <div class="tt-days">${days.map(day => dayCard(state, day, current)).join('')}</div>
    </section>`;
};

/** The weekly timetable: a table by start time on wide screens, a list per day on narrow ones. */
const gridView = state => {
  if (!state.slots.length) {
    return `
      <section class="card empty-state" data-testid="timetable-empty">
        ${illustration()}
        <p class="empty-text">Add your classes once and see your week at a glance.</p>
      </section>`;
  }
  const grid = gridOf(state.slots);
  const table = `
    <div class="tt-table-wrap">
      <table class="tt-table">
        <caption class="sr-only">Your weekly classes by day and start time</caption>
        <thead><tr><th scope="col"><span class="sr-only">Starts</span></th>${grid.days.map(day => `<th scope="col" abbr="${DAYS[day]}">${SHORT_DAYS[day]}</th>`).join('')}</tr></thead>
        <tbody>
          ${grid.rows
            .map(
              row => `<tr><th scope="row">${esc(niceTime(row.start))}</th>${row.cells
                .map(cell => `<td>${cell.length ? `<ul class="tt-list">${cell.map(slot => classItem(state, slot, { showTime: Boolean(slot.end) })).join('')}</ul>` : ''}</td>`)
                .join('')}</tr>`,
            )
            .join('')}
        </tbody>
      </table>
    </div>`;
  const lists = `
    <div class="tt-days tt-day-lists">
      ${grid.days
        .map(day => {
          const slots = sortSlots(state.slots.filter(slot => slot.day === day));
          return `
            <section class="tt-day" aria-labelledby="tt-list-${day}">
              <h3 class="tt-day-head" id="tt-list-${day}">${DAYS[day]}</h3>
              ${slots.length ? `<ul class="tt-list">${slots.map(slot => classItem(state, slot)).join('')}</ul>` : '<p class="tt-empty">No classes</p>'}
            </section>`;
        })
        .join('')}
    </div>`;
  return `<div data-testid="timetable-grid">${table}${lists}</div>`;
};

const filesSection = (state, current) => `
  ${gcalSection()}
  <section class="settings-section tt-files" aria-labelledby="import-heading">
    <h2 class="section-label" id="import-heading">Import a calendar file</h2>
    <p class="section-note">Bring in your college timetable or any calendar as an .ics file. Weekly events become classes; everything else shows on your week and on the Calendar page. Nothing is added twice.</p>
    <details class="tt-steps" id="tt-steps">
      <summary>How to get the file from Google Calendar</summary>
      <ol>
        <li>Open Google Calendar on a computer and go to Settings.</li>
        <li>Choose Import &amp; export, then Export. A .zip file downloads.</li>
        <li>Open the .zip and pick the .ics file for your timetable calendar here.</li>
      </ol>
    </details>
    <div class="tt-actions">
      <input type="file" id="ics-file" accept=".ics,text/calendar" hidden>
      <button type="button" class="btn" id="import-ics" data-action="import-ics">Import a calendar file</button>
      ${state.ev.length ? `<button type="button" class="link-btn" id="clear-events" data-action="clear-events">Remove ${state.ev.length} imported event${state.ev.length === 1 ? '' : 's'}</button>` : ''}
    </div>
  </section>
  <section class="settings-section tt-files" aria-labelledby="export-heading">
    <h2 class="section-label" id="export-heading">Add my timetable to Google Calendar</h2>
    <p class="section-note">Downloads your classes as a calendar file that repeats every week until the date you choose. In Google Calendar, go to Settings → Import &amp; export → Import and choose the file. Your phone’s calendar can open it too.</p>
    <div class="tt-actions">
      <div class="field tt-until">
        <label for="export-until">Repeat until</label>
        <input id="export-until" type="date" value="${esc(addDays(current, 120))}" min="${esc(current)}">
      </div>
      <button type="button" class="btn" id="export-ics" data-action="export-ics">Download timetable file</button>
    </div>
  </section>`;

export default {
  title: 'Timetable',
  iconName: 'timetable',
  render: state => {
    const current = today();
    monday ??= weekStart(current);
    const tabs = `
      <div class="chips" role="group" aria-label="Show">
        <button type="button" class="chip" id="tab-week" data-tab="week" aria-pressed="${tab === 'week'}">This week</button>
        <button type="button" class="chip" id="tab-grid" data-tab="grid" aria-pressed="${tab === 'grid'}">Weekly timetable <span class="chip-count">${state.slots.length}</span></button>
      </div>`;
    return pageLayout(
      {
        title: 'Timetable',
        iconName: 'timetable',
        help: 'Your weekly classes, plus this week’s tasks, exams and calendar events. Tap a class to change it.',
        action: { label: 'Add class', id: 'add-class' },
      },
      `${tabs}${tab === 'week' ? weekView(state, current) : gridView(state)}${filesSection(state, current)}`,
    );
  },
  mount: root => {
    bindGcal(root);
    root.addEventListener('click', event => {
      const target = event.target;
      const slotButton = target.closest('[data-slot]');
      if (slotButton) return openClassDialog({ slotId: slotButton.dataset.slot });
      const taskButton = target.closest('[data-open-task]');
      if (taskButton) return openTaskDialog({ taskId: taskButton.dataset.openTask });
      const tabButton = target.closest('[data-tab]');
      if (tabButton) {
        tab = tabButton.dataset.tab;
        window.dispatchEvent(new Event('padhai:redraw'));
        return;
      }
      const move = target.closest('[data-week]')?.dataset.week;
      if (move) {
        monday = move === 'this' ? weekStart(today()) : addDays(monday, move === 'next' ? 7 : -7);
        window.dispatchEvent(new Event('padhai:redraw'));
        document.getElementById(`week-${move}`)?.focus();
        return;
      }
      const action = target.closest('[data-action]')?.dataset.action;
      if (action === 'add-class') openClassDialog();
      if (action === 'import-ics') root.querySelector('#ics-file').click();
      if (action === 'export-ics') exportTimetable(root);
      if (action === 'clear-events') {
        const count = S.ev.length;
        edit(state => {
          state.ev = [];
        }, `Removed ${count} imported event${count === 1 ? '' : 's'}`);
      }
    });
    root.addEventListener('change', event => {
      if (event.target.id === 'ics-file' && event.target.files?.[0]) importFile(event.target.files[0]);
    });
  },
};

/** Read a chosen .ics file and add what's new. */
const importFile = async file => {
  if (file.size > MAX_FILE_BYTES) {
    toast('That calendar file is too big (over 3 MB). Export a single calendar, or a shorter date range, and try again.');
    return;
  }
  let text;
  try {
    text = await file.text();
  } catch {
    toast('Padhai couldn’t open that file. Download it again and try once more.');
    return;
  }
  const imported = readIcs(text, { today: today() });
  if (imported.error) {
    toast(imported.error);
    return;
  }
  // Count first on a copy, so a file with nothing new doesn't make an empty save
  const preview = mergeImport(structuredClone({ subjects: S.subjects, slots: S.slots, ev: S.ev }), imported, () => 'preview');
  // Skipped counts both what the file reader left out (cancelled, an ended term) and what's already here
  const summary = importSummary({ ...preview, skipped: preview.skipped + imported.skipped });
  if (!preview.classes && !preview.events) {
    toast(summary);
    return;
  }
  let counts;
  edit(state => {
    counts = mergeImport(state, imported, newId);
  }, summary);
  if (counts.classes) tab = 'grid';
  window.dispatchEvent(new Event('padhai:redraw'));
};

/** Download the weekly classes as an .ics file that repeats until the chosen date. */
const exportTimetable = root => {
  const current = today();
  const until = root.querySelector('#export-until').value;
  if (!S.slots.length) {
    toast('Add a class first, then download your timetable.');
    return;
  }
  if (!until || until < current) {
    toast('Choose a Repeat until date from today on, like the last day of term.');
    root.querySelector('#export-until').focus();
    return;
  }
  const events = timetableEvents(S, current, until);
  const url = URL.createObjectURL(new Blob([writeIcs(events, { name: 'Padhai timetable' })], { type: 'text/calendar' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'padhai-timetable.ics';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(`Downloaded ${events.length} class${events.length === 1 ? '' : 'es'}`);
};
