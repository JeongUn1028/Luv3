-- 업데이트 소식 창(#517): 마지막으로 본 버전은 사람마다 하나, 처음엔 비어 있고, 본인 것만 set_seen_release_version으로 적는다.
-- 낮은 버전으로는 되돌리지 않는다(예전 앱이 남은 기기가 늦게 적어도 새 버전 소식이 다시 뜨지 않게).
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'a@couple.test', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'b@couple.test', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000ff', 'outsider@couple.test', 'authenticated', 'authenticated');

insert into public.members (id, email, nickname) values
  ('00000000-0000-0000-0000-00000000000a', 'a@couple.test', 'A'),
  ('00000000-0000-0000-0000-00000000000b', 'b@couple.test', 'B');

select results_eq(
  $$select seen_release_version from public.members where id = '00000000-0000-0000-0000-00000000000a'$$,
  $$values (null::text)$$,
  '본 적이 없으면 비어 있다'
);

-- 비로그인(anon)
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$select public.set_seen_release_version('1.7.0')$$, '42501', null, '비로그인이면 본 버전을 적을 권한이 없다');

-- 허용목록 밖 사용자
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000ff","role":"authenticated"}', true);
select throws_ok($$select public.set_seen_release_version('1.7.0')$$, '42501', null, '허용목록 밖 사용자는 본 버전을 적을 수 없다');

-- 멤버 a
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok($$select public.set_seen_release_version('1.7.0')$$, '자기 본 버전을 적는다');
select results_eq(
  $$select id::text, seen_release_version from public.members order by id$$,
  $$values ('00000000-0000-0000-0000-00000000000a', '1.7.0'), ('00000000-0000-0000-0000-00000000000b', null)$$,
  '내 것만 바뀌고 상대 것은 그대로다'
);

select public.set_seen_release_version('1.6.1');
select results_eq(
  $$select seen_release_version from public.members where id = '00000000-0000-0000-0000-00000000000a'$$,
  $$values ('1.7.0')$$,
  '더 낮은 버전으로는 되돌리지 않는다'
);

-- 글자 순서가 아니라 숫자 순서로 비교한다('1.10.0'은 '1.9.0'보다 높다)
select public.set_seen_release_version('1.10.0');
select results_eq(
  $$select seen_release_version from public.members where id = '00000000-0000-0000-0000-00000000000a'$$,
  $$values ('1.10.0')$$,
  '더 높은 버전은 숫자로 비교해 적는다'
);

select throws_ok($$select public.set_seen_release_version('v1.7')$$, '22023', null, '버전 모양(숫자.숫자.숫자)이 아니면 거절한다');
select throws_ok($$select public.set_seen_release_version('10000000000.0.0')$$, '22023', null, '숫자로 바꿀 수 없을 만큼 긴 자리는 거절한다');
select throws_ok($$select public.set_seen_release_version(null)$$, '22023', null, '빈 값은 거절한다');
select throws_ok(
  $$update public.members set seen_release_version = '9.9.9' where id = '00000000-0000-0000-0000-00000000000b'$$,
  '42501', null, '칸을 직접 고칠 수 없다(상대 것도 바꾸지 못한다)'
);
-- 칸 검사는 권한과 상관없이 걸리는지 관리자로 확인한다
reset role;
select throws_ok(
  $$update public.members set seen_release_version = 'abc' where id = '00000000-0000-0000-0000-00000000000b'$$,
  '23514', null, '칸에는 버전 모양만 들어간다'
);

select * from finish();
rollback;
