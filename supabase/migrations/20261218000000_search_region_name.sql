-- 동네 이름으로 기록 찾기(#601). 찾기가 모음의 장소 이름·한마디만 보고 동네 이름(place)은 보지 않아,
-- 장소 이름을 붙이지 않은 모음은 화면에 "성수동"으로 보여도 그 말로 찾지 못했다.

-- 1. 행정동 이름을 화면처럼 줄인다. src/lib/places/region-name.ts의 toShortRegionName과 같은 규칙이다.
-- 두 규칙이 어긋나지 않게 pgTAP(search_region_name.test.sql)과 region-name.test.ts가 같은 사례 표를 본다.
-- 앞 낱말이 모두 시·군·구이고 마지막 낱말이 동·읍·면일 때만 행정동 이름으로 보고, 마지막 낱말의 차례 번호를 뗀다.
-- 아니면("찍은 곳", 예전에 직접 적은 "래미안아파트 101동") 그대로 둔다
create function public.to_short_region_name(p_place text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case
    when cardinality(words) > 1
      and words[cardinality(words)] ~ '[동읍면]$'
      and (select bool_and(word ~ '[시군구]$') from unnest(words[1:cardinality(words) - 1]) as w(word))
    then regexp_replace(
      -- 차례 번호: 숫자(·, 로 이은 여러 개 포함)와 그 뒤의 "가"·숫자. 앞에 두 글자 이상 있는 "제"(상일제1동)만 함께 뗀다
      regexp_replace(words[cardinality(words)], '(?:([가-힣]{2})제)?\d+(?:[·,]\d+)*(?:가\d*(?:[·,]\d+)*)?(?=[·,동가]|$)', '\1', 'g'),
      -- 숫자를 뗀 뒤 남는 이음표(두류1,2동 → 두류,동)를 하나만 정리한다
      '[·,]+(?=동|$)',
      ''
    )
    else p_place
  end
  from (select regexp_split_to_array(regexp_replace(p_place, '^\s+|\s+$', '', 'g'), '\s+') as words) as split;
$$;

-- 찾기 함수(security invoker)가 로그인한 사용자 권한으로 부르므로 authenticated만 실행할 수 있게 둔다
revoke execute on function public.to_short_region_name(text) from public, anon;
grant execute on function public.to_short_region_name(text) to authenticated;

-- 2. 찾을 글자에 모음의 짧은 동네 이름을 더한다. 기록 상세는 장소 이름이 있어도 옆에 동네 이름을 보여 주므로 늘 더한다.
-- 동네 이름을 붙이지 못한 모음("찍은 곳", src/lib/places/region.ts의 UNKNOWN_PHOTO_PLACE)은 동네 이름이 아니라 빼고,
-- 화면에 보이지 않는 원래 행정동 이름(성수1가1동)과 구 이름도 넣지 않는다.
-- 시그니처가 같아 권한은 그대로 남는다. 나머지는 20261112030000과 같다
create or replace function public.search_date_records(
  p_words text[] default '{}',
  p_tag text default null,
  p_before_date date default null,
  p_before_created_at timestamptz default null,
  p_before_id uuid default null,
  p_limit int default 60
)
returns table (
  id uuid,
  date date,
  end_date date,
  title text,
  tags text[],
  thumb_path text,
  created_at timestamptz,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with matched as (
    select d.id, d.date, d.end_date, d.title, d.tags, d.created_at, d.cover_photo_id
    from public.dates as d
    where (p_tag is null or exists (select 1 from unnest(d.tags) as t(tag) where lower(t.tag) = lower(p_tag)))
      -- 낱말은 제목·정리 글·모음 장소 이름·모음 동네 이름·모음 한마디·태그에서 찾는다. 낱말이 없으면(태그만 고르면) 찾을 글자를 만들지 않는다. 있으면 기록마다 한 번 만들어 낱말마다 비교한다
      and case when cardinality(coalesce(p_words, '{}')) = 0 then true else not exists (
        select 1
        from (
          select lower(concat_ws(
            e'\n',
            d.title,
            d.memo,
            (
              select string_agg(concat_ws(e'\n', g.place_name, nullif(public.to_short_region_name(g.place), '찍은 곳'), g.caption), e'\n')
              from public.photo_groups as g
              where g.date_id = d.id
            ),
            array_to_string(d.tags, e'\n')
          )) as body
        ) as searched
        cross join unnest(p_words) as w(word)
        where strpos(searched.body, lower(w.word)) = 0
      ) end
  )
  select m.id, m.date, m.end_date, m.title, m.tags, cover.thumb_path, m.created_at,
    case when p_before_date is null then (select count(*) from matched) end as total_count
  from matched as m
  left join public.photos as cover on cover.id = m.cover_photo_id
  where p_before_date is null
    or (m.date, m.created_at, m.id) < (p_before_date, p_before_created_at, p_before_id)
  order by m.date desc, m.created_at desc, m.id desc
  limit least(greatest(coalesce(p_limit, 60), 1), 100);
$$;
