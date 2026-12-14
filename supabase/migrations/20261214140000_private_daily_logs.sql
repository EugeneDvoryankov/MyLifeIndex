-- MyLifeIndex: private logs. No existing row is deleted or assigned an owner.
begin;
set local lock_timeout = '5s';

create table if not exists public.daily_logs (
  id uuid primary key default gen_random_uuid(),
  log_date date not null default current_date,
  "studyHours" numeric not null,
  "screenTimeMinutes" integer not null,
  "activityMinutes" integer not null default 0,
  "activityName" text not null,
  xp integer not null,
  created_at timestamptz not null default now()
);

-- Add the column BEFORE setting its default. Legacy rows must stay ownerless.
alter table public.daily_logs
  add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.daily_logs alter column user_id set default auth.uid();
alter table public.daily_logs enable row level security;

create index if not exists daily_logs_owner_time_idx
  on public.daily_logs (user_id, created_at desc, id desc);

-- The old positive-only check rejected valid activities that earned zero XP.
do $$
declare old_check name;
begin
  for old_check in
    select conname from pg_constraint
    where conrelid = 'public.daily_logs'::regclass and contype = 'c'
      and pg_get_expr(conbin, conrelid) = '(xp > 0)'
  loop
    execute format('alter table public.daily_logs drop constraint %I', old_check);
  end loop;
end;
$$;

-- NOT VALID keeps historical entries intact but enforces checks on every new row.
alter table public.daily_logs drop constraint if exists mli_daily_input;
alter table public.daily_logs add constraint mli_daily_input check (
  user_id is not null
  and "activityName" is not null and char_length("activityName") between 1 and 120
  and "activityName" ~ '[^[:space:]]'
  and "activityMinutes" is not null and "activityMinutes" between 0 and 1440
  and "screenTimeMinutes" is not null and "screenTimeMinutes" between 0 and 1440
  and "studyHours" is not null and "studyHours" between 0 and 24
  and mod("studyHours"::numeric, 0.5) = 0
  and xp is not null and xp between 0 and 275
) not valid;

create schema if not exists private;
create or replace function private.mli_score_daily_log()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  new."activityName" := btrim(new."activityName");
  new.xp := new."studyHours" * 10
    + case when new."activityMinutes" >= 30 then 20 else 0 end
    + case when new."screenTimeMinutes" between 1 and 120 then 15 else 0 end;
  return new;
end;
$$;
revoke all on function private.mli_score_daily_log() from public, anon, authenticated;
create or replace trigger mli_score_daily_log
  before insert or update of "activityName", "studyHours", "screenTimeMinutes", "activityMinutes", xp
  on public.daily_logs for each row execute function private.mli_score_daily_log();

-- Clients can submit the four activity fields only. PostgreSQL supplies identity and XP.
revoke all privileges on table public.daily_logs from public, anon, authenticated;
grant select on table public.daily_logs to authenticated;
grant insert ("activityName", "studyHours", "screenTimeMinutes", "activityMinutes")
  on public.daily_logs to authenticated;

drop policy if exists "Allow anonymous development inserts" on public.daily_logs;
drop policy if exists "Allow anonymous development reads" on public.daily_logs;
drop policy if exists mli_daily_owner_guard on public.daily_logs;
drop policy if exists mli_daily_read on public.daily_logs;
drop policy if exists mli_daily_add on public.daily_logs;

-- Restrictive policies apply even if a later permissive policy is added.
create policy mli_daily_owner_guard on public.daily_logs as restrictive
  for all to anon, authenticated
  using ((select auth.uid()) = user_id
    and ((select auth.jwt()) ->> 'is_anonymous') is distinct from 'true')
  with check ((select auth.uid()) = user_id
    and ((select auth.jwt()) ->> 'is_anonymous') is distinct from 'true');
create policy mli_daily_read on public.daily_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy mli_daily_add on public.daily_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);

-- Keep the existing profile read policy and limit browser roles to its two columns.
revoke all privileges on public.profiles from public, anon, authenticated;
grant select (id, display_name) on public.profiles to authenticated;

-- An event trigger needs no direct client EXECUTE grant.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;

notify pgrst, 'reload schema';
commit;
