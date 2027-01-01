/* ---------- shell: sidebar, top bar, phone bottom bar and menu drawer ---------- */
import { icon } from './icons.js';
import { esc } from './ui.js';
import { S, edit, onSave } from './store.js';
import { openHelpPanel } from './features/help-panel.js';
import { openSearch } from './features/search-ui.js';
import { openThemeDialog } from './features/theme-ui.js';
import { openFeedback } from './features/feedback.js';

const MAIN = ['home', 'subjects', 'exams', 'tasks', 'goals', 'calendar'];
const SOCIAL = ['friends', 'groups'];
const MORE = ['templates', 'timetable', 'syllabus', 'notes', 'flashcards', 'resources', 'books', 'journal', 'reports'];
const PHONE = ['home', 'subjects', 'tasks', 'goals', 'friends'];


const $ = id => document.getElementById(id);

const navLink = (pages, route) =>
  `<a class="nav-link" href="#${route}" data-route="${route}" title="${esc(pages[route].title)}">${icon(pages[route].iconName)}<span>${esc(pages[route].title)}</span></a>`;

/** Draw the sidebar and bottom bar from the page registry and wire up the top bar. Call once. */
export const renderShell = pages => {
  $('sidebar-nav').innerHTML = `
    ${MAIN.map(route => navLink(pages, route)).join('')}
    <p class="nav-label">Social</p>
    ${SOCIAL.map(route => navLink(pages, route)).join('')}
    <p class="nav-label nav-label-lib">Library</p>
    <div id="library"></div>
    <details class="nav-more" id="nav-more">
      <summary class="nav-link">${icon('more')}<span>More</span>${icon('chevron')}</summary>
      ${MORE.map(route => navLink(pages, route)).join('')}
    </details>`;
  $('sidebar-foot').innerHTML = `
    ${navLink(pages, 'settings')}
    ${navLink(pages, 'help')}
    <button type="button" class="nav-link" id="send-feedback" title="Send feedback">${icon('feedback')}<span>Send feedback</span></button>
    <button type="button" class="nav-link" id="change-theme" title="Change theme">${icon('moon')}<span>Change theme</span></button>`;
  $('bottombar').innerHTML = PHONE.map(
    route => `<a class="bottom-link" href="#${route}" data-route="${route}">${icon(pages[route].iconName)}<span>${esc(pages[route].title)}</span></a>`,
  ).join('');

  $('search-btn').addEventListener('click', openSearch);
  const quickAdd = () => window.dispatchEvent(new Event('padhai:quick-add'));
  $('quick-add').addEventListener('click', quickAdd);
  $('fab').addEventListener('click', quickAdd);
  $('bell').addEventListener('click', () => window.dispatchEvent(new Event('padhai:reminders')));
  $('help-btn').addEventListener('click', openHelpPanel);
  $('change-theme').addEventListener('click', () => {
    closeNav({ restoreFocus: false });
    openThemeDialog();
  });
  $('send-feedback').addEventListener('click', () => {
    closeNav({ restoreFocus: false });
    openFeedback();
  });
  // The name row in the sidebar does what the account button in the top bar does
  $('sidebar-who').addEventListener('click', () => $('sign-in').click());
  // On a phone the brand closes the menu; wider, it folds the sidebar down to its icons
  $('brand').addEventListener('click', () => {
    if (isPhone()) closeNav();
    else edit(state => {
      state.prefs.slim = !document.body.classList.contains('slim');
    });
  });
  window.addEventListener('resize', () => applySlim(S));

  $('menu-btn').addEventListener('click', () => (document.body.classList.contains('nav-open') ? closeNav() : openNav()));
  $('scrim').addEventListener('click', () => closeNav());
  // Tapping any link in the drawer closes it, even the page you're already on
  $('sidebar').addEventListener('click', event => {
    if (event.target.closest('a')) closeNav({ restoreFocus: false });
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && document.body.classList.contains('nav-open')) closeNav();
  });

  onSave(ok => {
    const status = $('save-status');
    status.textContent = ok ? 'Saved' : 'Not saved';
    status.classList.toggle('is-error', !ok);
  });
};

const isPhone = () => window.innerWidth <= 680;

/** Fold the sidebar to icons: the student's choice, or by itself on windows under 1100 px. */
export const applySlim = state => {
  const slim = !isPhone() && (state.prefs.slim ?? window.innerWidth < 1100);
  document.body.classList.toggle('slim', slim);
  $('brand').setAttribute('aria-pressed', String(slim));
  $('brand').setAttribute('aria-label', slim ? 'Padhai: open out the sidebar' : 'Padhai: fold the sidebar');
};

/** The name row at the top of the sidebar: the student's initial and name, or Sign in. */
export const renderWho = (name, signedIn) => {
  const label = signedIn ? name || 'Your account' : 'Sign in';
  $('sidebar-who').querySelector('.who-name').textContent = label;
  $('sidebar-who').querySelector('.avatar').textContent = (signedIn ? label : name || 'You').trim().slice(0, 1).toUpperCase() || 'Y';
  $('sidebar-who').title = label;
};

export const openNav = () => {
  document.body.classList.add('nav-open');
  $('menu-btn').setAttribute('aria-expanded', 'true');
  $('scrim').hidden = false;
  $('sidebar').querySelector('a')?.focus();
};

export const closeNav = ({ restoreFocus = true } = {}) => {
  if (!document.body.classList.contains('nav-open')) return;
  document.body.classList.remove('nav-open');
  $('menu-btn').setAttribute('aria-expanded', 'false');
  $('scrim').hidden = true;
  if (restoreFocus) $('menu-btn').focus();
};

/** Mark the current page in the sidebar and bottom bar. */
export const setCurrent = route => {
  for (const link of document.querySelectorAll('[data-route]')) {
    if (link.dataset.route === route) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  // Open "More" when the current page lives inside it
  if (MORE.includes(route)) $('nav-more').open = true;
};
