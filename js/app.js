/* ---------- app: start-up, hash router, page registry, keyboard shortcuts ---------- */
import { KEY, S, isFirstVisit, load, replace, subscribe } from './store.js';
import { afterPress } from './redraw.js';
import { applyTheme, watchDeviceTheme } from './theme.js';
import { renderShell, setCurrent, closeNav, applySlim } from './shell.js';
import { bindBanner } from './features/banner.js';
import { notFound } from './pages/coming.js';
import settings from './pages/settings.js';
import subjects from './pages/subjects.js';
import subject from './pages/subject.js';
import topic from './pages/topic.js';
import syllabus from './pages/syllabus.js';
import exams from './pages/exams.js';
import goals from './pages/goals.js';
import home from './pages/home.js';
import tasks from './pages/tasks.js';
import calendar from './pages/calendar.js';
import timetable from './pages/timetable.js';
import journal from './pages/journal.js';
import notes from './pages/notes.js';
import note from './pages/note.js';
import flashcards from './pages/flashcards.js';
import resources from './pages/resources.js';
import books from './pages/books.js';
import reports from './pages/reports.js';
import templates from './pages/templates.js';
import friends from './pages/friends.js';
import friend from './pages/friend.js';
import sharing from './pages/sharing.js';
import groups from './pages/groups.js';
import group from './pages/group.js';
import help from './pages/help.js';
import { isOnboarded, openSetup } from './features/setup-ui.js';
import { currentUser } from './features/cloud.js';
import { initFocus } from './features/focus.js';
import { initSounds } from './features/sounds.js';
import { initAccount, updateAccountButton } from './features/account-ui.js';
import { initSync, whereText } from './features/sync.js';
import { esc } from './ui.js';
import { initInvites, pendingInvite, takeInviteFromAddress } from './features/invite.js';
import { templateInAddress } from './templates.js';
import { initWhatsNew } from './features/whatsnew-ui.js';
import { initSocial } from './features/social.js';
import { initGroups } from './features/groups.js';
import { bindReminders, initReminders, openReminders, reminderCard, updateBell } from './features/reminders.js';
import { openTaskDialog, quickAddDefaults } from './features/tasks-ui.js';
import { initLibrary, renderLibrary } from './features/library.js';
import { exampleState, exampleStrip, bindExampleStrip } from './features/example.js';
import { initTermPicker } from './features/terms.js';
import { openAddMenu } from './features/add-menu.js';
import { applyLook } from './features/data-ui.js';
import { openSearch, setSearchPages } from './features/search-ui.js';
import { initInstall } from './features/install.js';
import { initNotify } from './features/notify.js';
import { initNews } from './features/news.js';

// Every page, by its #hash. Placeholders are replaced by real pages phase by phase.
export const PAGES = {
  home,
  subjects,
  exams,
  tasks,
  goals,
  calendar,
  friends,
  groups,
  timetable,
  syllabus,
  notes,
  note,
  flashcards,
  resources,
  books,
  journal,
  reports,
  templates,
  settings,
  // Pages reached from links, not from the menu
  subject,
  topic,
  friend,
  sharing,
  group,
  help,
};

/** '#subject/abc' → { name: 'subject', params: ['abc'] }. An empty hash is Home. */
export const parseRoute = (hash = location.hash) => {
  // '#friends?add=riya_k' is the Friends page: what follows '?' is for the page to read
  let path = hash.replace(/^#\/?/, '').split('?')[0];
  try {
    path = decodeURIComponent(path);
  } catch {
    // A malformed address like '#%E0' just falls through to "Page not found"
  }
  const [name = '', ...params] = path.split('/');
  return { name: name || 'home', params };
};

const render = ({ focusTitle = false } = {}) => {
  const { name, params } = parseRoute();
  const page = Object.hasOwn(PAGES, name) ? PAGES[name] : notFound;
  const main = document.getElementById('main');
  // Each render gets a fresh container, so listeners from mount() never pile up
  const focused = main.contains(document.activeElement) ? document.activeElement : null;
  const focusedId = focused?.id ?? '';
  // Save what's half typed before drawing. Otherwise the browser fires its "change" while the box
  // is being removed: the value was saved, but this drawing, made a moment earlier, showed the old one
  if (focused?.matches('input, textarea')) focused.blur();
  // A redraw of the same page (a save, or friends data arriving) keeps each <details id> open or
  // closed as the student left it; a new page starts as drawn
  const route = location.hash;
  const folds = main.firstElementChild?.dataset.route === route ? [...main.querySelectorAll('details[id]')].map(item => [item.id, item.open]) : [];
  const view = document.createElement('div');
  view.className = 'page';
  view.dataset.page = page === notFound ? 'not-found' : name;
  view.dataset.route = route;
  view.innerHTML = page.render(S, params);
  // The example-data note sits under the title row, as in v1 (pages without one get it on top)
  const strip = exampleStrip(S);
  const head = view.querySelector('.page-head');
  if (head) head.insertAdjacentHTML('afterend', strip);
  else view.insertAdjacentHTML('afterbegin', strip);
  // The reminder card goes inside the page, under its main button, so it never covers anything
  const card = page === notFound ? '' : reminderCard(S);
  if (card) view.querySelector('.page-content')?.insertAdjacentHTML('afterbegin', card);
  view.querySelector('.page-body')?.insertAdjacentHTML('beforeend', `<p class="where" id="where" data-testid="where">${esc(whereText())}</p>`);
  main.replaceChildren(view);
  for (const [id, open] of folds) {
    const fold = document.getElementById(id);
    if (fold?.tagName === 'DETAILS' && view.contains(fold)) fold.open = open;
  }
  bindExampleStrip(view);
  bindBanner(view, S);
  bindReminders(view);
  page.mount?.(view, params);
  const title = typeof page.title === 'function' ? page.title(S, params) : page.title;
  document.title = name === 'home' && page !== notFound ? 'Padhai' : `${title} · Padhai`;
  setCurrent(page === notFound ? '' : name);
  renderLibrary(S, { name, params });
  if (focusTitle) view.querySelector('h1')?.focus({ preventScroll: true });
  else if (focusedId) document.getElementById(focusedId)?.focus();
  // Live parts (the focus timer) fill themselves in on the fresh page
  window.dispatchEvent(new Event('padhai:painted'));
};

// Everything that depends on S: the theme, the sidebar and the current page
const refresh = () => {
  applyTheme(S.prefs.theme);
  applySlim(S);
  applyLook(S);
  // Hide scores blurs marks for when someone is looking over your shoulder
  document.body.classList.toggle('hide-scores', S.prefs.hideScores === true);
  updateBell(S);
  updateAccountButton();
  render();
};

const start = () => {
  load();
  // A first visit gets example data, which is only saved once the student changes something
  if (isFirstVisit) replace(exampleState());
  initReminders();
  initSounds();
  initFocus();
  watchDeviceTheme();
  renderShell(PAGES);
  // Before the first render: a link from a confirmation email carries tokens in the address
  initAccount();
  initTermPicker();
  initLibrary();
  // An invite link waits on this device until its page can open it
  takeInviteFromAddress();
  refresh();
  // A first visit on this device opens Guided setup (not for someone signing in from an email link,
  // or arriving with an invite or a template link: their page explains the next step instead)
  if (isFirstVisit && !isOnboarded() && !currentUser() && !pendingInvite() && !templateInAddress(location.hash) && !/access_token|error_description/.test(location.hash)) {
    setTimeout(() => {
      if (!document.querySelector('dialog[open]')) openSetup();
    }, 400);
  }

  window.addEventListener('hashchange', () => {
    closeNav({ restoreFocus: false });
    window.scrollTo(0, 0);
    takeInviteFromAddress();
    render({ focusTitle: true });
  });
  // A save made by leaving a text box redraws once the press or Tab that left it has landed
  const redraw = afterPress(refresh);
  subscribe(() => redraw());
  // After the first render, so a first sync can redraw the page it's on
  initSync();
  // Sends the friends card when it changes (only for a student who chose to share)
  initSocial();
  initGroups();
  // Offline copy and Install Padhai (registers sw.js once the page has loaded)
  initInstall();
  // Reminder times on tasks: a toast, and a notification when turned on
  initNotify();
  // Cheers and nudges for the bell, when signed in
  initNews();
  // After signing in, go to the page a waiting invite is for
  initInvites();
  // The dot on ? when Padhai has changed since this device last looked
  initWhatsNew({ firstVisit: isFirstVisit });
  // The + buttons in the top bar and on phones add a task from any page
  window.addEventListener('padhai:reminders', openReminders);
  // The + buttons ask what to add (v1's Add something); N adds a task straight away
  window.addEventListener('padhai:quick-add', openAddMenu);
  setSearchPages(PAGES);
  // A page can ask to be drawn again when only its own view changed (like a filter)
  window.addEventListener('padhai:redraw', () => redraw(render));
  // Another tab saved: pick up its copy so this tab never overwrites newer data
  window.addEventListener('storage', event => {
    if (event.key !== KEY) return;
    load();
    refresh();
  });
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      openSearch();
      return;
    }
    // N adds a task, unless you're typing somewhere or a window is open
    const typing = event.target.closest?.('input, textarea, select, [contenteditable]');
    if (event.key.toLowerCase() === 'n' && !event.ctrlKey && !event.metaKey && !event.altKey && !typing && !document.querySelector('dialog[open]')) {
      event.preventDefault();
      openTaskDialog({ defaults: quickAddDefaults() });
    }
  });
};

start();
