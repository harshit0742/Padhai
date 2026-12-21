# js/: Padhai app code

Browser ES modules, loaded by `index.html` with `<script type="module" src="js/app.js">`. There's no bundler. Import paths are relative and end in `.js`.

## Module map

Create these as the phases need them, and keep this table up to date when you add a module.

| Module | Job | Phase |
| --- | --- | --- |
| `app.js` | Start-up, hash router (`#home`, `#subject/<id>`), page registry `PAGES`, global keyboard shortcuts. Each render gets a fresh page container, so `mount()` listeners never pile up | 0 ✓ |
| `shell.js` | Sidebar, top bar, phone bottom bar and menu drawer, drawn from `PAGES`; `setCurrent()`; `LATER` messages for buttons whose feature comes later; the + buttons fire `padhai:quick-add` and the bell `padhai:reminders` | 0 ✓, 3 ✓ |
| `icons.js` | `icon(name)`: inline line icons in the current text colour | 0 ✓ |
| `config.js` | Supabase URL and publishable key, Google Client ID (empty until Phases 4 and 6) | 0 ✓ |
| `store.js` | State `S`, `load()`, `save()`, `edit(fn, undoLabel)`, `undo()`, `subscribe()`, `onSave()`, `replace()`, `adopt()` (takes in a synced copy: migrates, keeps its `updatedAt`, clears undo, doesn't trigger `onSave`), `newId()`, `isFirstVisit`, `migrations` list (2: terms, subjects, `prefs.termId`, `example`; 3: `schemes`, subject `schemeId`/`scoreDates`, `prefs.hideScores`; 4: `tasks`, `prefs.name`, `prefs.reminders`; 5: `slots` (weekly classes), `ev` (imported events, newest 1500); 6: new IIT Madras formulas where the old preset was untouched; 7: `focus` log (newest 3000), `habits`, `journal` by date (never trimmed), `prefs.focus`; 8: `cards`, `notes`, `res` (http and https links only), `books`; 9: `doneAt` on topics and chapters, kept only when finished; 10: `prefs.share`, who sees each kind of data, all Only me to start). A damaged save is kept under `padhai-v2-broken` | 0 ✓, 1 ✓, 2 ✓, 3 ✓, 4 ✓ |
| `ui.js` | `esc()`, `pageLayout()` (banner, icon, title, help strip, primary button), `illustration()`, `toast(text, { undo })`, `dialog({ title, body, onSubmit, onDelete, mount })`, `field()`, `fieldError()`, `progressBar()` | 0 ✓, 1 ✓ |
| `chapters.js` | Pure: `STATUSES`, `DIFFICULTIES`, `progress()`, `statusChanges()` and `chapterChanges()` (Completed or a tick records `doneAt`, anything else clears it), `parseChapters()` (one per line, `-` for topics, `General` for stray topics, capped), `parseTopics()`, `move()` | 1 ✓ |
| `features/example.js` | `exampleState()` (TCET Semester 1 + IITM online degree, a weekly timetable and two events, habits, two journal entries and a week of focus sessions, flashcards, notes, links and books, fixed `ex-` ids), the example strip, Start with my own (removes every `ex-` item, keeps the student's own and unlinks them from example subjects), Keep these as mine | 1 ✓, 4 ✓ |
| `features/terms.js` | `currentTerm()`, `formatTarget()`, sidebar term picker, add and edit term dialog (refuses deleting the last term or one with subjects) | 1 ✓ |
| `pages/subjects.js` | Subjects page: term bar, subject cards with progress, add and edit subject dialog, `HUES`, `hueOf()` | 1 ✓ |
| `pages/subject.js` | `#subject/<id>`: summary, chapter cards, Add chapters, Notes and links for the subject | 1 ✓, 5 |
| `pages/topic.js` | `#topic/<subject>/<topic>`: status, due date, difficulty, notes (saved on change, and when the tab is hidden) | 1 ✓ |
| `pages/syllabus.js` | Every chapter and topic in the current term, with status filter chips | 1 ✓ |
| `features/syllabus.js` | Shared by the subject and syllabus pages: `find*()`, `chapterCard()`, `topicRow()`, add, rename and delete dialogs, moves, `bindSyllabus(root)` | 1 ✓ |
| `features/library.js` | Sidebar Library: current term's subjects, opening out to chapters and topics | 1 ✓ |
| `theme.js` | `THEMES` (checked against `design/themes.json` by a unit test), `resolveTheme()`, `applyTheme()`, Automatic mode. Colours stay in `design/themes.css`; an inline script in `index.html` applies the saved theme before first paint | 0 ✓ |
| `dates.js` | `today()`, `ymd()`, `parseYmd()`, `addDays()`, `weekStart()`, `nice()`, `shortDate()`. All local dates are `YYYY-MM-DD` strings | 0 ✓ |
| `pages/coming.js` | `comingSoon()` placeholder pages and `notFound` | 0 ✓ |
| `pages/settings.js` | Settings page: theme picker (Automatic + 11 themes), Hide scores (`body.hide-scores` blurs `.score` inside `.score-zone`), Your name, Reminders (on, look-ahead window, kinds) | 0 ✓, 2 ✓, 3 ✓ |
| `marks.js` | Pure maths: grade tables, `presetSchemes()`, `evaluate()` (secured, best, so far, grade, marks needed), safe formula calculator `compileFormula()` (no eval), a formula's total is capped at 100%, `gpa()`, `averagePercent()`, `neededForGrades()`, `checkScheme()` (editor errors by field), `keyFor()`, `GRADE_TABLES`, `trendPoints()`, `overallTrend()`, `planGoal()`. No DOM | 2 ✓ |
| `features/marks-ui.js` | Mark inputs (`score-<subject>-<part>`) and results shared by the subject and Exams pages: `marksBlock()`, `bindMarks()` (blank clears, above max is capped), `scoreLine()`, `neededText()`, `schemeOptions()`, `planBlock()` (what-if sliders, nothing saved; marks for each grade) | 2 ✓ |
| `features/scheme-editor.js` | `openSchemeDialog({ schemeId, subjectId })`: name, add-up or formula mode with a live formula check, exams, grade table; a shared scheme changes only the subject it was opened from unless unticked. `schemeList()` and `bindSchemes()` for the Exams page | 2 ✓ |
| `pages/exams.js` | Exams & Grades: every subject's marks in the term, SGPA (GPA terms) or credit-weighted average so far | 2 ✓ |
| `pages/goals.js` | Goals: the term goal shared out as a % to aim for in each open subject (`planGoal()`), Set these as subject targets, and the trend chart | 2 ✓ |
| `features/trend-chart.js` | `trendCard()`, `bindTrend()`: one series at a time (Overall or a subject), drawn at the real width in mount, crosshair and keyboard tooltip, target line, table view | 2 ✓ |
| `tasks.js` | Pure: `taskRange()`, `dueDate()`, `isOverdue()`, `inTab()` (Today = day tasks, This week adds week tasks, This month adds month tasks; overdue shows everywhere), `sortTasks()`, `nextRepeat()`, `setDone()` (one next copy per series), `moveToTomorrow()`, `makeTask()`, `checkTask()`, `deadlines()`. No DOM; today is always passed in | 3 ✓ |
| `features/tasks-ui.js` | `taskRow()`, `taskList()`, `bindTasks()` (tick, star 0–3, Move to tomorrow, edit), `openTaskDialog({ taskId, defaults })`, `quickAddDefaults()`. The + buttons fire `padhai:quick-add`, which `app.js` turns into this dialog | 3 ✓ |
| `pages/tasks.js` | Tasks: Today / This week / This month chips with counts, subject filter, Overdue / To do / Done sections | 3 ✓ |
| `pages/home.js` | Home: greeting with `prefs.name`, today's tasks, Coming up this week (`deadlines()`), a progress ring per subject | 3 ✓ |
| `calendar.js` | Pure: `monthGrid()` (Monday-first weeks), `shiftMonth()`, `itemsByDay()` (day tasks and exams on their date, topics on their due date, imported events) | 3 ✓, 4 ✓ |
| `pages/calendar.js` | Calendar: month grid with dots (filled for exams), Previous / This month / Next, arrow keys and Page Up/Down move a roving focus, the picked day's list, Add task for this day, Download calendar file | 3 ✓ |
| `reminders.js` | Pure: `reminderItems()` (exams, starred, overdue and due-by-tomorrow tasks, topics, within the window, minus muted), `shouldOpen()`, `readLocal()`, `SNOOZE_MS` | 3 ✓ |
| `features/reminders.js` | The "Coming up soon" card, put inside `.page-content` by `app.js`; tick, open, mute (with Undo), Remind me later, Got it; the bell's count. Device-only state in `padhai-v2-reminders` | 3 ✓ |
| `ics.js` | Pure .ics writing: `writeIcs()` (escaped, folded at 75 bytes, all-day events with alarms, or timed events repeating weekly until a date), `examEvents()`. Reading: `readIcs()` (unfolds lines, dates in UTC, a TZID or floating, weekly repeats become classes, cancelled and changed copies and ended terms skipped, size and count caps, `{ error }` for non-calendars) | 3 ✓, 4 ✓ |
| `timetable.js` | Pure: `makeSlot()`, `checkSlot()`, `slotTitle()`, `sortSlots()`, `clashes()`, `gridOf()` (rows by start time), `weekDays()` (classes, events, day tasks and exams for one week), `matchSubject()`, `mergeImport()` (no duplicates, links subjects), `importSummary()`, `timetableEvents()` (for export), `niceTime()`. A class is `{ id, day (0 = Monday), start, end, subjectId, name, room, uid }` | 4 ✓ |
| `gcal.js` | Pure: `SCOPE` (calendar.readonly), `fetchRange()` (2 weeks back, 3 months ahead), `eventsUrl()`, `calendarListUrl()`, `readCalendars()`, `readEvent()` / `readEvents()` (local times, capped), `shownEvents()`, `readCache()`, `errorMessage()` | 4 ✓ |
| `features/gcal.js` | Google Calendar panel on the Timetable page: loads Google's sign-in script only on Connect, token in `sessionStorage` (`padhai-v2-gcal-token`), events cached on this device only (`padhai-v2-gcal`), calendars to show, Refresh, Disconnect (revokes). `googleEvents()` feeds the week view and the Calendar page. Hidden with an explanation when `GOOGLE_CLIENT_ID` is empty | 4 ✓ |
| `features/class-dialog.js` | `openClassDialog({ slotId, defaults })`: subject or a typed name, day, start, end, room; a live clash warning that doesn't block saving | 4 ✓ |
| `pages/timetable.js` | Timetable: This week (a row per day, Previous / This week / Next) and Weekly timetable (a table by start time from 1100 px, a list per day below), Import a calendar file, Remove imported events, Download timetable file | 4 ✓ |
| `focus.js` | Pure timer maths with `now` passed in: `newTimer()`, `start()`, `pause()`, `skip()`, `advance()` (ends a phase that ran out, even after a long sleep; study → break runs on, break → study waits), `remaining()`, `clock()`, `readTimer()`; the focus log: `logEntry()`, `addToLog()`, `minutesOn()`, `minutesBetween()`, `minutesBySubject()`, `lastWeek()`, `duration()`; `focusSettings()` | 5 |
| `habits.js` | Pure: `makeHabit()`, `toggleHabit()`, `streak()` (today unticked doesn't break it yet), `recentDays()`, `streakText()`; journal `PROMPTS`, `writeJournal()` (an empty day is removed), `pastEntries()` | 5 |
| `features/focus.js` | The timer engine (one 1-second tick, device-only `padhai-v2-timer`, catches up when the tab wakes), `focusCard()` for Home, the top-bar `#timer-pill`, focus mode (`#focus-mode` dialog: task, big timer, Finished this task, sounds, Exit/Esc), `applyFocusSettings()`. Every `[data-focus]` button works through one document listener | 5 |
| `features/sounds.js` | Rain, soft lo-fi, café and white noise generated with Web Audio (no files), `chime()`, `soundControls(prefix)`, volume in `padhai-v2-sound` | 5 |
| `features/breathe.js` | `openBreathe()`: four rounds of box breathing; words only with reduced motion | 5 |
| `features/habits-ui.js` | `habitsCard()` (Home and Journal), `openHabitDialog()`, `bindHabits()` | 5 |
| `pages/journal.js` | Journal: today's two questions (saved on change, and when the tab is hidden), habits, the last 14 days | 5 |
| `cards.js` | Pure flashcards: `makeCard()`, `checkCard()`, `review()` (Again → due today in box 0; Knew it → next box, due in 1, 3, 7, 14 or 30 days), `dueCards()`, `dueText()`, `startQueue()`, `answer()` (Again goes to the back of the session queue), `boxCounts()` | 5 |
| `materials.js` | Pure notes, links and books: `makeNote()`, `noteTitle()`, `excerpt()`; `safeUrl()` (http and https only, adds https:// to a bare address), `hostOf()`, `guessKind()`, `makeResource()`, `checkResource()`; `makeBook()`, `checkBook()`, `bookCounts()`; limits | 5 |
| `features/materials-ui.js` | Shared by the four study pages and the subject page: subject filter and tag, card, note, link and book dialogs, `noteRow()`, `resourceRow()` (opens in a new tab with `rel="noopener noreferrer"`), `bindResources()` | 5 |
| `pages/flashcards.js` | Flashcards: subject filter, Today's review (Show answer, Again, Knew it; Space, 1 and 2 keys), the card list | 5 |
| `pages/notes.js` | Notes: note cards by last edit, subject filter, and every topic in the term that has notes | 5 |
| `pages/note.js` | `#note/<id>`: title, subject and body saved on change (and when the tab is hidden), Delete note with Undo | 5 |
| `pages/resources.js` | Resources: kind chips, subject filter, links | 5 |
| `pages/books.js` | Books: Reading / Want to read / Finished chips, a status select on each row, edit dialog | 5 |
| `reports.js` | Pure: `weekOf()` (Monday to Sunday), `weekTitle()`, `standingOf()`, `buildReport(state, termId, range)` (topics finished by `doneAt`, tasks done, focus minutes, marks entered, syllabus and marks per subject, SGPA or average; `range` null = the whole term) | 5 |
| `pages/reports.js` | Reports: This week (Previous / This week / Next, no future weeks) and Whole term, stat tiles, a table by subject (cards of labelled figures under 760 px on screen), finished topics and marks this week, Print or save as PDF. Print CSS at the end of `components.css` | 5 |
| `auth.js` | Pure: `sessionFrom()`, `readSession()`, `needsRefresh()` (a minute early), `readAuthHash()` (tokens or an error from a Supabase email link), `checkCredentials()`, `errorMessage()` (every Supabase refusal as one plain sentence), `MIN_PASSWORD` | 6 |
| `features/cloud.js` | The only module that talks to Supabase, with plain `fetch`: `signUp()` (email confirmation on), `signIn()`, `signOut()`, `changePassword()`, `rpc(name, args)` (refreshes the token, retries once after a 401), `takeAuthFromAddress()`, `cloudReady()`, `currentUser()`. Session on this device only (`padhai-v2-session`); `padhai:auth` fires when the user changes. Failures are `CloudError`s with a friendly `message` and `offline` | 6 |
| `features/account-ui.js` | Sign in / Create account dialog, Forgot password (and the Choose a new password dialog after a reset link), Change password, the Sign out dialog (keep or remove this device's data; remove is refused while changes are unsynced), Remove saved copy, the top-bar `#sign-in` button (the student's name once signed in), Settings → Your account with sync status (`accountSection()`, `bindAccount()`), `initAccount()` (runs before the first render) | 6 ✓ |
| `sync.js` | Pure: `SYNC_KEY`, `freshRecord()`, `readRecord()`, `isBlank()`, `sameData()` (ignores key order and `updatedAt`), `decide(record, remote, local)` → nothing / push / pull / link / ask / removed / paused, `afterPush()`, `summary()` and `summaryText()` for the chooser. Never merges two copies | 6 ✓ |
| `features/sync.js` | Runs sync: after each save (1.5 s later), on start, when the tab comes back, when back online and on sign-in. Device record `padhai-v2-sync` (`userId`, `rev`, `dirty`, `paused`). The "Which copy should we keep?" chooser (Use account's copy has Undo), status in the top bar and Settings, `syncNow()`, `removeAccountCopy()`, `resumeSync()`, `forgetDevice()`, `initSync()` | 6 ✓ |
| `social.js` | Pure: `KINDS` (progress, streak, tasks, exams, marks), `AUDIENCES`, `DEFAULT_SHARE` (all Only me), `SUGGESTED_SHARE`, `readShare()`, `cleanHandle()`, `checkHandle()`, `checkName()`, `streakOf()`, `buildCard()` (numbers, subject and exam names only; example data shares nothing), `visibleTo(card, share, 'friend' \| 'everyone')`, `readCard()` (checks and caps a friend's card), `summaryLine()`, `ago()` | 7 |
| `features/social.js` | The friends functions: `loadSocial()` (`padhai_me`, kept in memory as `socialState()`, `socialVersion()` goes up on each fetch), `saveProfile()`, `setShare()`, `findPerson()`, `askFriend()`, `answerRequest()`, `unfriend()`, `block()`, `unblock()`, `report()`, `getFriend()`, `forgetMe()`. Sends the shared card a few seconds after a change, only if it changed (device-only `padhai-v2-shared`) | 7 |
| `features/social-ui.js` | `cardView()` (stat tiles, syllabus bars, exams, marks inside `.score-zone`), the profile, Add a friend, Unfriend, Block, Report and Delete everything dialogs | 7 |
| `pages/friends.js` | Friends: signed-out and no-profile states, your handle, requests (Accept/Decline), friends with a one-line summary, requests you sent (Cancel), people you blocked (Unblock) | 7 |
| `pages/friend.js` | `#friend/<id>`: what that person shares with you, Send request / Accept / Cancel / Unfriend, Block, Report | 7 |
| `pages/sharing.js` | Who sees what (`#sharing`): Only me / Friends / Everyone per kind (saved in `prefs.share`, migration 10), a live preview as a friend or as anyone, your profile, Delete everything about me | 7 |
| `pages/*.js` | One per page: `export default { title, render(state, params), mount(root, params) }`. `title` may be a function of `(state, params)`. To redraw only the view (no save), dispatch `padhai:redraw` on `window` | 0+ |
| `features/*.js` | Cross-page features: `reminders.js`, `focus.js`, `sounds.js`, `cloud.js`, `account-ui.js`, `sync.js`, `friends.js`, `gcal.js`, `onboarding.js` | 3+ |

## Code style

- Modern, readable JavaScript: `const`/`let`, arrow functions, template literals, named exports. Clear names over short ones (this is a learning project).
- Pages render from state and attach events with delegation on their root (`data-action="add-subject"`). They never keep their own copy of saved data.
- All writes go through `edit(fn, 'Deleted subject')` so they save, sync and can be undone.
- Pure logic modules (`marks.js`, `dates.js`, `ics.js`) import nothing from the DOM and have unit tests in `tests/unit/`.
- Every input has a `<label>`, every button has text or an `aria-label`, and dialogs use `<dialog>` with a heading.
- Give important controls stable `id`s or `data-testid`s, because tests use them.
- Long outside text gets capped (`.slice(0, 120)`), and so do outside lists.
- Network code checks `navigator.onLine` and handles failures with a friendly message. Nothing may throw into the console.
