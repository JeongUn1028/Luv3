import { getSafeNextPath } from "@/lib/auth/paths";
import { isObject } from "@/lib/guards";
import { PUSH_OPEN_MESSAGE, PUSH_OPEN_PENDING_MAX_AGE_MS } from "./message";

/** 알림을 눌러 열 곳. `id`는 누를 때마다 서비스 워커가 붙이는 표시로, 메시지와 맡긴 주소가 같은 누르기인지 가린다(#519) */
export interface PushOpenRequest {
  path: string;
  id: string | undefined;
}

/**
 * 서비스 워커가 보낸 "이 주소를 열어 달라" 메시지(#406)에서 앱 안 경로와 누른 알림 표시를 꺼낸다. 다른 메시지·다른 사이트 주소면 undefined.
 * 서비스 워커가 이미 앱 안 주소로 바꿔 보내지만, 앱 라우터로 옮기기 전에 한 번 더 확인한다.
 * 같은 사이트로 읽혀도 정리하면 다른 사이트가 되는 경로(`/.//evil.com`)와 로그인 화면은 홈으로 바꾼다(`getSafeNextPath`).
 *
 * @example readPushOpen(event.data, window.location.origin) // { path: "/dates/1", id: "m1x2-ab3" }
 */
export const readPushOpen = (data: unknown, origin: string): PushOpenRequest | undefined => {
  if (!isObject(data) || data.type !== PUSH_OPEN_MESSAGE || typeof data.url !== "string") return undefined;
  try {
    const url = new URL(data.url);
    if (url.origin !== origin) return undefined;
    return { path: getSafeNextPath(`${url.pathname}${url.search}${url.hash}`), id: typeof data.id === "string" ? data.id : undefined };
  } catch {
    return undefined;
  }
};

/**
 * 알림을 누를 때 서비스 워커가 맡겨 둔 주소(#519)를 읽는다. 누른 지 `PUSH_OPEN_PENDING_MAX_AGE_MS`가 지났거나 모양이 다르면 undefined.
 * 오래된 주소는 알림을 누른 뒤 앱을 따로 연 것이라, 그리로 옮기면 사용자가 연 화면을 빼앗는다.
 *
 * @example readPendingPushOpen(JSON.parse(text), window.location.origin, Date.now())
 */
export const readPendingPushOpen = (data: unknown, origin: string, now: number): PushOpenRequest | undefined => {
  if (!isObject(data) || typeof data.savedAt !== "number") return undefined;
  const age = now - data.savedAt;
  if (!(age >= 0 && age <= PUSH_OPEN_PENDING_MAX_AGE_MS)) return undefined;
  return readPushOpen(data, origin);
};

/** 알림 주소로 갈 때 할 일. 같은 화면이면 새로 받고, `#` 뒤만 다르면 자리를 옮긴 뒤 새로 받고, 다른 화면이면 옮긴다 */
export type PushOpenAction = "refresh" | "move-and-refresh" | "navigate";

/**
 * 보고 있는 주소와 알림 주소를 견주어 할 일을 고른다.
 * `#` 뒤만 다르면 라우터는 같은 화면 안에서 자리만 옮기고 서버에서 다시 받지 않아, 옮긴 뒤 따로 새로 받아야 새 댓글이 보인다(#519).
 *
 * @example getPushOpenAction("/dates/1#record-comments", window.location) // "move-and-refresh"
 */
export const getPushOpenAction = (path: string, location: Pick<Location, "pathname" | "search" | "hash">): PushOpenAction => {
  const screen = `${location.pathname}${location.search}`;
  if (path === `${screen}${location.hash}`) return "refresh";
  const hashStart = path.indexOf("#");
  return (hashStart === -1 ? path : path.slice(0, hashStart)) === screen ? "move-and-refresh" : "navigate";
};
