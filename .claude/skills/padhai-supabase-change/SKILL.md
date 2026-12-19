---
name: padhai-supabase-change
description: Add or change Padhai's Supabase backend (accounts, sync, friends, groups) without weakening privacy — rerunnable schema.sql, padhai_* functions, PGlite tests, and the browser calls. Use for any change to supabase/schema.sql or the code that calls it.
argument-hint: "<what the backend needs to do>"
---

# Change Padhai's backend safely

Change: $ARGUMENTS

Read `supabase/CLAUDE.md` first. It holds the security model and privacy rules. Look at `supabase/reference-v1.sql` for a working example of the same pattern.

1. **Design in your reply, then wait for OK if it touches existing data:**
   - the `padhai_*` function name and its arguments;
   - what it returns and who may call it;
   - everything it must refuse (not signed in, blocked, not a member, not shared, over a limit);
   - any table or column changes.
2. **SQL in `supabase/schema.sql`:**
   - Tables: `create table if not exists`, then add the name to the lock-down list (RLS on, privileges revoked).
   - Columns: `add column if not exists`.
   - Functions: `security definer set search_path=''` with `public.` before every name, starting with the sign-in check.
   - Don't loosen the final grant loop.
3. **Tests in `tests/db/`** (PGlite): the allowed case, plus each refused case.
4. **Browser side** in `js/features/cloud.js` (or the feature module):
   - call `POST /rest/v1/rpc/padhai_x` with the publishable key and the user's access token;
   - turn each refusal into a friendly message;
   - handle being offline.
   Extend `tests/mocks/` and add an e2e spec.
5. **Run** `npm test`.
6. **Tell Harshit:** "Open Supabase → SQL Editor, paste all of `supabase/schema.sql`, press Run, then push the app." The backend must go first.

Never ask for, print or store the Supabase secret key or the database password.
