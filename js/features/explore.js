/* ---------- explore: templates other students published (the data, no HTML) ----------
   Kept in memory and fetched once per visit to the Templates page. Everything that comes back
   goes through readListings() or readPublished() in templates.js before it's used. */
import { publishData, readListings, readPublished } from '../templates.js';
import { currentVisit } from '../ui.js';
import { currentUser, rpc } from './cloud.js';

const empty = userId => ({ userId, visit: null, find: '', kind: '', sort: 'new', status: 'loading', error: '', items: [], more: false, page: 0, mine: [] });
let state = empty(null);
// Only the newest search's answer is used, so a slow older one can't replace it
let searches = 0;

/** What to show for whoever is signed in now. */
export const exploreState = () => {
  const userId = currentUser()?.id ?? null;
  if (state.userId !== userId) state = empty(userId);
  return state;
};

const fetchPage = page => rpc('padhai_template_list', { p_find: state.find, p_kind: state.kind, p_sort: state.sort, p_page: page });

/** Search again from the first page, or fetch the next one with { more: true }. `onChange` runs when something changed. */
export const searchExplore = async ({ more = false, ...changes } = {}, onChange = () => {}) => {
  const mine = exploreState();
  Object.assign(mine, changes, { error: '' }, more ? {} : { status: 'loading' });
  const ticket = (searches += 1);
  onChange();
  const page = more ? mine.page + 1 : 0;
  try {
    const data = await fetchPage(page);
    if (ticket !== searches || mine !== exploreState()) return;
    const found = readListings(data?.items);
    const seen = new Set(more ? mine.items.map(item => item.code) : []);
    Object.assign(mine, { status: 'ready', page, more: data?.more === true, items: more ? [...mine.items, ...found.filter(item => !seen.has(item.code))] : found });
  } catch (error) {
    if (ticket !== searches || mine !== exploreState()) return;
    Object.assign(mine, { status: more ? 'ready' : 'error', error: error.message });
  }
  onChange();
};

const loadMine = async onChange => {
  const mine = exploreState();
  try {
    const items = readListings(await rpc('padhai_template_mine'));
    if (mine !== exploreState()) return;
    mine.mine = items;
    onChange();
  } catch {
    // The list above says what went wrong
  }
};

/** Fetch both lists, once per visit (the page's own redraws reuse them), or again with force. */
export const loadExplore = ({ force = false } = {}, onChange) => {
  const mine = exploreState();
  if (!mine.userId || (!force && mine.visit === currentVisit())) return;
  mine.visit = currentVisit();
  searchExplore({}, onChange);
  loadMine(onChange);
};
/** Something was published, changed or removed: the next look at the page fetches again. */
export const exploreChanged = () => {
  state.visit = null;
};

// ---------- one template ----------
/** { item, template } or { error }. Throws when the server refuses or can't be reached. */
export const fetchTemplate = async code => readPublished(await rpc('padhai_template_open', { p_code: code }));

const args = (template, kind) => ({ p_name: template.name, p_about: template.about, p_kind: kind, p_data: publishData(template) });
/** Publish under your handle. Returns the code for its link. */
export const publishTemplate = async (template, kind) => {
  const code = await rpc('padhai_template_publish', args(template, kind));
  exploreChanged();
  return code;
};
export const updateTemplate = async (code, template, kind) => {
  await rpc('padhai_template_update', { p_code: code, ...args(template, kind) });
  exploreChanged();
};
export const removeTemplate = async code => {
  await rpc('padhai_template_remove', { p_code: code });
  exploreChanged();
};
/** Like it, or take the like back. The item gets the server's count, so the lists show it. */
export const setLike = async (item, on) => {
  const answer = await rpc('padhai_template_like', { p_code: item.code, p_on: on });
  const changes = { liked: answer?.liked === true, likes: Number.isInteger(answer?.likes) ? answer.likes : item.likes };
  for (const shown of [item, ...state.items.filter(other => other.code === item.code)]) Object.assign(shown, changes);
};
export const reportTemplate = (code, why) => rpc('padhai_template_report', { p_code: code, p_why: why });
/** Count it as added. Adding already worked on this device, so a failure here is nobody's problem. */
export const countAdded = code => rpc('padhai_template_added', { p_code: code }).catch(() => {});
