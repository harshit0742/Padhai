/* ---------- sync: deciding what to do when this device and the account meet ---------- */
// Pure logic with no DOM or network access, unit-tested in tests/unit/sync.test.js.
//
// The account keeps one copy of the save with a revision number (rev) that goes up by one on
// every save. This device remembers, in its sync record (padhai-v2-sync, never synced itself):
//   userId  – whose account the record is about (another account signing in starts fresh)
//   rev     – the account revision this device's data last matched; 0 = not linked yet
//   dirty   – this device has changes the account hasn't got yet
//   paused  – 'removed' when the account copy was removed, so this device doesn't quietly
//             bring it back; null otherwise
// Padhai never merges two copies. When both changed, the student chooses one.

export const SYNC_KEY = 'padhai-v2-sync';

export const freshRecord = userId => ({ userId, rev: 0, dirty: false, paused: null });

/** The sync record for this user, or a fresh one (damaged, missing, or another account's). */
export const readRecord = (raw, userId) => {
  try {
    const record = JSON.parse(raw);
    if (record?.userId !== userId || !Number.isInteger(record.rev) || record.rev < 0) return freshRecord(userId);
    return { userId, rev: record.rev, dirty: record.dirty === true, paused: record.paused === 'removed' ? 'removed' : null };
  } catch {
    return freshRecord(userId);
  }
};

const LISTS = ['subjects', 'tasks', 'notes', 'cards', 'res', 'books', 'habits', 'focus', 'slots'];

/** Nothing of the student's own here yet: untouched example data, or an empty app. */
export const isBlank = state =>
  state?.example === true || (LISTS.every(key => !(state?.[key]?.length > 0)) && !Object.keys(state?.journal ?? {}).length);

// The same data, whatever order the keys are in (the account's database sorts them) and
// whenever it was saved (updatedAt only says when)
const canonical = (value, top = true) => {
  if (Array.isArray(value)) return value.map(item => canonical(item, false));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .filter(key => !(top && key === 'updatedAt'))
        .sort()
        .map(key => [key, canonical(value[key], false)]),
    );
  }
  return value;
};

export const sameData = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

/**
 * What to do after asking the account for its copy.
 *   record – this device's sync record
 *   remote – padhai_pull's answer: { rev, data? } (data is left out when rev is the one asked for)
 *   local  – this device's state
 * Returns one of:
 *   'nothing'  – already the same
 *   'push'     – send this device's copy up
 *   'pull'     – take the account's copy (this device has nothing it would lose)
 *   'link'     – the copies are already identical: just remember the account's rev
 *   'ask'      – both have their own changes: the student chooses
 *   'removed'  – the account copy was removed elsewhere: stop, and say so
 *   'paused'   – syncing is paused on this device until the student turns it back on
 */
export const decide = (record, remote, local) => {
  if (record.paused) return 'paused';
  const linked = record.rev > 0;
  if (!remote.rev) return linked ? 'removed' : 'push';
  if (!linked) {
    if (remote.data && sameData(remote.data, local)) return 'link';
    return isBlank(local) ? 'pull' : 'ask';
  }
  if (remote.rev === record.rev) return record.dirty ? 'push' : 'nothing';
  // The account has a newer copy than this device last saw
  if (!record.dirty) return 'pull';
  if (remote.data && sameData(remote.data, local)) return 'link';
  return 'ask';
};

/**
 * What to do with padhai_push's answer.
 *   { ok: true, rev }                  → 'saved'
 *   { ok: false, removed: true }       → 'removed'
 *   { ok: false, rev, data } identical → 'link'
 *   { ok: false, rev, data } different → 'ask'
 */
export const afterPush = (result, local) => {
  if (result?.ok) return 'saved';
  if (result?.removed || !result?.rev) return 'removed';
  return result.data && sameData(result.data, local) ? 'link' : 'ask';
};

/** A few counts that tell two copies apart in "Which copy should we keep?". */
export const summary = state => {
  const topics = (state?.subjects ?? []).flatMap(subject => (subject.chapters ?? []).flatMap(chapter => chapter.topics ?? []));
  const marks = (state?.subjects ?? []).reduce((sum, subject) => sum + Object.values(subject.scores ?? {}).filter(value => typeof value === 'number').length, 0);
  return {
    subjects: state?.subjects?.length ?? 0,
    topicsDone: topics.filter(topic => topic.status === 'done').length,
    tasks: state?.tasks?.length ?? 0,
    marks,
    notes: (state?.notes?.length ?? 0) + (state?.cards?.length ?? 0),
    updatedAt: typeof state?.updatedAt === 'string' ? state.updatedAt : null,
    example: state?.example === true,
  };
};

const plural = (count, word, words = `${word}s`) => `${count} ${count === 1 ? word : words}`;

/** '5 subjects · 11 topics done · 8 tasks · 6 marks · 3 notes and cards' */
export const summaryText = counts =>
  [
    plural(counts.subjects, 'subject'),
    `${plural(counts.topicsDone, 'topic')} done`,
    plural(counts.tasks, 'task'),
    plural(counts.marks, 'mark'),
    counts.notes ? `${counts.notes} ${counts.notes === 1 ? 'note or card' : 'notes and cards'}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
