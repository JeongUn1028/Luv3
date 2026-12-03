-- 알림 기록(#522): 상대가 새로 남긴 기록·댓글·일정·하고 싶은 것을 최근 순서로 50개까지 보여 주고,
-- 사람마다 마지막으로 본 시각보다 늦은 것을 새 소식으로 표시한다. 본 시각은 mark_partner_activity_seen으로만 적는다.
begin;
create extension if not exists pgtap with schema extensions;

select plan(25);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'a@couple.test', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'b@couple.test', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000ff', 'outsider@couple.test', 'authenticated', 'authenticated');

insert into public.members (id, email, nickname) values
  ('00000000-0000-0000-0000-00000000000a', 'a@couple.test', 'A'),
  ('00000000-0000-0000-0000-00000000000b', 'b@couple.test', 'B');

select col_not_null('public', 'members', 'activity_seen_at', '본 시각은 늘 있다');
select ok(
  (select activity_seen_at = now() from public.members where id = '00000000-0000-0000-0000-00000000000a'),
  '새 회원은 만든 때까지 본 것으로 시작한다(지난 소식이 모두 새 소식으로 뜨지 않게)'
);

update public.members set activity_seen_at = '2026-12-01 00:00:00+00';

-- B가 남긴 것(A가 볼 소식)과 A가 남긴 것
insert into public.dates (id, date, title, author_id, created_at) values
  ('00000000-0000-0000-0000-0000000000d1', '2026-11-29', '성수 카페 투어', '00000000-0000-0000-0000-00000000000b', '2026-11-30 10:00:00+00'),
  ('00000000-0000-0000-0000-0000000000d2', '2026-11-28', 'A의 기록', '00000000-0000-0000-0000-00000000000a', '2026-11-30 11:00:00+00');
insert into public.comments (id, date_id, content, author_id, created_at) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d1', '다음엔 겨울에 또 가자', '00000000-0000-0000-0000-00000000000b', '2026-12-02 09:00:00+00'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000d1', 'A의 댓글', '00000000-0000-0000-0000-00000000000a', '2026-12-02 10:00:00+00');
insert into public.events (id, date, title, author_id, created_at) values
  ('00000000-0000-0000-0000-0000000000e1', '2026-12-20', '크리스마스 마켓', '00000000-0000-0000-0000-00000000000b', '2026-12-02 12:00:00+00');
-- 반복 일정의 "이 날만 고치기"로 생긴 일정은 새 일정이 아니다(알림과 같음)
insert into public.events (id, date, title, author_id, created_at, repeat_parent_id) values
  ('00000000-0000-0000-0000-0000000000e2', '2026-12-27', '크리스마스 마켓', '00000000-0000-0000-0000-00000000000b', '2026-12-02 13:00:00+00', '00000000-0000-0000-0000-0000000000e1');
insert into public.todos (id, content, author_id, created_at) values
  ('00000000-0000-0000-0000-0000000000f1', '한강에서 라면 먹기', '00000000-0000-0000-0000-00000000000b', '2026-12-01 05:00:00+00');

-- 비로그인(anon)
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$select * from public.list_partner_activity()$$, '42501', null, '비로그인이면 소식을 읽을 권한이 없다');
select throws_ok($$select public.has_unseen_partner_activity()$$, '42501', null, '비로그인이면 새 소식이 있는지 물을 권한이 없다');
select throws_ok($$select public.mark_partner_activity_seen(now())$$, '42501', null, '비로그인이면 본 시각을 적을 권한이 없다');

-- 허용목록 밖 사용자
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000ff","role":"authenticated"}', true);
select is_empty($$select * from public.list_partner_activity()$$, '허용목록 밖 사용자에게는 소식이 없다');
select is(public.has_unseen_partner_activity(), false, '허용목록 밖 사용자에게는 새 소식이 없다');
select throws_ok($$select public.mark_partner_activity_seen(now())$$, '42501', null, '허용목록 밖 사용자는 본 시각을 적을 수 없다');

-- 멤버 A
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select results_eq(
  $$select kind, target_id::text, record_id::text, content, record_title, on_date, author_nickname, is_new from public.list_partner_activity()$$,
  $$values
    ('event', '00000000-0000-0000-0000-0000000000e1', null, '크리스마스 마켓', null, '2026-12-20'::date, 'B', true),
    ('comment', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d1', '다음엔 겨울에 또 가자', '성수 카페 투어', null, 'B', true),
    ('todo', '00000000-0000-0000-0000-0000000000f1', null, '한강에서 라면 먹기', null, null, 'B', true),
    ('record', '00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', '성수 카페 투어', null, '2026-11-29'::date, 'B', false)$$,
  '상대가 남긴 것만 최근 순서로, 본 시각보다 늦은 것은 새 소식으로 보여 준다(내 것과 이 날만 고친 일정은 빠진다)'
);
select is(public.has_unseen_partner_activity(), true, '본 시각보다 늦은 상대 소식이 있으면 새 소식이 있다');

-- 멤버 B는 A가 남긴 것을 본다
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select results_eq(
  $$select kind, content from public.list_partner_activity()$$,
  $$values ('comment', 'A의 댓글'), ('record', 'A의 기록')$$,
  '상대 쪽에서는 내가 남긴 것이 보인다'
);

-- A가 본 시각을 적는다
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok($$select public.mark_partner_activity_seen('2026-12-02 12:00:00+00')$$, '자기 본 시각을 적는다');
select results_eq(
  $$select kind, is_new from public.list_partner_activity()$$,
  $$values ('event', false), ('comment', false), ('todo', false), ('record', false)$$,
  '본 시각까지 남긴 것은 새 소식이 아니다'
);
select is(public.has_unseen_partner_activity(), false, '본 뒤에 남긴 것이 없으면 새 소식이 없다');
select results_eq(
  $$select id::text, activity_seen_at from public.members order by id$$,
  $$values ('00000000-0000-0000-0000-00000000000a', '2026-12-02 12:00:00+00'::timestamptz), ('00000000-0000-0000-0000-00000000000b', '2026-12-01 00:00:00+00'::timestamptz)$$,
  '내 것만 바뀌고 상대 것은 그대로다'
);

-- 늦게 도착한 예전 화면의 적기가 본 시각을 되돌리지 않는다
select public.mark_partner_activity_seen('2026-12-01 00:00:00+00');
select is(
  (select activity_seen_at from public.members where id = '00000000-0000-0000-0000-00000000000a'),
  '2026-12-02 12:00:00+00'::timestamptz,
  '더 이른 시각으로는 되돌리지 않는다'
);
-- 앞으로의 시각을 적어 두면 그 사이 남긴 소식이 새 소식으로 뜨지 않는다
select public.mark_partner_activity_seen('2999-01-01 00:00:00+00');
select is(
  (select activity_seen_at from public.members where id = '00000000-0000-0000-0000-00000000000a'),
  now(),
  '앞으로의 시각은 지금 시각으로 줄여 적는다'
);
select throws_ok($$select public.mark_partner_activity_seen(null)$$, '22023', null, '빈 시각은 거절한다');
select throws_ok(
  $$update public.members set activity_seen_at = now() where id = '00000000-0000-0000-0000-00000000000b'$$,
  '42501', null, '칸을 직접 고칠 수 없다(상대 것도 바꾸지 못한다)'
);

-- 반복 일정의 시작 날짜·규칙을 바꿔 "이 날만 고치기" 일정이 독립 일정이 되어도 새 일정으로 치지 않는다
reset role;
select ok(
  (select is_split_from_repeat from public.events where id = '00000000-0000-0000-0000-0000000000e2'),
  '이 날만 고치기로 생긴 일정은 만들 때 표시된다'
);
select ok(
  not (select is_split_from_repeat from public.events where id = '00000000-0000-0000-0000-0000000000e1'),
  '그냥 만든 일정은 표시되지 않는다'
);
update public.members set activity_seen_at = '2026-12-02 12:30:00+00' where id = '00000000-0000-0000-0000-00000000000a';
update public.events set repeat_rule = 'weekly' where id = '00000000-0000-0000-0000-0000000000e1';
select is(
  (select repeat_parent_id from public.events where id = '00000000-0000-0000-0000-0000000000e2'),
  null,
  '반복을 새로 시작하면 이 날만 고친 일정은 원래 일정과 끊긴다(전제)'
);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.list_partner_activity() where target_id = '00000000-0000-0000-0000-0000000000e2')
    + public.has_unseen_partner_activity()::int,
  0,
  '끊긴 뒤에도 새 일정 소식이 아니고 새 소식 표시도 생기지 않는다'
);

-- 50개까지만 보여 준다. 상대가 하고 싶은 것을 55개 더 남긴다
reset role;
insert into public.todos (content, author_id, created_at)
select '하고 싶은 것 ' || n, '00000000-0000-0000-0000-00000000000b', '2026-12-03 00:00:00+00'::timestamptz + make_interval(mins => n)
from generate_series(1, 55) as n;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is((select count(*)::int from public.list_partner_activity()), 50, '가장 최근 50개까지만 보여 준다');
select is((select content from public.list_partner_activity() limit 1), '하고 싶은 것 55', '가장 최근 것이 맨 위다');

select * from finish();
rollback;
