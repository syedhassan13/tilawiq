-- Tilawiq schema (plan section 7.4). Every table is protected by Row Level Security: user_id = auth.uid().
-- Deviations from the plan (all additive): client_id text columns for idempotent client sync, profiles.settings jsonb for
-- app settings that have no relational home, plan_days.sessions jsonb (the packed sessions), reminders.title/body.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  locale text default 'en',
  city text,
  lat double precision,
  lng double precision,
  tz text,
  calc_method text default 'Karachi',
  madhab text default 'Hanafi',
  mushaf text default 'madani15',
  translation_id text default 'en.sahih',
  tafsir_id text,
  speed_factor numeric default 1.0,
  plan_tier text default 'free' check (plan_tier in ('free','premium')),
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id text not null,
  name text not null,
  color text,
  days int[] not null default '{}',
  created_at timestamptz default now(),
  unique (user_id, client_id)
);

create table if not exists public.routine_blocks (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references public.routines(id) on delete cascade,
  type text not null check (type in ('sleep','work','uni','commute','meal','family','business','custom')),
  label text,
  start_min int not null check (start_min between 0 and 1439),
  end_min int not null check (end_min between 0 and 1439),
  flexible boolean not null default false,
  position int not null default 0
);

create table if not exists public.routine_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  routine_id uuid not null references public.routines(id) on delete cascade,
  weekday int check (weekday between 0 and 6),
  date date,
  check (weekday is not null or date is not null)
);

create table if not exists public.ramadan_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  start_date date not null,
  days int not null default 30,
  goal_mode text not null check (goal_mode in ('recitation','tarjuma','tafsir_concise','tafsir_detailed','hybrid')),
  buffer_days int not null default 2,
  version int not null default 1,
  load numeric,
  status text,
  created_at timestamptz default now()
);

create table if not exists public.plan_days (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.ramadan_plans(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  day_no int not null,
  date date not null,
  from_ayah text,
  to_ayah text,
  target_min int not null default 0,
  status text not null default 'pending' check (status in ('pending','done','partial','missed')),
  sessions jsonb not null default '[]'::jsonb
);

create table if not exists public.plan_sessions (
  id uuid primary key default gen_random_uuid(),
  plan_day_id uuid not null references public.plan_days(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  start_at timestamptz,
  end_at timestamptz,
  from_ayah text,
  to_ayah text,
  kind text not null default 'read' check (kind in ('read','listen'))
);

create table if not exists public.progress_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid references public.ramadan_plans(id) on delete set null,
  client_id text not null,
  logged_at timestamptz not null default now(),
  from_ayah text not null,
  to_ayah text not null,
  minutes int,
  source text not null check (source in ('app','mushaf','audio')),
  unique (user_id, client_id)
);

create table if not exists public.day_overrides (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  busy_from int not null,
  busy_to int not null,
  note text
);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  ua text,
  created_at timestamptz default now()
);

create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_key text not null,
  fire_at timestamptz not null,
  sent_at timestamptz,
  kind text not null default 'session',
  title text,
  body text,
  unique (user_id, client_key)
);
create index if not exists reminders_due_idx on public.reminders (fire_at) where sent_at is null;

create table if not exists public.achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code text not null,
  earned_at timestamptz default now(),
  unique (user_id, code)
);

create table if not exists public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  calls int not null default 0,
  tokens int not null default 0,
  primary key (user_id, day)
);

-- ------------------------------------------------------------------ Row Level Security
do $$
declare t text;
begin
  foreach t in array array['profiles','routines','routine_assignments','ramadan_plans','plan_days','plan_sessions','progress_logs','day_overrides','push_subscriptions','reminders','achievements','ai_usage']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all using (id = auth.uid()) with check (id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['routines','routine_assignments','ramadan_plans','plan_days','plan_sessions','progress_logs','day_overrides','push_subscriptions','reminders','achievements','ai_usage']
  loop
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

alter table public.routine_blocks enable row level security;
drop policy if exists "own blocks" on public.routine_blocks;
create policy "own blocks" on public.routine_blocks for all
  using (exists (select 1 from public.routines r where r.id = routine_id and r.user_id = auth.uid()))
  with check (exists (select 1 from public.routines r where r.id = routine_id and r.user_id = auth.uid()));

-- New auth user -> empty profile row
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name) values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ------------------------------------------------------------------ Reminder scheduler (run once in the SQL editor after deploy)
-- Vercel Hobby cron is daily-only, so reminders are driven by Supabase pg_cron calling the app's cron route every minute:
--   create extension if not exists pg_cron;  create extension if not exists pg_net;
--   select cron.schedule('tilawiq-reminders', '* * * * *', $$
--     select net.http_get(url := 'https://YOUR-APP.vercel.app/api/push/cron',
--                         headers := jsonb_build_object('Authorization', 'Bearer YOUR_CRON_SECRET')) $$);
