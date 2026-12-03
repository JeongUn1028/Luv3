import { describe, expect, it } from "vitest";
import { PUSH_OPEN_MESSAGE, PUSH_OPEN_PENDING_MAX_AGE_MS, PUSH_RECEIVED_MESSAGE } from "./message";
import { getPushOpenAction, readPendingPushOpen, readPushOpen } from "./open-message";

const ORIGIN = "https://luv3.vercel.app";
const NOW = Date.UTC(2026, 11, 3, 12, 0, 0);

describe("readPushOpen", () => {
  it("서비스 워커가 넘긴 앱 주소에서 경로·검색어·조각과 누른 알림 표시를 꺼낸다", () => {
    // Act
    const request = readPushOpen({ type: PUSH_OPEN_MESSAGE, url: `${ORIGIN}/dates/1?photo=2#comments`, id: "click-1" }, ORIGIN);

    // Assert
    expect(request).toEqual({ path: "/dates/1?photo=2#comments", id: "click-1" });
  });

  // 이 PR 전의 서비스 워커는 표시 없이 주소만 보낸다
  it("누른 알림 표시가 없거나 글자가 아니면 표시 없이 경로만 꺼낸다", () => {
    // Act
    const withoutId = readPushOpen({ type: PUSH_OPEN_MESSAGE, url: `${ORIGIN}/settings` }, ORIGIN);
    const numberId = readPushOpen({ type: PUSH_OPEN_MESSAGE, url: `${ORIGIN}/settings`, id: 7 }, ORIGIN);

    // Assert
    expect(withoutId).toEqual({ path: "/settings", id: undefined });
    expect(numberId).toEqual({ path: "/settings", id: undefined });
  });

  // 같은 사이트로 읽혀도 정리한 경로가 `//evil.example`이면 라우터가 다른 사이트로 옮긴다
  it.each([
    ["정리하면 다른 사이트가 되는 경로", `${ORIGIN}/.//evil.example/x`],
    ["인코딩을 풀면 다른 사이트가 되는 경로", `${ORIGIN}/%2f/evil.example/x`],
    ["로그인 화면 경로", `${ORIGIN}/login`],
  ])("%s면 홈으로 바꾼다", (_, url) => {
    // Act
    const request = readPushOpen({ type: PUSH_OPEN_MESSAGE, url }, ORIGIN);

    // Assert
    expect(request?.path).toBe("/");
  });

  it.each([
    ["다른 종류의 메시지", { type: PUSH_RECEIVED_MESSAGE }],
    ["글자만 온 메시지", "luv3:open-url"],
    ["주소가 없는 메시지", { type: PUSH_OPEN_MESSAGE }],
    ["주소가 글자가 아닌 메시지", { type: PUSH_OPEN_MESSAGE, url: 42 }],
    ["해석할 수 없는 주소", { type: PUSH_OPEN_MESSAGE, url: "not a url" }],
    ["다른 사이트 주소", { type: PUSH_OPEN_MESSAGE, url: "https://evil.example/dates/1" }],
  ])("%s면 옮기지 않는다(undefined)", (_, data) => {
    // Act
    const request = readPushOpen(data, ORIGIN);

    // Assert
    expect(request).toBeUndefined();
  });
});

describe("readPendingPushOpen", () => {
  const pending = (savedAt: unknown) => ({ type: PUSH_OPEN_MESSAGE, url: `${ORIGIN}/dates/1#record-comments`, id: "click-1", savedAt });

  it("알림을 누른 지 정한 시간이 안 된 주소면 경로와 표시를 꺼낸다", () => {
    // Act
    const request = readPendingPushOpen(pending(NOW - PUSH_OPEN_PENDING_MAX_AGE_MS), ORIGIN, NOW);

    // Assert
    expect(request).toEqual({ path: "/dates/1#record-comments", id: "click-1" });
  });

  // 오래된 주소는 알림을 누른 뒤 앱을 따로 열었을 때라, 그리로 옮기면 사용자가 연 화면을 빼앗는다
  it.each([
    ["정한 시간이 지난 주소", pending(NOW - PUSH_OPEN_PENDING_MAX_AGE_MS - 1)],
    ["앞으로의 시각이 적힌 주소", pending(NOW + 1)],
    ["시각이 없는 주소", pending(undefined)],
    ["시각이 숫자가 아닌 주소", pending("2026-12-03")],
    ["다른 사이트 주소", { ...pending(NOW), url: "https://evil.example/dates/1" }],
    ["모양이 다른 내용", "luv3:open-url"],
  ])("%s면 쓰지 않는다(undefined)", (_, data) => {
    // Act
    const request = readPendingPushOpen(data, ORIGIN, NOW);

    // Assert
    expect(request).toBeUndefined();
  });
});

describe("getPushOpenAction", () => {
  const at = (pathname: string, hash = "", search = "") => ({ pathname, search, hash });

  it("보고 있는 화면과 주소가 같으면 새로 받는다", () => {
    // Act
    const action = getPushOpenAction("/dates/1#record-comments", at("/dates/1", "#record-comments"));

    // Assert
    expect(action).toBe("refresh");
  });

  // `#` 뒤만 다르면 라우터는 같은 화면 안에서 자리만 옮기고 서버에서 다시 받지 않는다(#519)
  it.each([
    ["맨 위에서 `#` 자리로", "/dates/1#record-comments", at("/dates/1")],
    ["다른 `#` 자리에서", "/dates/1#record-comments", at("/dates/1", "#photos")],
    ["`#` 자리에서 맨 위로", "/dates/1", at("/dates/1", "#record-comments")],
  ])("보고 있는 화면에서 `#` 뒤만 다르면(%s) 자리를 옮긴 뒤 새로 받는다", (_, path, location) => {
    // Act
    const action = getPushOpenAction(path, location);

    // Assert
    expect(action).toBe("move-and-refresh");
  });

  it.each([
    ["다른 화면", "/settings", at("/dates/1")],
    ["같은 화면의 다른 검색어", "/dates/1?photo=2", at("/dates/1", "", "?photo=1")],
  ])("%s면 옮긴다", (_, path, location) => {
    // Act
    const action = getPushOpenAction(path, location);

    // Assert
    expect(action).toBe("navigate");
  });
});
