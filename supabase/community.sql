-- Community: Freunde, Einladungen, geteilte Summen und Erinnerungen. Nach schema.sql einmal im SQL Editor ausführen.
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

-- Neue Konten nur mit freigegebener E-Mail und gültiger Einladung. Der Code gilt einmal, die Freundschaft entsteht im selben Schritt.
create or replace function public.join_by_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
declare host uuid;
begin
  update public.allowed_emails e set joined = true where e.email = lower(btrim(new.email));
  if not found then raise exception 'email not allowed'; end if;
  delete from public.invites i where i.code::text = lower(new.raw_user_meta_data ->> 'invite') and i.expires_at > now() returning i.owner into host;
  if host is null then raise exception 'invite required'; end if;
  insert into public.profiles (user_id, name)
    values (new.id, coalesce(nullif(btrim(left(btrim(new.raw_user_meta_data ->> 'name'), 30)), ''), 'Freund'));
  insert into public.friends (a, b) values (least(new.id, host), greatest(new.id, host));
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

-- Anlegen geht nur über eine Einladung, beenden darf jeder von beiden.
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

commit;

-- Zur Kontrolle: Hier muss deine eigene E-Mail stehen.
select u.email as "Gibt E-Mails frei" from public.app_owner o join auth.users u on u.id = o.user_id;
