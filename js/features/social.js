/* ---------- social: the friends side of the account (profile, sharing, friends) ---------- */
// Every call to the padhai_ friends functions goes through here. What the Friends pages show
// is kept in memory (socialState) and fetched again when a page opens; nothing about other
// people is saved on this device. The shared card is sent when it changes, a few seconds after.
import { S, edit, subscribe } from '../store.js';
import { today } from '../dates.js';
import { KINDS, buildCard, readCard, readCheers, readShare, sharesAnything, visibleTo } from '../social.js';
import { currentVisit, redrawWhenFree } from '../ui.js';
import { cloudReady, currentUser, rpc } from './cloud.js';
import { removeAccountCopy } from './sync.js';

// Device-only: { userId, sent (the last card sent, as text), profile (true, false or null = unknown) }
export const SHARED_KEY = 'padhai-v2-shared';
const SHARE_DELAY_MS = 2500;
// Opening a friends page fetches again; the page's own redraws (same visit) don't

const empty = () => ({ userId: null, status: 'idle', error: '', profile: null, friends: [], incoming: [], outgoing: [], blocked: [], cheers: [], loadedAt: 0 });
let state = empty();
// The newest fetch's number, whether it's still running, and the promise of its end
let fetches = 0;
let loading = false;
let newest = null;
// Goes up each time the friends data is fetched again (after every action), so a friend's
// page knows its own copy may be out of date
let version = 0;

export const socialState = () => state;
export const socialVersion = () => version;

const text = (value, length) => String(value ?? '').slice(0, length);
const isId = value => typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value);

/** A person from the server, checked: ids, short text, and a card with every value capped. */
export const readPerson = raw =>
  raw && isId(raw.id)
    ? {
        id: raw.id,
        handle: text(raw.handle, 20),
        name: text(raw.name, 40),
        status: ['me', 'friends', 'sent', 'received', 'none'].includes(raw.status) ? raw.status : 'none',
        card: readCard(raw.card),
        at: typeof raw.at === 'string' ? raw.at : null,
        cheered: raw.cheered === true,
      }
    : null;
const people = list => (Array.isArray(list) ? list.map(readPerson).filter(Boolean).slice(0, 500) : []);

const readRecord = userId => {
  try {
    const record = JSON.parse(localStorage.getItem(SHARED_KEY));
    if (record?.userId === userId) {
      return {
        userId,
        sent: typeof record.sent === 'string' ? record.sent : null,
        profile: typeof record.profile === 'boolean' ? record.profile : null,
        groupKinds: readShareKinds(record.groupKinds),
      };
    }
  } catch {
    // A damaged record just means "send again"
  }
  return { userId, sent: null, profile: null, groupKinds: [] };
};
const readShareKinds = value => (Array.isArray(value) ? KINDS.map(kind => kind.key).filter(key => value.includes(key)) : []);
const writeRecord = record => {
  try {
    localStorage.setItem(SHARED_KEY, JSON.stringify(record));
  } catch {
    // Storage full: the card is simply sent again next time
  }
};

/** Draw the friends pages again, unless the student is typing or a dialog is open. */
const redraw = () => redrawWhenFree(() => /^#(friends|friend\/|sharing|groups)/.test(location.hash));

/**
 * Fetch the Friends page data, once per visit to a friends page (its own redraws reuse it), or
 * again when force. Only the newest fetch's answer is used, so a slow older one can't undo it;
 * whoever asked for the older one waits for the newest, so they never carry on half loaded.
 */
export const loadSocial = async ({ force = false } = {}) => {
  const user = currentUser();
  if (!user || !cloudReady()) return;
  const same = state.userId === user.id;
  // One started on an earlier visit may miss what changed since; the redraw when it lands
  // mounts the page again, which then fetches for this visit
  if (!force && same && (loading || state.visit === currentVisit())) return;
  newest = fetchSocial(user, same);
  await newest;
};

const fetchSocial = async (user, same) => {
  const ticket = ++fetches;
  const visit = currentVisit();
  loading = true;
  state = same ? { ...state, status: state.status === 'ready' ? 'ready' : 'loading', refreshing: true } : { ...empty(), userId: user.id, status: 'loading' };
  try {
    const data = await rpc('padhai_me');
    if (ticket !== fetches) return newest;
    if (currentUser()?.id !== user.id) return;
    const profile = data?.profile && isId(data.profile.id) ? { id: data.profile.id, handle: text(data.profile.handle, 20), name: text(data.profile.name, 40) } : null;
    state = {
      userId: user.id,
      status: 'ready',
      error: '',
      profile,
      friends: people(data?.friends),
      incoming: people(data?.incoming),
      outgoing: people(data?.outgoing),
      blocked: people(data?.blocked),
      cheers: readCheers(data?.cheers),
      loadedAt: Date.now(),
      visit,
    };
    version += 1;
    writeRecord({ ...readRecord(user.id), profile: Boolean(profile) });
    if (profile) shareNow();
  } catch (error) {
    if (ticket !== fetches) return newest;
    if (currentUser()?.id !== user.id) return;
    // A failure also counts for this visit, so the redraw below doesn't try again at once
    // (offline, that would go round and round); Try again forces a new fetch
    state = { ...state, status: state.loadedAt ? 'ready' : 'error', error: error.message, refreshing: false, visit };
  } finally {
    if (ticket === fetches) loading = false;
  }
  if (ticket !== fetches) return;
  redraw();
};

/**
 * What this device would send now: the choices, and the card cut down to the kinds shared
 * with friends or everyone, plus the kinds agreed to for a group (groupKinds).
 */
export const sharedPayload = (groupKinds = []) => {
  const share = readShare(S.prefs.share);
  const card = buildCard(S, today());
  const shown = visibleTo(card, share, 'friend');
  for (const key of groupKinds) if (card[key] !== undefined) shown[key] = card[key];
  return { aud: share, card: Object.fromEntries(KINDS.map(kind => kind.key).filter(key => shown[key] !== undefined).map(key => [key, shown[key]])) };
};

/** The kinds this student agreed to share with any of their groups (from the Groups page). */
export const setGroupKinds = kinds => {
  const user = currentUser();
  if (!user) return Promise.resolve();
  const record = readRecord(user.id);
  const next = readShareKinds(kinds);
  if (JSON.stringify(next) !== JSON.stringify(record.groupKinds)) writeRecord({ ...record, groupKinds: next, profile: true });
  return shareNow();
};

let shareTimer;
let sharing = null;

/** Send the card if it changed since the last send. Quietly does nothing without a profile. */
export const shareNow = () => {
  clearTimeout(shareTimer);
  const user = currentUser();
  if (!user || !cloudReady()) return Promise.resolve();
  // One send at a time; a change made meanwhile is checked again once it's done
  if (sharing) return sharing.then(() => shareNow());
  sharing = (async () => {
    const record = readRecord(user.id);
    const payload = sharedPayload(record.groupKinds);
    const json = JSON.stringify(payload);
    if (record.sent === json || record.profile === false) return;
    // Never sent anything and nothing to share: there's nothing to clear on the server either
    if (record.sent === null && !sharesAnything(payload.aud) && !record.groupKinds.length) return;
    try {
      await rpc('padhai_share', { p_aud: payload.aud, p_card: payload.card });
      writeRecord({ ...readRecord(user.id), sent: json, profile: true });
    } catch (error) {
      if (/Set up your profile first/.test(error.message)) writeRecord({ ...readRecord(user.id), profile: false });
      // Offline or the server is down: the next change, or the next start, tries again
    }
  })().finally(() => {
    sharing = null;
  });
  return sharing;
};

const shareSoon = () => {
  clearTimeout(shareTimer);
  if (currentUser()) shareTimer = setTimeout(shareNow, SHARE_DELAY_MS);
};

// ---- Actions. Each returns a promise that rejects with a CloudError whose message can be shown ----

export const saveProfile = async ({ handle, name, share }) => {
  await rpc('padhai_profile', { p_handle: handle, p_name: name });
  const user = currentUser();
  writeRecord({ ...readRecord(user.id), profile: true });
  if (share) edit(next => {
    next.prefs.share = readShare(share);
  });
  await loadSocial({ force: true });
  await shareNow();
};

/** Change one sharing choice. Saved like any other setting, so every device follows it. */
export const setShare = (key, value) =>
  edit(next => {
    next.prefs.share = { ...readShare(next.prefs.share), [key]: value };
  }, 'Changed who sees this');

export const findPerson = async handle => readPerson(await rpc('padhai_find', { p_handle: handle }));

/** Send a request (or accept theirs). Returns 'sent' or 'friends'. */
export const askFriend = async id => {
  const status = await rpc('padhai_ask', { p_id: id });
  await loadSocial({ force: true });
  return status === 'friends' ? 'friends' : 'sent';
};

const thenReload = async (name, args) => {
  await rpc(name, args);
  await loadSocial({ force: true });
};

export const answerRequest = (id, ok) => thenReload('padhai_answer', { p_id: id, p_ok: ok });
export const unfriend = id => thenReload('padhai_unfriend', { p_id: id });
export const block = id => thenReload('padhai_block', { p_id: id });
export const unblock = id => thenReload('padhai_unblock', { p_id: id });
export const report = (id, why) => rpc('padhai_report', { p_id: id, p_why: why });
/** Send one of the five cheers (its number) to a friend or groupmate. Once a day each. */
export const cheer = (id, msg) => thenReload('padhai_cheer', { p_uid: id, p_msg: msg });
export const getFriend = async id => readPerson(await rpc('padhai_friend', { p_id: id }));

/** "Delete everything about me": the profile, friends, and the saved copy (this device keeps its data). */
export const forgetMe = async () => {
  await rpc('padhai_forget');
  const user = currentUser();
  writeRecord({ userId: user.id, sent: null, profile: false });
  state = { ...empty(), userId: user.id, status: 'ready', loadedAt: Date.now() };
  // The saved copy is gone: stop syncing on this device the same way "Remove saved copy" does
  await removeAccountCopy().catch(() => {});
};

/** Call once at start-up, after initSync(). */
export const initSocial = () => {
  subscribe(shareSoon);
  window.addEventListener('padhai:auth', () => {
    // A page may already be loading the new account's friends; only another account's are dropped
    if (state.userId !== currentUser()?.id) state = empty();
    shareSoon();
  });
  window.addEventListener('online', shareSoon);
  // A new day changes the streak and "today" counts
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') shareSoon();
  });
  shareSoon();
};
