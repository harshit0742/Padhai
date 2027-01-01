# Templates: the plan

**Status:** Part A is built (2027-01-01), along with Send feedback. Part B (Explore) is built (2027-01-01). Part C: the CBSE and GATE templates (C1) are built (2027-01-01). So are updates (C2) and likes (C3).

A template saves a student from typing a syllabus by hand. Someone sets up a subject or a term once, and everyone else adds it with one tap.

## What a template holds

| Included | Never included |
| --- | --- |
| Name, short description, course and year | Marks and targets reached |
| One subject, or all the subjects of a term | Topic status, due dates, difficulty and notes |
| Chapters and topics | Tasks, timetable, focus time, journal |
| Marking scheme, credits (if any), colours | Flashcards, files, links and books |

Adding a template always makes **your own copy**. Later changes by its author never touch your subjects, unless you choose to add the new parts (Part C2).

## Part A: Templates page and sharing by link (no database change)

**What a student can do**

1. Open **Templates** in the menu, signed in or not, and see the ready-made JEE Main and NEET UG templates.
2. Tap one to see every subject, chapter and the marking scheme, untick subjects they don't want, and press **Add to Padhai**. It becomes a new term, with Undo.
3. Press **Share as template** on a subject or a term, give it a name, check exactly what will be shared, and send the link or save it as a file.
4. Open a friend's link or file, see the same preview, and add it. Nothing is added until they press the button.

**How the link works.** The whole template is squeezed into the part of the address after `#`, which browsers never send to a server. So it needs no account and no database. The price is length: about 900 to 2,100 characters for one subject and about 4,000 for all of JEE Main. Some apps may cut long links, so **Save as a file** is always offered, and is suggested first when a link would be over 2,000 characters. Part B replaces these with short links.

**Safety.** A link or file can come from anyone, so it's checked before it's shown: size limits before and after unpacking, at most 12 subjects, the same chapter and topic limits as pasting, the marking scheme checked by `checkScheme()`, unknown fields dropped, new ids for everything, and `esc()` on all text.

**Example data.** Adding a template while the example data is showing clears the examples first, as Guided setup does, with Undo.

| File | Job |
| --- | --- |
| `js/starter-templates.js` | The ready-made templates |
| `js/templates.js` | Pure: build from a subject or term, check, pack and unpack a link, turn into a change to the save |
| `js/features/templates-ui.js` | Preview window, share window, file and link handling |
| `js/pages/templates.js` | The Templates page |

**Saved data:** no new fields, so no migration.

**Tests:** unit tests for building (no private data gets in), packing and unpacking, damaged, huge and hostile links; browser tests for adding JEE Main, unticking a subject, Undo, reload, share by link and by file, a broken link, and no sideways scrolling at 360 px.

## Send feedback (built with Part A)

**Send feedback** is at the bottom of the menu and on the Templates page, and every template has **Report a mistake in this template**. A message has a kind (problem, idea, template mistake, something else) and up to 1,000 characters. It's saved in Supabase with the sender's account id, the page's name and the template's name, and nothing else. It needs a signed-in account, with at most 10 messages a day.

Read messages in Supabase → Table Editor → `pd_feedback`. To see who sent one, look up its `who` id under Authentication → Users. "Delete everything about me" keeps the message but removes the id.

## Part B: Explore, where anyone can publish (needs new database tables)

**What a student can do**

1. Search templates and filter by School, College, Entrance exam or Other. Sort by newest or most added.
2. Publish their own from the same share window, under their handle. It gets a short link.
3. Update or remove their own templates at any time.
4. Report a bad one.

**Rules the database enforces**

- Browsing and publishing need a signed-in account, like the rest of Padhai's backend. The ready-made templates and links still work without one.
- At most 20 templates per person and 5 published a day, each up to 60 KB.
- No web addresses in any text, which stops most spam.
- A template reported by 3 different people is hidden until Harshit looks at it in Supabase.
- Blocked people don't see each other's templates. Deleting your Padhai profile removes your templates.
- Publishing shows a clear notice: anyone signed in can see this, with your handle on it.

**Backend:** `pd_templates`, `pd_template_reports` and `pd_template_adds`, all locked down, reached only through `padhai_template_*` functions: publish, update, remove, list, open, added and report. Each gets a database test for the allowed case and every refusal.

**How it turned out**

- Explore and **Your templates** are sections of the Templates page. **Publish for everyone** is in the Share as a template window.
- The short link is `#templates?id=CODE`. It needs a signed-in account; someone who isn't signed in gets the template after signing in.
- A fourth table, `pd_template_log`, counts publishes and updates, so removing a template and publishing it again can't get round the daily limits (5 new, 30 updates).
- "No web addresses" is one list of rules, in `pd_address()` (SQL) and `webAddress()` (`js/templates.js`), both tested with `tests/addresses.js`. Ordinary words such as ASP.NET and Node.js are fine. A ready-made scheme's note that names a website (CA) is left out when publishing.

**Looking after it (Supabase → Table Editor)**

1. `pd_template_reports` lists the reports: the template's name, its author's account id and what's wrong.
2. In `pd_templates`, set `status` to `hidden` to hide a template, or `ok` to keep one that was reported. `auto` is the normal setting: 3 reports hide it.

**What Harshit does:** run the whole `supabase/schema.sql` again before the new app code goes live, and check reports now and then.

## Part C: more ready-made templates, updates and likes

### C1: more ready-made templates (built 2027-01-01, no database or saved-data change)

| Template | Contents | Source |
| --- | --- | --- |
| GATE Computer Science 2027 | One subject, since GATE is one paper: the 10 sections, and General Aptitude | The official GATE 2027 PDFs (IIT Madras), read on 2027-01-01 |
| CBSE Class 12 Science | Physics, Chemistry, Mathematics, Biology (untick what you don't take) | The official 2026-27 PDFs on cbseacademic.nic.in |
| CBSE Class 10 | Science, Mathematics, Social Science | The same |
| CA Foundation (built 2027-01-02) | The four papers, 46 chapters | ICAI's study material for May 2027 exams onwards (boslive.icai.org), and the exam rules in ICAI's FAQ of 29 July 2026 |

Each keeps its `check` note, and uses a marking scheme Padhai already has: 70 + 30 for Physics, Chemistry and Biology, 80 + 20 for the other CBSE subjects, and GATE's 15 + 85. CA Foundation is the exception: each paper is out of 100, with a note on the pass rule (40 in each paper and 50% overall, in one sitting).

ICAI lists no units for some chapters, such as The Companies Act, 2013. Those have no topics, rather than made-up ones.

CBSE lists some topics that are only assessed inside school, never in the board exam. In Class 12 and in Class 10 Science they're left out. In Class 10 Social Science, where they're parts of a board chapter, they're kept and marked "internal only".

### C2: "An updated version is ready" (built 2027-01-01)

- When the author updates a template you added, Templates and Subjects show a quiet line for the term on show: "BTech sem 1 has an updated version. See what's new". Ready-made templates do the same.
- The window lists only chapters and topics that are new since your copy, all ticked. Press **Add to my subjects** to add the ticked ones, or **Skip this update**.
- **It only ever adds.** Nothing of yours is removed, renamed or reordered, and marks, progress, dates and notes aren't touched. Undo works. If the marking scheme changed, it says so and leaves yours alone.
- Something you deleted or renamed isn't offered again, because Padhai remembers what your copy came with.
- Templates from a long link or a file have no home to check, so they never show updates. Neither do copies added before this feature.
- A chapter you renamed still gets its new topics, and one its author renamed isn't added twice.
- **Saved data:** migration 17 adds `from` to a subject (which template, which version, and short fingerprints of what it held, about 2 KB a subject), or null. The rules are in `js/template-updates.js`.
- **Backend:** `padhai_template_updates`, one function that answers "which of these codes changed since?", with the same rules on blocks and hidden templates as opening one.

### C3: likes (built 2027-01-01)

- One like per person, which you can take back, on someone else's template. Cards show the number and Explore can sort by **Most liked**. Nobody sees who liked what.
- **Backend:** `pd_template_likes` and `padhai_template_like`. "Delete everything about me" removes your likes.

**Order:** C1 first, since it needs nothing from Supabase. C2 and C3 together after that, so the SQL is run only once.

## Before the JEE and NEET templates go live

The unit names were compared across several coaching sites, because NTA's website blocks automated reading. Someone should compare them once with the official PDFs on jeemain.nta.nic.in and neet.nta.nic.in.
