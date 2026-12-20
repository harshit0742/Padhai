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
