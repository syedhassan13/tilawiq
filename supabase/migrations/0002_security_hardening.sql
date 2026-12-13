-- Security hardening (run once in the Supabase SQL editor, after 0001).

-- 1) People must not be able to give themselves the premium plan. RLS lets a user update their own profile row,
--    so a trigger keeps `plan_tier` as it was unless the change comes from the server (service role) or the database owner.
create or replace function public.protect_plan_tier() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') in ('service_role', 'supabase_admin') or current_user in ('postgres', 'supabase_admin') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.plan_tier := 'free';
  else
    new.plan_tier := old.plan_tier;
  end if;
  return new;
end $$;
drop trigger if exists protect_plan_tier on public.profiles;
create trigger protect_plan_tier before insert or update on public.profiles for each row execute function public.protect_plan_tier();

-- 2) Usage counters are written by the server only; a user may read their own row but never reset it.
drop policy if exists "own rows" on public.ai_usage;
drop policy if exists "read own usage" on public.ai_usage;
create policy "read own usage" on public.ai_usage for select using (user_id = auth.uid());

-- 3) The app has a "busy" block type that the original check did not allow, which made syncing such a routine fail.
alter table public.routine_blocks drop constraint if exists routine_blocks_type_check;
alter table public.routine_blocks add constraint routine_blocks_type_check
  check (type in ('sleep','work','uni','commute','meal','family','business','busy','custom'));

-- 4) Nobody but the signed-in owner (or the server) can reach these tables; make that explicit for the anonymous role.
revoke all on all tables in schema public from anon;
