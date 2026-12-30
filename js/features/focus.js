/* ---------- focus: the timer engine, the Home card, the top-bar pill and focus mode ---------- */
// The running timer lives on this device only (padhai-v2-timer), so a reload or a closed tab
// carries on where it was. Finished study sessions are saved to the focus log in S.focus.
// One listener on the document handles every timer button, wherever it is drawn.
import { S, edit, newId } from '../store.js';
import { esc, toast } from '../ui.js';
import { today } from '../dates.js';
import { inTab, setDone, sortTasks } from '../tasks.js';
import { addToLog, advance, clock, duration, focusSettings, lengthText, logEntry, minutesOn, newTimer, pause, readTimer, remaining, reset, skip, start } from '../focus.js';
import { chime, paintSounds, soundControls, soundPicker, unlockAudio } from './sounds.js';
import { openBreathe } from './breathe.js';
import { lengthButton, openLengths } from './focus-length.js';

export const TIMER_KEY = 'padhai-v2-timer';
const RING = 2 * Math.PI * 54;

let timer = null;
let ticking = null;

const settingsNow = () => focusSettings(S.prefs);
const persist = () => {
  try {
    localStorage.setItem(TIMER_KEY, JSON.stringify(timer));
  } catch {
    // storage full: the timer still runs in this tab
  }
};
const redraw = () => window.dispatchEvent(new Event('padhai:redraw'));

export const currentTimer = () => timer;

/** Save finished study sessions to the log and say so. */
const finish = sessions => {
  if (!sessions.length) return;
  // Focus time is kept in whole minutes, so a session under a minute isn't logged
  const counted = sessions.filter(session => session.minutes >= 1);
  if (counted.length) {
    edit(state => {
      addToLog(state, counted.map(session => logEntry(session, newId())));
    });
  }
  const minutes = counted.reduce((sum, session) => sum + session.minutes, 0);
  const done = minutes ? duration(minutes) : lengthText(sessions[0].seconds);
  const settings = settingsNow();
  if (settings.chime) chime();
  toast(timer.phase === 'break' ? `Focus session done: ${done}. Take a ${settings.break}-minute break.` : `Focus session done: ${done}.`);
};

/** Bring the timer up to now: end a phase that ran out while the tab slept. */
const catchUp = () => {
  if (!timer) return;
  const before = `${timer.phase}:${timer.status}`;
  const result = advance(timer, Date.now(), settingsNow());
  if (result.timer === timer) return;
  const breakEnded = timer.phase === 'break' && result.timer.phase === 'study';
  timer = result.timer;
  persist();
  finish(result.sessions);
  if (breakEnded && !result.sessions.length) {
    if (settingsNow().chime) chime();
    toast('Break’s over. Press Start when you’re ready.');
  }
  if (`${timer.phase}:${timer.status}` !== before) redraw();
};

/** Update every clock, ring, label and the top-bar pill without redrawing the page. */
const paint = () => {
  if (!timer) return;
  const left = remaining(timer, Date.now());
  const text = clock(left);
  for (const element of document.querySelectorAll('[data-timer-clock]')) if (element.textContent !== text) element.textContent = text;
  const done = timer.length ? 1 - left / timer.length : 0;
  for (const ring of document.querySelectorAll('[data-timer-ring]')) ring.setAttribute('stroke-dashoffset', (RING * (1 - done)).toFixed(1));
  const pill = document.getElementById('timer-pill');
  if (pill) {
    const show = timer.status !== 'idle';
    pill.hidden = !show;
    document.body.classList.toggle('timer-on', show);
    pill.classList.toggle('is-break', timer.phase === 'break');
    pill.setAttribute('aria-label', `${timer.phase === 'break' ? 'Break' : 'Focus'} timer, ${text} left${timer.status === 'paused' ? ', paused' : ''}. Open focus mode`);
  }
};

const ensureTicking = () => {
  clearInterval(ticking);
  ticking = timer?.status === 'running' ? setInterval(() => (catchUp(), paint()), 1000) : null;
};

const change = next => {
  timer = next;
  persist();
  ensureTicking();
  redraw();
  paint();
  renderFocusMode();
};

/** Start the engine once at start-up. */
export const initFocus = () => {
  // The time of day on Home's Focus card moves on by itself
  setInterval(() => {
    const text = timeOfDay();
    for (const element of document.querySelectorAll('[data-now-clock]')) if (element.textContent !== text) element.textContent = text;
  }, 15_000);
  timer = readTimer(localStorage.getItem(TIMER_KEY)) ?? newTimer(settingsNow());
  catchUp();
  ensureTicking();
  paint();
  // A sleeping tab's interval runs late: catch up as soon as it's visible again
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      catchUp();
      ensureTicking();
      paint();
    }
  });
  document.addEventListener('click', onClick);
  document.addEventListener('change', event => {
    if (!event.target.matches?.('[data-focus-task]')) return;
    const task = S.tasks.find(item => item.id === event.target.value);
    timer = { ...timer, taskId: task?.id ?? null, subjectId: task?.subjectId ?? null };
    persist();
    renderFocusMode();
  });
  // Paint again after every page draw, so a fresh page shows the right time straight away
  window.addEventListener('padhai:painted', paint);
};

/** After the study or break length changes, a waiting timer takes the new length. */
const applyFocusSettings = () => {
  if (timer && timer.status === 'idle') change(reset(timer, settingsNow()));
};

const onClick = event => {
  const action = event.target.closest('[data-focus]')?.dataset.focus;
  if (!action || !timer) return;
  const now = Date.now();
  const settings = settingsNow();
  if (action === 'start') {
    unlockAudio(); // a tap now lets the chime play later
    change(start(timer, now));
  } else if (action === 'pause') change(pause(timer, now));
  else if (action === 'skip') {
    const result = skip(timer, now, settings);
    timer = result.timer;
    finish(result.sessions);
    if (!result.sessions.length && timer.phase === 'break') toast(`Skipped to a ${settings.break}-minute break.`);
    change(timer);
  } else if (action === 'mode') openFocusMode();
  else if (action === 'exit') document.getElementById('focus-mode')?.close();
  else if (action === 'finish') finishTask();
  else if (action === 'length') openLengths({ waiting: timer.status === 'idle', onSaved: applyFocusSettings });
  else if (action === 'breathe') openBreathe();
};

/** "Finished this task": tick it off (with Undo) and keep the timer going. */
const finishTask = () => {
  const task = S.tasks.find(item => item.id === timer.taskId);
  if (!task) return;
  timer = { ...timer, taskId: null, subjectId: null };
  persist();
  edit(state => {
    setDone(state.tasks, task.id, true, { today: today(), newId });
  }, `Done: ${task.title}`);
  renderFocusMode();
};

/* ---------- what's on screen ---------- */

const openTasks = state => sortTasks(state.tasks.filter(task => !task.done && inTab(task, 'today', today())), today());

const taskPicker = (state, id) => {
  const tasks = openTasks(state);
  const chosen = tasks.some(task => task.id === timer.taskId) ? timer.taskId : '';
  return `
    <div class="field focus-task">
      <label for="${id}">Working on</label>
      <select id="${id}" data-focus-task>
        <option value="">Just focus (no task)</option>
        ${tasks.map(task => `<option value="${esc(task.id)}"${task.id === chosen ? ' selected' : ''}>${esc(task.title)}</option>`).join('')}
      </select>
    </div>`;
};

const phaseLabel = () => (timer.phase === 'break' ? 'Break' : timer.status === 'idle' ? 'Ready to focus' : 'Focus');

const dial = (size = 'normal') => `
  <div class="focus-dial focus-dial-${size}">
    <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      <circle class="focus-track" cx="60" cy="60" r="54"/>
      <circle class="focus-progress${timer.phase === 'break' ? ' is-break' : ''}" cx="60" cy="60" r="54" data-timer-ring stroke-dasharray="${RING.toFixed(1)}" stroke-dashoffset="${RING.toFixed(1)}" transform="rotate(-90 60 60)"/>
    </svg>
    <div class="focus-readout">
      <span class="focus-clock" role="timer" aria-label="Time left" data-timer-clock>${clock(remaining(timer, Date.now()))}</span>
      <span class="focus-phase">${esc(phaseLabel())}</span>
    </div>
  </div>`;

const buttons = ({ withMode = true } = {}) => {
  const running = timer.status === 'running';
  return `
    <div class="focus-buttons">
      <button type="button" class="btn" data-focus="${running ? 'pause' : 'start'}" id="focus-toggle${withMode ? '' : '-fm'}">${running ? 'Pause' : timer.status === 'paused' ? 'Resume' : 'Start'}</button>
      <button type="button" class="btn" data-focus="skip" id="focus-skip${withMode ? '' : '-fm'}">${timer.phase === 'break' ? 'Skip break' : 'Skip'}</button>
      ${withMode ? '<button type="button" class="btn" data-focus="mode" id="focus-mode-open">Focus mode</button>' : ''}
    </div>`;
};

/** The time of day, as v1's Focus card shows it ('8:51 pm'). */
const timeOfDay = () => new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

/** The Focus card on Home, laid out like v1's: the time, the timer, Start and Skip, a sound, Focus mode and Take a breath. Working on (which task the minutes count for) is kept from v2. */
export const focusCard = state => {
  if (!timer) return '';
  const minutes = minutesOn(state.focus, today());
  const running = timer.status === 'running';
  const label = timer.phase === 'break' ? 'Break' : timer.status === 'paused' ? 'Paused' : 'Focus';
  return `
    <section class="card sec focus-card" aria-labelledby="home-focus" data-testid="focus-card">
      <div class="sec-bar">
        <h2 class="section-label" id="home-focus">Focus</h2>
        ${minutes ? `<span class="home-note" data-testid="focus-today">${esc(duration(minutes))} today</span>` : ''}
      </div>
      <div class="sec-body focus-v1">
        <p class="focus-now" data-now-clock>${esc(timeOfDay())}</p>
        <p class="focus-label">${label}</p>
        <p class="focus-big" role="timer" aria-label="Time left" data-timer-clock>${clock(remaining(timer, Date.now()))}</p>
        ${lengthButton('focus-length', state.prefs)}
        <div class="focus-buttons">
          <button type="button" class="btn" data-focus="${running ? 'pause' : 'start'}" id="focus-toggle">${running ? 'Pause' : timer.status === 'paused' ? 'Resume' : 'Start'}</button>
          <button type="button" class="btn" data-focus="skip" id="focus-skip">${timer.phase === 'break' ? 'Skip break' : 'Skip'}</button>
        </div>
        ${taskPicker(state, 'focus-task')}
        ${soundPicker('home')}
        <div class="focus-stack">
          <button type="button" class="btn" data-focus="mode" id="focus-mode-open">Focus mode</button>
          <button type="button" class="btn" data-focus="breathe" id="breathe-open">Take a breath</button>
        </div>
      </div>
    </section>`;
};

/* ---------- focus mode ---------- */

const focusModeBody = () => {
  const task = S.tasks.find(item => item.id === timer.taskId && !item.done);
  return `
    <h2 class="focus-mode-title" id="focus-mode-title">${task ? esc(task.title) : timer.phase === 'break' ? 'Take a breather' : 'Focus'}</h2>
    ${dial('large')}
    ${lengthButton('focus-length-fm')}
    ${buttons({ withMode: false })}
    ${task ? '<button type="button" class="btn focus-finish" data-focus="finish" id="focus-finish">Finished this task</button>' : taskPicker(S, 'focus-mode-task')}
    ${soundControls('fm')}
    <div class="focus-mode-foot">
      <button type="button" class="link-btn" data-focus="breathe" id="breathe-open-fm">Breathe</button>
      <button type="button" class="btn" data-focus="exit" id="focus-exit">Exit focus mode</button>
    </div>`;
};

const renderFocusMode = () => {
  const box = document.getElementById('focus-mode');
  if (!box?.open) return;
  const focusedId = box.contains(document.activeElement) ? document.activeElement.id : '';
  box.querySelector('.focus-mode-inner').innerHTML = focusModeBody();
  paint();
  paintSounds();
  (document.getElementById(focusedId) ?? box.querySelector('[data-focus=start], [data-focus=pause]'))?.focus();
};

/** Fill the screen with the task, the timer and a way out (Exit or Esc). */
export const openFocusMode = () => {
  if (document.getElementById('focus-mode')) return;
  const openerId = document.activeElement?.id;
  const box = document.createElement('dialog');
  box.id = 'focus-mode';
  box.className = 'focus-mode';
  box.setAttribute('aria-labelledby', 'focus-mode-title');
  box.innerHTML = '<div class="focus-mode-inner"></div>';
  document.body.append(box);
  box.addEventListener('close', () => {
    box.remove();
    redraw();
    if (openerId) document.getElementById(openerId)?.focus();
  });
  box.showModal();
  renderFocusMode();
};
