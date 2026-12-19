-- Padhai: accounts, friends and study groups. Paste ALL of this into Supabase > SQL Editor and press Run. Safe to run again.
-- Nobody can read these tables directly. The padhai_ functions below are the only way in, and they
-- return a piece of someone's progress only if that person has chosen to share it with the one asking.

do $$ declare f regprocedure; begin  -- clears functions from the earlier version
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and (p.proname like 'padhai\_%' or p.proname like 'pd\_%') loop execute format('drop function %s cascade',f); end loop; end $$;

create table if not exists public.pd_people(id uuid primary key references auth.users on delete cascade,
  username text not null unique check(username ~ '^[a-z0-9_]{3,20}$'), name text not null, college text not null default '', course text not null default '',
  young boolean not null default false, findable boolean not null default true, paused boolean not null default false,
  code text not null unique default upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)),
  aud jsonb not null default '{}', data jsonb not null default '{}', at timestamptz not null default now());
create table if not exists public.pd_friends(a uuid references public.pd_people on delete cascade, b uuid references public.pd_people on delete cascade, ok boolean not null default false, at timestamptz not null default now(), primary key(a,b), check(a<>b));
create table if not exists public.pd_blocks(a uuid references public.pd_people on delete cascade, b uuid references public.pd_people on delete cascade, primary key(a,b));
-- Every friend request ever sent today, so withdrawing and resending cannot dodge the daily limit.
create table if not exists public.pd_asklog(a uuid references public.pd_people on delete cascade, at timestamptz not null default now());
-- Read reports in Supabase > Table Editor > pd_reports.
create table if not exists public.pd_reports(id bigint generated always as identity primary key, a uuid, person uuid, grp uuid, why text, at timestamptz not null default now());
create table if not exists public.pd_groups(id uuid primary key default gen_random_uuid(), owner uuid not null references public.pd_people on delete cascade, name text not null, about text not null default '',
  kind text not null default 'study' check(kind in('study','exam','class','pair')), cover text not null default 'desk' check(cover in('desk','rain','night','lib')), goal text not null default '', due date,
  code text not null unique default upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)));
create table if not exists public.pd_members(gid uuid references public.pd_groups on delete cascade, uid uuid references public.pd_people on delete cascade, role text not null default 'member' check(role in('mod','member')),
  ok boolean not null default false, share text[] not null default '{}', by uuid, at timestamptz not null default now(), primary key(gid,uid));
create table if not exists public.pd_items(id uuid primary key default gen_random_uuid(), gid uuid not null references public.pd_groups on delete cascade, t text not null, at timestamptz not null default now());
create table if not exists public.pd_marks(item uuid references public.pd_items on delete cascade, uid uuid references public.pd_people on delete cascade, primary key(item,uid));
create table if not exists public.pd_checkins(uid uuid references public.pd_people on delete cascade, week date, goals jsonb not null, primary key(uid,week));
create table if not exists public.pd_pokes(a uuid references public.pd_people on delete cascade, b uuid references public.pd_people on delete cascade, kind text not null check(kind in('cheer','nudge')), msg int not null default 0 check(msg between 0 and 9), day date not null default current_date, at timestamptz not null default now(), primary key(a,b,kind,day));
-- Each student's own study data, so it opens on all their devices. Only that student's account can fetch it through the site.
create table if not exists public.pd_saves(id uuid primary key references auth.users on delete cascade, data jsonb not null, rev bigint not null default 1, at timestamptz not null default now());
do $$ declare t text; begin
  foreach t in array array['pd_saves','pd_people','pd_friends','pd_blocks','pd_asklog','pd_reports','pd_groups','pd_members','pd_items','pd_marks','pd_checkins','pd_pokes'] loop
    execute format('alter table public.%I enable row level security',t); execute format('revoke all on public.%I from public, anon, authenticated',t); end loop; end $$;

-- ---------- private helpers (the website cannot call these) ----------
create function public.pd_pals(x uuid, y uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.pd_friends where ok and ((a=x and b=y) or (a=y and b=x))) $$;
create function public.pd_wall(x uuid, y uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.pd_blocks where (a=x and b=y) or (a=y and b=x)) $$;
create function public.pd_in(g uuid, u uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.pd_members where gid=g and uid=u and ok) $$;
create function public.pd_lead(g uuid, u uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.pd_groups where id=g and owner=u) or exists(select 1 from public.pd_members where gid=g and uid=u and ok and role='mod') $$;
-- What viewer v may see of person o. In a group (g), only what o ticked for that group. "Only me" always wins.
create function public.pd_see(o uuid, v uuid, g uuid) returns jsonb language sql stable security definer set search_path='' as $$
  select case when o=v then p.data when p.paused or public.pd_wall(o,v) then '{}'::jsonb else coalesce((
    select jsonb_object_agg(e.key,e.value) from jsonb_each(p.data) e where case
      when g is null then coalesce(p.aud->>e.key,'me')='everyone' or (coalesce(p.aud->>e.key,'me')='friends' and public.pd_pals(o,v))
      else coalesce(p.aud->>e.key,'me')<>'me' and public.pd_in(g,v) and exists(select 1 from public.pd_members m where m.gid=g and m.uid=o and m.ok and e.key=any(m.share)) end),'{}'::jsonb) end
  from public.pd_people p where p.id=o $$;
create function public.pd_card(o uuid, v uuid, g uuid) returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',p.id,'name',p.name,'username',p.username,'college',p.college,'course',p.course,'data',d,'at',case when d ? 'study' then p.at end) from public.pd_people p, lateral (select public.pd_see(o,v,g) d) x where p.id=o $$;
create function public.pd_handover(g uuid, u uuid) returns void language plpgsql security definer set search_path='' as $$
declare n uuid; begin
  select uid into n from public.pd_members where gid=g and uid<>u and ok order by (role='mod') desc, at limit 1;
  if n is null then delete from public.pd_groups where id=g; else update public.pd_groups set owner=n where id=g; delete from public.pd_members where gid=g and uid=u; end if; end $$;
create function public.pd_room(g uuid) returns void language plpgsql security definer set search_path='' as $$
begin perform 1 from public.pd_groups where id=g for update;
  if (select count(*) from public.pd_members where gid=g) >= (select case kind when 'pair' then 2 else 30 end from public.pd_groups where id=g) then raise exception 'This group is full'; end if; end $$;
create function public.pd_me() returns uuid language plpgsql stable security definer set search_path='' as $$
begin if not exists(select 1 from public.pd_people where id=auth.uid()) then raise exception 'Set up your study profile first'; end if; return auth.uid(); end $$;

-- ---------- profile and sharing ----------
create function public.padhai_profile(p_username text, p_name text, p_college text, p_course text, p_young boolean) returns void language plpgsql security definer set search_path='' as $$
declare u text:=lower(trim(p_username)); begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  if u is null or u !~ '^[a-z0-9_]{3,20}$' then raise exception 'Usernames use 3 to 20 letters, numbers or _'; end if;
  if exists(select 1 from public.pd_people where username=u and id<>auth.uid()) then raise exception 'That username is taken'; end if;
  insert into public.pd_people(id,username,name,college,course,young,findable) values(auth.uid(),u,coalesce(nullif(left(trim(p_name),40),''),'Student'),left(coalesce(p_college,''),60),left(coalesce(p_course,''),60),coalesce(p_young,true),not coalesce(p_young,true))
  on conflict(id) do update set username=excluded.username,name=excluded.name,college=excluded.college,course=excluded.course,young=public.pd_people.young or excluded.young,findable=public.pd_people.findable and not excluded.young; end $$;
create function public.padhai_share(p_aud jsonb, p_data jsonb, p_paused boolean, p_findable boolean) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=public.pd_me(); y boolean; k text; w text; a jsonb:='{}'; d jsonb:='{}'; begin
  if length(p_data::text)>30000 then raise exception 'Too much to share'; end if;
  select young into y from public.pd_people where id=u;
  foreach k in array array['subjects','syllabus','tasks','study','exams','marks'] loop
    w:=coalesce(p_aud->>k,'me'); if w not in('everyone','friends','group','me') then w:='me'; end if;
    if y and w='everyone' then w:='friends'; end if; if y and k='marks' then w:='me'; end if;
    a:=a||jsonb_build_object(k,w);
    if w<>'me' and not coalesce(p_paused,true) and p_data ? k then d:=d||jsonb_build_object(k,p_data->k); end if; end loop;
  update public.pd_people set aud=a,data=d,paused=coalesce(p_paused,true),findable=coalesce(p_findable,false) and not y,at=now() where id=u; end $$;

-- ---------- account copy ----------
create function public.padhai_pull(p_rev bigint) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r public.pd_saves; begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  select * into r from public.pd_saves where id=auth.uid();
  if not found then return jsonb_build_object('rev',0); end if;
  return jsonb_build_object('rev',r.rev,'data',case when r.rev is distinct from p_rev then r.data end); end $$;
-- Saves only if nothing newer arrived from another device; otherwise hands back the newer copy.
create function public.padhai_push(p_data jsonb, p_rev bigint) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.pd_saves; n bigint; begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  if jsonb_typeof(p_data)<>'object' or length(p_data::text)>2000000 then raise exception 'There is too much data to save'; end if;
  insert into public.pd_saves(id,data) values(auth.uid(),p_data) on conflict do nothing; get diagnostics n=row_count;
  if n=1 then return jsonb_build_object('ok',true,'rev',1); end if;
  update public.pd_saves set data=p_data,rev=rev+1,at=now() where id=auth.uid() and rev=p_rev returning * into r;
  if found then return jsonb_build_object('ok',true,'rev',r.rev); end if;
  select * into r from public.pd_saves where id=auth.uid();
  return jsonb_build_object('ok',false,'rev',r.rev,'data',r.data); end $$;
create function public.padhai_unsave() returns void language sql security definer set search_path='' as $$ delete from public.pd_saves where id=auth.uid() $$;

-- ---------- friends ----------
create function public.padhai_find(p_q text) returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',p.id,'name',p.name,'username',p.username,'data',public.pd_see(p.id,auth.uid(),null)) from public.pd_people p
  where ((p.findable and p.username=lower(trim(both ' @' from p_q))) or p.code=upper(trim(p_q))) and p.id<>public.pd_me() and not public.pd_wall(p.id,auth.uid()) limit 1 $$;
create function public.padhai_ask(p_id uuid) returns text language plpgsql security definer set search_path='' as $$
declare u uuid:=public.pd_me(); begin
  if p_id=u or not exists(select 1 from public.pd_people where id=p_id) or public.pd_wall(u,p_id) then raise exception 'That person was not found'; end if;
  if public.pd_pals(u,p_id) then return 'You are already friends'; end if;
  if exists(select 1 from public.pd_friends where a=p_id and b=u) then update public.pd_friends set ok=true where a=p_id and b=u; return 'You are now friends'; end if;
  if (select count(*) from public.pd_asklog where a=u and at>now()-interval '1 day')>=20 then raise exception 'That is enough requests for today'; end if;
  insert into public.pd_asklog(a) values(u); insert into public.pd_friends(a,b) values(u,p_id) on conflict do nothing; return 'Request sent'; end $$;
create function public.padhai_accept(p_id uuid) returns void language sql security definer set search_path='' as $$ update public.pd_friends set ok=true where a=p_id and b=auth.uid() $$;
create function public.padhai_unfriend(p_id uuid) returns void language sql security definer set search_path='' as $$ delete from public.pd_friends where (a=p_id and b=auth.uid()) or (a=auth.uid() and b=p_id) $$;
create function public.padhai_block(p_id uuid, p_on boolean) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=public.pd_me(); begin
  if p_on then insert into public.pd_blocks values(u,p_id) on conflict do nothing; perform public.padhai_unfriend(p_id); delete from public.pd_pokes where a=p_id and b=u;
  else delete from public.pd_blocks where a=u and b=p_id; end if; end $$;
create function public.padhai_report(p_person uuid, p_group uuid, p_why text) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=public.pd_me(); begin
  if (select count(*) from public.pd_reports where a=u and at>now()-interval '1 day')>=10 then raise exception 'That is enough reports for today'; end if;
  insert into public.pd_reports(a,person,grp,why) values(u,p_person,p_group,left(p_why,500)); end $$;
-- A cheer or a nudge: one of each per person per day, from a fixed list of kind messages.
create function public.padhai_poke(p_id uuid, p_kind text, p_msg int) returns text language plpgsql security definer set search_path='' as $$
declare u uuid:=public.pd_me(); n int; begin
  if p_id=u or public.pd_wall(u,p_id) or not (public.pd_pals(u,p_id) or exists(select 1 from public.pd_members x join public.pd_members y on x.gid=y.gid where x.uid=u and y.uid=p_id and x.ok and y.ok)) then raise exception 'You can only do this with friends and group members'; end if;
  if (select count(*) from public.pd_pokes where a=u and day=current_date)>=40 then raise exception 'That is plenty for today'; end if;
  insert into public.pd_pokes(a,b,kind,msg) values(u,p_id,p_kind,p_msg) on conflict do nothing; get diagnostics n=row_count;
  return case when n=0 then 'Already sent today' when p_kind='cheer' then 'Cheer sent' else 'Nudge sent' end; end $$;

-- ---------- groups ----------
create function public.padhai_group(p_id uuid, p_name text, p_about text, p_kind text, p_cover text, p_goal text, p_due date, p_share text[]) returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=public.pd_me(); g uuid:=p_id; n text:=coalesce(nullif(left(trim(p_name),40),''),'Study group'); begin
  if g is null then
    if (select count(*) from public.pd_groups where owner=u)>=10 then raise exception 'You can make up to 10 groups'; end if;
    insert into public.pd_groups(owner,name,about,kind,cover,goal,due) values(u,n,left(coalesce(p_about,''),200),p_kind,p_cover,left(coalesce(p_goal,''),120),p_due) returning id into g;
    insert into public.pd_members(gid,uid,ok,share) values(g,u,true,coalesce(p_share,'{}'));
  else
    if not exists(select 1 from public.pd_groups where id=g and owner=u) then raise exception 'Only the group admin can do that'; end if;
    if p_kind='pair' and (select count(*) from public.pd_members where gid=g)>2 then raise exception 'A pair can only have two people'; end if;
    update public.pd_groups set name=n,about=left(coalesce(p_about,''),200),kind=p_kind,cover=p_cover,goal=left(coalesce(p_goal,''),120),due=p_due where id=g;
  end if; return g; end $$;
create function public.padhai_peek(p_code text) returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',g.id,'name',g.name,'about',g.about,'kind',g.kind,'n',(select count(*) from public.pd_members where gid=g.id and ok),'in',public.pd_in(g.id,auth.uid())) from public.pd_groups g where g.code=upper(trim(p_code)) and public.pd_me() is not null $$;
create function public.padhai_join(p_code text, p_share text[]) returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=public.pd_me(); g uuid; begin
  select id into g from public.pd_groups where code=upper(trim(p_code)); if g is null then raise exception 'That group was not found'; end if;
  if exists(select 1 from public.pd_groups where id=g and public.pd_wall(owner,u)) then raise exception 'That group was not found'; end if;
  if not exists(select 1 from public.pd_members where gid=g and uid=u) then perform public.pd_room(g); end if;
  insert into public.pd_members(gid,uid,ok,share) values(g,u,true,coalesce(p_share,'{}')) on conflict(gid,uid) do update set ok=true,share=excluded.share; return g; end $$;
create function public.padhai_invite(p_group uuid, p_id uuid) returns text language plpgsql security definer set search_path='' as $$
declare u uuid:=public.pd_me(); begin
  if not public.pd_lead(p_group,u) then raise exception 'Only the group admin can invite by name'; end if;
  if not public.pd_pals(u,p_id) then raise exception 'You can invite your friends'; end if;
  if exists(select 1 from public.pd_members where gid=p_group and uid=p_id) then return 'Already invited'; end if;
  perform public.pd_room(p_group); insert into public.pd_members(gid,uid,by) values(p_group,p_id,u); return 'Invitation sent'; end $$;
-- Accept an invitation, or change what you share with a group you are in. Nothing is shared before this.
create function public.padhai_consent(p_group uuid, p_share text[]) returns void language sql security definer set search_path='' as $$
  update public.pd_members set ok=true,share=coalesce(p_share,'{}') where gid=p_group and uid=auth.uid() $$;
create function public.padhai_leave(p_group uuid, p_user uuid) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=public.pd_me(); o uuid; begin
  select owner into o from public.pd_groups where id=p_group;
  if p_user is null then raise exception 'Choose someone'; end if;
  if p_user<>u then
    if not public.pd_lead(p_group,u) or p_user=o then raise exception 'Only the group admin can do that'; end if;
    if u<>o and exists(select 1 from public.pd_members where gid=p_group and uid=p_user and role='mod') then raise exception 'Only the group admin can do that'; end if;
    update public.pd_groups set code=upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)) where id=p_group;  -- the old invite link stops working
  end if;
  delete from public.pd_marks where uid=p_user and item in(select id from public.pd_items where gid=p_group);
  if p_user=o then perform public.pd_handover(p_group,o); else delete from public.pd_members where gid=p_group and uid=p_user; end if; end $$;
create function public.padhai_close(p_group uuid) returns void language sql security definer set search_path='' as $$ delete from public.pd_groups where id=p_group and owner=auth.uid() $$;
create function public.padhai_role(p_group uuid, p_user uuid, p_mod boolean) returns void language plpgsql security definer set search_path='' as $$
begin if not exists(select 1 from public.pd_groups where id=p_group and owner=public.pd_me()) then raise exception 'Only the group admin can do that'; end if;
  update public.pd_members set role=case when p_mod then 'mod' else 'member' end where gid=p_group and uid=p_user and ok; end $$;
create function public.padhai_item(p_group uuid, p_t text) returns void language plpgsql security definer set search_path='' as $$
begin if not public.pd_in(p_group,public.pd_me()) then raise exception 'Join the group first'; end if;
  if (select count(*) from public.pd_items where gid=p_group)>=40 then raise exception 'The list is full'; end if;
  insert into public.pd_items(gid,t) values(p_group,coalesce(nullif(left(trim(p_t),100),''),'Topic')); end $$;
create function public.padhai_mark(p_item uuid, p_on boolean) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=public.pd_me(); begin if not exists(select 1 from public.pd_items i where i.id=p_item and public.pd_in(i.gid,u)) then raise exception 'Join the group first'; end if;
  if p_on then insert into public.pd_marks values(p_item,u) on conflict do nothing; else delete from public.pd_marks where item=p_item and uid=u; end if; end $$;
create function public.padhai_unitem(p_item uuid) returns void language plpgsql security definer set search_path='' as $$
begin if not exists(select 1 from public.pd_items i where i.id=p_item and public.pd_lead(i.gid,public.pd_me())) then raise exception 'Only the group admin can do that'; end if; delete from public.pd_items where id=p_item; end $$;
create function public.padhai_checkin(p_week date, p_goals jsonb) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=public.pd_me(); g jsonb; begin
  if p_week is null or extract(isodow from p_week)<>1 or abs(p_week-current_date)>8 or jsonb_typeof(p_goals)<>'array' then raise exception 'That week does not look right'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('t',left(x->>'t',100),'d',coalesce(x->>'d','')='true')),'[]') into g from (select x from jsonb_array_elements(p_goals) x limit 3) q;
  insert into public.pd_checkins values(u,p_week,g) on conflict(uid,week) do update set goals=excluded.goals; end $$;

-- ---------- everything the site shows, in one call ----------
create function public.padhai_circle() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'me',(select jsonb_build_object('id',id,'code',code,'username',username,'name',name,'college',college,'course',course,'young',young,'goals',(select jsonb_build_object('w',week,'l',goals) from public.pd_checkins where uid=id order by week desc limit 1)) from public.pd_people where id=auth.uid()),
 'friends',coalesce((select jsonb_agg(public.pd_card(o,auth.uid(),null)) from (select case when a=auth.uid() then b else a end o from public.pd_friends where ok and auth.uid() in(a,b)) f where not public.pd_wall(o,auth.uid())),'[]'),
 'asks',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'username',p.username)) from public.pd_friends f join public.pd_people p on p.id=f.a where f.b=auth.uid() and not f.ok and not public.pd_wall(p.id,auth.uid())),'[]'),
 'sent',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name)) from public.pd_friends f join public.pd_people p on p.id=f.b where f.a=auth.uid() and not f.ok),'[]'),
 'blocked',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name)) from public.pd_blocks f join public.pd_people p on p.id=f.b where f.a=auth.uid()),'[]'),
 'invites',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'name',g.name,'about',g.about,'kind',g.kind,'by',(select name from public.pd_people where id=m.by))) from public.pd_members m join public.pd_groups g on g.id=m.gid where m.uid=auth.uid() and not m.ok and not coalesce(public.pd_wall(m.by,auth.uid()),false)),'[]'),
 'pokes',coalesce((select jsonb_agg(jsonb_build_object('from',p.id,'name',p.name,'kind',k.kind,'msg',k.msg,'at',k.at) order by k.at desc) from public.pd_pokes k join public.pd_people p on p.id=k.a where k.b=auth.uid() and k.at>now()-interval '7 days' and not public.pd_wall(p.id,auth.uid())),'[]'),
 'groups',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'name',g.name,'about',g.about,'kind',g.kind,'cover',g.cover,'goal',g.goal,'due',g.due,'code',g.code,'owner',g.owner,'share',me.share,
   'members',(select jsonb_agg(public.pd_card(m.uid,auth.uid(),g.id)||jsonb_build_object('role',m.role,'goals',case when m.uid=auth.uid() or ('goals'=any(m.share) and not p.paused) then (select jsonb_build_object('w',week,'l',goals) from public.pd_checkins c where c.uid=m.uid order by week desc limit 1) end) order by p.name) from public.pd_members m join public.pd_people p on p.id=m.uid where m.gid=g.id and m.ok and not public.pd_wall(m.uid,auth.uid())),
   'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'t',i.t,'who',coalesce((select jsonb_agg(k.uid) from public.pd_marks k where k.item=i.id and public.pd_in(g.id,k.uid) and not public.pd_wall(k.uid,auth.uid())),'[]')) order by i.at) from public.pd_items i where i.gid=g.id),'[]')) order by g.name)
   from public.pd_groups g join public.pd_members me on me.gid=g.id and me.uid=auth.uid() and me.ok),'[]')) $$;
-- Removes this person's profile, friendships and shared progress. Groups they run pass to the next member.
create function public.padhai_forget() returns void language plpgsql security definer set search_path='' as $$
declare g uuid; begin for g in select id from public.pd_groups where owner=auth.uid() loop perform public.pd_handover(g,auth.uid()); end loop; delete from public.pd_people where id=auth.uid(); end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure s, p.proname n from pg_proc p join pg_namespace x on x.oid=p.pronamespace where x.nspname='public' and (p.proname like 'padhai\_%' or p.proname like 'pd\_%') loop
    execute format('revoke execute on function %s from public, anon, authenticated',f.s);
    if f.n like 'padhai\_%' then execute format('grant execute on function %s to authenticated',f.s); end if; end loop; end $$;
