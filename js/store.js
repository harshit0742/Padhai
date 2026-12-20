/* ---------- store: the saved state S, migrations, save, edit and undo ---------- */
// Everything the student saves lives in one object, S, stored as JSON under
// localStorage['padhai-v2']. Change it only through edit(), which saves it,
// tells the page to redraw and keeps a copy for Undo.
import { toast } from './ui.js';
import { presetSchemes } from './marks.js';

export const KEY = 'padhai-v2';

// Each migration upgrades a save by one version. Add new ones at the end and never
// edit or reorder old ones (see the padhai-data-migration skill).
export const migrations = [
  /* 1 */ state => {
    if (!state.prefs || typeof state.prefs !== 'object' || Array.isArray(state.prefs)) state.prefs = {};
    state.prefs.theme ??= 'dusk';
  },
  /* 2 */ state => {
    if (!Array.isArray(state.terms)) state.terms = [];
    if (!Array.isArray(state.subjects)) state.subjects = [];
    // Every save has at least one term, so the term picker always has something to show
    if (!state.terms.length) state.terms.push({ id: 'term-1', name: 'Semester 1', kind: 'pct', target: 75 });
    state.prefs.termId ??= state.terms[0].id;
    state.example ??= false;
  },
  /* 3 */ state => {
    const isPlainObject = value => value && typeof value === 'object' && !Array.isArray(value);
    if (!Array.isArray(state.schemes) || !state.schemes.length) state.schemes = presetSchemes();
    const schemeIds = new Set(state.schemes.map(scheme => scheme.id));
    for (const subject of state.subjects) {
      if (!isPlainObject(subject.scores)) subject.scores = {};
      if (!isPlainObject(subject.scoreDates)) subject.scoreDates = {};
      if (!schemeIds.has(subject.schemeId)) subject.schemeId = schemeIds.has('eng-theory') ? 'eng-theory' : state.schemes[0].id;
    }
    state.prefs.hideScores ??= false;
  },
  /* 4 */ state => {
    state.tasks = Array.isArray(state.tasks) ? state.tasks.filter(task => task && typeof task === 'object' && typeof task.id === 'string') : [];
    state.prefs.name ??= '';
    const reminders = state.prefs.reminders && typeof state.prefs.reminders === 'object' ? state.prefs.reminders : {};
    state.prefs.reminders = {
      on: reminders.on ?? true,
      days: [1, 3, 7, 14, 30].includes(reminders.days) ? reminders.days : 3,
      kinds: { exams: true, tasks: true, topics: true, ...reminders.kinds },
    };
  },
  /* 5 */ state => {
    // Weekly classes (slots) and events read from calendar files (ev). Events are capped
    // at the newest 1500 so a big imported calendar can't fill up the browser's storage.
    const isRecord = item => item && typeof item === 'object' && typeof item.id === 'string';
    state.slots = Array.isArray(state.slots) ? state.slots.filter(isRecord) : [];
    const events = Array.isArray(state.ev) ? state.ev.filter(event => event && typeof event === 'object' && typeof event.uid === 'string' && typeof event.date === 'string') : [];
    state.ev = events.length > 1500 ? events.sort((a, b) => a.date.localeCompare(b.date)).slice(-1500) : events;
  },
];

/** A short unique id for terms, subjects, chapters and topics. */
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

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
/** True when this device had no save at all when load() last ran (a first visit). */
export let isFirstVisit = false;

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
  isFirstVisit = raw === null;
  S = migrate(data);
  return S;
};

/** Swap in a whole new state without saving it (used for the example data on a first visit). */
export const replace = state => {
  S = migrate(state);
  undoStack.length = 0;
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
