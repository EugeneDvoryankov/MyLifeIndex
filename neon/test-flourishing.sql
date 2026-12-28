-- Run on an isolated test branch only, with two fresh test accounts.
-- Substitute the example UUIDs below. The outer exception block undoes all writes.
do $test$
declare
  a uuid := '10000000-0000-4000-8000-000000000001';
  b uuid := '10000000-0000-4000-8000-000000000002';
  period date := date_trunc('month', now() at time zone 'Europe/Stockholm')::date;
  prior date := period - interval '1 month';
  sample jsonb := '[0,10,9,8,7,6,5,4,3,2,1,0]';
  invalid jsonb;
  saved uuid;
begin
  insert into public.flourishing_assessments (user_id, month, answers) values (a, prior, sample);
  set local role anonymous;
  begin
    perform month from public.flourishing_assessments;
    raise exception 'anonymous read';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.flourishing_assessments (month, answers) values (period, sample);
    raise exception 'anonymous insert';
  exception when insufficient_privilege then null; end;

  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('role','authenticated','sub',a)::text, true);
  begin
    insert into public.flourishing_assessments (month, answers, user_id) values (period, sample, b);
    raise exception 'forged owner';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.flourishing_assessments (month, answers) values (period + 1, sample);
    raise exception 'forged date';
  exception when insufficient_privilege then null; end;
  foreach invalid in array array['[]'::jsonb, sample || '0'::jsonb, sample - 0,
    jsonb_set(sample,'{0}','null'), jsonb_set(sample,'{0}','"1"'), jsonb_set(sample,'{0}','[1]'),
    jsonb_set(sample,'{0}','2.5'), jsonb_set(sample,'{0}','-1'), jsonb_set(sample,'{0}','11')] loop
    begin
      insert into public.flourishing_assessments (month, answers) values (period, invalid);
      raise exception 'invalid answer accepted';
    exception when check_violation then null; end;
  end loop;
  insert into public.flourishing_assessments (month, answers) values (period, sample) returning user_id into saved;
  if saved is distinct from a then raise exception 'wrong owner'; end if;
  begin
    insert into public.flourishing_assessments (month, answers) values (period, sample);
    raise exception 'duplicate month';
  exception when unique_violation then null; end;
  update public.flourishing_assessments set answers = sample, revision = 2 where month = prior;
  if found then raise exception 'past month edited'; end if;
  update public.flourishing_assessments set answers = jsonb_set(sample,'{0}','10'), revision = 2
    where month = period and revision = 1;
  if not found then raise exception 'correction failed'; end if;
  if (select count(*) from public.flourishing_assessments) <> 2 then raise exception 'missing history'; end if;

  perform set_config('request.jwt.claims', json_build_object('role','authenticated','sub',b)::text, true);
  if exists(select from public.flourishing_assessments) then raise exception 'account A visible'; end if;
  update public.flourishing_assessments set answers = sample;
  if found then raise exception 'account A editable'; end if;
  insert into public.flourishing_assessments (month, answers) values (period, sample) returning user_id into saved;
  if saved is distinct from b then raise exception 'incorrect second owner'; end if;
  perform set_config('request.jwt.claims', '{"role":"authenticated"}', true);
  if exists(select from public.flourishing_assessments) then raise exception 'missing subject'; end if;
  raise sqlstate 'PT001';
exception when sqlstate 'PT001' then null;
end
$test$;
