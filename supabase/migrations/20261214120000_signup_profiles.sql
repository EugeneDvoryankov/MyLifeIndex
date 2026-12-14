-- Run once in Supabase before deploying the registration form.
-- Existing profiles must use the Auth UUID as their primary key.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

alter table public.profiles add column if not exists display_name text;
alter table public.profiles enable row level security;

-- A signed-in user can read their own profile. The trigger handles inserts.
grant select (id, display_name) on public.profiles to authenticated;
drop policy if exists mli_signup_read_self on public.profiles;
create policy mli_signup_read_self on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

create schema if not exists private;
create or replace function private.mli_signup_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Treat metadata as untrusted. Only copy the display name.
  insert into public.profiles as profile (id, display_name)
  values (new.id, nullif(left(btrim(new.raw_user_meta_data ->> 'full_name'), 80), ''))
  on conflict (id) do update set display_name = excluded.display_name
    where profile.display_name is null and excluded.display_name is not null;
  return new;
end;
$$;

revoke all on function private.mli_signup_profile() from public, anon, authenticated;

-- Run after conventional profile triggers so an existing row can be reused.
create or replace trigger zz_mli_signup_profile
  after insert on auth.users
  for each row execute function private.mli_signup_profile();
