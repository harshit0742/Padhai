---
name: padhai-data-migration
description: Change the shape of Padhai's saved data safely with a numbered migration in js/store.js, so old saves, backups and other devices keep working. Use whenever a change adds, renames, moves or removes a saved field, or changes a saved default.
---

# Change Padhai's saved data safely

Students' marks and syllabus live in `localStorage['padhai-v2']` and, when signed in, in the synced account copy. A bad migration can wipe a semester of data.

## How migrations work
- The saved object has a `version` number. `js/store.js` keeps an ordered list:

  ```js
  export const migrations = [
    /* 1 */ s => { s.subjects ??= []; s.terms ??= []; },
    /* 2 */ s => { for (const t of s.tasks ?? []) t.repeat ??= null; },
    // add new ones at the end, never edit old ones
  ];
  ```
- `load()` runs every migration whose number is above `s.version`, then sets `s.version = migrations.length`. The same runs after sync and after restoring a backup.

## Rules
1. **Only add, never rewrite history.** Append a new migration, and never change or reorder an old one.
2. **Defaults, not deletions.** New fields get a default. To rename a field, copy the old value to the new field and keep the old one for at least one release.
3. **Device-only vs synced.** Things about this device (tokens, caches, UI state, Google events) go in their own `padhai-v2-<name>` key, never in the synced state.
4. **Bounded size.** Cap lists that can grow forever (events, logs, journal) and trim old items.
5. **Sample data:** update the example data so new users see the feature.

## Test checklist (in `tests/unit/migrations.test.js`)
- [ ] An object at the previous version upgrades correctly.
- [ ] A **version-1** object upgrades all the way.
- [ ] Running `load()` twice changes nothing the second time.
- [ ] Backup → restore keeps the new data.
- [ ] If sync is built, an e2e check that the new field survives sync between two devices.
