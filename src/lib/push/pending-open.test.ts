import { afterEach, describe, expect, it, vi } from "vitest";
import { PUSH_OPEN_PENDING_CACHE, PUSH_OPEN_PENDING_KEY } from "./message";
import { takePendingPushOpen } from "./pending-open";

/** 브라우저 저장소(CacheStorage)를 흉내 낸다. `onFirstRead`는 처음 읽은 뒤 한 번 불러, 그사이 서비스 워커가 새로 맡긴 것을 흉내 낸다 */
const stubCaches = (initial?: string, onFirstRead?: (store: Map<string, string>) => void) => {
  const store = new Map<string, string>(initial === undefined ? [] : [[PUSH_OPEN_PENDING_KEY, initial]]);
  let isFirstRead = true;
  const match = (key: string) => {
    const body = store.get(key);
    if (isFirstRead) {
      isFirstRead = false;
      onFirstRead?.(store);
    }
    return Promise.resolve(body === undefined ? undefined : new Response(body));
  };
  vi.stubGlobal("caches", {
    match: (key: string, { cacheName }: { cacheName: string }) => (cacheName === PUSH_OPEN_PENDING_CACHE ? match(key) : Promise.resolve(undefined)),
    open: (name: string) =>
      Promise.resolve(name === PUSH_OPEN_PENDING_CACHE ? { match, delete: (key: string) => Promise.resolve(store.delete(key)) } : undefined),
  });
  return store;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("takePendingPushOpen", () => {
  it("맡긴 주소가 있으면 내용을 돌려주고 지운다", async () => {
    // Arrange
    const store = stubCaches(JSON.stringify({ url: "/settings", id: "click-1" }));

    // Act
    const data = await takePendingPushOpen();

    // Assert
    expect(data).toEqual({ url: "/settings", id: "click-1" });
    expect(store.has(PUSH_OPEN_PENDING_KEY)).toBe(false);
  });

  it("읽는 사이 다른 알림을 눌러 새로 맡긴 주소는 지우지 않는다", async () => {
    // Arrange
    const newer = JSON.stringify({ url: "/todos", id: "click-2" });
    const store = stubCaches(JSON.stringify({ url: "/settings", id: "click-1" }), (entries) => entries.set(PUSH_OPEN_PENDING_KEY, newer));

    // Act
    const data = await takePendingPushOpen();

    // Assert
    expect(data).toEqual({ url: "/settings", id: "click-1" });
    expect(store.get(PUSH_OPEN_PENDING_KEY)).toBe(newer);
  });

  it("맡긴 주소가 없으면 undefined", async () => {
    // Arrange
    stubCaches();

    // Act
    const data = await takePendingPushOpen();

    // Assert
    expect(data).toBeUndefined();
  });

  // 보안 연결(https·localhost)이 아니면 브라우저 저장소가 없다
  it("브라우저 저장소가 없으면 undefined", async () => {
    // Arrange
    vi.stubGlobal("caches", undefined);

    // Act
    const data = await takePendingPushOpen();

    // Assert
    expect(data).toBeUndefined();
  });
});
