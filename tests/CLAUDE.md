# tests/

`npm test` runs everything. Keep it green on every commit, because GitHub Actions runs it on each push.

| Folder | What | Tool |
| --- | --- | --- |
| `unit/` | Pure logic: marks maths, dates, .ics parsing, migrations | `node --test` |
| `e2e/` | The app in a real browser: pages, dialogs, saving, layout widths | Playwright (`@playwright/test`) |
| `db/` | Supabase functions and privacy rules: `db.js` starts PGlite (local Postgres) with stand-ins for Supabase's roles, `auth.users` and `auth.uid()`, then loads the real `supabase/schema.sql`; `as()` and `call()` run SQL as a chosen user or as anon | `node --test` (`npm run test:db`) |
| `mocks/` | `supabase.js`: a fake Supabase (accounts with email confirmation and uuid ids, `userId(n)`) that several pages can share, so one test can play two devices or two friends. Sync functions are copied in JavaScript (look at `server.saves`); every other `padhai_` function runs the real `schema.sql` in PGlite, started on first use. `server.attach(page)` also points `config.js` at it. `secondDevice(browser, server, state)` in `e2e/fixtures.js` opens another browser | — |

`serve.mjs` is the tiny static server behind `npm run serve` and Playwright's `webServer`. `e2e/fixtures.js` gives every spec a `page` that fails on console errors, blocks the real internet (Google Fonts get an empty stylesheet) and skips onboarding, plus `seed(page, state)` and `saved(page)`. Import `test` and `expect` from there, not from `@playwright/test`. `engineering-state.js` is a realistic, busy save (an engineering semester and an IIT Madras BS term) for tests that need data; a first visit shows the app's own general example instead.

## Rules for tests

- Open the app at `http://localhost:8300` (Playwright's `webServer` starts it). Never use `file://`.
- Each spec starts clean: set `localStorage` in an init script to skip onboarding (`padhai-v2-onboarded`) and hide the reminder card, unless that's what the test is about.
- Mock every network call with `page.route` (Supabase, `accounts.google.com`, `www.googleapis.com`). Tests never touch the real internet.
- Don't depend on today's date or weekday: build dates from `today` in the test, or use the app's clock override if one exists. Timer tests use `page.clock.install()` then `page.clock.pauseAt()`, so time moves only with `runFor()` (see `focus.spec.js`).
- Check for console errors in every e2e spec (fail if `pageerror` fires). A spec that tests failed network calls may allow only the browser's own `Failed to load resource` lines with `test.use({ allowedConsoleErrors: [/^Failed to load resource/] })`, as `gcal.spec.js` does.
- Layout specs: 360, 390, 720, 1280 and 1920 px, `document.documentElement.scrollWidth <= innerWidth`, in Dusk Copper and Plum & Cream. Save screenshots to `tests/out/` (gitignored) and look at them when changing layout.
- Accessibility: `e2e/a11y.spec.js` runs axe (WCAG 2.1 A and AA) on every page and the most-used windows in Dusk Copper and Plum & Cream; a new page or window goes in its lists. `unit/theme.test.js` checks text contrast in all 11 themes, and that small text never sits on `--acc` (use `--pen` for a filled chip).
- Marks maths worked example that must always pass: ISE 16/20 + IE 15/20 + End sem out of 60, target 80% → **49 of 60 needed**.
