import { PUSH_OPEN_PENDING_CACHE, PUSH_OPEN_PENDING_KEY } from "./message";

/**
 * 알림을 누를 때 서비스 워커가 맡긴 주소(#519)를 꺼내고 지운다. 없거나 브라우저 저장소가 없으면(보안 연결이 아님) undefined.
 * 내용은 `readPendingPushOpen`으로 읽는다. 읽는 사이 다른 알림을 눌러 새로 맡긴 주소는 지우지 않는다.
 *
 * @example const data = await takePendingPushOpen();
 */
export const takePendingPushOpen = async (): Promise<unknown> => {
  if (typeof caches === "undefined") return undefined;
  // 맡긴 것이 없으면 저장소를 새로 만들지 않도록 열지 않고 찾는다
  const response = await caches.match(PUSH_OPEN_PENDING_KEY, { cacheName: PUSH_OPEN_PENDING_CACHE });
  if (response === undefined) return undefined;
  const text = await response.text();
  const cache = await caches.open(PUSH_OPEN_PENDING_CACHE);
  const latest = await cache.match(PUSH_OPEN_PENDING_KEY);
  if (latest !== undefined && (await latest.text()) === text) await cache.delete(PUSH_OPEN_PENDING_KEY);
  return JSON.parse(text) as unknown;
};
