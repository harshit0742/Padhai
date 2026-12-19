/* ---------- shell: sidebar, top bar, phone bottom bar and menu drawer ---------- */
import { icon } from './icons.js';
import { esc, toast } from './ui.js';
import { onSave } from './store.js';

const MAIN = ['home', 'subjects', 'exams', 'tasks', 'goals', 'calendar'];
const SOCIAL = ['friends', 'groups'];
const MORE = ['timetable', 'syllabus', 'notes', 'flashcards', 'resources', 'books', 'journal', 'reports'];
const PHONE = ['home', 'subjects', 'tasks', 'goals', 'friends'];

// Top bar buttons whose features come later. Each says honestly when it arrives.
export const LATER = {
  search: 'Search arrives in a later phase, once there are subjects and tasks to find.',
  bell: 'The reminder list arrives in the next update of Phase 3. Coming up on Home shows what’s due this week.',
  signIn: 'Accounts and sync arrive in Phase 6. Everything is saved on this device for now.',
};

const $ = id => document.getElementById(id);

const navLink = (pages, route) =>
  `<a class="nav-link" href="#${route}" data-route="${route}">${icon(pages[route].iconName)}<span>${esc(pages[route].title)}</span></a>`;

/** Draw the sidebar and bottom bar from the page registry and wire up the top bar. Call once. */
export const renderShell = pages => {
  $('sidebar-nav').innerHTML = `
    ${MAIN.map(route => navLink(pages, route)).join('')}
    <p class="nav-label">Social</p>
    ${SOCIAL.map(route => navLink(pages, route)).join('')}
    <p class="nav-label">Library</p>
    <div id="library"></div>
    <details class="nav-more" id="nav-more">
      <summary class="nav-link">${icon('more')}<span>More</span>${icon('chevron')}</summary>
      ${MORE.map(route => navLink(pages, route)).join('')}
    </details>`;
  $('sidebar-foot').innerHTML = `
    ${navLink(pages, 'settings')}
    ${navLink(pages, 'help')}
    <a class="nav-link" href="#settings" id="change-theme">${icon('palette')}<span>Change theme</span></a>`;
  $('bottombar').innerHTML = PHONE.map(
    route => `<a class="bottom-link" href="#${route}" data-route="${route}">${icon(pages[route].iconName)}<span>${esc(pages[route].title)}</span></a>`,
  ).join('');

  $('search-btn').addEventListener('click', () => toast(LATER.search));
  const quickAdd = () => window.dispatchEvent(new Event('padhai:quick-add'));
  $('quick-add').addEventListener('click', quickAdd);
  $('fab').addEventListener('click', quickAdd);
  $('bell').addEventListener('click', () => toast(LATER.bell));
  $('sign-in').addEventListener('click', () => toast(LATER.signIn));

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
