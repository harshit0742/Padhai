/* ---------- app: start-up, hash router, page registry, keyboard shortcuts ---------- */
import { KEY, S, isFirstVisit, load, replace, subscribe } from './store.js';
import { applyTheme, watchDeviceTheme } from './theme.js';
import { renderShell, setCurrent, closeNav, LATER } from './shell.js';
import { toast } from './ui.js';
import { comingSoon, notFound } from './pages/coming.js';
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
import { bindReminders, initReminders, openReminders, reminderCard, updateBell } from './features/reminders.js';
import { openTaskDialog, quickAddDefaults } from './features/tasks-ui.js';
import { initLibrary, renderLibrary } from './features/library.js';
import { exampleState, exampleStrip, bindExampleStrip } from './features/example.js';
import { initTermPicker, renderTermPicker } from './features/terms.js';

// Every page, by its #hash. Placeholders are replaced by real pages phase by phase.
export const PAGES = {
  home,
  subjects,
  exams,
  tasks,
  goals,
  calendar,
  friends: comingSoon({ title: 'Friends', iconName: 'friends', phase: 7, help: 'Friends who keep you on track, seeing only what you choose to share.', empty: 'Add friends by their handle and keep each other going.' }),
  groups: comingSoon({ title: 'Groups', iconName: 'groups', phase: 7, help: 'Study groups with shared goals, daily check-ins and gentle nudges.', empty: 'Start a group for exam prep and check in together each day.' }),
  timetable: comingSoon({ title: 'Timetable', iconName: 'timetable', phase: 4, help: "Your weekly classes, plus this week's tasks and calendar events.", empty: 'Add your classes once and see your week at a glance.' }),
  syllabus,
  notes: comingSoon({ title: 'Notes', iconName: 'notes', phase: 5, help: 'Notes for each subject and topic.', empty: 'Keep notes next to the subject they belong to.' }),
  flashcards: comingSoon({ title: 'Flashcards', iconName: 'flashcards', phase: 5, help: 'Cards to review, with flip-to-reveal and spaced practice.', empty: 'Make cards for formulas and definitions, then review them a few minutes a day.' }),
  resources: comingSoon({ title: 'Resources', iconName: 'resources', phase: 5, help: 'Links to videos, PDFs and sites, tagged by subject.', empty: 'Save the links you keep coming back to.' }),
  books: comingSoon({ title: 'Books', iconName: 'books', phase: 5, help: "Books you're reading or planning to read.", empty: 'Keep track of textbooks and what you are reading.' }),
  journal: comingSoon({ title: 'Journal', iconName: 'journal', phase: 5, help: 'A daily intention and a line of gratitude.', empty: 'Start each day with one thing to give your attention to.' }),
  reports: comingSoon({ title: 'Reports', iconName: 'reports', phase: 5, help: 'Weekly and term summaries you can print to PDF.', empty: 'See what you finished each week: topics, tasks and focus time.' }),
  settings,
  // Pages reached from links, not from the menu
  subject,
  topic,
  help: comingSoon({ title: 'Help', iconName: 'help', phase: 8, help: 'How to use every part of Padhai.', empty: 'A full guide, tips and a short tour will live here.' }),
};

/** '#subject/abc' → { name: 'subject', params: ['abc'] }. An empty hash is Home. */
export const parseRoute = (hash = location.hash) => {
  let path = hash.replace(/^#\/?/, '');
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
  const focusedId = main.contains(document.activeElement) ? document.activeElement.id : '';
  const view = document.createElement('div');
  view.className = 'page';
  view.dataset.page = page === notFound ? 'not-found' : name;
  view.innerHTML = exampleStrip(S) + page.render(S, params);
  // The reminder card goes inside the page, under its main button, so it never covers anything
  const card = page === notFound ? '' : reminderCard(S);
  if (card) view.querySelector('.page-content')?.insertAdjacentHTML('afterbegin', card);
  main.replaceChildren(view);
  bindExampleStrip(view);
  bindReminders(view);
  page.mount?.(view, params);
  const title = typeof page.title === 'function' ? page.title(S, params) : page.title;
  document.title = name === 'home' && page !== notFound ? 'Padhai' : `${title} · Padhai`;
  setCurrent(page === notFound ? '' : name);
  renderLibrary(S, { name, params });
  if (focusTitle) view.querySelector('h1')?.focus({ preventScroll: true });
  else if (focusedId) document.getElementById(focusedId)?.focus();
};

// Everything that depends on S: the theme, the term picker and the current page
const refresh = () => {
  applyTheme(S.prefs.theme);
  // Hide scores blurs marks for when someone is looking over your shoulder
  document.body.classList.toggle('hide-scores', S.prefs.hideScores === true);
  renderTermPicker(S);
  updateBell(S);
  render();
};

const start = () => {
  load();
  // A first visit gets example data, which is only saved once the student changes something
  if (isFirstVisit) replace(exampleState());
  initReminders();
  watchDeviceTheme();
  renderShell(PAGES);
  initTermPicker();
  initLibrary();
  refresh();

  window.addEventListener('hashchange', () => {
    closeNav({ restoreFocus: false });
    window.scrollTo(0, 0);
    render({ focusTitle: true });
  });
  subscribe(refresh);
  // The + buttons in the top bar and on phones add a task from any page
  window.addEventListener('padhai:reminders', openReminders);
  window.addEventListener('padhai:quick-add', () => openTaskDialog({ defaults: quickAddDefaults() }));
  // A page can ask to be drawn again when only its own view changed (like a filter)
  window.addEventListener('padhai:redraw', () => render());
  // Another tab saved: pick up its copy so this tab never overwrites newer data
  window.addEventListener('storage', event => {
    if (event.key !== KEY) return;
    load();
    refresh();
  });
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      toast(LATER.search);
    }
  });
};

start();
