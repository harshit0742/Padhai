# js/: Padhai app code

Browser ES modules, loaded by `index.html` with `<script type="module" src="js/app.js">`. There's no bundler. Import paths are relative and end in `.js`.

## Module map

Create these as the phases need them, and keep this table up to date when you add a module.

| Module | Job | Phase |
| --- | --- | --- |
| `app.js` | Start-up, hash router (`#home`, `#subject/<id>`), page registry `PAGES`, global keyboard shortcuts. Each render gets a fresh page container, so `mount()` listeners never pile up | 0 ✓ |
| `shell.js` | Sidebar, top bar, phone bottom bar and menu drawer, drawn from `PAGES`; `setCurrent()`; `LATER` messages for buttons whose feature comes later | 0 ✓ |
| `icons.js` | `icon(name)`: inline line icons in the current text colour | 0 ✓ |
| `config.js` | Supabase URL and publishable key, Google Client ID (empty until Phases 4 and 6) | 0 ✓ |
| `store.js` | State `S`, `load()`, `save()`, `edit(fn, undoLabel)`, `undo()`, `subscribe()`, `onSave()`, `migrations` list. A damaged save is kept under `padhai-v2-broken` | 0 ✓ |
| `ui.js` | `esc()`, `pageLayout()` (banner, icon, title, help strip, primary button), `illustration()`, `toast(text, { undo })`. Still to come: `dialog()`, `confirmUndo()` | 0 ✓ |
| `theme.js` | `THEMES` (checked against `design/themes.json` by a unit test), `resolveTheme()`, `applyTheme()`, Automatic mode. Colours stay in `design/themes.css`; an inline script in `index.html` applies the saved theme before first paint | 0 ✓ |
| `dates.js` | `today()`, `ymd()`, `parseYmd()`, `addDays()`, `weekStart()`, `nice()`. All local dates are `YYYY-MM-DD` strings | 0 ✓ |
| `pages/coming.js` | `comingSoon()` placeholder pages and `notFound` | 0 ✓ |
| `pages/settings.js` | Settings page: theme picker (Automatic + 11 themes) | 0 ✓ |
| `marks.js` | Pure maths: scheme parts, weighted %, grade, marks needed, best-of formulas, SGPA. No DOM | 2 |
| `ics.js` | Pure .ics parse and write | 4 |
| `pages/*.js` | One per page: `export default { title, render(state), mount(root) }` | 0+ |
| `features/*.js` | Cross-page features: `reminders.js`, `focus.js`, `sounds.js`, `cloud.js`, `sync.js`, `friends.js`, `gcal.js`, `onboarding.js` | 3+ |

## Code style

- Modern, readable JavaScript: `const`/`let`, arrow functions, template literals, named exports. Clear names over short ones (this is a learning project).
- Pages render from state and attach events with delegation on their root (`data-action="add-subject"`). They never keep their own copy of saved data.
- All writes go through `edit(fn, 'Deleted subject')` so they save, sync and can be undone.
- Pure logic modules (`marks.js`, `dates.js`, `ics.js`) import nothing from the DOM and have unit tests in `tests/unit/`.
- Every input has a `<label>`, every button has text or an `aria-label`, and dialogs use `<dialog>` with a heading.
- Give important controls stable `id`s or `data-testid`s, because tests use them.
- Long outside text gets capped (`.slice(0, 120)`), and so do outside lists.
- Network code checks `navigator.onLine` and handles failures with a friendly message. Nothing may throw into the console.
