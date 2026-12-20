-- Padhai v2 backend: accounts and sync (Phase 6). Friends and groups arrive in Phase 7.
-- Paste ALL of this into Supabase > SQL Editor and press Run. It is safe to run again at any time.
--
-- Nobody can read or write these tables directly, not even a signed-in student. The browser may
-- only call the padhai_ functions below, and each one works on the caller's own rows only.

-- 1. Clear the functions from an earlier run, so each is recreated cleanly below
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and (p.proname like 'padhai\_%' or p.proname like 'pd\_%') loop
    execute format('drop function %s cascade', f);
  end loop;
end $$;

-- 2. Tables. Add columns later with "add column if not exists"; never drop one that holds data.

-- Each student's whole save, so it opens on all their devices. rev goes up by one on every save,
-- which is how a device knows whether another device saved in the meantime.
create table if not exists public.pd_saves (
  id   uuid primary key references auth.users on delete cascade,
  data jsonb not null,
  rev  bigint not null default 1,
  at   timestamptz not null default now()
);

-- 3. Lock-down: row level security on, and every direct privilege taken away
do $$ declare t text; begin
  foreach t in array array['pd_saves'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- 4. Functions the app calls

-- The caller's saved copy. Returns { rev: 0 } when there is none, and leaves out the data when
-- the device already has this revision (p_rev), so a quick check costs almost nothing.
create function public.padhai_pull(p_rev bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.pd_saves;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  select * into r from public.pd_saves where id = auth.uid();
  if not found then return jsonb_build_object('rev', 0); end if;
  return jsonb_build_object('rev', r.rev, 'at', r.at, 'data', case when r.rev is distinct from p_rev then r.data end);
end $$;

-- Save the caller's copy, but only on top of the revision the device last saw (p_rev).
-- If another device saved first, nothing changes and the newer copy comes back to choose from.
-- p_rev = 0 means "there is no copy yet"; if the copy was removed while this device still had
-- one (p_rev > 0), the save is refused with removed: true rather than quietly bringing it back.
create function public.padhai_push(p_data jsonb, p_rev bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.pd_saves; n bigint;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then raise exception 'That save is not valid'; end if;
  if octet_length(p_data::text) > 5000000 then raise exception 'There is too much data to save'; end if;
  if coalesce(p_rev, 0) = 0 then
    insert into public.pd_saves (id, data) values (auth.uid(), p_data) on conflict do nothing;
    get diagnostics n = row_count;
    if n = 1 then return jsonb_build_object('ok', true, 'rev', 1); end if;
  else
    update public.pd_saves set data = p_data, rev = rev + 1, at = now()
      where id = auth.uid() and rev = p_rev returning * into r;
    if found then return jsonb_build_object('ok', true, 'rev', r.rev); end if;
  end if;
  select * into r from public.pd_saves where id = auth.uid();
  if not found then return jsonb_build_object('ok', false, 'rev', 0, 'removed', true); end if;
  return jsonb_build_object('ok', false, 'rev', r.rev, 'at', r.at, 'data', r.data);
end $$;

-- Remove the caller's saved copy from the account. The data on their devices stays.
create function public.padhai_unsave()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  delete from public.pd_saves where id = auth.uid();
end $$;

-- 5. Grants: nobody may run anything, then signed-in students may run the padhai_ functions only
do $$ declare f record; begin
  for f in select p.oid::regprocedure s, p.proname n from pg_proc p join pg_namespace x on x.oid = p.pronamespace
           where x.nspname = 'public' and (p.proname like 'padhai\_%' or p.proname like 'pd\_%') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.s);
    if f.n like 'padhai\_%' then execute format('grant execute on function %s to authenticated', f.s); end if;
  end loop;
end $$;
