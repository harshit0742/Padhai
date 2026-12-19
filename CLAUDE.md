# Padhai

Padhai is a calm "student OS" built by Harshit Jaiswal, a first-year Computer Engineering student at TCET Mumbai who also studies the IIT Madras BS online. It holds subjects and syllabus, marks under each college's own marking scheme, the marks still needed for a target, tasks, a timetable, focus tools, and friends and study groups for accountability. He and his friends will use it every day.

This is **v2, rebuilt from scratch**, one phase at a time.

- What Padhai is: `docs/SPEC.md`
- What to build next and in what order: `docs/PLAN.md` (each phase is marked done when finished)
- Themes and visual rules: `design/themes.css`, `design/themes.json`, and the `padhai-design-system` skill

## Commands

```bash
npm install                 # once: Playwright and the test tools
npx playwright install chromium
npm run serve               # http://localhost:8300
npm test                    # unit tests (node --test) + browser tests (Playwright)
npx playwright test tests/e2e/marks.spec.js   # one file
```

## Golden rules

1. **No framework, no build step.** Plain HTML, CSS and JavaScript ES modules that the browser loads directly. npm is only for tests. Ask before adding any dependency to the app.
2. **One feature, one module.** New code goes in a new file under `js/pages/` or `js/features/`. Don't grow `app.js` into a dumping ground.
3. **Finish every task with `npm test` passing**, and add or extend tests for each feature or fix. Report results honestly. A failing test is never "probably fine".
4. **Escape all outside text** (user input, Supabase, Google, imported files) with `esc()` from `js/ui.js` before it goes into HTML.
5. **No secrets in the repo.** Only the Supabase *publishable* key and the Google OAuth *Client ID* may appear (in `js/config.js`). The Supabase secret key and database password never go in code, chat or commits.
6. **Saved data must survive updates.** Change the data shape only through a numbered migration in `js/store.js` (see the `padhai-data-migration` skill).
7. **Use theme variables for every colour.** Check every screen at 360, 390, 720, 1280 and 1920 px, in Dusk Copper (dark) and Plum & Cream (light), with no sideways scrolling.
8. **Ask before** changing `supabase/schema.sql`, the sync code, or anything that could delete user data.

## Lessons from v1 (don't repeat these)

- Build a local date with the app's own `today()`/`ymd()` helpers, never `new Date().toISOString().slice(0,10)`, which gives yesterday's date before 5:30 am in India.
- Keep pure logic (marks maths, date maths, .ics parsing) in modules with no DOM access, so it's easy to unit-test.
- Tests open the app at `http://localhost:8300`, never `file://`, because localStorage isn't reliable there.
- Put the reminder card and toasts where they can't cover buttons on a 360 px phone.
- Show example data to first-time visitors and say clearly that it's example data, with a "Start with my own" button.
- Every outside service (Supabase, Google) is mocked in tests, and tests must not depend on today's weekday.

## Writing and design

- Copy is plain, warm, sentence-case English. Buttons say what happens ("Add class"), and the toast repeats the verb ("Added"). Errors say what went wrong and how to fix it.
- There is one primary button per page. Motion only answers an action, and `prefers-reduced-motion` is respected.
- Read the `padhai-design-system` skill before building or restyling any screen.

## Working style

- Harshit is learning as he builds. Explain any non-obvious choice in two or three plain sentences.
- For a phase or any change bigger than a small fix, write a short plan first and wait for his OK.
- Work in small, complete steps: module → test → `npm test` → commit message suggestion.
- Use the skills in `.claude/skills/`: `/padhai-phase`, `/padhai-new-feature`, `/padhai-fix-bug`, `/padhai-design-system`, `/padhai-data-migration`, `/padhai-supabase-change`, `/padhai-release`.
