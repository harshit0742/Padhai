---
name: padhai-new-feature
description: Add a feature to Padhai that isn't a whole roadmap phase (for example attendance tracker, SGPA calculator, exam countdown, a new setting) — plan, own module, help text, migration, tests. Use when Harshit asks to add or make a feature in Padhai outside /padhai-phase.
argument-hint: "<what the feature should do>"
---

# Add a feature to Padhai

Feature: $ARGUMENTS

1. **Plan (5–10 lines, then wait for OK if it changes saved data or a page layout):**
   - what the student can now do, in one sentence from their side;
   - where it lives (new page, section of a page, or dialog) and its single primary button;
   - new saved data (or a device-only key for things that shouldn't sync);
   - the empty state text;
   - how it looks at 360 px.
   Check `docs/PLAN.md` and say if it fits a later phase better.
2. **Build** in `js/features/<feature>.js` or `js/pages/<page>.js`. Register it with the router or the page that hosts it. All writes go through `edit()`, all outside text goes through `esc()`, all colours come from theme variables. Saved data changes follow `padhai-data-migration`.
3. **Explain it in the app:** a one-line help strip on its page, a section in the Help manual, and a line in "What's new". Add a search (Ctrl K) entry if people will look for it.
4. **Test:** unit tests for any logic, and an e2e spec covering the happy path, empty state, edit, delete with Undo, reload, and 360 px with no overflow. Run `npm test`.
5. **Report:** what changed (3–5 bullets), the test results, and anything left for later. Explain one non-obvious choice in plain words.
