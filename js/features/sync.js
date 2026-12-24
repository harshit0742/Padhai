/* ---------- sync: keeping this device and the account's copy the same ---------- */
// The decisions live in js/sync.js (pure, unit-tested); this module carries them out.
// Sync runs when the app opens, when the tab comes back, when the device is back online,
// and a moment after each change. It never merges: when both copies changed, the student
// chooses in "Which copy should we keep?", and the copy not kept is replaced.
import { S, adopt, migrate, onSave } from '../store.js';
import { dialog, esc, toast } from '../ui.js';
import { nice, ymd } from '../dates.js';
import { SYNC_KEY, afterPush, decide, freshRecord, readRecord, summary, summaryText } from '../sync.js';
import { cloudReady, currentUser, rpc } from './cloud.js';

const PUSH_DELAY_MS = 1500;
// Before "Use the account's copy" replaces this device's copy, it's kept here for Undo
const BEFORE_KEY = 'padhai-v2-before-sync';

// status: off | syncing | synced | offline | ask | removed | error
let current = { status: 'off', message: '', syncedAt: null };
let conflict = null; // { data, rev } while the student hasn't chosen
let running = null;
let again = false;
let pushTimer = null;
let changes = 0; // counts local changes, so a change made during a push isn't lost

/* ---------- the sync record ---------- */

const readStored = key => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const writeStored = (key, value) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage blocked: sync still works for this visit
  }
};

const recordFor = user => readRecord(readStored(SYNC_KEY), user.id);
const writeRecord = record => writeStored(SYNC_KEY, JSON.stringify(record));

/* ---------- status, shown in the top bar and in Settings ---------- */

const TOP_BAR = {
  syncing: ['Syncing…', 'Sending your changes to your account'],
  synced: ['Synced', 'Saved on this device and in your account'],
  offline: ['Offline', 'Saved on this device. It syncs when you’re back online.'],
  ask: ['Choose a copy', 'This device and your account both changed. Choose which copy to keep in Settings.'],
  removed: ['Not syncing', 'Your account has no saved copy. Turn syncing back on in Settings.'],
  error: ['Not synced', 'Saved on this device. Padhai will try your account again soon.'],
};

export const syncState = () => ({ ...current, conflict: Boolean(conflict) });

/** True when this device has changes the account hasn't got (or a choice is waiting). */
export const hasUnsynced = () => {
  const user = currentUser();
  if (!user) return false;
  return conflict !== null || recordFor(user).dirty;
};

const paintTopBar = () => {
  const box = document.getElementById('save-status');
  if (!box || current.status === 'off') return;
  const [text, title] = TOP_BAR[current.status];
  box.textContent = text;
  box.title = current.status === 'error' && current.message ? current.message : title;
  box.classList.toggle('is-error', current.status === 'error' || current.status === 'ask');
};

const setStatus = (status, extra = {}) => {
  current = { ...current, status, message: '', ...extra };
  paintTopBar();
  // Settings shows the status too; redraw it only when nobody is typing there
  const typing = document.activeElement?.matches?.('input, textarea, select');
  if (location.hash === '#settings' && !typing && !document.querySelector('dialog[open]')) window.dispatchEvent(new Event('padhai:redraw'));
  else {
    const line = document.getElementById('sync-status');
    if (line) line.textContent = statusText();
  }
  const where = document.getElementById('where');
  if (where) where.textContent = whereText();
};

/** v1's line at the foot of every page: where your data is kept. */
export const whereText = () => {
  if (!currentUser()) return 'Saved on this device only. Sign in to open it on your other devices.';
  return current.status === 'synced' || current.status === 'off' ? 'Saved to your account.' : statusText() || 'Saving to your account.';
};

/** One sentence for Settings → Your account. */
export const statusText = () => {
  switch (current.status) {
    case 'syncing':
      return 'Syncing…';
    case 'synced':
      return current.syncedAt ? `Synced ${whenText(current.syncedAt)}. Your other devices get these changes when they open Padhai.` : 'Synced.';
    case 'offline':
      return 'You’re offline. Everything is saved on this device and syncs when you’re back online.';
    case 'ask':
      return 'This device and your account both changed since they last synced. Choose which copy to keep.';
    case 'removed':
      return 'This device isn’t syncing: your saved copy was removed from your account. Save this device’s copy to turn syncing back on.';
    case 'error':
      return `${current.message} Everything is still saved on this device.`;
    default:
      return '';
  }
};

const pad = number => String(number).padStart(2, '0');
/** 'Today at 3:40 pm', 'Yesterday at 9:05 am', 'Mon, 14 Dec at 8:00 pm'. */
export const whenText = iso => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'at an unknown time';
  const hours = date.getHours();
  return `${nice(ymd(date))} at ${hours % 12 || 12}:${pad(date.getMinutes())} ${hours < 12 ? 'am' : 'pm'}`.replace(/^(Today|Yesterday|Tomorrow)/, word => word.toLowerCase());
};

/* ---------- doing the sync ---------- */

const synced = record => {
  writeRecord(record);
  setStatus('synced', { syncedAt: new Date().toISOString() });
};

const failed = error => {
  if (error?.offline) setStatus('offline');
  else if (!currentUser()) setStatus('off');
  else setStatus('error', { message: error?.message ?? 'Couldn’t sync just now.' });
};

const stopForRemoved = (record, { quiet = false } = {}) => {
  writeRecord({ ...record, rev: 0, paused: 'removed' });
  setStatus('removed');
  if (!quiet) toast('Your saved copy was removed from your account, so this device stopped syncing. You can turn it back on in Settings.');
};

/** Take the account's copy onto this device. */
const takeAccountCopy = (data, rev, message) => {
  adopt(data);
  synced({ ...recordFor(currentUser()), rev, dirty: false, paused: null });
  if (message) toast(message);
};

const askWhichCopy = (data, rev) => {
  conflict = { data, rev };
  setStatus('ask');
  openChooser();
};

/** Send this device's copy up on top of revision `rev`. */
const push = async (record, rev = record.rev) => {
  const startedAt = changes;
  const result = await rpc('padhai_push', { p_data: S, p_rev: rev });
  // The saved copy was removed while this push was on its way: stay stopped
  if (recordFor(currentUser()).paused) return setStatus('removed');
  const outcome = afterPush(result, S);
  if (outcome === 'saved' || outcome === 'link') {
    // A change made while this push was on its way still needs sending
    const dirty = changes !== startedAt;
    synced({ ...recordFor(currentUser()), rev: result.rev, dirty, paused: null });
    if (dirty) schedulePush();
  } else if (outcome === 'removed') stopForRemoved(record);
  else askWhichCopy(result.data, result.rev);
  return undefined;
};

const syncOnce = async () => {
  const user = currentUser();
  if (!cloudReady() || !user) return setStatus('off');
  const record = recordFor(user);
  if (record.paused) return setStatus('removed');
  if (conflict) return setStatus('ask');
  if (navigator.onLine === false) return setStatus('offline');
  setStatus('syncing');
  try {
    const remote = await rpc('padhai_pull', { p_rev: record.rev });
    // Signed out while the request was out: leave everything as it is
    if (currentUser()?.id !== user.id) return undefined;
    // The student may have changed something, or removed the saved copy, while the request
    // was out. Decide from the record as it is now, so that change isn't lost.
    const latest = recordFor(user);
    if (latest.rev !== record.rev && !latest.paused) {
      again = true;
      return undefined;
    }
    const firstTime = latest.rev === 0;
    switch (decide(latest, remote, S)) {
      case 'nothing':
        return synced(latest);
      case 'push':
        return await push(latest);
      case 'pull':
        return takeAccountCopy(remote.data, remote.rev, firstTime ? 'Your subjects, marks and tasks from your account are on this device now.' : 'Updated with changes from your other device.');
      case 'link':
        return synced({ ...latest, rev: remote.rev, dirty: false });
      case 'ask':
        return askWhichCopy(remote.data, remote.rev);
      case 'removed':
        return stopForRemoved(latest);
      default:
        return setStatus('removed');
    }
  } catch (error) {
    return failed(error);
  }
};

/** Sync now. Calls made while a sync is running wait for it and then run once more. */
export const syncNow = () => {
  clearTimeout(pushTimer);
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await syncOnce();
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
};

const schedulePush = () => {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(syncNow, PUSH_DELAY_MS);
};

/* ---------- the student's choices ---------- */

/** "Keep this device's copy": it replaces the account's copy. */
const keepDevice = async () => {
  const chosen = conflict;
  conflict = null;
  setStatus('syncing');
  try {
    await push({ ...recordFor(currentUser()), dirty: true }, chosen.rev);
    if (current.status === 'synced') toast('Kept this device’s copy. Your account has it now.');
  } catch (error) {
    conflict = chosen;
    failed(error);
  }
};

/** "Use the account's copy": it replaces this device's copy, with Undo. */
const keepAccount = () => {
  const chosen = conflict;
  conflict = null;
  const before = JSON.stringify(S);
  writeStored(BEFORE_KEY, before);
  takeAccountCopy(chosen.data, chosen.rev);
  toast('Using your account’s copy on this device.', {
    undo: () => {
      // Undo: bring this device's copy back, and make it the account's copy
      adopt(JSON.parse(before));
      conflict = { data: chosen.data, rev: chosen.rev };
      keepDevice();
    },
  });
};

const copyChoice = (value, label, state, when) => {
  const counts = summary(state);
  return `
    <label class="choice copy-choice" for="keep-${value}">
      <input type="radio" id="keep-${value}" name="keep" value="${value}">
      <span class="copy-text">
        <span class="copy-name">${esc(label)}</span>
        <span class="copy-counts" data-testid="copy-${value}">${esc(summaryText(counts))}${counts.example ? ' (example data)' : ''}</span>
        <span class="copy-when">${esc(when(counts.updatedAt))}</span>
      </span>
    </label>`;
};

/** "Which copy should we keep?" Cancel leaves the choice for later (Settings has a button). */
export const openChooser = () => {
  if (!conflict || document.getElementById('copy-chooser')) return;
  dialog({
    title: 'Which copy should we keep?',
    submitLabel: 'Keep this copy',
    body: `
      <div id="copy-chooser" class="copy-chooser">
        <p class="section-note dialog-note">This device and your account both changed since they last synced. Padhai doesn’t mix them, so choose one. The other copy is replaced.</p>
        <fieldset class="field">
          <legend>Keep</legend>
          ${copyChoice('device', 'This device’s copy', S, at => (at ? `Last changed ${whenText(at)}` : 'Not changed yet'))}
          ${copyChoice('account', 'Your account’s copy', conflict.data, at => (at ? `Saved ${whenText(at)}, maybe from another device` : 'Saved from another device'))}
          <p class="field-error" id="keep-device-error" hidden></p>
        </fieldset>
      </div>`,
    onSubmit: form => {
      const choice = form.elements.keep.value;
      if (!choice) {
        const box = form.querySelector('#keep-device-error');
        box.textContent = 'Choose one of the two copies, or press Cancel to decide later.';
        box.hidden = false;
        form.querySelector('#keep-device').focus();
        return false;
      }
      if (!conflict) return true;
      if (choice === 'device') keepDevice();
      else keepAccount();
      return true;
    },
  });
};

/* ---------- Settings actions ---------- */

/** "Remove my saved copy from the account": this device keeps its data and stops syncing. */
export const removeAccountCopy = async () => {
  await rpc('padhai_unsave');
  conflict = null;
  stopForRemoved(recordFor(currentUser()), { quiet: true });
};

/** "Save this device's copy to my account": syncing starts again from this device. */
export const resumeSync = () => {
  writeRecord({ ...freshRecord(currentUser().id), dirty: true });
  return syncNow();
};

/** Signing out: forget this device's sync record. With removeData, also empty the device. */
export const forgetDevice = ({ removeData = false } = {}) => {
  clearTimeout(pushTimer);
  conflict = null;
  writeStored(SYNC_KEY, null);
  writeStored(BEFORE_KEY, null);
  if (removeData) adopt(migrate({}));
  current = { status: 'off', message: '', syncedAt: null };
  const box = document.getElementById('save-status');
  if (box) {
    box.textContent = 'Saved';
    box.title = 'Everything is saved on this device';
    box.classList.remove('is-error');
  }
};

/** Call once at start-up, after initAccount(). */
export const initSync = () => {
  onSave(ok => {
    const user = currentUser();
    if (!ok || !user || !cloudReady()) return;
    changes += 1;
    const record = recordFor(user);
    writeRecord({ ...record, dirty: true });
    if (record.paused) return setStatus('removed');
    if (conflict) return setStatus('ask');
    if (navigator.onLine === false) return setStatus('offline');
    setStatus('syncing');
    schedulePush();
  });
  window.addEventListener('padhai:auth', () => {
    if (currentUser()) syncNow();
    else {
      conflict = null;
      current = { status: 'off', message: '', syncedAt: null };
    }
  });
  window.addEventListener('online', () => syncNow());
  window.addEventListener('offline', () => currentUser() && setStatus('offline'));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && currentUser()) syncNow();
  });
  if (currentUser()) syncNow();
};
