-- 일정 잡기 실패 처리(#508).
-- 완료한 하고 싶은 것은 새로 잇지 않는다: set_event_todos·schedule_todos가 새로 더하는 완료 항목을 P0413으로 거부하고(hint=그 id),
-- 이미 이어져 있던 완료 항목과 다시 보낸 schedule_todos는 그대로 두는지, 예전 앱의 하나짜리 함수도 따르는지 확인한다.
-- 지워진 하고 싶은 것(P0002)은 hint에 그 id들을 담아 앱이 그것만 뺄 수 있게 하고, 일정이 없어서 난 P0002는 hint가 없는지 확인한다.
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'a@completed-link.test', 'authenticated', 'authenticated');
insert into public.members (id, email, nickname) values
  ('00000000-0000-0000-0000-00000000000a', 'a@completed-link.test', 'A');

-- 테스트 데이터는 RLS를 거치지 않고 미리 넣는다. 1은 기록을 남겨 완료된 채 일정 1에 이어져 있고, 3은 이어지지 않은 채 완료했다
insert into public.events (id, date, title, is_together, author_id) values
  ('50000000-0000-0000-0000-000000000001', '2026-12-05', '부산 여행', true, '00000000-0000-0000-0000-00000000000a');
insert into public.todos (id, content, author_id, event_id, completed_at) values
  ('40000000-0000-0000-0000-000000000001', '회 먹기', '00000000-0000-0000-0000-00000000000a', '50000000-0000-0000-0000-000000000001', now()),
  ('40000000-0000-0000-0000-000000000002', '요트 타기', '00000000-0000-0000-0000-00000000000a', null, null),
  ('40000000-0000-0000-0000-000000000003', '사진관', '00000000-0000-0000-0000-00000000000a', null, now()),
  ('40000000-0000-0000-0000-000000000004', '한강 라면', '00000000-0000-0000-0000-00000000000a', null, null);

-- 거부한 오류의 hint를 돌려준다. 거부하지 않으면 null
create function pg_temp.error_hint(p_sql text) returns text
language plpgsql
as $$
declare
  error_hint text;
begin
  execute p_sql;
  return null;
exception when others then
  get stacked diagnostics error_hint = pg_exception_hint;
  -- hint를 주지 않은 오류는 빈 문자열로 읽힌다
  return nullif(error_hint, '');
end;
$$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

-- set_event_todos
select throws_ok(
  $$select public.set_event_todos('50000000-0000-0000-0000-000000000001', array['40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000003']::uuid[], array['40000000-0000-0000-0000-000000000001']::uuid[])$$,
  'P0413', null, '새로 더하는 것 중 완료한 것이 있으면 잇지 않는다'
);
select is(
  pg_temp.error_hint($$select public.set_event_todos('50000000-0000-0000-0000-000000000001', array['40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000003']::uuid[], array['40000000-0000-0000-0000-000000000001']::uuid[])$$),
  '40000000-0000-0000-0000-000000000003', '거부할 때 hint에 완료한 하고 싶은 것의 id를 담는다'
);
select ok(
  (select event_id from public.todos where id = '40000000-0000-0000-0000-000000000002') is null,
  '거부하면 함께 고른 다른 하고 싶은 것도 잇지 않는다'
);
select lives_ok(
  $$select public.set_event_todos('50000000-0000-0000-0000-000000000001', array['40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002']::uuid[], array['40000000-0000-0000-0000-000000000001']::uuid[])$$,
  '이미 이어져 있던 완료 항목은 그대로 두고 다른 것을 더 잇는다'
);

-- schedule_todos
select throws_ok(
  $$select public.schedule_todos(array['40000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000003']::uuid[], '50000000-0000-0000-0000-000000000002', gen_random_uuid(), '2026-12-06', '사진관', true)$$,
  'P0413', null, '하나라도 완료했으면 새 일정을 잡지 않는다'
);
select ok(
  not exists (select 1 from public.events where id = '50000000-0000-0000-0000-000000000002')
    and (select event_id from public.todos where id = '40000000-0000-0000-0000-000000000004') is null,
  '거부하면 일정도 만들지 않고 다른 하고 싶은 것도 잇지 않는다'
);
select lives_ok(
  $$select public.schedule_todos(array['40000000-0000-0000-0000-000000000004']::uuid[], '50000000-0000-0000-0000-000000000003', '60000000-0000-0000-0000-000000000001', '2026-12-07', '한강', true)$$,
  '완료하지 않은 것에는 일정을 잡는다'
);

-- 응답이 끊긴 사이 상대가 완료로 체크했다
reset role;
update public.todos set completed_at = now() where id = '40000000-0000-0000-0000-000000000004';
set local role authenticated;

select lives_ok(
  $$select public.schedule_todos(array['40000000-0000-0000-0000-000000000004']::uuid[], '50000000-0000-0000-0000-000000000003', '60000000-0000-0000-0000-000000000002', '2026-12-07', '한강 저녁', true, null, null, null, null, array['60000000-0000-0000-0000-000000000001']::uuid[])$$,
  '같은 일정 id로 다시 보내면 그사이 완료했어도 이미 이어 둔 것이라 일정 내용을 고친다'
);
select is(
  (select title from public.events where id = '50000000-0000-0000-0000-000000000003'),
  '한강 저녁', '다시 보낸 값이 남는다'
);

-- 예전 앱의 하나짜리 함수도 따른다
select throws_ok(
  $$select public.schedule_todo('40000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000004', gen_random_uuid(), '2026-12-08', '사진관', true)$$,
  'P0413', null, '예전 앱의 하나짜리 함수도 완료한 것에 일정을 잡지 않는다'
);

-- 지워진 하고 싶은 것
select is(
  pg_temp.error_hint($$select public.schedule_todos(array['40000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-0000000000f2', '40000000-0000-0000-0000-0000000000f1']::uuid[], '50000000-0000-0000-0000-000000000005', gen_random_uuid(), '2026-12-09', '바다', true)$$),
  '40000000-0000-0000-0000-0000000000f1,40000000-0000-0000-0000-0000000000f2', '일정을 잡을 하고 싶은 것이 지워졌으면 hint에 지워진 id를 모두 담는다'
);
select is(
  pg_temp.error_hint($$select public.set_event_todos('50000000-0000-0000-0000-000000000001', array['40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-0000000000f1']::uuid[], array['40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002']::uuid[])$$),
  '40000000-0000-0000-0000-0000000000f1', '일정에 더할 하고 싶은 것이 지워졌으면 hint에 그 id를 담는다'
);
select throws_ok(
  $$select public.set_event_todos('50000000-0000-0000-0000-0000000000f0', array['40000000-0000-0000-0000-000000000002']::uuid[], '{}')$$,
  'P0002', null, '일정이 지워졌으면 P0002로 거부한다'
);
select is(
  pg_temp.error_hint($$select public.set_event_todos('50000000-0000-0000-0000-0000000000f0', array['40000000-0000-0000-0000-000000000002']::uuid[], '{}')$$),
  null, '일정이 지워져서 거부할 때는 hint가 없다(하고 싶은 것이 지워진 것과 가린다)'
);

select * from finish();
rollback;
