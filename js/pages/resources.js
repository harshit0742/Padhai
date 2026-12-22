/* ---------- resources: links to videos, PDFs and sites, tagged by subject ---------- */
import { esc, illustration, pageLayout } from '../ui.js';
import { RESOURCE_KINDS } from '../materials.js';
import { bindResources, matchesSubject, openResourceDialog, resourceRow, subjectFilter, validFilter } from '../features/materials-ui.js';

let filter = 'all';
let kind = 'all';

export default {
  title: 'Resources',
  iconName: 'resources',
  render: state => {
    filter = validFilter(state, filter);
    const bySubject = state.res.filter(item => matchesSubject(item, filter));
    const shown = bySubject.filter(item => kind === 'all' || item.kind === kind);
    const counts = Object.fromEntries(RESOURCE_KINDS.map(item => [item.id, bySubject.filter(resource => resource.kind === item.id).length]));
    const chips = `
      <div class="chips" role="group" aria-label="Show">
        <button type="button" class="chip" id="kind-all" data-kind="all" aria-pressed="${kind === 'all'}">All <span class="chip-count">${bySubject.length}</span></button>
        ${RESOURCE_KINDS.filter(item => counts[item.id] || kind === item.id)
          .map(item => `<button type="button" class="chip" id="kind-${item.id}" data-kind="${item.id}" aria-pressed="${kind === item.id}">${item.label} <span class="chip-count">${counts[item.id]}</span></button>`)
          .join('')}
      </div>`;
    const list = shown.length
      ? `<ul class="material-list">${shown.map(item => resourceRow(state, item)).join('')}</ul>`
      : `<section class="card empty-state" data-testid="resources-empty">
          ${illustration()}
          <p class="empty-text">${state.res.length ? 'No links here yet.' : 'Save the links you keep coming back to: lecture videos, PDFs, practice sites.'}</p>
        </section>`;
    return pageLayout(
      {
        title: 'Resources',
        iconName: 'resources',
        help: 'Links to videos, PDFs and sites, tagged by subject. They open in a new tab.',
        action: { label: 'Add resource', id: 'add-link' },
      },
      `<div class="page-toolbar">${chips}${subjectFilter(state, 'res-filter', filter)}</div>${list}`,
    );
  },
  mount: root => {
    bindResources(root);
    root.addEventListener('click', event => {
      const chip = event.target.closest('[data-kind]');
      if (chip) {
        kind = chip.dataset.kind;
        window.dispatchEvent(new Event('padhai:redraw'));
        return;
      }
      if (event.target.closest('[data-action=add-link]')) openResourceDialog({ subjectId: filter === 'all' || filter === 'none' ? null : filter });
    });
    root.addEventListener('change', event => {
      if (event.target.id !== 'res-filter') return;
      filter = event.target.value;
      window.dispatchEvent(new Event('padhai:redraw'));
    });
  },
};
