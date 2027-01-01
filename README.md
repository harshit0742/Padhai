# Padhai

**A calm, all-in-one study companion for students.**

[![Test](https://github.com/harshit0742/Padhai/actions/workflows/test.yml/badge.svg)](https://github.com/harshit0742/Padhai/actions/workflows/test.yml)
[![Publish to GitHub Pages](https://github.com/harshit0742/Padhai/actions/workflows/pages.yml/badge.svg)](https://github.com/harshit0742/Padhai/actions/workflows/pages.yml)
[![Publish to Vercel](https://github.com/harshit0742/Padhai/actions/workflows/vercel.yml/badge.svg)](https://github.com/harshit0742/Padhai/actions/workflows/vercel.yml)

**Live app:** [padhai-virid.vercel.app](https://padhai-virid.vercel.app/) · [harshit0742.github.io/Padhai](https://harshit0742.github.io/Padhai/)

Padhai puts a student's subjects, syllabus, marks, tasks, timetable and focus tools in one place, so they can see exactly where they stand before an exam. It works out grades under each college's own marking scheme and tells you the marks you still need to reach your target.

It runs in any modern browser, installs like an app on phones and laptops, and keeps working offline.

---

## Features

**Academics**
- Terms, subjects, chapters and topics, with progress tracked by topic. You can paste a whole syllabus in one go.
- Templates: add the JEE Main, NEET UG, CBSE Class 10 or 12, GATE Computer Science or CA Foundation syllabus in one tap, share your own subjects by link or file, or publish them in Explore for everyone. When a template you added gets new chapters or topics, you choose which to take. Your marks and notes are never included.
- Marks entered under each subject's own marking scheme. Presets cover engineering colleges, IIT Madras, school boards, JEE, NEET, CAT, GATE, CA and UPSC.
- The marks still needed for a target grade, what-if sliders, an SGPA or average, and trend charts.
- Weekly and whole-term reports that print to PDF.

**Planning**
- Tasks for a day, a week or a month, with repeats, priorities and drag-to-reorder.
- A reminder time on each task, with optional notifications on the device.
- A calendar, and a weekly timetable with clash warnings.
- Import and export of `.ics` calendar files, and a read-only Google Calendar connection.

**Focus**
- A focus timer with a distraction-free mode and ambient sounds (rain, lo-fi, café, white noise).
- Habits with streaks, a daily journal, flashcards with spaced review, notes with `/` blocks, links and a reading list.

**Together**
- Friends and study groups with check-ins, shared goals, nudges and cheers.
- Invite links that add a friend or open a group.
- Sharing that is off by default: each student chooses who sees each kind of data.

**Everyday use**
- Sign in to sync across devices. Without an account, everything stays on the device.
- Guided setup, a short tour, a searchable user guide and a What's new list.
- Send feedback from inside the app.
- 11 colour themes, a text size setting, undo for every change, and a Recently deleted bin that keeps items for 30 days.

---

## Built with

| Layer | Choice |
| --- | --- |
| App | Plain HTML, CSS and JavaScript ES modules. No framework and no build step; the browser loads the files directly. |
| Offline and install | A service worker (`sw.js`) and a web app manifest. |
| Accounts and sync | [Supabase](https://supabase.com) (Postgres with row-level security), called over plain `fetch`. |
| Calendar | Google Calendar API, read-only. |
| Tests | Node's built-in test runner, [Playwright](https://playwright.dev), [PGlite](https://pglite.dev) and [axe-core](https://github.com/dequelabs/axe-core). |
| Hosting | GitHub Pages and Vercel, both published by GitHub Actions only after every test passes. `tools/collect-site.mjs` decides which files are published. |

The app itself has no dependencies. npm is used only to run the tests.

---

## Getting started

**Requirements:** Node.js 22 or newer.

```bash
git clone https://github.com/harshit0742/Padhai.git
cd Padhai
npm install
npx playwright install chromium
npm run serve          # http://localhost:8300
```

Open `http://localhost:8300` in a browser. Use the local server rather than opening `index.html` as a file, because browser storage isn't reliable on `file://` pages.

### Running the tests

```bash
npm test                                      # everything: unit, database and browser tests
npm run test:unit                             # pure logic (marks maths, dates, .ics parsing, migrations)
npm run test:db                               # Supabase functions and privacy rules, against a local Postgres
npm run test:e2e                              # the app in a real browser
npx playwright test tests/e2e/marks.spec.js   # a single spec
```

Every outside service (Supabase and Google) is mocked, so the tests never touch the internet. The browser tests check each screen at phone and desktop widths in a dark and a light theme, and an axe check covers WCAG 2.1 AA.

---

## Project structure

```
index.html              App shell
sw.js                   Service worker: offline copy of every app file
manifest.webmanifest    Install details and icons
css/                    Base styles and components
design/                 The 11 themes (themes.css, themes.json, preview.html)
js/                     App code: one module per feature (see js/CLAUDE.md)
  pages/                One file per page
  features/             Cross-page features (sync, reminders, focus, friends…)
supabase/               schema.sql: tables, privacy rules and functions
tests/                  Unit, database and browser tests, with a mock Supabase
tools/                  Icon generator; collect-site.mjs gathers the files to publish
docs/                   Product spec (SPEC.md) and build plan (PLAN.md)
```

---

## Configuration

Padhai works without any setup: everything is saved in the browser. Accounts, friends and Google Calendar need the two one-time steps below.

`js/config.js` holds only values that are safe to publish: the Supabase project URL, the Supabase **publishable** key and the Google OAuth **Client ID**. Never commit a Supabase secret key (`sb_secret_…`) or a database password.

### Accounts and sync (Supabase)

1. Create a project at [supabase.com](https://supabase.com). The Mumbai (ap-south-1) region is closest for students in India. Keep the database password in a password manager.
2. In **SQL Editor**, paste all of `supabase/schema.sql` and press **Run**. The script is safe to run again, and it should be run **before** pushing app code that depends on it.
3. Under **Authentication → Sign In / Providers → Email**, leave **Confirm email** on.
4. Under **Authentication → URL Configuration**, set the **Site URL** to the deployed address. Add `http://localhost:8300/` to **Redirect URLs** so links in emails also work during development.
5. From **Project Settings → API Keys**, copy the **Project URL** and the **publishable** key (`sb_publishable_…`) into `SUPABASE_URL` and `SUPABASE_KEY` in `js/config.js`.

Supabase's built-in email sender allows only a few emails an hour. For wider use, add your own email provider under **Authentication → Emails**.

### Publishing to Vercel (optional)

The site is published to GitHub Pages automatically. Vercel is a second address that gets the same files from `.github/workflows/vercel.yml`, also only after the tests pass. The workflow skips until these steps are done.

1. Create a free account at [vercel.com](https://vercel.com). Then run `npx vercel login` and approve the sign-in in the browser.
2. Create the project and publish once from your own computer:
   ```bash
   node tools/collect-site.mjs _deploy
   cd _deploy
   npx vercel@69.8.0 deploy --prod
   ```
   Answer the questions (project name `padhai`). Vercel prints the address and writes `_deploy/.vercel/project.json`, which holds `orgId` and `projectId`.
3. Create a token at **vercel.com → Account Settings → Tokens**. In GitHub, go to **Settings → Secrets and variables → Actions** and add three repository secrets: `VERCEL_TOKEN` (the token), `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` (from `project.json`). Never put the token in the code.
4. In Supabase, add the Vercel address to **Authentication → URL Configuration → Redirect URLs**. For Google Calendar, add it to the OAuth client's authorised JavaScript origins.

Each address keeps its own data on a device. Signing in syncs the two.

### Google Calendar (optional)

Padhai asks only for the read-only `calendar.readonly` permission. Until a Client ID is set, the Timetable page offers `.ics` import instead.

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project and enable the **Google Calendar API**.
2. Configure the **OAuth consent screen** as External, in Testing mode, and add test users (up to 100).
3. Create an **OAuth client ID** of type *Web application*. Set its authorised JavaScript origins to `http://localhost:8300` and your deployed origin. No redirect URI is needed.
4. Paste the Client ID (`….apps.googleusercontent.com`) into `GOOGLE_CLIENT_ID` in `js/config.js`. A Client ID is public by design, and there is no client secret.

---

## Privacy and data

- **Saved on the device first.** Data lives in the browser's storage. When a student signs in, a copy syncs to their account.
- **Private by default.** Friends and groups see only what each student chooses to share, and never notes or task names. Every database table has row-level security, and all access goes through checked server functions.
- **Safe across updates.** Changes to the saved data's shape go through numbered migrations, so old saves, backups and other devices keep working.
- **In the student's control.** Back up, restore or clear everything from Settings, and delete a friends profile completely at any time.

---

## Development

Padhai v2 was rebuilt from scratch in phases. Each phase ended with a working, tested app; the plan and its progress are in [`docs/PLAN.md`](docs/PLAN.md). The guidelines in `CLAUDE.md`, `js/CLAUDE.md`, `tests/CLAUDE.md` and `supabase/CLAUDE.md` describe the conventions: one module per feature, pure logic kept separate from the page so it can be unit-tested, all outside text escaped, and theme variables for every colour.

Each push to `main` runs the full test suite. GitHub Pages publishes the site only when every test passes.

---

## Author

Built by **Harshit Jaiswal**.
