-- Run only against an isolated test database. All fixtures roll back.
begin;
insert into auth.users (id) values
  ('149872e0-baf5-4e51-98ae-d1896659ec5c'), ('66f85874-2ab4-45ac-a9f8-15d357f02cb7');

set local role anon;
do $$ begin
  begin
    perform id from public.daily_logs;
    raise exception 'Guests could read logs';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.daily_logs ("activityName","activityMinutes","studyHours","screenTimeMinutes")
      values ('Guest',20,1,13);
    raise exception 'Guests could write logs';
  exception when insufficient_privilege then null;
  end;
end; $$;
reset role;

set local role authenticated;
set local request.jwt.claim.sub='149872e0-baf5-4e51-98ae-d1896659ec5c';
set local request.jwt.claims='{"sub":"149872e0-baf5-4e51-98ae-d1896659ec5c","role":"authenticated"}';
do $$
declare score integer;
begin
  assert (select count(*)=0 from public.daily_logs), 'Unexpected legacy data';
  assert (select count(id)=1 from public.profiles), 'Profile isolation failed';
  insert into public.daily_logs ("activityName","activityMinutes","studyHours","screenTimeMinutes")
    values ('  Walk  ',30,1.5,120) returning xp into score;
  assert score=50, 'Unexpected bonus';
  insert into public.daily_logs ("activityName","activityMinutes","studyHours","screenTimeMinutes")
    values ('Rest',0,0,0) returning xp into score;
  assert score=0, 'Zero score should be valid';
  assert (select count(*)=2 from public.daily_logs where user_id=auth.uid());
  assert exists (select from public.daily_logs where "activityName"='Walk');
  begin
    insert into public.daily_logs ("activityName","activityMinutes","studyHours","screenTimeMinutes",xp)
      values ('Forged score',60,1,20,500);
    raise exception 'Client-supplied XP was accepted';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.daily_logs ("activityName","activityMinutes","studyHours","screenTimeMinutes",user_id)
      values ('Wrong owner',60,1,20,'66f85874-2ab4-45ac-a9f8-15d357f02cb7');
    raise exception 'Client-supplied owner accepted';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.daily_logs ("activityName","activityMinutes","studyHours","screenTimeMinutes")
      values ('Bad time',1441,1,20);
    raise exception 'Bad time allowed';
  exception when check_violation then null; end;
  begin
    insert into public.daily_logs ("activityName","activityMinutes","studyHours","screenTimeMinutes")
      values ('   ',10,1,90);
    raise exception 'Empty name allowed';
  exception when check_violation then null; end;
end; $$;

set local request.jwt.claim.sub='66f85874-2ab4-45ac-a9f8-15d357f02cb7';
set local request.jwt.claims='{"sub":"66f85874-2ab4-45ac-a9f8-15d357f02cb7","role":"authenticated"}';
do $$ begin
  assert (select count(*)=0 from public.daily_logs), 'Other account logs visible';
  insert into public.daily_logs ("activityName","activityMinutes","studyHours","screenTimeMinutes")
    values ('Study',29,2.5,121);
  assert (select xp=25 from public.daily_logs where user_id=auth.uid());
end; $$;

set local request.jwt.claims='{"sub":"66f85874-2ab4-45ac-a9f8-15d357f02cb7","is_anonymous":true}';
do $$ begin
  assert (select count(*)=0 from public.daily_logs), 'Anonymous session could read logs';
end; $$;
rollback;
