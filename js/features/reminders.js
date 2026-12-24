/* ---------- reminders: the "Coming up soon" card and the bell ---------- */
// The card sits inside the page, under its main button, so it can never cover a button on a phone.
// Got it, Remind me later and muted items are about this device, so they live in their own
// localStorage key (padhai-v2-reminders), never in the synced state.
import { S, edit, newId } from '../store.js';
import { esc, toast } from '../ui.js';
import { icon } from '../icons.js';
import { nice, today } from '../dates.js';
import { setDone } from '../tasks.js';
import { statusChanges } from '../chapters.js';
import { MAX_MUTED, SNOOZE_MS, readLocal, reminderItems, shouldOpen } from '../reminders.js';
import { hueOf } from '../pages/subjects.js';
import { ago } from '../social.js';
import { markNewsSeen, unseenNews } from './news.js';

export const LOCAL_KEY = 'padhai-v2-reminders';
const CARD_LIMIT = 8;
const NEWS_LIMIT = 5;
const TYPE_LABELS = { exam: 'Exam', task: 'Task', topic: 'Topic' };

let open = false;

const readState = () => {
  try {
    return readLocal(localStorage.getItem(LOCAL_KEY));
  } catch {
    return readLocal(null);
  }
};

const writeState = local => {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(local));
  } catch {
    // Storage blocked: reminders still work for this visit
  }
};

const itemsNow = (state = S) => reminderItems(state, { today: today(), local: readState() });

const redraw = () => window.dispatchEvent(new Event('padhai:redraw'));

/** Decide once, when the app starts, whether the card opens by itself. */
export const initReminders = () => {
  const local = readState();
  open = shouldOpen(itemsNow(), { today: today(), now: Date.now(), local });
  // Cheers and nudges arrive after start-up; a page that fetched them on its own may change the count too
  window.addEventListener('padhai:news', () => {
    updateBell();
    if (open) redraw();
  });
  window.addEventListener('padhai:painted', () => updateBell());
};

/** The bell: shows how many reminders there are and opens the card. */
export const updateBell = (state = S) => {
  const bell = document.getElementById('bell');
  if (!bell) return;
  const due = itemsNow(state).length;
  const news = unseenNews().length;
  const count = due + news;
  let badge = bell.querySelector('.bell-count');
  if (!badge) {
    badge = document.createElement('span');
    badge.className = 'bell-count';
    badge.setAttribute('aria-hidden', 'true');
    bell.append(badge);
  }
  badge.textContent = count > 9 ? '9+' : String(count);
  badge.hidden = count === 0;
  const parts = [due ? `${due} coming up soon` : '', news ? `${news} from friends` : ''].filter(Boolean);
  bell.setAttribute('aria-label', parts.length ? `Reminders: ${parts.join(', ')}` : 'Reminders: nothing coming up soon');
};

/** Open the card (the bell does this) and move focus to it. */
export const openReminders = () => {
  open = true;
  redraw();
  const heading = document.getElementById('reminder-heading');
  heading?.scrollIntoView({ block: 'nearest' });
  heading?.focus({ preventScroll: true });
};

const itemRow = (item, state) => {
  const subject = state.subjects.find(entry => entry.id === item.subjectId);
  const href = item.type === 'topic' ? `#topic/${item.topicPath}` : '#tasks';
  const id = `remind-done-${item.id}`;
  return `
    <li class="reminder-row" data-testid="reminder-row" data-id="${esc(item.id)}">
      <input type="checkbox" class="task-check" id="${esc(id)}" data-reminder-action="done" data-id="${esc(item.id)}" data-type="${esc(item.type)}">
      <div class="task-main">
        <label class="task-title" for="${esc(id)}">${esc(item.title)}</label>
        <span class="task-meta">
          ${item.overdue ? '<span class="badge overdue">Overdue</span>' : `<span>${esc(nice(item.date))}</span>`}
          <span aria-hidden="true">·</span>
          ${item.type === 'exam' ? '<span class="badge">Exam</span>' : `<span>${esc(TYPE_LABELS[item.type])}</span>`}
          ${subject ? `<span aria-hidden="true">·</span><span class="task-subject" style="--dot: var(--h${hueOf(subject)})"><span class="subject-dot" aria-hidden="true"></span>${esc(subject.name)}</span>` : ''}
        </span>
      </div>
      <div class="reminder-tools">
        <a class="link-btn" href="${esc(href)}" data-reminder-action="open" aria-label="Open ${esc(item.title)}">Open</a>
        <button type="button" class="link-btn" data-reminder-action="mute" data-id="${esc(item.id)}" aria-label="Mute the reminder for ${esc(item.title)}">Mute</button>
      </div>
    </li>`;
};

const newsRow = item => `
  <li class="news-row" data-testid="news-row">
    <span class="news-text">${esc(item.text)}</span>
    <span class="news-when">${esc(ago(item.at))}</span>
    <a class="link-btn" href="${esc(item.url)}" data-reminder-action="news">Open</a>
  </li>`;

/** The card, or nothing when it's closed or there's nothing to remind about. */
export const reminderCard = (state = S) => {
  if (!open) return '';
  const items = itemsNow(state);
  const news = unseenNews();
  if (!items.length && !news.length) {
    open = false;
    return '';
  }
  const more = items.length - CARD_LIMIT;
  return `
    <section class="card reminder-card" id="reminder-card" data-testid="reminder-card" aria-labelledby="reminder-heading">
      <div class="section-head">
        <h2 class="section-label" id="reminder-heading" tabindex="-1">Coming up soon</h2>
        <button type="button" class="icon-btn small" id="reminders-close" data-reminder-action="close" aria-label="Close reminders">${icon('close')}</button>
      </div>
      ${items.length ? `<ul class="task-list reminder-list">${items.slice(0, CARD_LIMIT).map(item => itemRow(item, state)).join('')}</ul>` : ''}
      ${more > 0 ? `<p class="field-hint">And ${more} more. Home and the Calendar show everything.</p>` : ''}
      ${news.length ? `<h3 class="side-heading news-heading">From friends</h3><ul class="news-list" data-testid="news">${news.slice(0, NEWS_LIMIT).map(newsRow).join('')}</ul>` : ''}
      <div class="reminder-actions">
        <button type="button" class="btn" id="reminders-later" data-reminder-action="later">Remind me later</button>
        <button type="button" class="btn" id="reminders-got-it" data-reminder-action="got-it">Got it</button>
      </div>
    </section>`;
};

/** Handle the card's buttons inside a page root. */
export const bindReminders = root => {
  root.addEventListener('change', event => {
    const box = event.target.closest('[data-reminder-action=done]');
    if (!box) return;
    const { id, type } = box.dataset;
    if (type === 'topic') {
      edit(state => {
        for (const subject of state.subjects) {
          for (const chapter of subject.chapters) {
            const topic = chapter.topics.find(item => item.id === id);
            if (topic) Object.assign(topic, statusChanges(topic, 'done', today()));
          }
        }
      }, 'Topic marked completed');
      return;
    }
    const task = S.tasks.find(item => item.id === id);
    if (!task) return;
    edit(state => {
      setDone(state.tasks, id, true, { today: today(), newId });
    }, `Done: ${task.title}`);
  });
  root.addEventListener('click', event => {
    const control = event.target.closest('[data-reminder-action]');
    if (!control || control.dataset.reminderAction === 'done') return;
    const action = control.dataset.reminderAction;
    if (action === 'open') {
      open = false;
      return;
    }
    // Following a friend's link, or closing the card (below), counts the news as seen
    if (action === 'news') {
      markNewsSeen(unseenNews());
      open = false;
      return;
    }
    const local = readState();
    if (action === 'mute') {
      const id = control.dataset.id;
      writeState({ ...local, muted: [...local.muted.filter(item => item !== id), id].slice(-MAX_MUTED) });
      const title = control.closest('.reminder-row')?.querySelector('.task-title')?.textContent ?? 'this';
      toast(`Muted: ${title}`, {
        undo: () => {
          const now = readState();
          writeState({ ...now, muted: now.muted.filter(item => item !== id) });
          updateBell();
          redraw();
        },
      });
      updateBell();
      redraw();
      return;
    }
    if (action === 'later') {
      writeState({ ...local, snoozedUntil: Date.now() + SNOOZE_MS });
      toast('I’ll remind you again in 3 hours');
    }
    if (action === 'got-it') {
      writeState({ ...local, gotIt: today() });
      toast('Hidden until tomorrow. The bell brings it back.');
    }
    markNewsSeen(unseenNews());
    open = false;
    redraw();
    document.getElementById('bell')?.focus();
  });
};
