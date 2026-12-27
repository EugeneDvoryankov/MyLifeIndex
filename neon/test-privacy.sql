begin;
-- Run only on an isolated branch with two throwaway Auth users.
-- Replace these example UUIDs with the two users' IDs. Roll back after testing.
set local role anonymous;
do $$
begin
  begin
    perform id from public.daily_logs;
    raise exception 'guest read';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.daily_logs ("activityName","activityMinutes","studyHours","screenTimeMinutes")
      values ('guest',0,0,0);
    raise exception 'guest write';
  exception when insufficient_privilege then null; end;
  begin
    perform id from public.profiles;
    raise exception 'guest profile';
  exception when insufficient_privilege then null; end;
end $$;

set local role authenticated;
set local request.jwt.claims='{"role":"authenticated","sub":"10000000-0000-4000-8000-000000000001"}';
do $$
declare score integer;
begin
  insert into public.profiles (display_name) values ('Test A') on conflict do nothing;
  insert into public.daily_logs ("activityName","activityMinutes","studyHours","screenTimeMinutes")
    values ('A walk',30,1.5,120) returning xp into score;
  if score <> 50 then raise exception 'XP'; end if;
  insert into public.daily_logs ("activityName","activityMinutes","studyHours","screenTimeMinutes")
    values ('Rest',0,0,0) returning xp into score;
  if score <> 0 then raise exception 'zero XP'; end if;
  if exists (select from public.daily_logs where user_id <> '10000000-0000-4000-8000-000000000001')
    then raise exception 'other owner visible'; end if;
  begin
    insert into public.daily_logs ("activityName","activityMinutes","studyHours","screenTimeMinutes",user_id)
      values ('Forged',0,0,0,'10000000-0000-4000-8000-000000000002');
    raise exception 'forged owner';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.daily_logs ("activityName","activityMinutes","studyHours","screenTimeMinutes",xp)
      values ('Forged',0,0,0,99);
    raise exception 'forged XP';
  exception when insufficient_privilege or generated_always then null; end;
  begin
    insert into public.daily_logs ("activityName","activityMinutes","studyHours","screenTimeMinutes")
      values ('Invalid time',1441,0,0);
    raise exception 'bad time accepted';
  exception when check_violation then null; end;
  begin
    insert into public.daily_logs ("activityName","activityMinutes","studyHours","screenTimeMinutes")
      values ('   ',5,0,0);
    raise exception 'blank activity accepted';
  exception when check_violation then null; end;
  begin
    update public.daily_logs set "activityName"='Changed';
    raise exception 'unexpected edit grant';
  exception when insufficient_privilege then null; end;
end $$;

set local request.jwt.claims='{"role":"authenticated","sub":"10000000-0000-4000-8000-000000000002"}';
do $$
declare score integer;
begin
  if exists(select from public.daily_logs where user_id <> '10000000-0000-4000-8000-000000000002') or
     exists(select id from public.profiles where id <> '10000000-0000-4000-8000-000000000002')
    then raise exception 'account A visible'; end if;
  insert into public.profiles (display_name) values ('Test B') on conflict do nothing;
  insert into public.daily_logs ("activityName","activityMinutes","studyHours","screenTimeMinutes")
    values ('B study',29,2.5,121) returning xp into score;
  if score <> 25 then raise exception 'XP'; end if;
end $$;

set local request.jwt.claims='{"role":"authenticated","sub":"10000000-0000-4000-8000-000000000001"}';
do $$ begin
  if exists(select from public.daily_logs where "activityName"='B study')
    or exists(select id from public.profiles where display_name='Test B')
    then raise exception 'account B visible'; end if;
end $$;

set local request.jwt.claims='{"role":"authenticated"}';
do $$ begin
  if exists(select from public.daily_logs) or exists(select id from public.profiles)
    then raise exception 'missing subject'; end if;
end $$;
rollback;
