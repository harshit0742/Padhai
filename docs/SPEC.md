# Padhai product spec (v2)

> What Padhai is and how it should behave. Every phase in `docs/PLAN.md` builds part of this. When the spec and a later decision in PLAN.md disagree, PLAN.md wins.

## Role and goal

You are a senior product designer and front-end engineer. Build **Padhai**, a calm "student operating system" where a learner keeps all of their studies in one place: their subjects and syllabus, exam marks under their own school's or college's marking scheme, the marks they still need to reach a target, daily to-dos, their weekly timetable, focus sessions, and friends who keep them accountable.

It must feel like a polished product, not a student project. Every screen needs a clear purpose, helpful empty states and plain-English copy. It must work fully offline on one device with no account, and an optional account adds sync across devices plus friends and study groups.

## Who it is for

Padhai is for any learner: at school, at college, preparing for an entrance exam, or learning on their own, sometimes more than one of these at once. They may study alone or with a group of friends, and they use Padhai every day.

It has to solve these problems:

- Marks are spread across internal exams, term work and end-semester exams, each with different weights, so students never know where they stand.
- They can't easily answer "what do I need in the end-sem to get my target?"
- Syllabus progress, deadlines and the timetable live in separate apps.
- Studying alone makes it easy to slack, so friends should see progress and nudge each other, without exposing anything private.
- Deadlines sneak up, so the app has to warn them in good time.

## Technical constraints

- **Plain modules, no build step.** `index.html` loads `js/app.js` as an ES module, and each feature lives in its own file under `js/`. No framework, no bundler, no npm packages in the app itself (npm is only for tests). GitHub Pages serves the repository root as it is.
- **Local first.** Save everything in `localStorage` under `padhai-v2` and save on every change. The app must open and work with no internet. Data shape changes go through versioned migrations in `js/store.js`.
- **Installable.** Provide a web app manifest, icons and a service worker that caches every app file (network first, cache as fallback), so it can be added to a phone's home screen and work offline. Notification clicks open the app.
- **Backend.** Use Supabase over plain REST calls (no SDK) for accounts, sync, friends and groups. Put the project URL and publishable key in `js/config.js`. Never use or ask for the secret key.
- **Database security.** Enable row-level security on every table and revoke direct table access. The browser may only call `SECURITY DEFINER` functions named `padhai_*` that check the signed-in user. `supabase/schema.sql` must be safe to run more than once. `supabase/reference-v1.sql` is the working v1 backend to learn from.
- **Safety.** Escape every piece of user text before putting it into HTML. Cap list sizes and text lengths. Downloads must fail gracefully where they are blocked.

## Look and feel

The mood is a quiet, premium study room: warm metals on deep night tones, generous spacing and soft glass, never loud or gamified.

- **Default theme "Dusk Copper" (dark).** Deep navy-slate background, a darker sidebar, copper accent buttons with a soft glow, and gold-gradient page titles.
- **Brand mark.** The word "Padhai" in the top-left, in a glassy, gently animated treatment based on `#5a6472`. Apply that slate colour only to the top area.
- **Type.** Cormorant Garamond for page titles, Lora for headings and DM Sans for body text and UI. Section headers are small, letter-spaced capitals.
- **Controls.** Pill-shaped glass buttons, a copper primary button, rounded inputs and rounded cards with a thin border.
- **Banner.** Each page has a soft banner. The default is a plain gradient in the theme's own colours with a faint accent glow. Users can pick drawn scenes (Morning desk, Rainy window, Evening lamp, Quiet library) or upload their own photo, kept on the device. Don't use photos of real places or reference images as banners.
- **Motion.** Calm and purposeful: a slow optional light drift across the banner, gentle transitions when things open or are confirmed, and none at all when the device asks for reduced motion.

Offer these themes in Settings, applied instantly through CSS variables (background, card, line, bar, ink, soft text, accent, pen, sage, pen ink):

| Theme | Mode | Feel |
| --- | --- | --- |
| Dusk Copper (default) | Dark | Navy, copper, gold |
| Plum & Cream | Light | Plum, taupe, cream, gold serif |
| Slate Glass | Dark | Cool slate, silver, frosted glass |
| Calm Cream | Light | Warm paper, brown accent |
| Sage Garden | Light | Soft greens |
| Ocean Mist | Light | Misty blues |
| Lavender Morning | Light | Pale lilac |
| Rose Tea | Light | Dusty rose |
| Cocoa Night | Dark | Brown and amber |
| Slate Night | Dark | Blue-grey |
| Forest Night | Dark | Deep green |

An "Automatic" option follows the device's light or dark setting (Dusk Copper at night, Plum & Cream by day).

## Layout and navigation

Use a Notion-style layout: a fixed left sidebar, a slim top bar, then the page (banner, icon and title, a one-line help strip, the page's single primary button, then content).

- **Sidebar.** Logo and account chip at the top. Main links: Home, Subjects, Exams & Grades, Tasks, Goals, Calendar. A "Social" group: Friends, Groups. A "Library" group listing each subject with its colour dot; it expands to its chapters and topics and can be reordered by dragging. A "More" item for Timetable, Syllabus, Notes, Flashcards, Resources, Books, Journal and Reports. Settings, Help and Change theme at the bottom. It collapses to a menu button on small screens.
- **Top bar.** Search (Ctrl K opens a command palette that finds pages, subjects, topics and tasks and runs actions), a + quick-add button, a "Saved" status, a bell with the count of upcoming deadlines, Help, and Sign in (or the account name).
- **Phones.** A bottom bar with Home, Subjects, Tasks, Goals and Friends, plus a floating + button. Nothing may scroll sideways at any width from 360 px to 1920 px.
- **Routing.** Each page has its own `#hash` URL (for example `#timetable`, `#subject-<id>`, `#topic-<subject>-<topic>`) so the back button and bookmarks work.

Pages and what each is for:

| Page | Purpose |
| --- | --- |
| Home | Greeting, today's tasks, upcoming deadlines, progress rings per subject, focus timer, habits |
| Subjects | All subjects for the selected term with progress and current percentage |
| Subject | Chapters and topics, marks table, target, notes, resources for one subject |
| Topic | One topic's status, due date, difficulty and notes |
| Exams & Grades | Marks entry, grading scheme, results per term |
| Tasks | Day, week and month to-dos with filters |
| Goals | Target marks calculator, what-if sliders and personal goals |
| Calendar | Month grid of tasks, exams and calendar events |
| Timetable | This week view and weekly class grid, Google Calendar |
| Syllabus | Every chapter and topic across subjects with status |
| Notes, Flashcards, Resources, Books | Study material per subject |
| Journal | Daily intention, gratitude and habits |
| Reports | Weekly and term summaries, printable to PDF |
| Templates | Ready-made syllabuses (JEE Main, NEET UG, CBSE Class 12 Science, CBSE Class 10, GATE Computer Science, CA Foundation) to add, and sharing your own subjects by link or file, or publishing them in Explore for everyone signed in, without marks or notes. Likes, and a note when a template you added has new chapters or topics, which are added only if you choose them |
| Friends, Groups, Sharing | Accountability and privacy controls |
| Settings | Profile, theme, reminders, account, grading, data |
| Help | User manual, tips and the guided tour |

## Subjects, syllabus, marks and targets

This is the heart of Padhai: students always know where they stand and exactly what they still need.

**Terms and subjects**

- Terms (for example "Semester 1", "Online degree") each have a target measured in per cent or GPA. A term picker filters every page.
- A subject has a name, a colour (six soft hues), optional credits, a term, a marking scheme and a target percentage.
- Chapters can be pasted in bulk, one per line. A line starting with `-` becomes a topic inside the chapter above it.
- Each topic has a status (Not started, In progress, Completed, Revision needed), an optional due date, a difficulty (Easy, Medium, Hard) and its own notes page. Progress bars count completed topics. Text in subject and chapter names stays a neutral colour.

**Marking schemes** (editable, shared by several subjects)

| Preset | Parts (marks, weight) |
| --- | --- |
| Engineering theory | ISE 20, IE 20, End sem 60 |
| Engineering with practicals, 150 marks | ISE 20, IE 20, End sem 60, Practical 25, Term work 25 |
| IIT Madras BS, maths, stats, English | Quiz 1, Quiz 2, End term (with the official formula) |
| IIT Madras BS, Python | Quiz 1, OPPE 1, OPPE 2, End term, best-of formula |
| School, 80 + 20 | Internal 20, Board paper 80 |
| Blank | One exam out of 100 |

- A scheme has parts (name, maximum marks, weight) and a grade table (grade letter, minimum per cent, grade point). Support a 10-point engineering scale, the IIT Madras S/A/B/C/D/E scale and a school scale.
- A "formula" mode lets the scheme use an expression such as `0.15*Q1 + 0.4*F + 0.25*max(PE1,PE2)`, evaluated safely without `eval`.

**Marks and targets**

- Enter marks per part; blanks mean "pending". Warn and clamp when a mark is above the maximum. A "Hide scores" setting blurs numbers for privacy.
- For each subject show: marks secured so far, the highest percentage still possible, the grade now, and the exact marks needed in each remaining exam to reach the target (for example "38 of 60 in End sem"). Say "Target secured" or "Up to 72% is still possible" when relevant.
- **What-if sliders** let the student drag expected marks for pending exams and see the final percentage and grade change live. A table lists the marks needed for every grade.
- **Goals page**: "I'd like 8.5 GPA in Semester 1" works out the target each subject needs (weighted by credits, or equally when no subject has any) and can apply them as subject targets with one click.
- A trend chart shows percentage over time per subject or overall, with a text list for screen readers.

## Tasks, calendar, timetable and reminders

**Tasks**

- Every task has a title, optional subject, scope (a day, a week or a month), a date, a kind (task or exam), a priority star (0–3), an optional reminder time and a done flag with the date it was finished.
- Day tasks can repeat daily or weekly; ticking one off creates the next.
- Tabs for Today, This week and This month. Overdue items are flagged with a one-tap "Move to tomorrow", with no penalty.

**Calendar**

- A month grid with Previous, Next and This month. Each day shows a dot when something is on. Picking a day lists its tasks, exams, topic due dates and calendar events below.

**Timetable**

- Two tabs. **This week** shows seven day columns (one column on phones) mixing classes, tasks, exams and calendar events in time order, with Previous and Next week. **Weekly timetable** is the classic grid of classes by day and start time.
- A class has a day, start time, optional end time, a subject (or a custom name) and an optional room.

**Google Calendar** (a section on the Timetable page)

1. **Connect Google Calendar** uses Google Identity Services in the browser with the read-only scope `calendar.readonly`. Ask for access only when the button is pressed, keep the token in memory or session storage only, and load events from two weeks ago to three months ahead. Users choose which calendars to show, press Refresh, or Disconnect (revoke the token). Google events are read-only in Padhai. Show friendly messages when the pop-up is blocked, permission is refused, the token expires or the API isn't switched on. Without a Client ID, hide this button and explain the alternatives.
2. **Import a calendar file** reads an `.ics` export. Weekly repeating events become classes (linked to a subject when the name matches), one-off events appear on Timetable and Calendar, and importing twice adds no duplicates. Include short steps for exporting from Google Calendar.
3. **Add my timetable to Google Calendar** downloads an `.ics` file of all classes repeating weekly until a chosen date, ready to import into Google Calendar or open on a phone.

**Reminders**

- When the app opens, a card pops up listing what is due in the next few days: exams, starred tasks, tasks due tomorrow and topic due dates, soonest first. Each item can be ticked off, opened or muted (with Undo). "Remind me later" snoozes it, and "Got it" hides it until tomorrow.
- The bell in the top bar reopens the list at any time. Settings sets the look-ahead window (1, 3, 7, 14 or 30 days), which kinds to include (exams, tasks, topics) and can switch reminders off.
- Optional browser notifications through the service worker, and a calendar file of exams and starred tasks with alarms 2 days and 6 hours before.

## Focus and study tools

- **Focus timer.** A Pomodoro timer (25 minutes study, 5 minutes break, adjustable from Home, focus mode or Settings: up to 120 minutes, with seconds) with Start, Pause and Skip. **Focus mode** fills the screen with the current task, the timer, "Finished this task" and a way out.
- **Ambient sounds.** Rain, soft lo-fi, cafe and white noise, generated with the Web Audio API (no audio files), with play/stop and volume.
- **Breathing.** A short guided breathing animation for exam nerves.
- **Habits.** Simple daily habits (for example "Revise 30 min", "No phone first hour") ticked each day with a streak count.
- **Journal.** Each day asks "What is one thing I'd like to give my attention to?" and "What am I grateful for?", saves when the field loses focus, and lists the last two weeks.
- **Flashcards.** Cards per subject with front and back, a flip-to-reveal review mode, and "Knew it" or "Again" to space out reviews.
- **Notes, Resources and Books.** Notes per subject and per topic. Resources are links (videos, PDFs, sites) tagged by subject. Books have title, author and reading status.
- **Reports.** A weekly and per-term summary: topics finished, tasks done, focus minutes, marks and grades per subject. It prints cleanly to PDF from the browser.

## Account, sync, friends and study groups

**Account and sync** (separate from Friends: signing in is about opening the same data on another phone or laptop)

- A **Sign in** button sits in the top bar and in Settings → Your account, and onboarding offers "I already have an account". Use Supabase email and password auth with token refresh.
- After sign-in the whole state is saved to the account (`padhai_pull` / `padhai_push`) with a revision number. If both the device and the account have changed, ask "Which copy should we keep?" and show what each holds; never merge silently or lose data. Keep working offline and sync when back online.
- Signing out asks whether to keep the data on this device or remove it, and refuses to remove unsynced changes. Also offer change password and "Remove my saved copy from the account".

**Friends** (sign-in required, explained kindly)

- A profile with a display name and a unique handle. Find friends by handle, send and accept requests, unfriend, block and report. Limit how many requests and nudges can be sent per day.
- A friend's page shows their progress chart, streak, topics done this week and upcoming exams, but only what they chose to share.
- **Who sees what.** For each kind of data (progress, streak, tasks, exams, marks) the student picks Only me, Friends or Everyone. Marks default to Only me. Show a live preview of what others see.

**Study groups**

- Create a group with a name, description and type (study, exam prep, project), or join with an invite code. Joining asks for explicit consent to share the chosen data with that group.
- Roles: owner, admin, member. Owners can promote, remove members and close the group.
- Shared group goals and tasks that each member ticks off, daily check-ins ("Studied 2 h today"), a progress board, and friendly nudges ("poke") with a daily limit.
- Members can leave anytime. "Delete everything about me" (`padhai_forget`) wipes the profile, friendships, group data and saved copy.

**Privacy rules**: nothing is shared without opting in, every shared field is visible and changeable in Sharing, blocked people see nothing, and the database enforces all of this, not just the UI.

## Onboarding, help and polish

- **First visit.** Show example subjects and marks that suit any learner (not one college or exam) so the app never looks empty, with a strip saying "These are example subjects and marks. Try anything." plus **Start with my own** and **Sign in**.
- **Guided setup** in 6 short steps: your name, term, marking scheme, subjects, chapters, theme. Every step can be skipped and reopened from Settings.
- **Tour.** A spotlight tour of the sidebar, the main button, search and the + button.
- **Help everywhere.** Each page has a one-line help strip and one clear primary button in the same spot (for example Timetable → Add class). A full user manual under Help covers every feature, with tips, and a "What's new" list after updates.
- **Undo, not confirm.** Deleting shows a toast with Undo. Deleted items stay in "Recently deleted" for 30 days. Unsaved form text is kept as a draft.
- **Empty states** are friendly illustrations with one action, such as "Add your classes once and see your week at a glance."
- **Data.** Back up to a JSON file, restore from it, and "Clear everything" with a clear warning.
- **Copy.** Plain, warm, sentence-case English. Buttons say exactly what happens ("Save", "Add class", "Import"), and toasts use the same word ("Saved", "Imported"). Errors say what went wrong and how to fix it.
- **Accessibility.** Full keyboard use with visible focus, labels on every input, `aria` roles on dialogs, tabs and timers, a text-size setting (Small to Extra large), good contrast in every theme, and respect for reduced motion.

## Data model

Keep one state object `S`, saved as JSON under `padhai-v2`, with a version number and `updatedAt`. Add a `norm()` step that fills in missing fields so old saves keep working after updates.

| Field | Holds |
| --- | --- |
| `prefs` | name, theme, banner, text size, hide scores, ambient light, reminder settings |
| `terms` | id, name, kind (pct or gpa), target |
| `schemes` | id, name, mode (weighted or formula), parts (id, name, max, weight), grades (letter, min %, points), formula |
| `subjects` | id, termId, schemeId, name, hue, credits, target, chapters (id, title, done, topics with status, due, difficulty, notes), scores by part id |
| `tasks` | id, title, subject id, scope, date, kind, star, repeat, reminder time, done, doneAt |
| `slots` | id, day (0 = Monday), start, end, subject id, custom name, room |
| `ev` | imported calendar events: uid, title, date, start, end, all day, location |
| `habits`, `journal`, `cards`, `notes`, `res`, `books` | study tools |
| `trash` | deleted items with their date, kept 30 days |

Smaller keys sit beside it: onboarding done, reminder state, account session, sync info, drafts, custom banner photo, Google Calendar cache. These stay on the device and are never synced.

## Quality bar and deliverables

Work like a professional team: plan, build in stages, test, then hand over.

1. Start by summarising your plan and the page list, then build the core (subjects, marks, targets, tasks) before the extras.
2. Test with Playwright at 360, 390, 720, 1280 and 1920 px wide: no sideways scrolling, no console errors, data survives a reload, and every dialog opens and saves.
3. Check the target maths with worked examples (for example ISE 16/20, IE 15/20 and a target of 80% should ask for 49 of 60 in End sem).
4. Test sync and friends against a mock of the Supabase REST API, including a conflict between two devices, going offline, and a blocked user.
5. Test the Google Calendar connection and calendar import and export with mocked Google responses.

Each phase hands over:

- the new and changed modules under `js/` and `css/`
- tests under `tests/` that pass with `npm test`
- an updated `docs/PLAN.md` (phase marked done) and, if the backend changed, `supabase/schema.sql`
- a short note for Harshit: what to try, and any setup he must do himself (Supabase SQL Editor, Google Cloud Client ID)
