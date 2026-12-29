-- Einmal im Supabase SQL Editor ausführen. Mehrfaches Ausführen schadet nicht.
create table if not exists public.records (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  data       jsonb,
  deleted    boolean     not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists records_changes on public.records (user_id, updated_at, id);

create or replace function public.touch_record() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;

drop trigger if exists touch_record on public.records;
create trigger touch_record before insert or update on public.records
  for each row execute function public.touch_record();

-- Jeder sieht und ändert ausschließlich die eigenen Zeilen.
alter table public.records enable row level security;
revoke all on public.records from anon;
grant select, insert, update on public.records to authenticated;

drop policy if exists "eigene lesen" on public.records;
drop policy if exists "eigene anlegen" on public.records;
drop policy if exists "eigene ändern" on public.records;
create policy "eigene lesen" on public.records for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "eigene anlegen" on public.records for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "eigene ändern" on public.records for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
