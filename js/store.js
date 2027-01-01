/* ---------- store: the saved state S, migrations, save, edit and undo ---------- */
// Everything the student saves lives in one object, S, stored as JSON under
// localStorage['padhai-v2']. Change it only through edit(), which saves it,
// tells the page to redraw and keeps a copy for Undo.
import { toast } from './ui.js';
import { presetSchemes } from './marks.js';
import { today } from './dates.js';
import { fileAway, readTrash, vanished } from './trash.js';
import { readOrder } from './order.js';
import { readRemind } from './tasks.js';
import { readFrom } from './template-updates.js';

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
  /* 6 */ state => {
    // IIT Madras changed its grading formulas. Update the two preset schemes only where the
    // formula is still exactly the old preset, so a formula the student edited is never touched.
    const updates = {
      'iitm-foundation': ['0.1*GAA + max(0.6*F + 0.2*max(Qz1, Qz2), 0.4*F + 0.2*Qz1 + 0.3*Qz2)', 'max(0.6*F + 0.3*max(Qz1, Qz2), 0.45*F + 0.25*Qz1 + 0.3*Qz2)'],
      'iitm-python': ['0.1*GAA + 0.15*Qz1 + 0.4*F + 0.35*max(PE1, PE2)', '0.15*Qz1 + 0.4*F + 0.25*max(PE1, PE2) + 0.2*min(PE1, PE2)'],
    };
    const oldNote = "Check this formula against your course's grading document: IIT Madras changes them between terms.";
    for (const scheme of state.schemes ?? []) {
      const update = updates[scheme?.id];
      if (!update || scheme.formula !== update[0]) continue;
      scheme.formula = update[1];
      if (scheme.note === oldNote) scheme.note = presetSchemes().find(preset => preset.id === scheme.id)?.note ?? oldNote;
    }
  },
  /* 7 */ state => {
    // Study tools: the focus log (newest 3000 sessions), habits with the dates they were done,
    // the journal by date (the student's own writing, never trimmed) and timer lengths.
    const isRecord = item => item && typeof item === 'object' && typeof item.id === 'string';
    const isDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
    state.focus = Array.isArray(state.focus) ? state.focus.filter(entry => isRecord(entry) && isDate(entry.date) && Number.isFinite(entry.minutes)).slice(-3000) : [];
    state.habits = Array.isArray(state.habits)
      ? state.habits.filter(isRecord).map(habit => ({ ...habit, name: String(habit.name ?? ''), done: Array.isArray(habit.done) ? habit.done.filter(isDate) : [] }))
      : [];
    const journal = state.journal && typeof state.journal === 'object' && !Array.isArray(state.journal) ? state.journal : {};
    state.journal = Object.fromEntries(Object.entries(journal).filter(([date, entry]) => isDate(date) && entry && typeof entry === 'object'));
    const focus = state.prefs.focus && typeof state.prefs.focus === 'object' ? state.prefs.focus : {};
    state.prefs.focus = { study: 25, break: 5, chime: true, ...focus };
  },
  /* 8 */ state => {
    // Study material: flashcards, notes, resources (links) and books. Only records with an id
    // are kept; cards get a box and due date if missing, and a link that isn't http(s) is dropped.
    const isRecord = item => item && typeof item === 'object' && typeof item.id === 'string';
    const list = value => (Array.isArray(value) ? value.filter(isRecord) : []);
    state.cards = list(state.cards).map(card => ({
      ...card,
      front: String(card.front ?? ''),
      back: String(card.back ?? ''),
      box: Number.isInteger(card.box) && card.box >= 0 && card.box <= 5 ? card.box : 0,
      due: typeof card.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(card.due) ? card.due : '2000-01-01',
    }));
    state.notes = list(state.notes).map(note => ({ ...note, title: String(note.title ?? ''), body: String(note.body ?? '') }));
    state.res = list(state.res).filter(item => /^https?:\/\//i.test(String(item.url ?? '')));
    state.books = list(state.books).map(book => ({ ...book, title: String(book.title ?? ''), status: ['reading', 'want', 'done'].includes(book.status) ? book.status : 'want' }));
  },
  /* 9 */ state => {
    // When a topic was marked Completed, or a chapter ticked, for Reports. Topics finished
    // before this version have no date: they count in the term, but in no particular week.
    const isDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
    for (const subject of state.subjects) {
      for (const chapter of subject.chapters ?? []) {
        chapter.doneAt = chapter.done && isDate(chapter.doneAt) ? chapter.doneAt : null;
        for (const topic of chapter.topics ?? []) topic.doneAt = topic.status === 'done' && isDate(topic.doneAt) ? topic.doneAt : null;
      }
    }
  },
  /* 10 */ state => {
    // Who may see each kind of data on the friends side. Saved with the rest, so every device
    // shares the same way. Nothing is shared until the student chooses: all start as Only me.
    const choices = ['me', 'friends', 'everyone'];
    const old = state.prefs.share && typeof state.prefs.share === 'object' ? state.prefs.share : {};
    state.prefs.share = Object.fromEntries(['progress', 'streak', 'tasks', 'exams', 'marks'].map(key => [key, choices.includes(old[key]) ? old[key] : 'me']));
  },
  /* 11 */ state => {
    // The banner picture at the top of each page, and whether the sidebar is folded to icons.
    // slim null means "decide by the window width" (folded below 1100 px).
    const banners = ['plain', 'desk', 'rain', 'night', 'lib', 'own'];
    state.prefs.banner = banners.includes(state.prefs.banner) ? state.prefs.banner : 'plain';
    state.prefs.slim = typeof state.prefs.slim === 'boolean' ? state.prefs.slim : null;
  },
  /* 12 */ state => {
    // From v1: how far into each book you are (page of pages, pages unknown = null),
    // the text size (s, m, l or xl) and the slow light that drifts across the banner.
    state.books = (state.books ?? []).map(book => {
      const pages = Number.isInteger(book.pages) && book.pages > 0 ? book.pages : null;
      const page = Number.isFinite(book.page) && book.page > 0 ? Math.round(book.page) : 0;
      return { ...book, pages, page: pages ? Math.min(page, pages) : page };
    });
    state.prefs.textSize = ['s', 'm', 'l', 'xl'].includes(state.prefs.textSize) ? state.prefs.textSize : 'm';
    state.prefs.ambient = state.prefs.ambient === true;
  },
  /* 13 */ state => {
    // From v1: Recently deleted. Deleted items wait here for 30 days (see js/trash.js).
    state.trash = readTrash(state.trash);
  },
  /* 14 */ state => {
    // From v1: drag to reorder. A task keeps the place you dragged it to (1, 2, 3…);
    // null means it follows the automatic order, as every task did before.
    state.tasks = (state.tasks ?? []).map(task => (task && typeof task === 'object' ? { ...task, order: readOrder(task.order) } : task));
  },
  /* 15 */ state => {
    // Phase 8: a task's reminder time is now shown and used. Every task gets `remind`:
    // 'HH:MM' on its day, or null (no reminder), the same as tasks made since Phase 3.
    state.tasks = (state.tasks ?? []).map(task => (task && typeof task === 'object' ? { ...task, remind: readRemind(task.remind) } : task));
  },
  /* 16 */ state => {
    // The focus length can have seconds: `studySec` (0 to 59) on top of `study` minutes.
    // Also from here on a subject's `credits` can be null, meaning none were entered
    // (0 still means "doesn't count"). Subjects saved before this keep their credits.
    const focus = state.prefs.focus && typeof state.prefs.focus === 'object' ? state.prefs.focus : {};
    state.prefs.focus = { ...focus, studySec: Number.isInteger(focus.studySec) && focus.studySec >= 0 && focus.studySec <= 59 ? focus.studySec : 0 };
  },
  /* 17 */ state => {
    // A subject remembers which template it came from, so Padhai can offer what's new in it
    // (see js/template-updates.js). Null for subjects made by hand or added before this.
    state.subjects = (state.subjects ?? []).map(subject => (subject && typeof subject === 'object' ? { ...subject, from: readFrom(subject.from) } : subject));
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

/**
 * Take in a whole state from elsewhere (the account's copy, or a fresh start) and save it.
 * Unlike edit(), it keeps the copy's own updatedAt, clears Undo (it would cross copies), and
 * doesn't tell onSave listeners, so sync doesn't count it as a change made on this device.
 */
export const adopt = (state, storage = globalThis.localStorage) => {
  S = migrate(structuredClone(state));
  undoStack.length = 0;
  let ok = true;
  try {
    storage.setItem(KEY, JSON.stringify(S));
  } catch {
    ok = false;
    toast("Padhai couldn't save: this browser's storage is full or blocked. Back up your data, then remove large photos.");
  }
  notify();
  return ok;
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
  const before = structuredClone(S);
  undoStack.push(before);
  if (undoStack.length > UNDO_LIMIT) undoStack.shift();
  change(S);
  // A deletion ("Deleted Unit 2") files what vanished in Recently deleted. Clear everything,
  // Restore and Start with my own use other words, so they don't flood it.
  if (/^Deleted /.test(undoLabel ?? '')) {
    const day = today();
    S.trash = fileAway(S.trash, vanished(before, S, day, newId), day);
  }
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
