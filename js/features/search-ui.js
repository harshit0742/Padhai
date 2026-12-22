/* ---------- search window: Ctrl K or the search box in the top bar ----------
   Results update as you type. Up and Down move through them, Enter opens one, Esc closes. */
import { S } from '../store.js';
import { esc } from '../ui.js';
import { kindLabel, searchIndex, searchItems } from '../search.js';

let pages = [];

/** Pages to offer by name, from the app's page registry. Call once at start-up. */
export const setSearchPages = registry => {
  pages = Object.entries(registry)
    .filter(([, page]) => typeof page.title === 'string' && page.title)
    .map(([route, page]) => ({ route, title: page.title }));
};

const resultRow = (item, index) => `
  <li>
    <a class="search-result" id="search-result-${index}" href="${esc(item.href)}" data-testid="search-result"${item.external ? ' target="_blank" rel="noopener noreferrer"' : ''}>
      <span class="search-kind">${esc(kindLabel(item.kind))}</span>
      <span class="search-title">${esc(String(item.title).slice(0, 120))}</span>
      ${item.sub ? `<span class="search-sub">${esc(String(item.sub).slice(0, 120))}</span>` : ''}
    </a>
  </li>`;

export const openSearch = () => {
  if (document.getElementById('search-panel')) return document.getElementById('search-input')?.focus();
  const opener = document.activeElement;
  const items = searchIndex(S, pages);
  const panel = document.createElement('dialog');
  panel.className = 'dialog search-panel';
  panel.id = 'search-panel';
  panel.setAttribute('aria-labelledby', 'search-title');
  panel.innerHTML = `
    <h2 class="sr-only" id="search-title">Search</h2>
    <div class="search-box">
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
      <label class="sr-only" for="search-input">Search subjects, topics, tasks, notes and more</label>
      <input id="search-input" type="search" autocomplete="off" maxlength="80" placeholder="Search subjects, topics, tasks, notes…" aria-describedby="search-status">
      <kbd>Esc</kbd>
    </div>
    <p class="search-status" id="search-status" role="status"></p>
    <ul class="search-results" id="search-results"></ul>`;
  document.body.append(panel);
  const input = panel.querySelector('#search-input');
  const list = panel.querySelector('#search-results');
  const status = panel.querySelector('#search-status');

  const show = () => {
    const query = input.value.trim();
    const found = searchItems(items, query, 20);
    list.innerHTML = found.map(resultRow).join('');
    status.textContent = !query ? 'Type to search everything in Padhai.' : found.length ? `${found.length}${found.length === 20 ? '+' : ''} found` : `Nothing matches “${query.slice(0, 40)}”.`;
  };
  const links = () => [...list.querySelectorAll('.search-result')];

  input.addEventListener('input', show);
  panel.addEventListener('keydown', event => {
    const all = links();
    const at = all.indexOf(document.activeElement);
    if (event.key === 'ArrowDown' && all.length) {
      event.preventDefault();
      all[Math.min(at + 1, all.length - 1)].focus();
    } else if (event.key === 'ArrowUp' && all.length) {
      event.preventDefault();
      (at <= 0 ? input : all[at - 1]).focus();
    } else if (event.key === 'Enter' && document.activeElement === input && all.length) {
      event.preventDefault();
      all[0].click();
    } else if (event.key === 'Escape') {
      // A search box would only clear its text on the first Esc; close straight away instead
      event.preventDefault();
      panel.close();
    }
  });
  // Opening a result closes the window; an outside link opens in a new tab and leaves it open
  list.addEventListener('click', event => {
    const link = event.target.closest('.search-result');
    if (link && !link.target) panel.close();
  });
  panel.addEventListener('click', event => {
    if (event.target === panel) panel.close();
  });
  panel.addEventListener('close', () => {
    panel.remove();
    if (document.contains(opener)) opener?.focus?.();
  });
  show();
  panel.showModal();
  input.focus();
};
