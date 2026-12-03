import { afterEach, describe, expect, it, vi } from "vitest";
import { parseScrollTarget, requestScrollTarget, subscribeScrollTarget, takeScrollTarget, toScrollTargetHash } from "./scroll-target";

const ID = "10000000-0000-4000-8000-000000000001";
const OTHER_ID = "10000000-0000-4000-8000-000000000002";

/** 주소를 바꾸면 그대로 따라 바뀌는 가짜 주소 */
const createAddress = (path: string) => {
  const location = new URL(path, "https://luv3.test");
  const replaceAddress = vi.fn((href: string) => {
    location.href = new URL(href, location).href;
  });
  return { location, replaceAddress };
};

afterEach(() => {
  // 남긴 대상을 비운다
  takeScrollTarget("todo", createAddress("/"));
  takeScrollTarget("event", createAddress("/"));
});

describe("toScrollTargetHash", () => {
  it("종류와 id를 주면 그 줄을 가리키는 # 조각을 만든다", () => {
    expect(toScrollTargetHash("todo", ID)).toBe(`#todo-${ID}`);
    expect(toScrollTargetHash("event", ID)).toBe(`#event-${ID}`);
  });
});

describe("parseScrollTarget", () => {
  it("대상 모양의 # 조각이면 종류와 id를 꺼낸다", () => {
    expect(parseScrollTarget(`#todo-${ID}`)).toEqual({ kind: "todo", id: ID });
    expect(parseScrollTarget(`#event-${ID}`)).toEqual({ kind: "event", id: ID });
  });

  it("id가 uuid가 아니거나 다른 # 조각이거나 비었으면 undefined를 돌려준다", () => {
    expect(parseScrollTarget("#todo-1")).toBeUndefined();
    expect(parseScrollTarget("#record-comments")).toBeUndefined();
    expect(parseScrollTarget("")).toBeUndefined();
  });
});

describe("takeScrollTarget", () => {
  it("주소에 그 종류의 대상이 있으면 id를 꺼내고 # 조각만 뺀 주소로 바꾼다", () => {
    // Arrange
    const address = createAddress(`/calendar?month=2026-11&date=2026-11-20#event-${ID}`);

    // Act
    const id = takeScrollTarget("event", address);

    // Assert
    expect(id).toBe(ID);
    expect(address.replaceAddress).toHaveBeenCalledWith("/calendar?month=2026-11&date=2026-11-20");
  });

  it("다른 종류이거나 다른 # 조각이면 주소를 건드리지 않는다", () => {
    // Arrange
    const address = createAddress(`/todos#event-${ID}`);
    const comments = createAddress("/dates/1#record-comments");

    // Act & Assert
    expect(takeScrollTarget("todo", address)).toBeUndefined();
    expect(takeScrollTarget("todo", comments)).toBeUndefined();
    expect(address.replaceAddress).not.toHaveBeenCalled();
    expect(comments.replaceAddress).not.toHaveBeenCalled();
  });

  it("남긴 대상은 한 번만 꺼내고, 여러 번 남기면 마지막 것을 꺼낸다", () => {
    // Arrange
    requestScrollTarget("todo", ID);
    requestScrollTarget("todo", OTHER_ID);

    // Act
    const first = takeScrollTarget("todo", createAddress("/todos"));
    const second = takeScrollTarget("todo", createAddress("/todos"));

    // Assert
    expect(first).toBe(OTHER_ID);
    expect(second).toBeUndefined();
  });

  it("남긴 대상과 주소의 대상이 함께 있으면 남긴 것을 쓰고 주소의 # 조각도 지운다", () => {
    // Arrange
    requestScrollTarget("todo", OTHER_ID);
    const address = createAddress(`/todos#todo-${ID}`);

    // Act
    const id = takeScrollTarget("todo", address);

    // Assert
    expect(id).toBe(OTHER_ID);
    expect(address.replaceAddress).toHaveBeenCalledWith("/todos");
  });
});

describe("subscribeScrollTarget", () => {
  it("대상을 남기면 등록한 함수를 부르고, 등록을 지우면 부르지 않는다", () => {
    // Arrange
    const listener = vi.fn();
    const unsubscribe = subscribeScrollTarget(listener);

    // Act
    requestScrollTarget("event", ID);
    unsubscribe();
    requestScrollTarget("event", OTHER_ID);

    // Assert
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
