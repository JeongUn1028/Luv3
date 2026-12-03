-- 알림 기록(#522). 홈의 종 버튼을 누르면 상대가 새로 남긴 기록·댓글·일정·하고 싶은 것을 최근 순서로 본다.
-- 정한 것(사용자 결정): 알림 설정·기기와 상관없이 상대가 한 일 전부, 최근 50개, 지난번 본 뒤 생긴 것은 새 소식으로 표시.
-- 이미 있는 글에서 바로 찾으므로 따로 쌓지 않고, 상대가 지운 글은 저절로 빠진다. 알림과 같은 네 가지만 본다(#364·#376):
-- 고치기·지우기·완료는 남기지 않고, 반복 일정의 "이 날만 고치기"로 생긴 일정도 새 일정이 아니라 뺀다.

-- "이 날만 고치기"로 생긴 일정인지. repeat_parent_id로는 알 수 없다: 반복 일정의 시작 날짜나 규칙을 바꾸면
-- events_reset_repeat_details가 그 칸을 비워 독립 일정으로 남기는데, 그 행은 원래 일정의 작성자와 고친 때의 시각을 가져
-- 상대가 새 일정을 추가한 것처럼 보인다. 만들 때 한 번 정하고 바꾸지 않는다(앱은 고칠 권한이 없다).
-- 이 칸을 만들기 전에 이미 비워진 행은 알 수 없지만, 그때의 소식은 아래 본 시각 기본값 때문에 새 소식으로 뜨지 않는다
alter table public.events
  add column is_split_from_repeat boolean not null default false;

update public.events set is_split_from_repeat = true where repeat_parent_id is not null;

create function public.set_event_split_from_repeat()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.is_split_from_repeat := new.repeat_parent_id is not null;
  return new;
end;
$$;

revoke execute on function public.set_event_split_from_repeat() from public, anon, authenticated;

create trigger events_set_split_from_repeat
  before insert on public.events
  for each row
  execute function public.set_event_split_from_repeat();

-- 마지막으로 알림 기록을 본 시각. 사람마다 하나라 다른 기기에서 봐도 새 소식 표시가 사라진다.
-- 기본값이 지금이라, 이 칸이 생길 때·새로 가입할 때까지의 소식은 새 소식으로 뜨지 않는다(목록에는 보인다).
-- 모든 화면이 이미 회원 확인(members 읽기)을 하는 같은 행에 둔다. 적기는 mark_partner_activity_seen으로만 한다
alter table public.members
  add column activity_seen_at timestamptz not null default now();

-- 상대가 남긴 것을 최근 순서로 50개까지 돌려준다. 호출한 사람의 권한(RLS)으로 읽으므로 회원이 아니면 빈 결과다.
-- kind별 칸: record(content=제목, on_date=기록 날짜), comment(content=댓글, record_id·record_title=댓글을 단 기록),
-- event(content=제목, on_date=일정 날짜), todo(content=내용). is_new는 내가 마지막으로 본 시각보다 늦게 남긴 것이다
create function public.list_partner_activity()
returns table (
  kind text,
  target_id uuid,
  record_id uuid,
  content text,
  record_title text,
  on_date date,
  author_nickname text,
  created_at timestamptz,
  is_new boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  with me as (
    select activity_seen_at from public.members where id = (select auth.uid())
  ),
  activity as (
    -- 종류마다 먼저 50개로 줄여, 합친 뒤 정렬할 행 수가 글 수와 상관없이 200개를 넘지 않게 한다
    (select 'record'::text as kind, d.id as target_id, d.id as record_id, d.title as content, null::text as record_title,
       d.date as on_date, d.author_id, d.created_at
     from public.dates d
     where d.author_id <> (select auth.uid())
     order by d.created_at desc
     limit 50)
    union all
    (select 'comment', c.id, c.date_id, c.content, d.title, null::date, c.author_id, c.created_at
     from public.comments c
     join public.dates d on d.id = c.date_id
     where c.author_id <> (select auth.uid())
     order by c.created_at desc
     limit 50)
    union all
    (select 'event', e.id, null::uuid, e.title, null::text, e.date, e.author_id, e.created_at
     from public.events e
     where e.author_id <> (select auth.uid()) and not e.is_split_from_repeat
     order by e.created_at desc
     limit 50)
    union all
    (select 'todo', t.id, null::uuid, t.content, null::text, null::date, t.author_id, t.created_at
     from public.todos t
     where t.author_id <> (select auth.uid())
     order by t.created_at desc
     limit 50)
  )
  select a.kind, a.target_id, a.record_id, a.content, a.record_title, a.on_date, m.nickname, a.created_at,
    a.created_at > me.activity_seen_at
  from activity a
  join public.members m on m.id = a.author_id
  cross join me
  order by a.created_at desc, a.target_id
  limit 50;
$$;

-- 홈의 종 버튼 색. 내가 마지막으로 본 시각보다 늦게 상대가 남긴 것이 하나라도 있는지
create function public.has_unseen_partner_activity()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(
    (select
       exists (select 1 from public.dates d where d.author_id <> (select auth.uid()) and d.created_at > me.activity_seen_at)
       or exists (select 1 from public.comments c where c.author_id <> (select auth.uid()) and c.created_at > me.activity_seen_at)
       or exists (
         select 1 from public.events e
         where e.author_id <> (select auth.uid()) and not e.is_split_from_repeat and e.created_at > me.activity_seen_at
       )
       or exists (select 1 from public.todos t where t.author_id <> (select auth.uid()) and t.created_at > me.activity_seen_at)
     from public.members me
     where me.id = (select auth.uid())),
    false
  );
$$;

-- 알림 기록을 본 시각을 적는다. 화면은 보여 준 가장 최근 소식의 created_at을 넘겨, 그 뒤 생긴 소식은 다음에도 새 소식으로 남게 한다.
-- 이미 적힌 것보다 이르면 그대로 두고(늦게 도착한 예전 화면), 앞으로의 시각은 지금으로 줄인다(그 사이 소식이 가려지지 않게)
create function public.mark_partner_activity_seen(p_seen_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_member() then
    raise exception '허용된 사용자만 본 시각을 적을 수 있습니다' using errcode = '42501';
  end if;
  if p_seen_at is null then
    raise exception '본 시각이 비어 있습니다' using errcode = '22023';
  end if;

  update public.members
  set activity_seen_at = least(p_seen_at, now())
  where id = auth.uid()
    and activity_seen_at < least(p_seen_at, now());
end;
$$;

revoke execute on function public.list_partner_activity() from public, anon;
grant execute on function public.list_partner_activity() to authenticated;
revoke execute on function public.has_unseen_partner_activity() from public, anon;
grant execute on function public.has_unseen_partner_activity() to authenticated;
revoke execute on function public.mark_partner_activity_seen(timestamptz) from public, anon;
grant execute on function public.mark_partner_activity_seen(timestamptz) to authenticated;
