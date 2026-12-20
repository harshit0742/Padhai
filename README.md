# Padhai

A calm study tracker for college students: subjects and syllabus, marks under your college's own marking scheme, the marks you still need for your target, tasks, timetable, focus tools, and friends and study groups.

This is **v2**, rebuilt from scratch with Claude Code, one phase at a time.

**Use it:** https://harshit0742.github.io/Padhai/ (published by `.github/workflows/pages.yml` after the tests pass on `main`). Until accounts arrive in Phase 6, everything you enter stays in your own browser.

- Plan: `docs/PLAN.md`
- Product spec: `docs/SPEC.md`
- Themes: open `design/preview.html` in a browser to see all 11

## Start

1. Install Node.js 22 or newer and Claude Code. Then run `npm install` and `npx playwright install chromium` once.
2. Open Claude Code in this folder and send:
   `Read CLAUDE.md, docs/PLAN.md and docs/SPEC.md. Explain back to me in simple words what we're building and how phase 0 will work. Don't write code yet.`
3. Run `/padhai-phase 0`, approve the plan, and keep going phase by phase.

## Skills

`/padhai-phase`, `/padhai-new-feature`, `/padhai-fix-bug`, `/padhai-design-system`, `/padhai-data-migration`, `/padhai-supabase-change`, `/padhai-release` (in `.claude/skills/`).

## Connect Google Calendar (one-time setup)

Padhai reads Google Calendar with the read-only `calendar.readonly` permission. Until a Client ID is set, the Timetable page explains how to import a calendar file instead.

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project and enable the **Google Calendar API** (APIs & Services → Library).
2. Set up the **OAuth consent screen**: External, in Testing mode, and add yourself and your friends as test users (up to 100).
3. Create an **OAuth client ID** of type *Web application*, with Authorised JavaScript origins `http://localhost:8300` and `https://harshit0742.github.io`. No redirect URI is needed.
4. Paste the Client ID (it ends in `.apps.googleusercontent.com`) into `GOOGLE_CLIENT_ID` in `js/config.js`. It is public by design; there is no client secret to keep.

## Set up accounts and sync (Supabase, one-time setup)

Until the Supabase details are in `js/config.js`, Padhai says accounts aren't set up and keeps everything on the device.

1. Go to [supabase.com](https://supabase.com), sign in, and create a **new project** (not v1's). Pick the Mumbai (ap-south-1) region. Supabase asks you for a database password: save it in your password manager and **never put it in this repo or in a chat**.
2. Open **SQL Editor**, paste all of `supabase/schema.sql`, and press **Run**. It's safe to run again whenever the file changes, and it always goes **before** pushing app code that needs it.
3. **Authentication → Sign In / Providers → Email**: leave **Confirm email** on.
4. **Authentication → URL Configuration**: set **Site URL** to `https://harshit0742.github.io/Padhai/`, and add `http://localhost:8300/` under **Redirect URLs** so links from emails also work while testing.
5. **Project Settings → API Keys** (or the **Connect** button): copy the **Project URL** and the **publishable** key (it starts with `sb_publishable_`). Paste them into `SUPABASE_URL` and `SUPABASE_KEY` in `js/config.js`. The publishable key is safe in a browser; the database rules decide what it can do.

Never copy the **secret** key (`sb_secret_…`) or the database password anywhere in this project.

Supabase's built-in email sender allows only a few emails an hour, which is fine for you and a few friends. For more, add your own email provider later under Authentication → Emails.
