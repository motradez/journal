-- Community: Freunde, Einladungen, geteilte Summen, Erinnerungen und Beiträge. Nach schema.sql einmal im SQL Editor ausführen.
-- Mehrfaches Ausführen schadet nicht. Die Tabelle records bleibt unberührt: Einträge sieht weiterhin nur, wem sie gehören.
begin;

create table if not exists public.profiles (
  user_id uuid   primary key default auth.uid() references auth.users (id) on delete cascade,
  name    text   not null check (char_length(btrim(name)) between 1 and 30),
  share   text[] not null default '{goals,habits,journal,food}' check (share <@ '{goals,habits,journal,food,trading}'::text[])
);
create table if not exists public.friends (
  a     uuid not null references public.profiles (user_id) on delete cascade,
  b     uuid not null references public.profiles (user_id) on delete cascade,
  since timestamptz not null default now(),
  primary key (a, b),
  check (a < b)
);
create index if not exists friends_b on public.friends (b);
create table if not exists public.invites (
  code       uuid primary key default gen_random_uuid(),
  owner      uuid not null default auth.uid() references public.profiles (user_id) on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days'
);
create table if not exists public.stats (
  user_id    uuid not null default auth.uid() references public.profiles (user_id) on delete cascade,
  period     text not null check (period ~ '^[0-9]{4}-(W[0-9]{2}|[0-9]{2})$'),
  data       jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) < 500),
  updated_at timestamptz not null default now(),
  primary key (user_id, period)
);

-- Erinnerung der Woche: ein Foto mit kurzem Text je Person und Woche. tag ändert sich mit dem Foto, so lädt die App jedes nur einmal.
create table if not exists public.memories (
  user_id uuid not null default auth.uid() references public.profiles (user_id) on delete cascade,
  week    text not null check (week ~ '^[0-9]{4}-W[0-9]{2}$'),
  text    text not null default '' check (char_length(text) <= 140),
  photo   text not null check (octet_length(photo) <= 500000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$'),
  tag     text generated always as (md5(photo)) stored,
  primary key (user_id, week)
);

-- Was nicht freigegeben ist, wird hier gestrichen, egal was die App schickt.
create or replace function public.filter_stats() returns trigger
language plpgsql security definer set search_path = '' as $$
declare allowed text[];
begin
  select p.share into allowed from public.profiles p where p.user_id = new.user_id for share;
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into new.data
    from jsonb_each(new.data) e where e.key = any (allowed);
  new.updated_at := clock_timestamp();
  return new;
end $$;
drop trigger if exists filter_stats on public.stats;
create trigger filter_stats before insert or update on public.stats
  for each row execute function public.filter_stats();

-- Eine Kategorie abschalten entfernt sie sofort auch aus allen früheren Zeiträumen.
create or replace function public.refilter_stats() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.stats s set data = s.data where s.user_id = new.user_id;
  return null;
end $$;
drop trigger if exists refilter_stats on public.profiles;
create trigger refilter_stats after update of share on public.profiles
  for each row execute function public.refilter_stats();

-- Wer einlädt, zeigt der Link schon vor dem Anmelden. Ohne gültigen Code kommt nichts zurück.
create or replace function public.invite_name(invite uuid) returns text
language sql stable security definer set search_path = '' as $$
  select p.name from public.invites i join public.profiles p on p.user_id = i.owner
  where i.code = invite and i.expires_at > now()
$$;

create or replace function public.accept_invite(invite uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); host uuid;
begin
  if me is null or not exists (select 1 from public.profiles p where p.user_id = me) then raise exception 'profile required'; end if;
  delete from public.invites i where i.code = invite and i.expires_at > now() and i.owner <> me returning i.owner into host;
  if host is null then raise exception 'invite invalid'; end if;
  insert into public.friends (a, b) values (least(me, host), greatest(me, host)) on conflict do nothing;
end $$;

-- Wer die App betreibt: das älteste Konto. Nur dieses Konto gibt E-Mails frei.
create table if not exists public.app_owner (
  one     boolean primary key default true check (one),
  user_id uuid not null references auth.users (id) on delete cascade
);
insert into public.app_owner (user_id) select u.id from auth.users u order by u.created_at limit 1 on conflict do nothing;
create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_owner o where o.user_id = auth.uid())
$$;
create table if not exists public.allowed_emails (
  email    text primary key check (email = lower(btrim(email)) and email ~ '^[^@[:space:]]+@[^@[:space:]]+$' and char_length(email) <= 254),
  joined   boolean not null default false,
  added_at timestamptz not null default now()
);

-- Neue Konten nur mit freigegebener E-Mail. Kommt jemand über einen gültigen Einladungslink, entsteht die Freundschaft im selben Schritt.
create or replace function public.join_by_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
declare host uuid;
begin
  update public.allowed_emails e set joined = true where e.email = lower(btrim(new.email));
  if not found then raise exception 'email not allowed'; end if;
  delete from public.invites i where i.code::text = lower(new.raw_user_meta_data ->> 'invite') and i.expires_at > now() returning i.owner into host;
  insert into public.profiles (user_id, name)
    values (new.id, coalesce(nullif(btrim(left(btrim(new.raw_user_meta_data ->> 'name'), 30)), ''), 'Freund'));
  if host is not null then insert into public.friends (a, b) values (least(new.id, host), greatest(new.id, host)); end if;
  return null;
end $$;
drop trigger if exists join_by_invite on auth.users;
create trigger join_by_invite after insert on auth.users
  for each row execute function public.join_by_invite();

revoke all on function public.filter_stats(), public.refilter_stats(), public.join_by_invite() from public, anon, authenticated;
revoke all on function public.accept_invite(uuid), public.invite_name(uuid), public.is_owner() from public, anon, authenticated;
grant execute on function public.accept_invite(uuid), public.is_owner() to authenticated;
grant execute on function public.invite_name(uuid) to anon, authenticated;

alter table public.profiles enable row level security;
alter table public.friends  enable row level security;
alter table public.invites  enable row level security;
alter table public.stats    enable row level security;
alter table public.memories enable row level security;
alter table public.app_owner      enable row level security;
alter table public.allowed_emails enable row level security;
revoke all on public.profiles, public.friends, public.invites, public.stats, public.memories, public.app_owner, public.allowed_emails from anon, authenticated;
grant select, insert, update (name, share) on public.profiles to authenticated;
grant select, delete on public.friends to authenticated;
grant select, delete, insert (owner) on public.invites to authenticated;
grant select, insert, update on public.stats to authenticated;
grant select, insert, update, delete on public.memories to authenticated;
grant select, delete, insert (email) on public.allowed_emails to authenticated;

drop policy if exists "profil sehen" on public.profiles;
drop policy if exists "profil anlegen" on public.profiles;
drop policy if exists "profil ändern" on public.profiles;
create policy "profil sehen" on public.profiles for select to authenticated using (
  user_id = (select auth.uid()) or exists (select 1 from public.friends f
    where (f.a = (select auth.uid()) and f.b = profiles.user_id) or (f.b = (select auth.uid()) and f.a = profiles.user_id)));
create policy "profil anlegen" on public.profiles for insert to authenticated with check (user_id = (select auth.uid()));
create policy "profil ändern" on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Anlegen geht nur über Einladung oder angenommene Anfrage, beenden darf jeder von beiden.
drop policy if exists "freunde sehen" on public.friends;
drop policy if exists "freunde beenden" on public.friends;
create policy "freunde sehen" on public.friends for select to authenticated using ((select auth.uid()) in (a, b));
create policy "freunde beenden" on public.friends for delete to authenticated using ((select auth.uid()) in (a, b));

drop policy if exists "eigene einladungen" on public.invites;
create policy "eigene einladungen" on public.invites for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

drop policy if exists "freigaben" on public.allowed_emails;
create policy "freigaben" on public.allowed_emails for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

drop policy if exists "summen sehen" on public.stats;
drop policy if exists "summen anlegen" on public.stats;
drop policy if exists "summen ändern" on public.stats;
create policy "summen sehen" on public.stats for select to authenticated using (
  user_id = (select auth.uid()) or exists (select 1 from public.friends f
    where (f.a = (select auth.uid()) and f.b = stats.user_id) or (f.b = (select auth.uid()) and f.a = stats.user_id)));
create policy "summen anlegen" on public.stats for insert to authenticated with check (user_id = (select auth.uid()));
create policy "summen ändern" on public.stats for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "erinnerungen sehen" on public.memories;
drop policy if exists "eigene erinnerungen" on public.memories;
create policy "erinnerungen sehen" on public.memories for select to authenticated using (
  exists (select 1 from public.friends f
    where (f.a = (select auth.uid()) and f.b = memories.user_id) or (f.b = (select auth.uid()) and f.a = memories.user_id)));
create policy "eigene erinnerungen" on public.memories for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Kontonamen wie @jonas: eindeutig, damit man sich findet. Neue Profile bekommen einen aus dem Namen.
alter table public.profiles add column if not exists handle text;
create or replace function public.free_handle(name text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare base text; try text; n int := 1;
begin
  base := (replace(replace(replace(replace(lower(name), 'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'), 'ß', 'ss'));
  base := left(regexp_replace(base, '[^a-z0-9_]', '', 'g'), 12);
  if char_length(base) < 3 then base := left(base || 'ascend', 12); end if;
  try := base;
  while exists (select 1 from public.profiles p where p.handle = try) loop n := n + 1; try := left(base, 15 - char_length(n::text)) || n; end loop;
  return try;
end $$;
create or replace function public.give_handle() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.handle is null then new.handle := public.free_handle(new.name); end if;
  return new;
end $$;
drop trigger if exists give_handle on public.profiles;
create trigger give_handle before insert on public.profiles for each row execute function public.give_handle();
do $$ declare p record; begin
  for p in select user_id, name from public.profiles where handle is null loop
    update public.profiles set handle = public.free_handle(p.name) where user_id = p.user_id;
  end loop;
end $$;
alter table public.profiles alter column handle set not null;
alter table public.profiles drop constraint if exists profiles_handle_check;
alter table public.profiles add constraint profiles_handle_check check (handle ~ '^[a-z0-9_]{3,15}$');
create unique index if not exists profiles_handle on public.profiles (handle);
grant update (handle) on public.profiles to authenticated;

-- Freundschaftsanfragen, Profilbilder und Beiträge. Auf diese Tabellen kommt niemand direkt, nur über die Funktionen darunter.
create table if not exists public.friend_requests (
  sender   uuid not null references public.profiles (user_id) on delete cascade,
  receiver uuid not null references public.profiles (user_id) on delete cascade,
  at       timestamptz not null default now(),
  primary key (sender, receiver),
  check (sender <> receiver)
);
create table if not exists public.faces (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  photo   text not null check (octet_length(photo) <= 60000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$')
);
-- owner ist, wem die Unterhaltung gehört. Wer mit dieser Person befreundet ist, sieht den Beitrag und alle Antworten.
create table if not exists public.posts (
  id      uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  owner   uuid not null references public.profiles (user_id) on delete cascade,
  root    uuid references public.posts (id) on delete cascade,
  parent  uuid references public.posts (id) on delete set null,
  quote   uuid references public.posts (id) on delete set null,
  kind    text check (kind in ('lesson', 'memory')),
  text    text not null default '' check (char_length(text) <= 280),
  photos  int  not null default 0 check (photos between 0 and 4),
  at      timestamptz not null default clock_timestamp()
);
create index if not exists posts_user on public.posts (user_id, at desc);
create index if not exists posts_root on public.posts (root);
create index if not exists posts_parent on public.posts (parent);
create index if not exists posts_quote on public.posts (quote);
create table if not exists public.post_photos (
  post_id uuid not null references public.posts (id) on delete cascade,
  n       int  not null check (n between 1 and 4),
  photo   text not null check (octet_length(photo) <= 500000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$'),
  primary key (post_id, n)
);
create table if not exists public.reactions (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  what    text not null check (what in ('like', 'repost', 'mark', 'view')),
  at      timestamptz not null default clock_timestamp(),
  primary key (post_id, what, user_id)
);
create index if not exists reactions_user on public.reactions (user_id, what, at desc);
alter table public.friend_requests enable row level security;
alter table public.faces           enable row level security;
alter table public.posts           enable row level security;
alter table public.post_photos     enable row level security;
alter table public.reactions       enable row level security;
revoke all on public.friend_requests, public.faces, public.posts, public.post_photos, public.reactions from anon, authenticated;

create or replace function public.is_friend(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select other = auth.uid() or exists (select 1 from public.friends f where f.a = least(other, auth.uid()) and f.b = greatest(other, auth.uid()))
$$;

-- Suche: ganze E-Mail oder Anfang von Name und Kontoname. Die E-Mail selbst kommt nie zurück.
create or replace function public.find_people(q text) returns table (user_id uuid, name text, handle text, state text)
language plpgsql stable security definer set search_path = '' as $$
declare s text := lower(btrim(q)); h text;
begin
  if not exists (select 1 from public.profiles p where p.user_id = auth.uid()) then raise exception 'profile required'; end if;
  h := ltrim(s, '@');
  if char_length(h) < 2 then return; end if;
  return query select p.user_id, p.name, p.handle,
      case when public.is_friend(p.user_id) then 'friend'
           when exists (select 1 from public.friend_requests r where r.sender = auth.uid() and r.receiver = p.user_id) then 'sent'
           when exists (select 1 from public.friend_requests r where r.receiver = auth.uid() and r.sender = p.user_id) then 'received'
           else 'none' end
    from public.profiles p
    where p.user_id <> auth.uid() and case when position('@' in h) > 0
      then p.user_id in (select u.id from auth.users u where lower(u.email) = h)
      else starts_with(p.handle, h) or starts_with(lower(p.name), h) or position(' ' || h in lower(p.name)) > 0 end
    order by (p.handle = h) desc, p.name, p.handle limit 10;
end $$;
create or replace function public.friend_asks() returns table (user_id uuid, name text, handle text, state text)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.name, p.handle, case when r.receiver = auth.uid() then 'received' else 'sent' end
  from public.friend_requests r join public.profiles p on p.user_id = case when r.receiver = auth.uid() then r.sender else r.receiver end
  where auth.uid() in (r.sender, r.receiver) order by r.at desc
$$;
-- Haben beide gefragt, seid ihr sofort verbunden.
create or replace function public.ask_friend(other uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from public.profiles p where p.user_id = me) then raise exception 'profile required'; end if;
  if other = me or not exists (select 1 from public.profiles p where p.user_id = other) then raise exception 'not found'; end if;
  if public.is_friend(other) then return 'friend'; end if;
  if exists (select 1 from public.friend_requests r where r.sender = other and r.receiver = me) then
    insert into public.friends (a, b) values (least(me, other), greatest(me, other)) on conflict do nothing;
    return 'friend';
  end if;
  if (select count(*) from public.friend_requests r where r.sender = me) >= 50 then raise exception 'too many'; end if;
  insert into public.friend_requests (sender, receiver) values (me, other) on conflict do nothing;
  return 'sent';
end $$;
create or replace function public.answer_friend(other uuid, yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if yes and not exists (select 1 from public.friend_requests r where r.sender = other and r.receiver = me) then raise exception 'not found'; end if;
  if yes then insert into public.friends (a, b) values (least(me, other), greatest(me, other)) on conflict do nothing; end if;
  delete from public.friend_requests r where (r.sender = other and r.receiver = me) or (r.sender = me and r.receiver = other);
end $$;
create or replace function public.clear_requests() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.friend_requests r where (r.sender = new.a and r.receiver = new.b) or (r.sender = new.b and r.receiver = new.a);
  return null;
end $$;
drop trigger if exists clear_requests on public.friends;
create trigger clear_requests after insert on public.friends for each row execute function public.clear_requests();

create or replace function public.set_face(picture text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if picture is null then delete from public.faces f where f.user_id = auth.uid();
  else insert into public.faces (user_id, photo) values (auth.uid(), picture) on conflict (user_id) do update set photo = excluded.photo; end if;
end $$;
-- Schickt nur Bilder, die das Gerät noch nicht hat.
create or replace function public.friend_faces(have text[]) returns table (user_id uuid, tag text, photo text)
language sql stable security definer set search_path = '' as $$
  select f.user_id, md5(f.photo), case when md5(f.photo) = any (have) then null else f.photo end
  from public.faces f where public.is_friend(f.user_id)
$$;

-- Beiträge gibt es sonntags ab 15 Uhr bis Mitternacht, Berliner Zeit. Antworten gehen immer.
create or replace function public.post_open(t timestamptz default now()) returns boolean
language sql stable set search_path = '' as $$
  select extract(isodow from t at time zone 'Europe/Berlin') = 7 and extract(hour from t at time zone 'Europe/Berlin') >= 15
$$;
create or replace function public.sees_post(post uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.posts p where p.id = post and (p.user_id = auth.uid() or public.is_friend(p.owner)))
$$;
create or replace function public.create_post(body text, pictures text[] default '{}', about text default null, reply_to uuid default null, quoting uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); up public.posts; made uuid; pics int := coalesce(cardinality(pictures), 0);
begin
  if me is null or not exists (select 1 from public.profiles p where p.user_id = me) then raise exception 'profile required'; end if;
  if btrim(body) = '' and pics = 0 then raise exception 'empty'; end if;
  if reply_to is null then
    if not public.post_open() then raise exception 'closed'; end if;
    if (select count(*) from public.posts p where p.user_id = me and p.root is null and p.at > now() - interval '12 hours') >= 10 then raise exception 'too many'; end if;
  else
    if not public.sees_post(reply_to) then raise exception 'not found'; end if;
    select * into up from public.posts p where p.id = reply_to;
    if (select count(*) from public.posts p where p.user_id = me and p.root is not null and p.at > now() - interval '1 day') >= 200 then raise exception 'too many'; end if;
  end if;
  if quoting is not null and not public.sees_post(quoting) then raise exception 'not found'; end if;
  insert into public.posts (user_id, owner, root, parent, quote, kind, text, photos)
    values (me, coalesce(up.owner, me), coalesce(up.root, up.id), up.id, quoting, case when reply_to is null then about end, btrim(body), pics)
    returning id into made;
  insert into public.post_photos (post_id, n, photo) select made, x.n, x.photo from unnest(pictures) with ordinality as x (photo, n);
  return made;
end $$;
-- Löschen darf, wer es geschrieben hat, und bei Antworten auch, wem die Unterhaltung gehört.
create or replace function public.drop_post(post uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.posts p where p.id = post and auth.uid() in (p.user_id, p.owner)
$$;
create or replace function public.react(post uuid, kind text, turn_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if kind not in ('like', 'repost', 'mark') then raise exception 'not found'; end if;
  if not turn_on then delete from public.reactions r where r.post_id = post and r.user_id = auth.uid() and r.what = kind; return; end if;
  if not public.sees_post(post) then raise exception 'not found'; end if;
  insert into public.reactions (post_id, user_id, what) values (post, auth.uid(), kind) on conflict do nothing;
end $$;
create or replace function public.saw_posts(ids uuid[]) returns void
language sql security definer set search_path = '' as $$
  insert into public.reactions (post_id, user_id, what)
  select p.id, auth.uid(), 'view' from public.posts p where p.id = any (ids[1:100]) and p.user_id <> auth.uid() and public.sees_post(p.id) on conflict do nothing
$$;
create or replace function public.post_pictures(ids uuid[]) returns table (post_id uuid, n int, photo text)
language sql stable security definer set search_path = '' as $$
  select x.post_id, x.n, x.photo from public.post_photos x where x.post_id = any (ids[1:30]) and public.sees_post(x.post_id) order by x.post_id, x.n
$$;
-- Wem ein Beitrag gefällt oder wer ihn geteilt hat.
create or replace function public.post_people(post uuid, kind text) returns table (user_id uuid, name text, handle text)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.name, p.handle from public.reactions r join public.profiles p on p.user_id = r.user_id
  where r.post_id = post and r.what = kind and kind in ('like', 'repost') and public.sees_post(post) order by r.at desc limit 100
$$;

create or replace function public.read_posts(mode text, arg text default null, before timestamptz default null) returns setof jsonb
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as id),
  circle as materialized (
    select me.id from me where me.id is not null
    union select case when f.a = me.id then f.b else f.a end from public.friends f, me where me.id in (f.a, f.b)),
  pick as (
    select p.id, p.at as sort, null::uuid as via from public.posts p
    where case mode
      when 'home'    then p.root is null and p.user_id in (select c.id from circle c)
      when 'thread'  then p.id::text = arg or p.root = (select coalesce(t.root, t.id) from public.posts t where t.id::text = arg) or p.id = (select t.root from public.posts t where t.id::text = arg)
      when 'user'    then p.root is null and p.user_id::text = arg
      when 'replies' then p.root is not null and p.user_id::text = arg
      when 'media'   then p.photos > 0 and p.user_id::text = arg
      when 'tag'     then exists (select 1 from regexp_matches(lower(p.text), '#([[:alnum:]_äöüß]+)', 'g') m where m[1] = lower(arg))
      else false end
    union all
    select r.post_id, r.at, case when r.what = 'repost' then r.user_id end from public.reactions r
    where case mode
      when 'home'  then r.what = 'repost' and r.user_id in (select c.id from circle c)
      when 'user'  then r.what = 'repost' and r.user_id::text = arg and r.user_id in (select c.id from circle c)
      when 'likes' then r.what = 'like' and r.user_id = (select me.id from me)
      when 'marks' then r.what = 'mark' and r.user_id = (select me.id from me)
      else false end),
  once as (select distinct on (k.id) k.id, k.sort, k.via from pick k order by k.id, k.sort desc)
  select jsonb_build_object(
    'id', p.id, 'user_id', p.user_id, 'name', a.name, 'handle', a.handle, 'owner', p.owner, 'root', p.root, 'parent', p.parent,
    'to', (select b.handle from public.posts u join public.profiles b on b.user_id = u.user_id where u.id = coalesce(p.parent, p.root)),
    'kind', p.kind, 'text', p.text, 'photos', p.photos, 'at', p.at, 'sort', o.sort,
    'via', o.via, 'via_name', (select v.name from public.profiles v where v.user_id = o.via),
    'replies', (select count(*) from public.posts c where c.parent = p.id or (c.parent is null and c.root = p.id)),
    'likes', c.likes, 'reposts', c.reposts + (select count(*) from public.posts q where q.quote = p.id), 'views', c.views,
    'liked', coalesce(c.liked, false), 'reposted', coalesce(c.reposted, false), 'marked', coalesce(c.marked, false),
    'quote', (select case when q.user_id = me.id or q.owner in (select k.id from circle k)
        then jsonb_build_object('id', q.id, 'user_id', q.user_id, 'name', b.name, 'handle', b.handle, 'text', q.text, 'photos', q.photos, 'at', q.at)
        else jsonb_build_object('id', null) end
      from public.posts q join public.profiles b on b.user_id = q.user_id where q.id = p.quote))
  from once o join public.posts p on p.id = o.id join public.profiles a on a.user_id = p.user_id cross join me
  cross join lateral (
    select count(*) filter (where r.what = 'like') as likes, count(*) filter (where r.what = 'repost') as reposts, count(*) filter (where r.what = 'view') as views,
      bool_or(r.what = 'like' and r.user_id = me.id) as liked, bool_or(r.what = 'repost' and r.user_id = me.id) as reposted, bool_or(r.what = 'mark' and r.user_id = me.id) as marked
    from public.reactions r where r.post_id = p.id) c
  where (p.user_id = me.id or p.owner in (select k.id from circle k)) and (before is null or o.sort < before)
  order by o.sort desc, o.id limit case when mode = 'thread' then 500 else 30 end
$$;

create or replace function public.read_notices() returns table (what text, at timestamptz, user_id uuid, name text, handle text, post_id uuid, text text)
language sql stable security definer set search_path = '' as $$
  select x.what, x.at, x.who, a.name, a.handle, x.post_id, left(x.text, 140) from (
    select r.what, r.at, r.user_id as who, p.id as post_id, p.text from public.reactions r join public.posts p on p.id = r.post_id
      where p.user_id = auth.uid() and r.what in ('like', 'repost')
    union all
    select case when up.user_id = auth.uid() then 'reply' when q.user_id = auth.uid() then 'quote' else 'mention' end, p.at, p.user_id, p.id, p.text
      from public.posts p left join public.posts up on up.id = coalesce(p.parent, p.root) left join public.posts q on q.id = p.quote
      where public.sees_post(p.id) and (up.user_id = auth.uid() or q.user_id = auth.uid()
        or exists (select 1 from regexp_matches(lower(p.text), '@([a-z0-9_]+)', 'g') m join public.profiles i on i.user_id = auth.uid() where m[1] = i.handle))
  ) x join public.profiles a on a.user_id = x.who where x.who <> auth.uid() order by x.at desc limit 50
$$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in
    ('free_handle','give_handle','clear_requests','is_friend','sees_post','post_open','find_people','friend_asks','ask_friend','answer_friend','set_face','friend_faces','create_post','drop_post','react','saw_posts','post_pictures','post_people','read_posts','read_notices') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    if split_part(f::text, '(', 1) !~ '(free_handle|give_handle|clear_requests|is_friend|sees_post|post_open)$' then execute format('grant execute on function %s to authenticated', f); end if;
  end loop;
end $$;

commit;

-- Zur Kontrolle: Hier muss deine eigene E-Mail stehen.
select u.email as "Gibt E-Mails frei" from public.app_owner o join auth.users u on u.id = o.user_id;
