---
name: padhai-design-system
description: Padhai's visual and writing rules — the 11 themes and their CSS variables, type, components, layout, motion, copy and accessibility. Use before building or restyling any Padhai screen, adding or changing a theme, writing button or error text, or reviewing a screenshot.
---

# Padhai design system

**Mood:** a quiet, premium study room at dusk. It should feel calm, warm and focused, never loud, gamified or cluttered, and it should lower a student's stress before exams.

## Themes (source of truth: `design/themes.css` and `design/themes.json`)
- Applied with `<html data-theme="dusk">`. The 11 themes are:
  - signature: `dusk` (Dusk Copper, dark, **default**), `plum` (Plum & Cream, light), `glass` (Slate Glass, dark);
  - light: `light` (Calm Cream), `sage`, `ocean`, `lav`, `rose`;
  - dark: `dark` (Cocoa Night), `slate`, `forest`.
- Automatic follows the device: `dusk` when dark, `plum` when light.
- Use only these variables:
  - `--bg` page, `--card` surfaces, `--line` borders, `--bar` tracks and hovers;
  - `--ink` text, `--soft` secondary text;
  - `--acc` accent and primary buttons, `--pen` links, `--sage` success, `--penink` text on the accent;
  - `--side`, `--sideink`, `--sidesoft` sidebar;
  - `--gold`, `--goldc`, `--head` signature titles;
  - `--h0`…`--h5` the six subject colours.
  Never hard-code a colour outside `design/themes.css`.
- Signature look: dark sidebar, page titles in Cormorant Garamond with the gold gradient (silver on Slate Glass, plum ink on Plum & Cream), glassy pill buttons with a soft rim, and a faint accent glow behind the page.
- `design/preview.html` shows every theme side by side. Open it after any theme change.
- New theme: add it to both files with all variables and six subject hues, and check WCAG AA contrast for `--ink` on `--bg` and `--card`, and for `--penink` on `--acc`.

## Type
- Page titles: Cormorant Garamond 600. Section headings: Lora 500–600. Everything else: DM Sans 400–700.
- Body 15–16 px, text blocks under about 75 characters wide. Section labels are small, letter-spaced capitals. Don't stack extra labels above headings.

## Layout and components
- Desktop has the sidebar (Home, Subjects, Exams & Grades, Tasks, Goals, Calendar; Social; Library of subjects; More) plus the top bar (search Ctrl K, + quick add, Saved status, bell, Help, Sign in).
- On phones (≤680 px) the sidebar is replaced by a bottom bar (Home, Subjects, Tasks, Goals, Friends) and a floating + button.
- Page anatomy (as in v1): banner (210 px on Home, 130 px elsewhere, 150/96 px on phones) → title row: round icon over the banner's lower edge, the title, the term picker (on term pages) and **one** primary button on the right → optional lead line → content in section cards (a header bar with the label in spaced capitals and a link on the right; `section()` in `ui.js`, and any `.card` or `.settings-section` that opens with a `.section-label` gets the same bar). Each page's one-line help opens from the ? button in the top bar, not on the page.
- The brand button folds the sidebar to a 68 px icon strip (by itself below 1100 px until the student chooses).
- Components: `.btn` (glass pill), `.btn.primary` (the copper / plum / silver pill from `--go-bg`), `.btn.danger` (always with Undo), `.card`, section card with header bar, subject tile (ring, tasks left, score, On track / Needs attention / A little behind chip), tabs, empty state (illustration + one action), toast with Undo, `<dialog>`, chip, progress bar, subject dot.
- Banner: a plain theme gradient by default, plus Morning desk, Rainy window, Evening lamp, Quiet library, or the student's own photo.
- Test at 360, 390, 720, 1280 and 1920 px with no sideways scroll, and nothing hidden under the bottom bar, toast or reminder card.

## Motion
- Motion only answers an action (open, confirm, topic finished) or is the optional slow banner light. Use 150–250 ms ease-out. Respect `prefers-reduced-motion`.

## Writing
- Use sentence case and plain words. Speak to the student ("your marks").
- Buttons name the action ("Add class"), and toasts echo it ("Added", "Imported 3 classes").
- Empty states invite one action: "Add your classes once and see your week at a glance."
- Errors say what happened and what to do, with no "Oops" or apologies: "Your browser blocked the Google window. Allow pop-ups for this site and try again."
- Numbers with context: "49 of 60 needed in End sem". Percentages show at most one decimal place.

## Accessibility
- Labels on every input, `<dialog>` with a heading, `aria-pressed` on toggles and tabs, `role="timer"` on the focus timer, and text alternatives for charts.
- Everything works by keyboard with a visible focus ring. Esc closes dialogs. Text size setting (Small → Extra large) must not break layouts.
