/* ---------- backup: a file of everything, and reading one back ----------
   Pure logic with no DOM access, unit-tested in tests/unit/backup.test.js.
   A backup goes through the same numbered migrations as a normal save, so an old file still works. */
import { migrate } from './store.js';

export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

/** The backup file for this state: { name: 'padhai-backup-2026-12-22.json', text }. `day` is today's date string. */
export const backupFile = (state, day) => ({
  name: `padhai-backup-${day}.json`,
  text: JSON.stringify({ app: 'padhai', kind: 'backup', savedOn: day, data: state }, null, 2),
});

/**
 * Read a backup file's text. Returns { state } (already migrated) or { error } with a sentence
 * saying what went wrong and what to do. Accepts our backup wrapper or a bare saved state.
 */
export const readBackup = text => {
  if (typeof text !== 'string' || !text.trim()) return { error: 'That file is empty. Pick a Padhai backup file, which ends in .json.' };
  if (text.length > MAX_BACKUP_BYTES) return { error: 'That file is too big to be a Padhai backup. Pick the .json file Back up saved.' };
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { error: 'That file isn’t a Padhai backup. Pick the .json file Back up saved.' };
  }
  const data = parsed && parsed.app === 'padhai' && parsed.kind === 'backup' ? parsed.data : parsed;
  const looksRight = data && typeof data === 'object' && !Array.isArray(data) && data.prefs && typeof data.prefs === 'object' && (Number.isInteger(data.version) || Array.isArray(data.subjects) || Array.isArray(data.terms));
  if (!looksRight) return { error: 'That file isn’t a Padhai backup. Pick the .json file Back up saved.' };
  return { state: migrate(structuredClone(data)) };
};

/** One line about what a backup holds, for the "Restore this backup?" question. */
export const backupSummary = state => {
  const count = (list, word) => `${list?.length ?? 0} ${word}${list?.length === 1 ? '' : 's'}`;
  return `${count(state.subjects, 'subject')}, ${count(state.tasks, 'task')}, ${count(state.notes, 'note')} and ${count(state.cards, 'flashcard')}`;
};

/** A fresh start that keeps only how Padhai looks on this device (theme, banner, sidebar, text size). */
export const clearedState = state => {
  const fresh = migrate({});
  for (const key of ['theme', 'banner', 'slim', 'textSize', 'ambient']) {
    if (state.prefs?.[key] !== undefined) fresh.prefs[key] = state.prefs[key];
  }
  fresh.example = false;
  return migrate(fresh);
};
