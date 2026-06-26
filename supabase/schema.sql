-- =============================================================================
-- DuoPlanner database schema
-- Run this in the Supabase SQL editor for your project.
-- =============================================================================

create extension if not exists "pgcrypto";

do $$
begin
  if not exists (select 1 from pg_type where typname = 'attendance_status') then
    create type attendance_status as enum ('going', 'maybe', 'cant', 'waiting');
  end if;
end$$;

create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  username      text not null unique,
  display_name  text not null default '',
  avatar_color  text not null default '#3b82f6',
  created_at    timestamptz not null default now()
);

create table if not exists public.sessions (
  id            uuid primary key default gen_random_uuid(),
  title         text not null check (char_length(title) > 0),
  description   text,
  session_date  date not null,
  start_time    time not null,
  end_time      time not null,
  creator_id    uuid not null references public.profiles (id) on delete cascade,
  notes         text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint end_after_start check (end_time > start_time)
);

create index if not exists sessions_date_idx on public.sessions (session_date);
create index if not exists sessions_creator_idx on public.sessions (creator_id);

create table if not exists public.session_status (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references public.sessions (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  status      attendance_status not null default 'waiting',
  updated_at  timestamptz not null default now(),
  unique (session_id, user_id)
);

create index if not exists session_status_session_idx on public.session_status (session_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists sessions_set_updated_at on public.sessions;
create trigger sessions_set_updated_at
  before update on public.sessions
  for each row execute function public.set_updated_at();

drop trigger if exists session_status_set_updated_at on public.session_status;
create trigger session_status_set_updated_at
  before update on public.session_status
  for each row execute function public.set_updated_at();

create or replace function public.seed_session_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.session_status (session_id, user_id, status)
  select new.id,
         p.id,
         case when p.id = new.creator_id then 'going'::attendance_status
              else 'waiting'::attendance_status end
  from public.profiles p
  on conflict (session_id, user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists sessions_seed_status on public.sessions;
create trigger sessions_seed_status
  after insert on public.sessions
  for each row execute function public.seed_session_status();

alter table public.profiles       enable row level security;
alter table public.sessions       enable row level security;
alter table public.session_status enable row level security;

drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles for select to authenticated using (true);

drop policy if exists "profiles_insert_self" on public.profiles;
create policy "profiles_insert_self" on public.profiles for insert to authenticated with check (auth.uid() = id);

drop policy if exists "profiles_update_self" on public.profiles;
create policy "profiles_update_self" on public.profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "sessions_select" on public.sessions;
create policy "sessions_select" on public.sessions for select to authenticated using (true);

drop policy if exists "sessions_insert" on public.sessions;
create policy "sessions_insert" on public.sessions for insert to authenticated with check (auth.uid() = creator_id);

drop policy if exists "sessions_update" on public.sessions;
create policy "sessions_update" on public.sessions for update to authenticated using (true) with check (true);

drop policy if exists "sessions_delete_creator" on public.sessions;
create policy "sessions_delete_creator" on public.sessions for delete to authenticated using (auth.uid() = creator_id);

drop policy if exists "status_select" on public.session_status;
create policy "status_select" on public.session_status for select to authenticated using (true);

drop policy if exists "status_insert_self" on public.session_status;
create policy "status_insert_self" on public.session_status for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "status_update_self" on public.session_status;
create policy "status_update_self" on public.session_status
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'sessions'
  ) then
    alter publication supabase_realtime add table public.sessions;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'session_status'
  ) then
    alter publication supabase_realtime add table public.session_status;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'profiles'
  ) then
    alter publication supabase_realtime add table public.profiles;
  end if;
end$$;

alter table public.sessions replica identity full;
alter table public.session_status replica identity full;

