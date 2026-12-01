-- 일정 잡기 실패 처리(#508).
-- 1) 지워진 하고 싶은 것(P0002)은 hint에 그 id들을 담는다. 앱이 지워진 것만 빼고 쓴 내용과 고르기 잠금을 그대로 둔 채 다시 저장하게 한다.
--    set_event_todos에서 일정이 없어서 난 P0002는 hint가 없어 둘을 가릴 수 있다.
-- 2) 완료한 하고 싶은 것은 새로 잇지 않는다. 고르는 창은 완료한 것을 빼지만 폼을 연 사이 상대가 완료하면 그대로 이어져, 완료한 항목이 일정과 홈 일정 칸에 보였다.
-- 새로 더하는 것만 거부하고(P0413, hint=그 하고 싶은 것 id) 이미 이어져 있던 것은 그대로 둔다(기록을 남기면 이어진 것이 완료된다, #473).
-- 예전 앱의 하나짜리 함수(schedule_todo·set_event_todo)는 이 두 함수를 부르므로 함께 따른다.
-- create or replace라 실행 권한(authenticated만)은 그대로 남는다.

create or replace function public.set_event_todos(
  p_event_id uuid,
  -- 이어 둘 하고 싶은 것 전부. 빈 배열이면 모두 끊는다(일정과 하고 싶은 것은 그대로)
  p_todo_ids uuid[],
  -- 폼을 열 때 이어져 있던 하고 싶은 것 전부. 그사이 상대가 연결을 바꿨으면 덮어쓰지 않고 P0409로 거부한다
  p_expected_todo_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_event public.events%rowtype;
  wanted uuid[] := coalesce(p_todo_ids, '{}');
  expected uuid[] := coalesce(p_expected_todo_ids, '{}');
  linked uuid[];
  added uuid[];
  taken public.todos%rowtype;
  completed public.todos%rowtype;
begin
  if not public.is_member() then
    raise exception '허용된 사용자만 하고 싶은 것과 이을 수 있습니다' using errcode = '42501';
  end if;
  if array_position(wanted, null) is not null or array_position(expected, null) is not null then
    raise exception '하고 싶은 것 id가 비어 있습니다' using errcode = '22023';
  end if;

  -- 두 사람이 같은 일정의 연결을 동시에 바꿔도 차례로 하게 잠근다
  select * into target_event from public.events where id = p_event_id for update;
  if not found then
    raise exception '일정을 찾을 수 없습니다' using errcode = 'P0002';
  end if;

  linked := array(select id from public.todos where event_id = p_event_id);

  -- 이미 바라는 대로다. 응답만 끊겨 다시 보낸 경우도 여기서 성공으로 끝난다
  if linked @> wanted and wanted @> linked then
    return;
  end if;
  if not (linked @> expected and expected @> linked) then
    raise exception '그사이 하고 싶은 것 연결이 바뀌었습니다' using errcode = 'P0409';
  end if;

  added := array(select distinct id from unnest(wanted) as id where id <> all (linked));
  -- 이어진 것과 새로 이을 것을 한 번에 id 순서로 잠근다. 두 사람이 겹치는 하고 싶은 것을 동시에 바꿔도 서로 기다리다 멈추지 않는다(schedule_todos도 id 순서).
  -- 이어진 목록은 일정을 잠근 뒤 읽었으므로 그사이 바뀌지 않는다(잇고 끊는 함수는 모두 일정을 먼저 잠근다)
  perform 1 from public.todos where event_id = p_event_id or id = any (added) order by id for update;
  if cardinality(added) > 0 then
    if target_event.repeat_rule is not null then
      raise exception '반복 일정은 하고 싶은 것과 잇지 않습니다' using errcode = '22023';
    end if;
    if (select count(*) from public.todos where id = any (added)) < cardinality(added) then
      raise exception '하고 싶은 것을 찾을 수 없습니다' using errcode = 'P0002',
        -- 앱이 지워진 것만 빼고 다시 저장하게 지워진 id를 모두 쉼표로 이어 담는다. 일정이 없어서 난 P0002에는 hint가 없다
        hint = (select string_agg(missing.id::text, ',' order by missing.id) from unnest(added) as missing(id)
          where not exists (select 1 from public.todos as todo where todo.id = missing.id));
    end if;
    -- 고르는 창은 완료한 것을 빼지만, 폼을 연 사이 상대가 완료했을 수 있다. 이미 이어져 있던 것(기록을 남겨 완료됨 등)은 그대로 둔다
    select * into completed from public.todos where id = any (added) and completed_at is not null order by id limit 1;
    if found then
      raise exception '완료한 하고 싶은 것입니다' using errcode = 'P0413', hint = completed.id::text;
    end if;
    select * into taken from public.todos where id = any (added) and event_id is not null order by id limit 1;
    if found then
      raise exception '이미 일정이 있는 하고 싶은 것입니다' using errcode = 'P0412', detail = taken.event_id::text, hint = taken.id::text;
    end if;
  end if;

  update public.todos set event_id = null where event_id = p_event_id and id <> all (wanted);
  update public.todos set event_id = p_event_id where id = any (added);
end;
$$;

create or replace function public.schedule_todos(
  p_todo_ids uuid[],
  p_event_id uuid,
  p_revision uuid,
  p_date date,
  p_title text,
  p_is_together boolean,
  p_start_time time default null,
  p_end_date date default null,
  p_place text default null,
  p_memo text default null,
  -- 다시 보낼 때 고쳐도 되는 판 번호: 저장됐을 수 있는 내 앞선 시도의 판. 이번 판(p_revision)은 늘 넣어 본다
  p_expected_revisions uuid[] default '{}'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  wanted uuid[];
  linked uuid[];
  taken public.todos%rowtype;
  completed public.todos%rowtype;
begin
  if not public.is_member() then
    raise exception '허용된 사용자만 일정을 잡을 수 있습니다' using errcode = '42501';
  end if;
  if p_todo_ids is null or array_position(p_todo_ids, null) is not null then
    raise exception '하고 싶은 것 id가 비어 있습니다' using errcode = '22023';
  end if;
  wanted := array(select distinct id from unnest(p_todo_ids) as id);
  if cardinality(wanted) = 0 then
    raise exception '일정을 잡을 하고 싶은 것이 없습니다' using errcode = '22023';
  end if;

  -- 다시 보내는 경우 일정 폼의 저장(set_event_todos)과 같은 차례(일정 → 하고 싶은 것)로 잠가 서로 기다리다 멈추지 않게 한다
  perform 1 from public.events where id = p_event_id for update;
  -- 두 사람이 같은 하고 싶은 것에 동시에 일정을 잡아도 하나만 이어지게 잠근다(id 순서로 잠가 서로 기다리다 멈추지 않게 한다)
  perform 1 from public.todos where id = any (wanted) order by id for update;
  if (select count(*) from public.todos where id = any (wanted)) < cardinality(wanted) then
    raise exception '하고 싶은 것을 찾을 수 없습니다' using errcode = 'P0002',
      -- 앱이 지워진 것만 빼고 다시 저장하게 지워진 id를 모두 쉼표로 이어 담는다. 일정이 없어서 난 P0002에는 hint가 없다
      hint = (select string_agg(missing.id::text, ',' order by missing.id) from unnest(wanted) as missing(id)
        where not exists (select 1 from public.todos as todo where todo.id = missing.id));
  end if;

  if exists (select 1 from public.events where id = p_event_id) then
    -- 앞선 시도가 저장됐는데 응답을 못 받은 경우다. 그사이 폼에서 고쳐 다시 눌렀을 수 있어 마지막에 누른 내용이 남게 고친다.
    -- 그사이 상대가 연결을 바꿨거나 그 일정을 고쳤으면(판 번호가 내 시도의 것이 아니면) 덮어쓰지 않고 거부한다
    linked := array(select id from public.todos where event_id = p_event_id);
    if not (linked @> wanted and wanted @> linked) then
      raise exception '그사이 바뀐 일정입니다' using errcode = 'P0409';
    end if;
    update public.events
    set date = p_date, start_time = p_start_time, end_date = p_end_date, title = p_title, place = p_place, memo = p_memo,
      is_together = p_is_together, revision = p_revision
    where id = p_event_id and revision = any (p_expected_revisions || p_revision);
    if not found then
      raise exception '그사이 바뀐 일정입니다' using errcode = 'P0409';
    end if;
    return;
  end if;

  -- 새로 잡을 때만 본다. 다시 보낸 경우(위)는 이미 이어 둔 것이라 그사이 완료했어도 일정 내용만 고친다
  select * into completed from public.todos where id = any (wanted) and completed_at is not null order by id limit 1;
  if found then
    raise exception '완료한 하고 싶은 것입니다' using errcode = 'P0413', hint = completed.id::text;
  end if;

  select * into taken from public.todos where id = any (wanted) and event_id is not null order by id limit 1;
  if found then
    raise exception '이미 일정이 있는 하고 싶은 것입니다' using errcode = 'P0412', detail = taken.event_id::text, hint = taken.id::text;
  end if;

  insert into public.events (id, date, start_time, end_date, title, place, memo, is_together, author_id, revision)
  values (p_event_id, p_date, p_start_time, p_end_date, p_title, p_place, p_memo, p_is_together, auth.uid(), p_revision);

  update public.todos set event_id = p_event_id where id = any (wanted);
end;
$$;
