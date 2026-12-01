-- 업데이트 소식 창(#517). 앱이 새 버전이 된 뒤 처음 열면 그 버전에서 바뀐 것을 한 번 보여 주고, 본 버전을 사람마다 적어 둔다.
-- 사람마다 하나라 다른 기기·다시 설치해도 같은 버전으로는 한 번만 뜬다(사용자 결정). 비어 있으면 아직 본 적이 없다.
-- 모든 화면이 이미 회원 확인(members 읽기)을 하므로 같은 행에 두어 조회가 늘지 않게 한다(목록 보기 #497과 같은 방식).
-- 적기는 set_seen_release_version으로만 한다. 앱이 바꿀 수 있는 칸은 닉네임뿐인 그대로 둔다(20261105000000).

alter table public.members
  add column seen_release_version text
    constraint members_seen_release_version_check check (seen_release_version ~ '^[0-9]{1,9}\.[0-9]{1,9}\.[0-9]{1,9}$');

-- 로그인한 사람이 본 버전을 적는다. 이미 적힌 것보다 낮으면 그대로 둔다.
-- 자리마다 숫자 1~9개라 int 배열로 바꿀 때 넘치지 않는다. 예전 앱이 남은 기기가 늦게 적어도 새 버전 소식을 본 기록이 되돌아가지 않게 한다. 글자가 아니라 숫자 자리로 비교한다(1.10.0 > 1.9.0)
create function public.set_seen_release_version(p_version text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_member() then
    raise exception '허용된 사용자만 본 버전을 적을 수 있습니다' using errcode = '42501';
  end if;
  if p_version is null or p_version !~ '^[0-9]{1,9}\.[0-9]{1,9}\.[0-9]{1,9}$' then
    raise exception '버전 모양이 아닙니다: %', p_version using errcode = '22023';
  end if;

  update public.members
  set seen_release_version = p_version
  where id = auth.uid()
    and (
      seen_release_version is null
      or string_to_array(seen_release_version, '.')::int[] < string_to_array(p_version, '.')::int[]
    );
end;
$$;

revoke execute on function public.set_seen_release_version(text) from public, anon;
grant execute on function public.set_seen_release_version(text) to authenticated;
