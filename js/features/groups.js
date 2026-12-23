/* ---------- groups: every call to the study-group functions ---------- */
// The Groups list and each group page are kept in memory only, and fetched again when a page
// opens. After any change, the pages fetch again so everyone's ticks and check-ins show.
import { today } from '../dates.js';
import { readGroup, readGroups } from '../groups.js';
import { currentVisit, redrawWhenFree } from '../ui.js';
import { cloudReady, currentUser, rpc } from './cloud.js';
import { setGroupKinds } from './social.js';

const emptyList = () => ({ userId: null, status: 'idle', error: '', groups: [], pokes: [], loadedAt: 0 });
let list = emptyList();
const pages = new Map(); // group id → { status, group, error, at, version, visit, ticket, pending }
// Each page fetches once per visit (its own redraws reuse the answer); only the newest answer is used
let listFetches = 0;
let listLoading = false;
let groupFetches = 0;
let version = 0;

export const groupsState = () => list;
export const groupPage = id => pages.get(id);

const redraw = (page = /^#(groups|group\/)/) => redrawWhenFree(() => page.test(location.hash));

/** The kinds shared with any group, so the card sent to the server carries them. */
const shareKinds = groups => setGroupKinds([...new Set(groups.flatMap(group => group.share))]);

/**
 * Fetch the Groups list (and nudges), once per visit to a groups page, or again when force.
 * Only the newest fetch's answer is used.
 */
export const loadGroups = async ({ force = false } = {}) => {
  const user = currentUser();
  if (!user || !cloudReady()) return;
  const same = list.userId === user.id;
  if (!force && same && (listLoading || list.visit === currentVisit())) return;
  const ticket = ++listFetches;
  const visit = currentVisit();
  listLoading = true;
  list = same ? { ...list, status: list.status === 'ready' ? 'ready' : 'loading' } : { ...emptyList(), userId: user.id, status: 'loading' };
  try {
    const data = readGroups(await rpc('padhai_groups'));
    if (ticket !== listFetches || currentUser()?.id !== user.id) return;
    list = { userId: user.id, status: 'ready', error: '', ...data, loadedAt: Date.now(), visit };
    version += 1;
    shareKinds(data.groups);
  } catch (error) {
    if (ticket !== listFetches || currentUser()?.id !== user.id) return;
    // Counts for this visit too, so a failure doesn't refetch on every redraw; Try again forces
    list = { ...list, status: list.loadedAt ? 'ready' : 'error', error: error.message, visit };
  } finally {
    if (ticket === listFetches) listLoading = false;
  }
  redraw();
};

/** Fetch one group once per visit to its page, and again after a change. Newest answer wins. */
export const loadGroup = id => {
  const known = pages.get(id);
  if (known && (known.pending || (known.version === version && known.visit === currentVisit()))) return;
  const asked = version;
  const visit = currentVisit();
  const ticket = ++groupFetches;
  pages.set(id, { ...known, status: known?.group ? 'ready' : 'loading', at: Date.now(), version: asked, visit, ticket, pending: true });
  const settle = entry => {
    if (pages.get(id)?.ticket !== ticket) return false;
    pages.set(id, { ...entry, at: Date.now(), version: asked, visit, ticket, pending: false });
    return true;
  };
  rpc('padhai_group', { p_id: id })
    .then(raw => settle({ status: 'ready', group: readGroup(raw) }))
    .catch(error => settle({ status: 'error', error: error.message }))
    .then(settled => settled && redraw(new RegExp(`^#group/${id}$`)));
};

/** After a change: everything is fetched again when its page draws. */
const changed = async ({ reloadList = false } = {}) => {
  version += 1;
  if (reloadList) await loadGroups({ force: true });
};

export const createGroup = async ({ name, about, kind, share }) => {
  const id = await rpc('padhai_group_create', { p_name: name, p_about: about, p_kind: kind, p_share: share });
  await changed({ reloadList: true });
  return id;
};
export const peekGroup = code => rpc('padhai_group_peek', { p_code: code });
export const joinGroup = async (code, share) => {
  const id = await rpc('padhai_group_join', { p_code: code, p_share: share });
  await changed({ reloadList: true });
  return id;
};
export const updateGroup = async (id, { name, about, kind }) => {
  await rpc('padhai_group_update', { p_id: id, p_name: name, p_about: about, p_kind: kind });
  await changed({ reloadList: true });
};
export const setGroupShare = async (id, share) => {
  await rpc('padhai_group_share', { p_id: id, p_share: share });
  await changed({ reloadList: true });
};
export const setRole = async (id, uid, role) => {
  await rpc('padhai_group_role', { p_id: id, p_uid: uid, p_role: role });
  await changed();
};
export const removeMember = async (id, uid) => {
  await rpc('padhai_group_remove', { p_id: id, p_uid: uid });
  await changed();
};
export const leaveGroup = async id => {
  await rpc('padhai_group_leave', { p_id: id });
  pages.delete(id);
  await changed({ reloadList: true });
};
export const closeGroup = async id => {
  await rpc('padhai_group_close', { p_id: id });
  pages.delete(id);
  await changed({ reloadList: true });
};
export const addItem = async (id, { kind, title, due }) => {
  await rpc('padhai_item_add', { p_id: id, p_kind: kind, p_title: title, p_due: due || null });
  await changed();
};
export const removeItem = async item => {
  await rpc('padhai_item_remove', { p_item: item });
  await changed();
};
export const tickItem = async (item, done) => {
  await rpc('padhai_item_tick', { p_item: item, p_done: done });
  await changed();
};
/** Check in for today on this device's calendar: minutes studied and a short note. */
export const checkIn = async (minutes, note) => {
  await rpc('padhai_checkin', { p_day: today(), p_minutes: minutes, p_note: note });
  await changed();
};
/** After a cheer from the group page: show it at once, and fetch the group again on the next visit. */
export const markCheered = (id, uid) => {
  const known = pages.get(id);
  if (known?.group) {
    const members = known.group.members.map(person => (person.id === uid ? { ...person, cheered: true } : person));
    pages.set(id, { ...known, group: { ...known.group, members } });
  }
  version += 1;
};

export const poke = async (id, uid) => {
  await rpc('padhai_poke', { p_id: id, p_uid: uid });
  await changed();
};

/** Call once at start-up. */
export const initGroups = () => {
  window.addEventListener('padhai:auth', () => {
    if (list.userId !== currentUser()?.id) {
      list = emptyList();
      pages.clear();
    }
  });
};
