-- Padhai v2 backend: accounts and sync (Phase 6), profiles, friends and study groups (Phase 7),
-- and feedback.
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

-- Study groups. Joining takes an invite code. made_by is whoever created it (for the daily limit).
create table if not exists public.pd_groups (
  id    uuid primary key default gen_random_uuid(),
  name  text not null check (char_length(name) between 1 and 60),
  about text not null default '' check (char_length(about) <= 300),
  kind  text not null default 'study' check (kind in ('study', 'exam', 'project')),
  code  text not null unique,
  made_by uuid,
  at    timestamptz not null default now()
);

-- Who is in each group, their role, and which kinds of data they agreed to share with it.
-- Every group has exactly one owner.
create table if not exists public.pd_members (
  gid   uuid references public.pd_groups on delete cascade,
  uid   uuid references public.pd_people on delete cascade,
  role  text not null default 'member' check (role in ('owner', 'admin', 'member')),
  share text[] not null default '{}',
  at    timestamptz not null default now(),
  primary key (gid, uid)
);
create index if not exists pd_members_uid on public.pd_members (uid);

-- A group's shared goals and tasks, and who has ticked each one
create table if not exists public.pd_items (
  id    uuid primary key default gen_random_uuid(),
  gid   uuid not null references public.pd_groups on delete cascade,
  kind  text not null default 'task' check (kind in ('goal', 'task')),
  title text not null check (char_length(title) between 1 and 120),
  due   date,
  added_by uuid,
  at    timestamptz not null default now()
);
create table if not exists public.pd_ticks (
  item uuid references public.pd_items on delete cascade,
  uid  uuid references public.pd_people on delete cascade,
  at   timestamptz not null default now(),
  primary key (item, uid)
);

-- "Studied 2 h today": one check-in per person per day, seen in each group they're in
create table if not exists public.pd_checkins (
  uid     uuid references public.pd_people on delete cascade,
  day     date not null,
  minutes int not null check (minutes between 0 and 1440),
  note    text not null default '' check (char_length(note) <= 140),
  at      timestamptz not null default now(),
  primary key (uid, day)
);

-- Friendly nudges: a nudged b in group gid. One per pair a day, and a daily limit in all.
create table if not exists public.pd_pokes (
  a   uuid references public.pd_people on delete cascade,
  b   uuid references public.pd_people on delete cascade,
  gid uuid references public.pd_groups on delete cascade,
  day date not null default current_date,
  at  timestamptz not null default now(),
  primary key (a, b, day)
);
create index if not exists pd_pokes_b on public.pd_pokes (b, at);

-- Cheers: a sent b one of the app's fixed kind messages (msg is its number, never free text).
-- One per pair a day; padhai_cheer clears a person's cheers after 30 days.
create table if not exists public.pd_cheers (
  a   uuid references public.pd_people on delete cascade,
  b   uuid references public.pd_people on delete cascade,
  msg smallint not null check (msg between 0 and 9),
  day date not null default current_date,
  at  timestamptz not null default now(),
  primary key (a, b, day),
  check (a <> b)
);
create index if not exists pd_cheers_b on public.pd_cheers (b, at);

-- Feedback about Padhai or a template, sent from the app. Read it in Supabase > Table Editor > pd_feedback.
-- who is the sender's account id. about is the template's name when it's about one.
create table if not exists public.pd_feedback (
  id    bigint generated always as identity primary key,
  who   uuid,
  kind  text not null check (kind in ('problem', 'idea', 'template', 'other')),
  body  text not null check (char_length(body) between 1 and 1000),
  about text not null default '' check (char_length(about) <= 80),
  page  text not null default '' check (char_length(page) <= 30),
  at    timestamptz not null default now()
);
create index if not exists pd_feedback_who_at on public.pd_feedback (who, at);

-- 3. Lock-down: row level security on, and every direct privilege taken away
do $$ declare t text; begin
  foreach t in array array['pd_saves', 'pd_people', 'pd_friends', 'pd_blocks', 'pd_asklog', 'pd_reports',
                           'pd_groups', 'pd_members', 'pd_items', 'pd_ticks', 'pd_checkins', 'pd_pokes', 'pd_cheers',
                           'pd_feedback'] loop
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
    'card', c.card, 'at', case when c.card <> '{}'::jsonb then p.card_at end,
    'cheered', exists (select 1 from public.pd_cheers k where k.a = v and k.b = o and k.day = current_date))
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

-- Save who may see each kind of data, and the card itself. A kind is kept only if it's shared
-- with friends or everyone, or the student agreed to share it with one of their groups;
-- anything else (and unknown kinds) is dropped here, so it never sits on the server.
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
    if p_card ? k and (w <> 'me' or exists (select 1 from public.pd_members where uid = u and k = any (share))) then
      c := c || jsonb_build_object(k, p_card -> k);
    end if;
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
      from public.pd_blocks k join public.pd_people x on x.id = k.b where k.a = u), '[]'::jsonb),
    -- Cheers the caller got in the last 7 days, newest 20, none from across a block
    'cheers', coalesce((select jsonb_agg(c.item order by c.at desc) from (
        select jsonb_build_object('id', x.id, 'name', x.name, 'handle', x.handle, 'msg', k.msg, 'at', k.at) as item, k.at
        from public.pd_cheers k join public.pd_people x on x.id = k.a
        where k.b = u and k.at > now() - interval '7 days' and not public.pd_wall(k.a, u)
        order by k.at desc limit 20) c), '[]'::jsonb)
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
  delete from public.pd_cheers where (a = u and b = p_id) or (a = p_id and b = u);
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

-- 6. Study groups. Private helpers first.

-- u is in group g
create function public.pd_in(g uuid, u uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pd_members where gid = g and uid = u)
$$;

-- u's role in g: 'owner', 'admin', 'member', or null when not in it
create function public.pd_role(g uuid, u uuid)
returns text language sql stable security definer set search_path = '' as $$
  select role from public.pd_members where gid = g and uid = u
$$;

-- Only the kinds Padhai knows, once each
create function public.pd_kinds(p text[])
returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct k order by k), '{}') from unnest(coalesce(p, '{}')) k
  where k in ('progress', 'streak', 'tasks', 'exams', 'marks')
$$;

-- Drop from u's card any kind no longer shared with anyone (after leaving a group, say)
create function public.pd_trim(u uuid)
returns void language sql security definer set search_path = '' as $$
  update public.pd_people p set card = coalesce((
    select jsonb_object_agg(e.key, e.value) from jsonb_each(p.card) e
    where coalesce(p.aud ->> e.key, 'me') <> 'me'
       or exists (select 1 from public.pd_members m where m.uid = u and e.key = any (m.share))
  ), '{}'::jsonb)
  where p.id = u
$$;

-- What viewer v sees of member o inside group g: only the kinds o agreed to share with g.
-- Nothing if either isn't in the group, or a block stands between them.
create function public.pd_see_in(o uuid, v uuid, g uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when not public.pd_in(g, o) or not public.pd_in(g, v) or public.pd_wall(o, v) then '{}'::jsonb
    else coalesce((
      select jsonb_object_agg(e.key, e.value) from jsonb_each(p.card) e, public.pd_members m
      where m.gid = g and m.uid = o and e.key = any (m.share)
    ), '{}'::jsonb)
  end
  from public.pd_people p where p.id = o
$$;

-- u leaves g. An owner hands the group to the longest-standing admin, else member; a group
-- left empty is deleted with everything in it.
create function public.pd_leave(g uuid, u uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare next_owner uuid;
begin
  if public.pd_role(g, u) = 'owner' then
    select uid into next_owner from public.pd_members where gid = g and uid <> u
      order by (role = 'admin') desc, at limit 1;
    if next_owner is null then
      delete from public.pd_groups where id = g;
      return;
    end if;
    update public.pd_members set role = 'owner' where gid = g and uid = next_owner;
  end if;
  delete from public.pd_ticks t using public.pd_items i where t.item = i.id and i.gid = g and t.uid = u;
  delete from public.pd_members where gid = g and uid = u;
end $$;

-- An 8-letter invite code without look-alike letters (no 0/O, 1/I/L)
create function public.pd_code()
returns text language plpgsql volatile set search_path = '' as $$
declare letters text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; c text;
begin
  loop
    c := '';
    for i in 1..8 loop c := c || substr(letters, 1 + floor(random() * length(letters))::int, 1); end loop;
    exit when not exists (select 1 from public.pd_groups where code = c);
  end loop;
  return c;
end $$;

-- A group's name, about and kind, checked
create function public.pd_group_text(p_name text, p_about text, p_kind text, out n text, out a text, out k text)
language plpgsql immutable set search_path = '' as $$
begin
  n := left(btrim(coalesce(p_name, '')), 60);
  a := left(btrim(coalesce(p_about, '')), 300);
  k := coalesce(p_kind, 'study');
  if n = '' then raise exception 'Give the group a name.'; end if;
  if k not in ('study', 'exam', 'project') then raise exception 'Choose study, exam prep or project.'; end if;
end $$;

-- The caller's groups, and nudges they got in the last two days
create function public.padhai_groups()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  return jsonb_build_object(
    'groups', coalesce((select jsonb_agg(jsonb_build_object(
        'id', g.id, 'name', g.name, 'kind', g.kind, 'role', m.role, 'share', to_jsonb(m.share),
        'members', (select count(*) from public.pd_members x where x.gid = g.id)) order by g.name)
      from public.pd_members m join public.pd_groups g on g.id = m.gid where m.uid = u), '[]'::jsonb),
    'pokes', coalesce((select jsonb_agg(jsonb_build_object('name', p.name, 'handle', p.handle, 'group', g.name, 'gid', g.id, 'at', k.at) order by k.at desc)
      from public.pd_pokes k join public.pd_people p on p.id = k.a join public.pd_groups g on g.id = k.gid
      where k.b = u and k.at > now() - interval '2 days' and not public.pd_wall(k.a, u)), '[]'::jsonb)
  );
end $$;

-- Start a group; the caller is its owner. Returns its id.
create function public.padhai_group_create(p_name text, p_about text, p_kind text, p_share text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid; t record; g uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  select * into t from public.pd_group_text(p_name, p_about, p_kind);
  if (select count(*) from public.pd_members where uid = u) >= 20 then raise exception 'You’re in 20 groups, the most Padhai allows. Leave one first.'; end if;
  if (select count(*) from public.pd_groups where made_by = u and at > now() - interval '1 day') >= 5 then
    raise exception 'You’ve started 5 groups today. Try again tomorrow.';
  end if;
  insert into public.pd_groups (name, about, kind, code, made_by) values (t.n, t.a, t.k, public.pd_code(), u) returning id into g;
  insert into public.pd_members (gid, uid, role, share) values (g, u, 'owner', public.pd_kinds(p_share));
  return g;
end $$;

-- What a code leads to, before joining: name, about, kind and size. Null for a wrong code.
create function public.padhai_group_peek(p_code text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  return (select jsonb_build_object('id', g.id, 'name', g.name, 'about', g.about, 'kind', g.kind,
      'members', (select count(*) from public.pd_members x where x.gid = g.id), 'joined', public.pd_in(g.id, u))
    from public.pd_groups g where g.code = upper(btrim(coalesce(p_code, ''))));
end $$;

-- Join with a code, sharing the kinds agreed to (p_share). At most 30 people in a group.
create function public.padhai_group_join(p_code text, p_share text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid; g uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  select id into g from public.pd_groups where code = upper(btrim(coalesce(p_code, ''))) for update;
  if g is null then raise exception 'No group has that code. Check it with whoever invited you.'; end if;
  if public.pd_in(g, u) then return g; end if;
  if (select count(*) from public.pd_members where gid = g) >= 30 then raise exception 'This group is full: 30 people is the most a group can have.'; end if;
  if (select count(*) from public.pd_members where uid = u) >= 20 then raise exception 'You’re in 20 groups, the most Padhai allows. Leave one first.'; end if;
  insert into public.pd_members (gid, uid, share) values (g, u, public.pd_kinds(p_share));
  return g;
end $$;

-- One group as a member sees it: details, the invite code, members with what each shares
-- with the group and their last week of check-ins, and the goals and tasks with who ticked them
create function public.padhai_group(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid; g public.pd_groups;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  select * into g from public.pd_groups where id = p_id;
  if not found or not public.pd_in(p_id, u) then raise exception 'You aren’t in this group, or it was closed.'; end if;
  return jsonb_build_object(
    'id', g.id, 'name', g.name, 'about', g.about, 'kind', g.kind, 'code', g.code,
    'role', public.pd_role(g.id, u),
    'share', (select to_jsonb(share) from public.pd_members where gid = g.id and uid = u),
    'members', (select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'handle', p.handle, 'role', m.role,
        'card', public.pd_see_in(p.id, u, g.id),
        'checkins', case when public.pd_wall(p.id, u) then '[]'::jsonb else coalesce((
          select jsonb_agg(jsonb_build_object('day', c.day, 'minutes', c.minutes, 'note', c.note) order by c.day desc)
          from public.pd_checkins c where c.uid = p.id and c.day >= current_date - 7), '[]'::jsonb) end,
        'nudged', exists (select 1 from public.pd_pokes k where k.a = u and k.b = p.id and k.day = current_date),
        'cheered', exists (select 1 from public.pd_cheers k where k.a = u and k.b = p.id and k.day = current_date))
      order by (m.role = 'owner') desc, (m.role = 'admin') desc, p.name)
      from public.pd_members m join public.pd_people p on p.id = m.uid where m.gid = g.id),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
        'id', i.id, 'kind', i.kind, 'title', i.title, 'due', i.due, 'mine', i.added_by = u,
        'done', coalesce((select jsonb_agg(t.uid) from public.pd_ticks t where t.item = i.id), '[]'::jsonb))
      order by i.kind, i.due nulls last, i.at)
      from public.pd_items i where i.gid = g.id), '[]'::jsonb)
  );
end $$;

-- Change the group's name, about or kind (owner and admins)
create function public.padhai_group_update(p_id uuid, p_name text, p_about text, p_kind text)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid; t record;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  if coalesce(public.pd_role(p_id, u), 'member') = 'member' then raise exception 'Only the group’s owner and admins can change it.'; end if;
  select * into t from public.pd_group_text(p_name, p_about, p_kind);
  update public.pd_groups set name = t.n, about = t.a, kind = t.k where id = p_id;
end $$;

-- Change what the caller shares with one group
create function public.padhai_group_share(p_id uuid, p_share text[])
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  if not public.pd_in(p_id, u) then raise exception 'You aren’t in this group, or it was closed.'; end if;
  update public.pd_members set share = public.pd_kinds(p_share) where gid = p_id and uid = u;
  perform public.pd_trim(u);
end $$;

-- The owner makes a member an admin, or an admin a member again
create function public.padhai_group_role(p_id uuid, p_uid uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  if public.pd_role(p_id, u) is distinct from 'owner' then raise exception 'Only the group’s owner can change roles.'; end if;
  if p_role not in ('admin', 'member') then raise exception 'Choose admin or member.'; end if;
  if p_uid = u or not public.pd_in(p_id, p_uid) then raise exception 'That person isn’t in this group any more.'; end if;
  update public.pd_members set role = p_role where gid = p_id and uid = p_uid;
end $$;

-- Remove someone from the group: the owner may remove anyone, an admin only members
create function public.padhai_group_remove(p_id uuid, p_uid uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid; mine text := public.pd_role(p_id, auth.uid()); theirs text := public.pd_role(p_id, p_uid);
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  if theirs is null then raise exception 'That person isn’t in this group any more.'; end if;
  if p_uid = u then raise exception 'To leave, use Leave group.'; end if;
  if not (mine = 'owner' or (mine = 'admin' and theirs = 'member')) then
    raise exception 'Only the owner, or an admin for members, can remove people.';
  end if;
  perform public.pd_leave(p_id, p_uid);
  perform public.pd_trim(p_uid);
end $$;

-- Leave a group (an owner hands it on; the last one out closes it)
create function public.padhai_group_leave(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  if not public.pd_in(p_id, u) then return; end if;
  perform public.pd_leave(p_id, u);
  perform public.pd_trim(u);
end $$;

-- Close a group for everyone (owner only): its members, goals, tasks and nudges go with it
create function public.padhai_group_close(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid; members uuid[];
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  if public.pd_role(p_id, u) is distinct from 'owner' then raise exception 'Only the group’s owner can close it.'; end if;
  select array_agg(uid) into members from public.pd_members where gid = p_id;
  delete from public.pd_groups where id = p_id;
  perform public.pd_trim(m) from unnest(members) m;
end $$;

-- Add a shared goal or task. Any member may; at most 50 in a group.
create function public.padhai_item_add(p_id uuid, p_kind text, p_title text, p_due date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid; t text := left(btrim(coalesce(p_title, '')), 120); i uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  if not public.pd_in(p_id, u) then raise exception 'You aren’t in this group, or it was closed.'; end if;
  if t = '' then raise exception 'Write what the goal or task is.'; end if;
  if coalesce(p_kind, '') not in ('goal', 'task') then raise exception 'Choose goal or task.'; end if;
  if (select count(*) from public.pd_items where gid = p_id) >= 50 then raise exception 'This group has 50 goals and tasks, the most it can hold. Remove a finished one first.'; end if;
  insert into public.pd_items (gid, kind, title, due, added_by) values (p_id, p_kind, t, p_due, u) returning id into i;
  return i;
end $$;

-- Remove a goal or task: whoever added it, or the owner and admins
create function public.padhai_item_remove(p_item uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid; i public.pd_items;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  select * into i from public.pd_items where id = p_item;
  if not found or not public.pd_in(i.gid, u) then raise exception 'That goal or task isn’t there any more.'; end if;
  if i.added_by is distinct from u and coalesce(public.pd_role(i.gid, u), 'member') = 'member' then
    raise exception 'Only whoever added it, or the owner and admins, can remove it.';
  end if;
  delete from public.pd_items where id = p_item;
end $$;

-- Tick (p_done true) or untick a goal or task for the caller
create function public.padhai_item_tick(p_item uuid, p_done boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid; g uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  select gid into g from public.pd_items where id = p_item;
  if g is null or not public.pd_in(g, u) then raise exception 'That goal or task isn’t there any more.'; end if;
  if coalesce(p_done, false) then insert into public.pd_ticks (item, uid) values (p_item, u) on conflict do nothing;
  else delete from public.pd_ticks where item = p_item and uid = u;
  end if;
end $$;

-- Check in for a day (the device's own date, which may be a day off the server's in another
-- time zone): minutes studied and a short note. Checking in again changes it.
create function public.padhai_checkin(p_day date, p_minutes int, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  if p_day is null or p_day < current_date - 1 or p_day > current_date + 1 then raise exception 'You can only check in for today.'; end if;
  if p_minutes is null or p_minutes < 0 or p_minutes > 1440 then raise exception 'Choose how long you studied, up to 24 hours.'; end if;
  insert into public.pd_checkins (uid, day, minutes, note) values (u, p_day, p_minutes, left(btrim(coalesce(p_note, '')), 140))
    on conflict (uid, day) do update set minutes = excluded.minutes, note = excluded.note, at = now();
end $$;

-- A friendly nudge to someone in a shared group: once a day each, 20 a day in all
create function public.padhai_poke(p_id uuid, p_uid uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  if p_uid = u then raise exception 'You can’t nudge yourself.'; end if;
  if not public.pd_in(p_id, u) or not public.pd_in(p_id, p_uid) or public.pd_wall(u, p_uid) then
    raise exception 'That person isn’t in this group any more.';
  end if;
  if exists (select 1 from public.pd_pokes where a = u and b = p_uid and day = current_date) then
    raise exception 'You’ve already nudged them today. Try again tomorrow.';
  end if;
  if (select count(*) from public.pd_pokes where a = u and day = current_date) >= 20 then
    raise exception 'You’ve sent 20 nudges today. Try again tomorrow.';
  end if;
  insert into public.pd_pokes (a, b, gid) values (u, p_uid, p_id);
end $$;

-- A cheer for a friend or someone in one of your groups: one of the app's five messages
-- (only its number is stored), once a day each, 30 a day in all
create function public.padhai_cheer(p_uid uuid, p_msg int)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  u := public.pd_me();
  if p_uid = u then raise exception 'You can’t cheer for yourself.'; end if;
  if p_msg is null or p_msg < 0 or p_msg > 4 then raise exception 'Choose one of the cheers.'; end if;
  if not exists (select 1 from public.pd_people where id = p_uid) or public.pd_wall(u, p_uid)
     or not (public.pd_pals(u, p_uid) or exists (
       select 1 from public.pd_members x join public.pd_members y on y.gid = x.gid where x.uid = u and y.uid = p_uid)) then
    raise exception 'You can cheer for your friends and people in your groups.';
  end if;
  if exists (select 1 from public.pd_cheers where a = u and b = p_uid and day = current_date) then
    raise exception 'You’ve already cheered for them today. Try again tomorrow.';
  end if;
  if (select count(*) from public.pd_cheers where a = u and day = current_date) >= 30 then
    raise exception 'You’ve sent 30 cheers today. Try again tomorrow.';
  end if;
  -- Their old cheers go, so the table stays small
  delete from public.pd_cheers where b = p_uid and at < now() - interval '30 days';
  insert into public.pd_cheers (a, b, msg) values (u, p_uid, p_msg);
end $$;

-- Send feedback to Padhai's owner (pd_feedback). Needs an account but no profile. At most 10 a day.
create function public.padhai_feedback(p_kind text, p_body text, p_about text, p_page text)
returns void language plpgsql security definer set search_path = '' as $$
declare t text := btrim(coalesce(p_body, ''), E' \t\r\n');
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  if p_kind is null or p_kind not in ('problem', 'idea', 'template', 'other') then raise exception 'Pick what your feedback is about.'; end if;
  if t = '' then raise exception 'Write your feedback first.'; end if;
  if (select count(*) from public.pd_feedback where who = auth.uid() and at > now() - interval '1 day') >= 10 then
    raise exception 'You’ve sent 10 messages today. Thank you! Try again tomorrow.';
  end if;
  insert into public.pd_feedback (who, kind, body, about, page)
    values (auth.uid(), p_kind, left(t, 1000), left(btrim(coalesce(p_about, '')), 80), left(btrim(coalesce(p_page, '')), 30));
end $$;

-- 7. "Delete everything about me": the profile, friendships, requests, blocks, groups (an owned
-- group passes to the next member), check-ins and the saved copy. Reports and feedback the caller
-- sent stay, without their name. The sign-in itself stays.
create function public.padhai_forget()
returns void language plpgsql security definer set search_path = '' as $$
declare g uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  update public.pd_reports set a = null where a = auth.uid();
  update public.pd_feedback set who = null where who = auth.uid();
  for g in select gid from public.pd_members where uid = auth.uid() loop
    perform public.pd_leave(g, auth.uid());
  end loop;
  delete from public.pd_people where id = auth.uid();
  delete from public.pd_saves where id = auth.uid();
end $$;

-- 8. Grants: nobody may run anything, then signed-in students may run the padhai_ functions only
do $$ declare f record; begin
  for f in select p.oid::regprocedure s, p.proname n from pg_proc p join pg_namespace x on x.oid = p.pronamespace
           where x.nspname = 'public' and (p.proname like 'padhai\_%' or p.proname like 'pd\_%') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.s);
    if f.n like 'padhai\_%' then execute format('grant execute on function %s to authenticated', f.s); end if;
  end loop;
end $$;
