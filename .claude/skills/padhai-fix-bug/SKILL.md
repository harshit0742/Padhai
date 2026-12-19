---
name: padhai-fix-bug
description: Find and fix a bug in Padhai by reproducing it in a failing test first, then fixing the cause and proving it. Use when something in Padhai is broken, looks wrong, shows an error, or doesn't work on a phone or laptop.
argument-hint: "<what goes wrong, where, on which device or width>"
---

# Fix a Padhai bug

Bug: $ARGUMENTS

1. **Reproduce:** write the smallest test that shows the bug (a unit test if it's logic, otherwise a Playwright spec at the reported width and theme). Run it and confirm it fails. If you can't reproduce it, ask for exact steps, device, width and theme.
2. **Find the cause, not the symptom.** Usual suspects:
   - a local date built with `toISOString()`;
   - unescaped text;
   - a write that skipped `edit()`, so it was never saved;
   - an old save missing a field (fix it with a migration, not a guard in the reader);
   - an event listener added twice after re-render;
   - the reminder card or a toast covering a button on small screens;
   - a network failure that isn't caught.
3. **Fix it** with the smallest clear change in the right module.
4. **Prove it:** the new test passes and `npm test` is fully green.
5. **Explain** simply: what was wrong, why, what changed (file and function), and how the test stops it coming back.
