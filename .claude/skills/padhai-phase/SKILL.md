---
name: padhai-phase
description: Build one whole phase of the Padhai v2 rebuild from docs/PLAN.md — plan, approval, modules, tests, screenshots, and marking the phase done. Use when Harshit says "/padhai-phase N", "start phase N", "next phase" or "build the next part of Padhai".
argument-hint: "<phase number> [extra notes]"
---

# Build a Padhai phase

Phase and notes: $ARGUMENTS
(If no number is given, take the first phase in `docs/PLAN.md` not marked ✓.)

## 1. Understand
- Read that phase in `docs/PLAN.md`, the matching sections of `docs/SPEC.md`, `CLAUDE.md`, and `js/CLAUDE.md`.
- Look at what already exists (`git log --oneline -15`, the `js/` tree) so you build on it rather than duplicating it.
- Confirm that earlier phases are marked ✓. If one isn't, say so and ask whether to continue.

## 2. Plan, then stop
Write a plan of at most about 20 lines:
- what the student will be able to do at the end, in their words;
- the modules you'll create or change (with paths);
- new saved data and its migration number;
- the tests you'll add (unit and e2e);
- anything Harshit must do himself (for example Supabase SQL Editor, Google Cloud), and any open question.

**Wait for Harshit's OK before writing code.** Large phases (2, 5, 7) can be split into two or three steps, each ending green.

## 3. Build
- Follow `js/CLAUDE.md` (one module per feature, pages render from state, writes go through `edit()`).
- Read the `padhai-design-system` skill before any UI work, and the `padhai-data-migration` skill before changing saved data. For backend work, use `padhai-supabase-change`.
- Use realistic sample data so screens look real: the general example in `js/features/example.js`, and `tests/engineering-state.js` in tests.

## 4. Test and look
- Add tests in `tests/unit/` and `tests/e2e/`, then run `npm test` until it's fully green.
- Take screenshots at 390 px and 1280 px in Dusk Copper and Plum & Cream into `tests/out/`. Look at them and fix anything off: alignment, overflow, contrast, or empty states.

## 5. Close the phase
- In `docs/PLAN.md`, mark the phase ✓ with the date and a one-line note of anything deferred.
- Update the module map in `js/CLAUDE.md` if you added modules.
- Report to Harshit:
  - what he can try now (3–5 bullets);
  - the test results;
  - the setup steps he must do himself;
  - one thing worth learning from this phase, explained simply;
  - a suggested commit message (`Phase N: ...`).
