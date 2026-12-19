/* ---------- store: the saved state S, migrations, save, edit and undo ---------- */
// Everything the student saves lives in one object, S, stored as JSON under
// localStorage['padhai-v2']. Change it only through edit(), which saves it,
// tells the page to redraw and keeps a copy for Undo.
import { toast } from './ui.js';

export const KEY = 'padhai-v2';

// Each migration upgrades a save by one version. Add new ones at the end and never
// edit or reorder old ones (see the padhai-data-migration skill).
export const migrations = [
  /* 1 */ state => {
    if (!state.prefs || typeof state.prefs !== 'object' || Array.isArray(state.prefs)) state.prefs = {};
    state.prefs.theme ??= 'dusk';
  },
];

/** Bring any saved object up to the newest version. Safe to run more than once. */
export const migrate = input => {
  const state = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const from = Number.isInteger(state.version) && state.version > 0 ? state.version : 0;
  for (let index = from; index < migrations.length; index++) migrations[index](state);
  // A save from a newer copy of Padhai keeps its higher version number
  state.version = Math.max(from, migrations.length);
  return state;
};

export let S = migrate({});

const listeners = new Set();
const saveListeners = new Set();
const undoStack = [];
const UNDO_LIMIT = 30;

/** Run `listener` after every change to S. Returns a function that stops it. */
export const subscribe = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Run `listener(ok)` after every save attempt, for the "Saved" status in the top bar. */
export const onSave = listener => {
  saveListeners.add(listener);
  return () => saveListeners.delete(listener);
};

const notify = () => listeners.forEach(listener => listener(S));

/** Read the save from this device. A damaged save is kept aside under 'padhai-v2-broken', never thrown away. */
export const load = (storage = globalThis.localStorage) => {
  let raw = null;
  try {
    raw = storage.getItem(KEY);
  } catch {
    // Storage can be blocked (private mode, strict settings): start with an empty state
  }
  let data = {};
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      try {
        storage.setItem(`${KEY}-broken`, raw);
      } catch {
        // Nothing more we can do; the original text is still under KEY until the next save
      }
    }
  }
  S = migrate(data);
  return S;
};

/** Write S to this device. Returns true when it worked. */
export const save = (storage = globalThis.localStorage) => {
  S.updatedAt = new Date().toISOString();
  let ok = true;
  try {
    storage.setItem(KEY, JSON.stringify(S));
  } catch {
    ok = false;
    toast("Padhai couldn't save: this browser's storage is full or blocked. Back up your data, then remove large photos.");
  }
  saveListeners.forEach(listener => listener(ok));
  return ok;
};

/**
 * The one way to change saved data: edit(state => { state.prefs.theme = 'plum' }, 'Changed theme').
 * With an undo label, a toast offers Undo.
 */
export const edit = (change, undoLabel) => {
  undoStack.push(structuredClone(S));
  if (undoStack.length > UNDO_LIMIT) undoStack.shift();
  change(S);
  save();
  notify();
  if (undoLabel) toast(undoLabel, { undo });
};

/** Put back the state from before the last edit. */
export const undo = () => {
  const previous = undoStack.pop();
  if (!previous) return false;
  S = previous;
  save();
  notify();
  return true;
};
