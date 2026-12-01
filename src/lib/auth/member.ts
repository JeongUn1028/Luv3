import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getSessionClaims } from "@/lib/supabase/jwks";
import { LOGIN_PATH, SIGN_OUT_PATH } from "@/lib/auth/paths";
import { toTodoListView, type TodoListView } from "@/lib/todos/list-view";

export interface Member {
  id: string;
  nickname: string;
  /** 하고 싶은 것 목록 보기(#497). 사람마다 하나라 이 사람의 모든 기기에서 같다 */
  todoListView: TodoListView;
  /** 업데이트 소식 창(#517)에서 마지막으로 본 버전. 본 적이 없으면 `undefined` */
  seenReleaseVersion: string | undefined;
}

/** 허용목록 밖 계정을 로그아웃시키는 경로 */
export const NOT_MEMBER_SIGNOUT_PATH = `${SIGN_OUT_PATH}?reason=not_member`;

/**
 * 허용목록 조회가 실패했다(연결 끊김 등). 로그인하지 않았거나 허용목록 밖인 것과 다르다.
 *
 * @example const member = await catchLoadError(findCurrentMember, MemberLoadError)
 */
export class MemberLoadError extends Error {
  constructor(reason: string, options?: ErrorOptions) {
    super(`허용목록을 확인하지 못했습니다: ${reason}`, options);
    this.name = "MemberLoadError";
  }
}

type MemberLookup = { kind: "member"; member: Member } | { kind: "signed-out" } | { kind: "not-member" };

/** 화면마다 여러 칸과 루트 레이아웃(업데이트 소식 창)이 저마다 불러도 한 요청 안에서는 한 번만 조회한다(React `cache`) */
const lookupCurrentMember = cache(async (): Promise<MemberLookup> => {
  const supabase = await createClient();
  const { data } = await getSessionClaims(supabase.auth);
  const userId = data?.claims.sub;
  if (!userId) return { kind: "signed-out" };

  // RLS 때문에 허용목록 밖 사용자는 자기 행도 조회되지 않는다
  const { data: member, error } = await supabase
    .from("members")
    .select("id, nickname, todo_list_view, seen_release_version")
    .eq("id", userId)
    .maybeSingle();

  if (error) throw new MemberLoadError(error.message, { cause: error });
  if (!member) return { kind: "not-member" };

  return {
    kind: "member",
    member: {
      id: member.id,
      nickname: member.nickname,
      todoListView: toTodoListView(member.todo_list_view),
      seenReleaseVersion: member.seen_release_version ?? undefined,
    },
  };
});

/**
 * 현재 로그인한 사용자를 허용목록(members)에서 찾는다.
 * 로그인하지 않았으면 로그인 화면으로, 허용목록에 없으면 로그아웃 처리 경로로 보낸다.
 * 쿠키를 읽으므로 cacheComponents에서는 반드시 <Suspense> 안의 컴포넌트에서 호출한다.
 * 홈처럼 여러 칸이 저마다 불러도 한 요청 안에서는 한 번만 조회한다(React `cache`).
 *
 * @example const { nickname } = await getCurrentMember()
 */
export const getCurrentMember = async (): Promise<Member> => {
  const lookup = await lookupCurrentMember();
  if (lookup.kind === "signed-out") redirect(LOGIN_PATH);
  if (lookup.kind === "not-member") redirect(NOT_MEMBER_SIGNOUT_PATH);
  return lookup.member;
};

/**
 * 현재 로그인한 멤버. 로그인하지 않았거나 허용목록에 없으면 다른 화면으로 보내지 않고 `undefined`를 돌려준다.
 * 로그인 화면까지 감싸는 루트 레이아웃(업데이트 소식 창, #517)처럼 보낼 곳이 없는 데서 쓴다.
 * 쿠키를 읽으므로 cacheComponents에서는 반드시 <Suspense> 안의 컴포넌트에서 호출한다.
 *
 * @throws {MemberLoadError} 허용목록 조회가 실패했을 때
 * @example const member = await findCurrentMember()
 */
export const findCurrentMember = async (): Promise<Member | undefined> => {
  const lookup = await lookupCurrentMember();
  return lookup.kind === "member" ? lookup.member : undefined;
};

/**
 * 현재 세션의 로그인 이메일을 읽는다. 허용목록의 이메일은 손으로 넣어 다를 수 있어, 비밀번호 확인에는 세션의 값을 쓴다.
 * 쿠키를 읽으므로 cacheComponents에서는 반드시 <Suspense> 안의 컴포넌트에서 호출한다.
 *
 * @example const email = await getCurrentEmail()
 */
export const getCurrentEmail = async (): Promise<string> => {
  const supabase = await createClient();
  const { data } = await getSessionClaims(supabase.auth);
  const email = data?.claims.email;
  if (!email) throw new Error("세션에서 로그인 이메일을 찾지 못했습니다");
  return email;
};
