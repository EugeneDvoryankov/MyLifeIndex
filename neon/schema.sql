begin;
-- Fresh Neon branch with Managed Better Auth and the Data API already enabled.
-- No data import. Apply once, as the owner, inside a single transaction.
grant usage on schema public to authenticated;

create table public.profiles (
  id uuid primary key default auth.uid() references neon_auth."user"(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  created_at timestamptz not null default now()
);

create table public.daily_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references neon_auth."user"(id) on delete cascade,
  log_date date not null default (now() at time zone 'Europe/Stockholm')::date,
  "studyHours" numeric not null check ("studyHours" between 0 and 24 and mod("studyHours", 0.5) = 0),
  "screenTimeMinutes" integer not null check ("screenTimeMinutes" between 0 and 1440),
  "activityMinutes" integer not null check ("activityMinutes" between 0 and 1440),
  "activityName" text not null check (char_length("activityName") between 1 and 120 and "activityName" ~ '[^[:space:]]'),
  xp integer generated always as (
    ("studyHours" * 10)::integer
    + case when "activityMinutes" >= 30 then 20 else 0 end
    + case when "screenTimeMinutes" between 1 and 120 then 15 else 0 end
  ) stored,
  created_at timestamptz not null default now()
);

create index daily_logs_owner_time_idx on public.daily_logs (user_id, created_at desc, id desc);

alter table public.profiles enable row level security;
alter table public.daily_logs enable row level security;

revoke all on public.profiles, public.daily_logs from public, anonymous, authenticated;
grant select (id, display_name), insert (display_name) on public.profiles to authenticated;
grant select, insert ("activityName", "activityMinutes", "studyHours", "screenTimeMinutes")
  on public.daily_logs to authenticated;

create policy profile_self on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profile_create on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy daily_self on public.daily_logs for select to authenticated using (user_id = (select auth.uid()));
create policy daily_create on public.daily_logs for insert to authenticated with check (user_id = (select auth.uid()));

-- Restrictive guards keep other users' rows hidden even if a permissive policy is added later.
create policy profile_guard on public.profiles as restrictive for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy daily_guard on public.daily_logs as restrictive for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
commit;
