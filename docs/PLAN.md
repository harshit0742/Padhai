# Padhai from scratch: project plan

> Copy of the shared plan doc (https://claude.ai/artifact/HaEHReAtmM8CzJi8oFjyZb). When a phase is finished, add ✓ and the date to its row in the Build phases table, plus a one-line note of anything deferred.

Dec 19, 2026 · @Harshit Jaiswal

## The approach

Padhai v2 is rebuilt from an empty repository by Claude Code, one phase at a time, with tests from the first day. What carries over from v1 is the knowledge, not the code: the product spec, the 11 themes with their exact colours, the design rules, the backend security model, and the lessons from bugs already hit.

| From v1 | In v2 |
| --- | --- |
| Product spec ([Padhai build prompt](https://claude.ai/artifact/38UpQcLYDJeMvEgnY2kaBj)) | Kept as `docs/SPEC.md`, the reference for every phase |
| 11 themes, fonts, subject colours | Kept exactly, ready in `design/themes.css` and `design/themes.json` |
| Design and writing rules | Kept in the `padhai-design-system` skill |
| Supabase privacy model | Kept as rules in `supabase/CLAUDE.md`, SQL rewritten in Phase 6 |
| Lessons from bugs | Written into `CLAUDE.md` so they don’t happen again |
| 250 KB single file built from 24 patched files | Replaced by clean modules, one per feature, from the start |
| Tests added late | Every phase ends with its tests passing |

## Tech stack and repository structure

V2 drops the build step. Browsers load plain JavaScript modules directly, so each feature lives in its own small file, and GitHub Pages serves the folder as it is.

| Part | Choice | Why |
| --- | --- | --- |
| App | HTML, CSS, vanilla JavaScript ES modules | No framework to learn first, nothing to compile, fast on phones |
| Data | `localStorage` with versioned migrations | Works offline with no account |
| Offline and install | Service worker and web app manifest | Opens from the home screen like an app |
| Backend | Supabase over REST, `padhai_*` functions only | Free tier, privacy enforced in the database |
| Tests | Playwright (`@playwright/test`) and `node --test` for the marks maths | One language (JavaScript) for app and tests |
| Hosting and CI | GitHub Pages and GitHub Actions | Free, and every push is tested |

```
Padhai/
  CLAUDE.md                 project rules, read every session
  index.html                app shell (sidebar, top bar, main)
  manifest.webmanifest      install as an app
  sw.js                     offline support
  css/                      themes.css, base.css, components.css
  js/                       app.js (start, router), store.js, ui.js, dates.js, marks.js
    pages/                  one file per page (home.js, subjects.js, ...)
    features/               cross-page features (reminders.js, focus.js, cloud.js, ...)
    CLAUDE.md               module map and code style
  design/                   themes.json + themes.css (your 11 themes)
  supabase/                 schema.sql + CLAUDE.md (privacy rules)
  tests/                    Playwright specs, unit tests, mock Supabase + CLAUDE.md
  docs/                     SPEC.md (what Padhai is) and PLAN.md (this plan)
  .claude/skills/           7 Padhai skills
  .github/workflows/        test on every push
```

## Build phases

There are nine phases, each ending with a working, tested app you could use that day. Run each one with the `/padhai-phase` skill in a fresh Claude Code session. Times assume about an hour a day around classes.

| # | Phase | What ships | Time |
| --- | --- | --- | --- |
| 0 ✓ 2026-12-19 | Foundation | Repo, tests, CI, app shell with sidebar, top bar, router, all 11 themes, Settings → Theme | 3 days |
| 1 ✓ 2026-12-19 | Subjects and syllabus | Terms, subjects, chapters and topics (bulk paste), topic status, progress bars | 4 days |
| 2 ✓ 2026-12-19 | Marks and targets | Marking schemes and presets, marks entry, grades, “marks needed for target”, what-if sliders, Goals page | 1 week |
| 3 ✓ 2026-12-20 | Tasks, calendar, reminders | Day, week and month tasks, repeats, Calendar page, reminder card and bell | 1 week |
| 4 ✓ 2026-12-20 | Timetable | Week view, class grid, .ics import and export, Google Calendar connection | 5 days |
| 5 ✓ 2026-12-20 | Study tools | Focus timer and focus mode, ambient sounds, habits, journal, flashcards, notes, resources, reports | 1 week |
| 6 ✓ 2026-12-20 (deferred: merging two changed copies; the student picks one instead) | Account and sync | Sign in, sync across devices, copy conflict choice, sign out options | 1 week |
| 7 ✓ 2026-12-21 (deferred: nudges and group news in the bell and phone notifications) | Friends and groups | Profiles, friend requests, sharing choices, groups, check-ins, nudges | 1.5 weeks |
| 8 ✓ 2026-12-23 (deferred: push notifications to a closed phone, which needs a push server; drafts for edit windows) | Launch polish | Onboarding, tour, help manual, undo everywhere, install as app, accessibility pass, invite friends | 5 days |

Phase 0 deferred: the animated glassy brand mark and drawn banner scenes (Phase 8 polish), the `dialog()` helper (Phase 1, when the first dialog is needed), and the service worker and manifest (Phase 8). Themes load straight from `design/themes.css` rather than a copy in `css/`, so there is only one place colours live.

Phase 1 deferred: drag-to-reorder (up and down buttons work now, drag comes in Phase 8), Home's progress rings (Phase 3, when Home is built), and each subject's current percentage (Phase 2, with marks). Example data arrived here rather than in Phase 8, so first visits never look empty.

Phase 2 deferred: personal goals (a list of your own goals, Phase 3 with Tasks), typing your own grade rows (waiting on an official college table; the three preset tables and any custom table already saved are kept), and a per-subject trend chart on the subject page (the Goals chart can show one subject). The formula calculator moved into step A because the IIT Madras presets need it.

Phase 4 deferred: a Google Client ID in `js/config.js` (Harshit's Google Cloud setup, see the README; until then the panel explains the calendar-file route), and writing classes into Google Calendar directly (Padhai only reads; the timetable file covers adding classes). Google's sign-in script loads only when Connect is pressed. The week view became a row per day instead of seven columns, which were too narrow in the page width.

Phase 3 deferred: browser notifications and a reminder time on each task (Phase 8, with the service worker), Google and .ics calendar events on the Calendar (Phase 4), and Ctrl K search (Phase 8; done early in the v1 look work, together with Back up / Restore / Clear everything and the text size setting). Home got its progress rings here, and personal goals became this month's goals on the Goals page.

Phase 8 deferred: notifications reach a device only while Padhai is open or installed and the browser is running (a closed phone needs a push server and Web Push keys), and drafts cover new task, exam and note windows, not edits. Phase 8 came in three steps: 8A install and offline, 8B reminder times, device notifications and friends' news in the bell (migration 15), 8C invite links, drafts, What's new and an axe accessibility pass (which also moved small text on a fill from `--acc` to `--pen`, as the light themes' accent was under 4.5:1).

After the phases: templates are planned in `docs/TEMPLATES.md`. Part A (the Templates page, sharing by link or file), Send feedback and Part B (Explore, where anyone signed in can publish) were built on 2027-01-01, and so was Part C (ready-made CBSE, GATE and CA Foundation templates, updates to templates you added, and likes).

The prompt for every phase has the same shape. Change only the number:

```
/padhai-phase 1
```

The skill reads that phase in `docs/PLAN.md` and `docs/SPEC.md`, writes a short plan for you to approve, builds it module by module, and adds tests. It finishes by showing screenshots and suggesting a commit. Approve the plan before it writes code, and look at the screenshots before you commit.

Phase 0 needs one extra line, because the repo is empty:

```
/padhai-phase 0 — the repo is empty except for this starter kit. Set up package.json, Playwright, the app shell and the theme switcher using design/themes.css. Don't build any features yet.
```

## Themes

All 11 current themes carry over unchanged, with Dusk Copper as the default. Every colour in the app comes from ten CSS variables, so switching a theme changes one attribute on the page. The full values (all ten variables per theme, plus the signature extras) are in `design/themes.css` and `design/themes.json`.

| Theme | Mode | Background | Card | Text | Accent |
| --- | --- | --- | --- | --- | --- |
| Dusk Copper (default) | Dark | `#10232A` | `#1A2B32` | `#EFE6DC` | `#B58863` |
| Plum & Cream | Light | `#F1E9DD` | `#FBF7F0` | `#2B1A1F` | `#9C7A55` |
| Slate Glass | Dark | `#26303A` | `#323D47` | `#EEF1F4` | `#C3CED8` |
| Calm Cream | Light | `#FAF7F2` | `#FFFFFF` | `#3B3631` | `#A47551` |
| Sage Garden | Light | `#F3F7F1` | `#FFFFFF` | `#2C372D` | `#6F9272` |
| Ocean Mist | Light | `#F0F6F8` | `#FFFFFF` | `#243740` | `#5C93A8` |
| Lavender Morning | Light | `#F7F5FA` | `#FFFFFF` | `#37313F` | `#9483B3` |
| Rose Tea | Light | `#FBF5F4` | `#FFFFFF` | `#40302F` | `#BE827D` |
| Cocoa Night | Dark | `#1B1816` | `#26211E` | `#EDE6DC` | `#C9A27E` |
| Slate Night | Dark | `#16191D` | `#20252B` | `#E6EAEF` | `#9FB2C8` |
| Forest Night | Dark | `#141A17` | `#1D2521` | `#E4EBE5` | `#9CC2A5` |

An “Automatic” choice follows the device: Dusk Copper at night, Plum & Cream by day.

**Signature look** (Dusk Copper, Plum & Cream, Slate Glass): a darker sidebar (`#0C1B21`, `#3A1A22`, `#1E262E`), gold-gradient serif page titles (silver on Slate Glass), glassy pill buttons with a soft rim, and a faint accent glow behind the page.

**Type:** Cormorant Garamond for page titles, Lora for headings, DM Sans for everything else.

**Subject colours** (six hues, picked per subject) on the signature themes: `#B58863` copper, `#B07A84` rose, `#86A08F` sage, `#7F9BB0` blue, `#CDAA70` gold, `#9A88B4` lilac. Plum & Cream uses deeper versions of the same six.

**Banners:** a plain gradient in the theme’s own colours by default, plus four drawn scenes (Morning desk, Rainy window, Evening lamp, Quiet library) or the student’s own photo.

## Claude Code setup

The starter kit `padhai-v2-starter-kit.zip` holds everything Claude Code needs before the first line of app code. Unzip it into a new, empty `Padhai` repository and commit it as the first commit.

| File | What it teaches Claude |
| --- | --- |
| `CLAUDE.md` | What Padhai is, commands, 8 golden rules, 6 lessons from v1 bugs, writing and design basics, working style |
| `js/CLAUDE.md` | Planned module map (which file does what, and in which phase), code style |
| `supabase/CLAUDE.md` | Security model and privacy rules the backend must keep |
| `tests/CLAUDE.md` | Test folders, rules for reliable tests, the marks worked example |
| `docs/SPEC.md` | The full product description, updated for v2 |
| `docs/PLAN.md` | This plan, where Claude marks each phase done |
| `design/` | `themes.css`, `themes.json` and `preview.html` showing all 11 themes |
| `supabase/reference-v1.sql` | The working v1 backend, as a pattern to learn from |

The seven skills sit in `.claude/skills/`. Run one by typing `/` and its name.

| Skill | Use it for |
| --- | --- |
| `/padhai-phase 3` | Build a whole phase: plan, approval, modules, tests, screenshots, mark done |
| `/padhai-new-feature exam countdown` | A feature outside the phases |
| `/padhai-fix-bug ...` | Reproduce in a failing test, fix, prove |
| `/padhai-design-system` | Themes, type, components, writing and accessibility rules |
| `/padhai-data-migration` | Changing saved data without losing anyone’s marks |
| `/padhai-supabase-change ...` | Backend functions with privacy tests |
| `/padhai-release` | Test, update notes, push, check the live site, draft a WhatsApp message (runs only when you call it) |

The first prompt, after unzipping the kit, opening Claude Code in the folder and installing Node.js 20 or newer:

```
Read CLAUDE.md, docs/PLAN.md and docs/SPEC.md. Explain back to me in simple words what we're building and how phase 0 will work. Don't write code yet.
```

Then run `/padhai-phase 0` and approve its plan.

## Ideas for after launch, and risks

Add these with `/padhai-new-feature` once Phase 8 is done and friends are using Padhai. Effort is S (a day or two), M (about a week) or L (two weeks or more).

| Idea | Why it helps | Effort |
| --- | --- | --- |
| Attendance tracker | Lectures attended per subject against the 75% rule, “you can miss 2 more” | S |
| SGPA and CGPA calculator | Credit-based grade points per semester and the trend across semesters | M |
| Previous-year papers tracker | Tick off which past papers you’ve solved, per subject and year | S |
| Exam countdown and revision plan | Spreads the remaining topics across the days left, harder topics first | M |
| Spaced repetition | Brings flashcards and weak topics back just before you’d forget them | M |
| Study heatmap | A year of focus minutes and topics done, like a GitHub contribution graph | S |
| Shareable progress card | One tap makes an image for a WhatsApp status | S |
| Class codes | One person shares the division timetable and syllabus, others join with a code | M |
| Hinglish option | Interface text in Hinglish | M |
| AI study helper | Flashcards from your notes, “quiz me on Unit 3”, through a Supabase Edge Function so the API key stays on the server | L |

| Risk | What to do |
| --- | --- |
| Rebuilding takes longer than expected | Each phase ends usable, so you can start using Padhai after Phase 3 |
| Supabase free projects pause after a week of low activity | Resume from the dashboard after holidays. Daily use keeps it awake |
| Google app in testing mode: test users only, 7-day reconnect | Fine for friends. Apply for verification only if Padhai grows |
| Exams compete with build time | Plan phases around exam dates, and track this plan in Padhai itself once Phase 3 ships |


## Phase → spec sections

Read these parts of `docs/SPEC.md` for each phase:

| Phase | SPEC.md sections |
| --- | --- |
| 0 Foundation | Technical constraints, Look and feel, Layout and navigation, Data model |
| 1 Subjects and syllabus | Subjects, syllabus, marks and targets (Terms and subjects) |
| 2 Marks and targets | Subjects, syllabus, marks and targets (Marking schemes, Marks and targets) |
| 3 Tasks, calendar, reminders | Tasks, calendar, timetable and reminders (Tasks, Calendar, Reminders) |
| 4 Timetable | Tasks, calendar, timetable and reminders (Timetable, Google Calendar) |
| 5 Study tools | Focus and study tools |
| 6 Account and sync | Account, sync, friends and study groups (Account and sync) |
| 7 Friends and groups | Account, sync, friends and study groups (Friends, Study groups, Privacy rules) |
| 8 Launch polish | Onboarding, help and polish, Quality bar and deliverables |
