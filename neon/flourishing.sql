begin;
-- Apply once after schema.sql on a Neon branch with verified email sign-in.
create table public.flourishing_assessments (
  user_id uuid not null default auth.uid() references neon_auth."user"(id) on delete cascade,
  month date not null,
  answers jsonb not null check (
    jsonb_typeof(answers) = 'array'
    and jsonb_array_length(answers) = 12
    and answers <@ '[0,1,2,3,4,5,6,7,8,9,10]'::jsonb
  ),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  primary key (user_id, month)
);

alter table public.flourishing_assessments enable row level security;
revoke all on public.flourishing_assessments from public, anonymous, authenticated;
grant select, insert (month, answers), update (answers, revision)
  on public.flourishing_assessments to authenticated;

create policy flourishing_owner on public.flourishing_assessments as restrictive
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy flourishing_history on public.flourishing_assessments
  for select to authenticated using (true);
create policy flourishing_create on public.flourishing_assessments
  for insert to authenticated
  with check (month = date_trunc('month', now() at time zone 'Europe/Stockholm')::date);
create policy flourishing_correct on public.flourishing_assessments
  for update to authenticated
  using (month = date_trunc('month', now() at time zone 'Europe/Stockholm')::date);
commit;
