-- 동네 이름으로 기록 찾기(#601): 행정동 이름을 화면처럼 줄이는 함수와, 찾기가 줄인 동네 이름에서도 찾는지 확인한다.
-- 줄이기 사례는 src/lib/places/region-name.test.ts와 같다. region-name.test.ts가 아래 사례 표를 읽어 JS 결과와 같은지도 본다.
-- 로컬 DB에 다른 기록이 남아 있어도 흔들리지 않게, 여기서 만든 기록에만 있는 동네 이름(피지에스동)으로 찾는다.
begin;
create extension if not exists pgtap with schema extensions;

select plan(9);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'a@region.test', 'authenticated', 'authenticated');

insert into public.members (id, email, nickname) values
  ('00000000-0000-0000-0000-00000000000a', 'a@region.test', 'A');

-- 기록 셋: 장소 이름 없는 모음, 장소 이름 있는 모음, 동네 이름을 붙이지 못한 모음(찍은 곳)
insert into public.dates (id, date, title, author_id) values
  ('76010000-0000-0000-0000-000000000001', '2026-11-03', '첫째', '00000000-0000-0000-0000-00000000000a'),
  ('76010000-0000-0000-0000-000000000002', '2026-11-02', '둘째', '00000000-0000-0000-0000-00000000000a'),
  ('76010000-0000-0000-0000-000000000003', '2026-11-01', '셋째', '00000000-0000-0000-0000-00000000000a');

insert into public.photo_groups (id, date_id, sort_order, place, place_lat, place_lng, place_name) values
  ('76010000-0000-0000-0000-000000000001', '76010000-0000-0000-0000-000000000001', 0, '피지에스구 피지에스1가2동', 37.5, 127.0, null),
  ('76010000-0000-0000-0000-000000000002', '76010000-0000-0000-0000-000000000002', 0, '피지에스구 피지에스1가2동', 37.5, 127.0, '피지에스카페'),
  ('76010000-0000-0000-0000-000000000003', '76010000-0000-0000-0000-000000000003', 0, '찍은 곳', 37.5, 127.0, null);

select has_function('public', 'to_short_region_name', array['text'], '동네 이름 줄이기 함수가 있다');
select ok(
  not has_function_privilege('anon', 'public.to_short_region_name(text)', 'execute')
    and has_function_privilege('authenticated', 'public.to_short_region_name(text)', 'execute'),
  '비로그인은 줄이기 함수를 실행할 수 없고, 로그인한 사용자는 찾기에서 쓸 수 있다'
);

-- 사례 표: 한 줄에 (행정동 이름, 줄인 이름) 하나
select results_eq(
  $$select public.to_short_region_name(place) from (values
    ('성동구 성수1가1동', 1),
    ('종로구 종로1·2·3·4가동', 2),
    ('성동구 금호2·3가동', 3),
    ('용산구 용산2가동', 4),
    ('용산구 이태원1동', 5),
    ('강동구 상일제2동', 6),
    ('부산진구 가야제1동', 7),
    ('청주시 흥덕구 봉명2·송정동', 8),
    ('달서구 두류1,2동', 9),
    ('종로구 사직동', 10),
    ('기장군 기장읍', 11),
    ('서대문구 홍제1동', 12),
    ('연제구 거제3동', 13),
    ('래미안아파트 101동', 14),
    ('서울숲 2동', 15),
    ('101동', 16),
    ('찍은 곳', 17)
  ) as cases(place, n) order by n$$,
  $$values
    ('성수동'),
    ('종로동'),
    ('금호동'),
    ('용산동'),
    ('이태원동'),
    ('상일동'),
    ('가야동'),
    ('봉명·송정동'),
    ('두류동'),
    ('사직동'),
    ('기장읍'),
    ('홍제동'),
    ('거제동'),
    ('래미안아파트 101동'),
    ('서울숲 2동'),
    ('101동'),
    ('찍은 곳')$$,
  '행정동 이름을 화면(toShortRegionName)과 같은 짧은 동네 이름으로 줄이고, 행정동 이름이 아니면 그대로 둔다'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select is(
  (select array_agg(id order by id) from public.search_date_records(array['피지에스동'])),
  array['76010000-0000-0000-0000-000000000001'::uuid, '76010000-0000-0000-0000-000000000002'::uuid],
  '화면에 보이는 짧은 동네 이름으로 찾으면, 장소 이름이 있든 없든 그 동네의 기록이 나온다'
);
select is(
  (select array_agg(id order by id) from public.search_date_records(array['피지에스카페', '피지에스동'])),
  array['76010000-0000-0000-0000-000000000002'::uuid],
  '장소 이름과 동네 이름을 함께 쓰면 둘 다 맞는 기록만 나온다'
);
select is(
  (select count(*) from public.search_date_records(array['피지에스1가'])),
  0::bigint,
  '화면에 보이지 않는 행정동 이름의 숫자 부분으로는 찾지 않는다'
);
select is(
  (select count(*) from public.search_date_records(array['피지에스구'])),
  0::bigint,
  '화면에 보이지 않는 구 이름으로는 찾지 않는다'
);
select is(
  (select count(*) from public.search_date_records(array['찍은 곳']) where id = '76010000-0000-0000-0000-000000000003'),
  0::bigint,
  '동네 이름을 붙이지 못한 모음(찍은 곳)은 그 글자로 찾지 않는다'
);
select is(
  (select array_agg(id order by id) from public.search_date_records(array['피지에스동'], p_limit => 1)),
  array['76010000-0000-0000-0000-000000000001'::uuid],
  '동네 이름으로 찾아도 최신순으로 나눠 준다'
);

select * from finish();
rollback;
