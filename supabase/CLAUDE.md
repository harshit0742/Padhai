# supabase/: backend for accounts, sync, friends and groups

- `schema.sql` is the v2 backend, written in Phase 6 and extended in Phase 7. Harshit pastes all of it into Supabase → SQL Editor → Run, so it must be **safe to run again** at any time.
- `reference-v1.sql` is the working v1 backend. Read it for patterns, but don't copy it blindly: v2 may simplify it.

## Security model (never weaken)

1. **Tables** (`pd_*`): `create table if not exists`, new columns with `add column if not exists`. Never drop or rename a column that holds user data.
2. **Lock-down:** every table gets `enable row level security` and `revoke all ... from public, anon, authenticated`. The browser can't read or write any table directly.
3. **Functions:** the browser may only call `padhai_*` functions. Each is `security definer set search_path=''` (so every name is written `public.x`), starts with `if auth.uid() is null then raise exception 'Please sign in'; end if;`, and touches only rows the caller owns or was allowed to see.
4. **Grants:** a final loop revokes execute on everything, then grants execute on `padhai_*` to `authenticated` only.
5. **Rerunnable:** a `do $$` block at the top drops the old `padhai_*`/`pd_*` functions so they're recreated cleanly.

## Privacy rules enforced in SQL, not just the UI

- Each person chooses, per field (progress, streak, tasks, exams, marks), who may see it: only me, friends, or everyone. Marks default to only me.
- Blocked users see nothing of each other. A paused profile shares nothing.
- Group data needs each member's consent when they join.
- Abuse limits: friend requests and nudges per day, text lengths, group size.
- `padhai_forget` removes the caller's profile, friendships and shared progress. `padhai_unsave` removes their synced copy.

## Working on it

- Test every function in `tests/db/` with PGlite (a local Postgres in Node): one test for the allowed case and one for each refused case.
- Ask Harshit before changing anything that touches existing user data. After merging, remind him to run the whole `schema.sql` in the SQL Editor *before* the new app code goes live.
- Never ask for, write or store the Supabase secret key (`sb_secret_...`) or the database password.
