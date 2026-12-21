-- Padhai v2 backend: accounts and sync (Phase 6), profiles and friends (Phase 7).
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

-- A student's profile for friends: a unique handle, a display name, who may see each kind of
-- data (aud), and the small card of numbers they chose to share. card only ever holds the
-- kinds set to 'friends' or 'everyone'; anything set to 'me' never reaches the server.
create table if not exists public.pd_people (
  id      uuid primary key references auth.users on delete cascade,
  handle  text not null unique check (handle ~ '^[a-z0-9_]{3,20}$'),
  name    text not null check (char_length(name) between 1 and 40),
  aud     jsonb not null default '{}',
  card    jsonb not null default '{}',
  card_at timestamptz,
  at      timestamptz not null default now()
);

-- Friend requests and friendships. a asked b; ok turns true when b accepts.
create table if not exists public.pd_friends (
  a  uuid references public.pd_people on delete cascade,
  b  uuid references public.pd_people on delete cascade,
  ok boolean not null default false,
  at timestamptz not null default now(),
  primary key (a, b),
  check (a <> b)
);

-- a blocked b. Either way round, neither sees anything of the other.
create table if not exists public.pd_blocks (
  a  uuid references public.pd_people on delete cascade,
  b  uuid references public.pd_people on delete cascade,
  at timestamptz not null default now(),
  primary key (a, b),
  check (a <> b)
);

-- Every friend request sent, so cancelling and sending again can't get round the daily limit
create table if not exists public.pd_asklog (
  a  uuid references public.pd_people on delete cascade,
  at timestamptz not null default now()
);
create index if not exists pd_asklog_a_at on public.pd_asklog (a, at);

-- Reports about a person. Read them in Supabase > Table Editor > pd_reports.
create table if not exists public.pd_reports (
  id     bigint generated always as identity primary key,
  a      uuid,
  person uuid,
  why    text not null default '',
  at     timestamptz not null default now()
);

-- 3. Lock-down: row level security on, and every direct privilege taken away
do $$ declare t text; begin
  foreach t in array array['pd_saves', 'pd_people', 'pd_friends', 'pd_blocks', 'pd_asklog', 'pd_reports'] loop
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

-- 5. Friends. Private helpers first (pd_ names: the website can't call them), then padhai_ functions.

-- x and y are friends (an accepted request, either way round)
create function public.pd_pals(x uuid, y uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pd_friends where ok and ((a = x and b = y) or (a = y and b = x)))
$$;

-- x blocked y or y blocked x
create function public.pd_wall(x uuid, y uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pd_blocks where (a = x and b = y) or (a = y and b = x))
$$;

-- The caller's id, or an error when they have no profile yet
create function public.pd_me()
returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.pd_people where id = auth.uid()) then
    raise exception 'Set up your profile first: choose a handle on the Friends page.';
  end if;
  return auth.uid();
end $$;

-- What viewer v may see of person o's card: each kind set to 'everyone', plus each kind set to
-- 'friends' when they are friends. Nothing at all across a block. Your own card is all yours.
create function public.pd_see(o uuid, v uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when o = v then p.card
    when public.pd_wall(o, v) then '{}'::jsonb
    else coalesce((
      select jsonb_object_agg(e.key, e.value) from jsonb_each(p.card) e
      where coalesce(p.aud ->> e.key, 'me') = 'everyone'
         or (coalesce(p.aud ->> e.key, 'me') = 'friends' and public.pd_pals(o, v))
    ), '{}'::jsonb)
  end
  from public.pd_people p where p.id = o
$$;

-- Where o and v stand: me, friends, sent (v asked o), received (o asked v) or none
create function public.pd_status(o uuid, v uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when o = v then 'me'
    when public.pd_pals(o, v) then 'friends'
    when exists (select 1 from public.pd_friends where a = v and b = o) then 'sent'
    when exists (select 1 from public.pd_friends where a = o and b = v) then 'received'
    else 'none'
  end
$$;

-- Person o as viewer v sees them: name, handle, status and the part of the card v may see
create function public.pd_person(o uuid, v uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'handle', p.handle, 'name', p.name, 'status', public.pd_status(o, v),
    'card', c.card, 'at', case when c.card <> '{}'::jsonb then p.card_at end)
  from public.pd_people p, lateral (select public.pd_see(o, v) as card) c
  where p.id = o
$$;

-- A handle as typed ('@Riya_K ') in the stored form ('riya_k')
create function public.pd_handle(p_handle text)
returns text language sql immutable set search_path = '' as $$
  select lower(ltrim(btrim(coalesce(p_handle, '')), '@'))
$$;

-- Create or change the caller's profile. Returns it.
create function public.padhai_profile(p_handle text, p_name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare h text := public.pd_handle(p_handle); n text := left(btrim(coalesce(p_name, '')), 40);
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  if h !~ '^[a-z0-9_]{3,20}$' then raise exception 'A handle has 3 to 20 letters, numbers or _, like riya_k.'; end if;
  if n = '' then raise exception 'Type the name your friends know you by.'; end if;
  if exists (select 1 from public.pd_people where handle = h and id <> auth.uid()) then
    raise exception 'That handle is taken. Try another one.';
  end if;
  insert into public.pd_people (id, handle, name) values (auth.uid(), h, n)
    on conflict (id) do update set handle = excluded.handle, name = excluded.name;
  return jsonb_build_object('id', auth.uid(), 'handle', h, 'name', n);
exception when unique_violation then
  raise exception 'That handle is taken. Try another one.';
end $$;

-- Save who may see each kind of data, and the card itself. Kinds set to 'me' (or unknown
-- kinds, or anything not a choice) are dropped here, so they never sit on the server.
create function public.padhai_share(p_aud jsonb, p_card jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid; k text; w text; a jsonb := '{}'; c jsonb := '{}';
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  if p_card is null or jsonb_typeof(p_card) <> 'object' or p_aud is null or jsonb_typeof(p_aud) <> 'object' then
    raise exception 'That sharing choice is not valid.';
  end if;
  if octet_length(p_card::text) > 20000 then raise exception 'There is too much to share. Try again after removing some subjects.'; end if;
  foreach k in array array['progress', 'streak', 'tasks', 'exams', 'marks'] loop
    w := coalesce(p_aud ->> k, 'me');
    if w not in ('me', 'friends', 'everyone') then w := 'me'; end if;
    a := a || jsonb_build_object(k, w);
    if w <> 'me' and p_card ? k then c := c || jsonb_build_object(k, p_card -> k); end if;
  end loop;
  update public.pd_people set aud = a, card = c, card_at = now() where id = u;
end $$;

-- Everything for the Friends page in one call: the caller's profile (null until they make
-- one), friends with what each shares with them, requests both ways, and people they blocked.
create function public.padhai_me()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); p public.pd_people;
begin
  if u is null then raise exception 'Please sign in'; end if;
  select * into p from public.pd_people where id = u;
  if not found then return jsonb_build_object('profile', null); end if;
  return jsonb_build_object(
    'profile', jsonb_build_object('id', p.id, 'handle', p.handle, 'name', p.name, 'aud', p.aud),
    'friends', coalesce((select jsonb_agg(public.pd_person(x.id, u) order by x.name)
      from public.pd_people x where public.pd_pals(x.id, u)), '[]'::jsonb),
    'incoming', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'handle', x.handle, 'name', x.name) order by f.at desc)
      from public.pd_friends f join public.pd_people x on x.id = f.a where f.b = u and not f.ok), '[]'::jsonb),
    'outgoing', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'handle', x.handle, 'name', x.name) order by f.at desc)
      from public.pd_friends f join public.pd_people x on x.id = f.b where f.a = u and not f.ok), '[]'::jsonb),
    'blocked', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'handle', x.handle, 'name', x.name) order by x.name)
      from public.pd_blocks k join public.pd_people x on x.id = k.b where k.a = u), '[]'::jsonb)
  );
end $$;

-- Look someone up by their exact handle. Null when nobody has it, or a block stands between you.
-- There's no way to list or search everyone: you need to know the handle.
create function public.padhai_find(p_handle text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid; o uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  select id into o from public.pd_people where handle = public.pd_handle(p_handle);
  if o is null or public.pd_wall(o, u) then return null; end if;
  return public.pd_person(o, u);
end $$;

-- Send a friend request. If they already asked you, this accepts theirs. Returns the new status.
create function public.padhai_ask(p_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  if p_id = u then raise exception 'That’s you. Ask a friend for their handle.'; end if;
  if not exists (select 1 from public.pd_people where id = p_id) or public.pd_wall(p_id, u) then
    raise exception 'Nobody has that handle. Check the spelling with your friend.';
  end if;
  if public.pd_pals(p_id, u) then return 'friends'; end if;
  if exists (select 1 from public.pd_friends where a = p_id and b = u) then
    update public.pd_friends set ok = true, at = now() where a = p_id and b = u;
    return 'friends';
  end if;
  if exists (select 1 from public.pd_friends where a = u and b = p_id) then return 'sent'; end if;
  if (select count(*) from public.pd_asklog where a = u and at > now() - interval '1 day') >= 20 then
    raise exception 'You’ve sent 20 friend requests today. Try again tomorrow.';
  end if;
  if (select count(*) from public.pd_friends where a = u or b = u) >= 300 then
    raise exception 'You have 300 friends and requests, the most Padhai allows. Remove some first.';
  end if;
  insert into public.pd_friends (a, b) values (u, p_id);
  insert into public.pd_asklog (a) values (u);
  return 'sent';
end $$;

-- Accept (p_ok true) or decline a request someone sent the caller
create function public.padhai_answer(p_id uuid, p_ok boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  if not exists (select 1 from public.pd_friends where a = p_id and b = u and not ok) then
    raise exception 'That request isn’t there any more. They may have cancelled it.';
  end if;
  if coalesce(p_ok, false) then update public.pd_friends set ok = true, at = now() where a = p_id and b = u;
  else delete from public.pd_friends where a = p_id and b = u;
  end if;
end $$;

-- Unfriend, or cancel a request the caller sent
create function public.padhai_unfriend(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  delete from public.pd_friends where (a = u and b = p_id) or (a = p_id and b = u);
end $$;

-- Block someone: any friendship or request between you ends, and neither sees the other
create function public.padhai_block(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  if p_id = u then raise exception 'You can’t block yourself.'; end if;
  if not exists (select 1 from public.pd_people where id = p_id) then raise exception 'That person isn’t on Padhai any more.'; end if;
  delete from public.pd_friends where (a = u and b = p_id) or (a = p_id and b = u);
  insert into public.pd_blocks (a, b) values (u, p_id) on conflict do nothing;
end $$;

create function public.padhai_unblock(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  delete from public.pd_blocks where a = u and b = p_id;
end $$;

-- Report someone to Padhai's owner (pd_reports). At most 10 a day.
create function public.padhai_report(p_id uuid, p_why text)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  if p_id = u or not exists (select 1 from public.pd_people where id = p_id) then raise exception 'That person isn’t on Padhai any more.'; end if;
  if (select count(*) from public.pd_reports where a = u and at > now() - interval '1 day') >= 10 then
    raise exception 'You’ve sent 10 reports today. Try again tomorrow.';
  end if;
  insert into public.pd_reports (a, person, why) values (u, p_id, left(btrim(coalesce(p_why, '')), 500));
end $$;

-- One person's page: what they share with the caller. Refused across a block.
create function public.padhai_friend(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  if not exists (select 1 from public.pd_people where id = p_id) or public.pd_wall(p_id, u) then
    raise exception 'This person isn’t on Padhai any more, or can’t be seen.';
  end if;
  return public.pd_person(p_id, u);
end $$;

-- "Delete everything about me": the profile, friendships, requests, blocks and the saved copy.
-- Reports the caller sent stay, without their name. The sign-in itself stays.
create function public.padhai_forget()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  update public.pd_reports set a = null where a = auth.uid();
  delete from public.pd_people where id = auth.uid();
  delete from public.pd_saves where id = auth.uid();
end $$;

-- 6. Grants: nobody may run anything, then signed-in students may run the padhai_ functions only
do $$ declare f record; begin
  for f in select p.oid::regprocedure s, p.proname n from pg_proc p join pg_namespace x on x.oid = p.pronamespace
           where x.nspname = 'public' and (p.proname like 'padhai\_%' or p.proname like 'pd\_%') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.s);
    if f.n like 'padhai\_%' then execute format('grant execute on function %s to authenticated', f.s); end if;
  end loop;
end $$;
