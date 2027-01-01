/* ---------- explore-ui: Explore and Your templates on the Templates page ----------
   Names, descriptions and handles were written by other students: esc() on all of them. */
import { esc, redrawWhenFree, section, toast } from '../ui.js';
import { TEMPLATE_KINDS, addsText, kindLabel, likesText, subjectsText } from '../templates.js';
import { openSignIn } from './account-ui.js';
import { cloudReady, currentUser } from './cloud.js';
import { exploreState, fetchTemplate, loadExplore, searchExplore } from './explore.js';
import { bindLike, likeButton } from './like-button.js';
import { inviteNote, pendingInvite, shareInvite, takeInvite } from './invite.js';
import { openPublish, openRemove } from './publish-ui.js';
import { openTemplate } from './templates-ui.js';

const TYPING_MS = 400;

const card = (item, facts, buttons) => `
  <article class="card tpl-card" data-testid="${item.testId}" aria-labelledby="${item.testId}-${item.code}">
    <h3 class="tpl-name" id="${item.testId}-${item.code}">${esc(item.name)}</h3>
    ${item.about ? `<p class="tpl-about">${esc(item.about)}</p>` : ''}
    <p class="tile-meta">${esc(subjectsText(item.subjects))}</p>
    <p class="tile-meta">${facts}</p>
    <div class="tt-actions tpl-buttons">${buttons}</div>
  </article>`;
const button = (action, item, label, size = '') =>
  `<button type="button" class="btn${size}" id="${action}-${item.code}" data-explore="${action}" data-code="${item.code}">${label}<span class="sr-only"> ${esc(item.name)}</span></button>`;

const exploreCard = item =>
  card(
    { ...item, testId: 'explore-card' },
    `${esc(kindLabel(item.kind))} · ${item.mine ? 'By you' : `By ${esc(item.by.name)}${item.by.handle ? ` (@${esc(item.by.handle)})` : ''}`} · ${addsText(item.adds)}${item.mine && item.likes ? ` · ${likesText(item.likes)}` : ''}`,
    `${button('open', item, 'Look inside')}${item.mine ? '' : likeButton(item)}`,
  );
const mineCard = item =>
  card(
    { ...item, testId: 'my-template' },
    item.hidden ? '<strong>Hidden because it was reported.</strong> Send feedback if you think that’s a mistake.' : `${esc(kindLabel(item.kind))} · ${addsText(item.adds)}${item.likes ? ` · ${likesText(item.likes)}` : ''}`,
    `${item.hidden ? '' : button('link', item, 'Copy link', ' small')}${button('update', item, 'Update', ' small')}${button('remove', item, 'Remove', ' small')}`,
  );

const results = state => {
  if (state.status === 'loading') return '<p class="section-note" role="status">Looking for templates…</p>';
  if (state.status === 'error') return `<p class="section-note" role="status">${esc(state.error)}</p><button type="button" class="btn" id="explore-retry" data-explore="retry">Try again</button>`;
  const filtered = state.find.trim() || state.kind;
  if (!state.items.length) {
    return `<p class="section-note" role="status" data-testid="explore-empty">${filtered
      ? 'No templates match. Try fewer words or All.'
      : 'Nobody has published a template yet. Yours could be the first: press Share a template, then Publish for everyone.'}</p>`;
  }
  return `
    <p class="sr-only" role="status">${state.items.length}${state.more ? ' or more' : ''} templates</p>
    <div class="tpl-grid">${state.items.map(exploreCard).join('')}</div>
    ${state.error ? `<p class="field-error" role="alert">${esc(state.error)}</p>` : ''}
    ${state.more ? '<p class="tpl-more-row"><button type="button" class="btn" id="explore-more" data-explore="more">Show more</button></p>' : ''}`;
};

const mineSection = state =>
  state.mine.length ? section({ title: 'Your templates', id: 'my-templates-title' }, `<div class="tpl-grid">${state.mine.map(mineCard).join('')}</div>`) : '';

const signInSection = () =>
  section(
    { title: 'Explore', id: 'explore-title' },
    `${inviteNote('template', 'sign-in')}
    <p class="section-note">Sign in to look through templates other students published, and to publish your own. The ready-made ones and links from friends work without an account.</p>
    <button type="button" class="btn" id="explore-sign-in" data-explore="sign-in">Sign in</button>`,
  );

/** The Explore section, or '' where accounts aren't set up. */
export const exploreSection = () => {
  if (!cloudReady()) return '';
  if (!currentUser()) return signInSection();
  const state = exploreState();
  return `
    ${section(
      { title: 'Explore', id: 'explore-title', testId: 'explore' },
      `<p class="section-note">Made by other students. Padhai hasn’t checked these, so look inside first.</p>
      <div class="explore-controls">
        <div class="field"><label for="explore-find">Search templates</label>
          <input id="explore-find" type="search" autocomplete="off" maxlength="80" placeholder="Class 12, BTech, GATE…" value="${esc(state.find)}"></div>
        <div class="field"><label for="explore-sort">Sort by</label>
          <select id="explore-sort"><option value="new">Newest</option><option value="adds"${state.sort === 'adds' ? ' selected' : ''}>Most added</option><option value="likes"${state.sort === 'likes' ? ' selected' : ''}>Most liked</option></select></div>
      </div>
      <div class="chips" role="group" aria-label="Who it’s for">
        ${[{ id: '', label: 'All' }, ...TEMPLATE_KINDS].map(kind => `<button type="button" class="chip" id="explore-kind-${kind.id || 'all'}" data-explore="kind" data-kind="${kind.id}" aria-pressed="${kind.id === state.kind}">${kind.label}</button>`).join('')}
      </div>
      <div id="explore-results">${results(state)}</div>`,
    )}
    <div id="my-templates">${mineSection(state)}</div>`;
};

/** Draw only the two lists, so the search box keeps its focus and what's being typed. */
const showLists = () => {
  const state = exploreState();
  const found = document.getElementById('explore-results');
  const mine = document.getElementById('my-templates');
  const focused = document.activeElement?.id;
  if (found) found.innerHTML = results(state);
  if (mine) mine.innerHTML = mineSection(state);
  if (focused && document.activeElement?.id !== focused) document.getElementById(focused)?.focus();
};

let fetching = false;
const openPublished = async (code, pressed) => {
  if (fetching) return;
  fetching = true;
  pressed?.setAttribute('aria-busy', 'true');
  try {
    const { item, template, error } = await fetchTemplate(code);
    // They may have gone to another page or opened a window meanwhile
    if (!/^#\/?templates/.test(location.hash) || document.querySelector('dialog[open]')) return;
    if (error) toast(error);
    // A like given in the window shows on its card too
    else openTemplate(template, { published: item }).element.addEventListener('close', showLists);
  } catch (error) {
    toast(error.message, { duration: 8000 });
  } finally {
    fetching = false;
    pressed?.removeAttribute('aria-busy');
  }
};

/** Call each time the Templates page is drawn. */
export const mountExplore = root => {
  root.addEventListener('click', event => {
    const pressed = event.target.closest('[data-explore]');
    if (!pressed) return;
    const { explore: action, code, kind } = pressed.dataset;
    const mine = exploreState().mine.find(item => item.code === code);
    if (action === 'sign-in') openSignIn();
    if (action === 'retry') loadExplore({ force: true }, showLists);
    if (action === 'more') searchExplore({ more: true }, showLists);
    if (action === 'open') openPublished(code, pressed);
    if (action === 'kind') {
      for (const chip of root.querySelectorAll('[data-explore=kind]')) chip.setAttribute('aria-pressed', String(chip === pressed));
      searchExplore({ kind }, showLists);
    }
    if (!mine) return;
    if (action === 'link') shareInvite({ kind: 'template', value: code, name: mine.name });
    if (action === 'update') openPublish({ item: mine });
    if (action === 'remove') openRemove(mine);
  });
  bindLike(root, code => exploreState().items.find(item => item.code === code));
  let timer;
  root.addEventListener('input', event => {
    if (event.target.id !== 'explore-find') return;
    clearTimeout(timer);
    const find = event.target.value;
    // Kept straight away, so a redraw of the page doesn't undo the typing
    exploreState().find = find;
    timer = setTimeout(() => searchExplore({ find }, showLists), TYPING_MS);
  });
  root.addEventListener('change', event => {
    if (event.target.id === 'explore-sort') searchExplore({ sort: event.target.value }, showLists);
  });
  if (!cloudReady() || !currentUser()) return;
  loadExplore({}, showLists);
  const link = takeInvite('template');
  if (link) openPublished(link.value);
  // Just signed in: the sign-in window is still open, so draw the page again once it has closed
  else if (pendingInvite()?.kind === 'template') redrawWhenFree(() => /^#\/?templates/.test(location.hash));
};
