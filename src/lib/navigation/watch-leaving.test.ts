import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { markNavigationStart } from "./refresh-outside-form";
import { markRouterNavigation } from "./router-navigation";
import { watchLeaving } from "./watch-leaving";

const FORM_URL = "https://luv3.test/settings/nickname";

/** `instrumentation-client`가 이동을 시작할 때 적는 것과 같다. 주소창은 화면을 다 받은 뒤에 바뀔 수 있어 그대로 둔다 */
const startNavigation = (path: string, type: "push" | "traverse" = "traverse"): void => {
  markNavigationStart(path, FORM_URL);
  markRouterNavigation(type);
};

describe("watchLeaving", () => {
  beforeEach(() => {
    vi.stubGlobal("window", { location: new URL(FORM_URL) });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("옮기지 않으면 떠나는 중이 아니다", () => {
    // Arrange
    startNavigation("/settings/nickname", "push");

    // Act
    const isLeaving = watchLeaving();

    // Assert
    expect(isLeaving()).toBe(false);
  });

  it.each(["traverse", "push"] as const)("다른 화면으로 옮기기 시작하면(%s) 화면이 바뀌기 전에도 떠나는 중이다", (type) => {
    // Arrange
    const isLeaving = watchLeaving();

    // Act
    startNavigation("/settings", type);

    // Assert
    expect(isLeaving()).toBe(true);
  });

  it("옮겼다가 이 화면으로 돌아오면 떠나는 중이 아니다", () => {
    // Arrange
    const isLeaving = watchLeaving();

    // Act
    startNavigation("/settings");
    startNavigation("/settings/nickname");

    // Assert
    expect(isLeaving()).toBe(false);
  });

  // 다른 주소로 옮기다 서버가 이 화면으로 돌려보내면, 마지막에 적힌 곳이 지금 주소와 다르다
  it("지켜보기 전에 시작한 이동은 떠나는 것으로 보지 않는다", () => {
    // Arrange
    startNavigation("/somewhere", "push");

    // Act
    const isLeaving = watchLeaving();

    // Assert
    expect(isLeaving()).toBe(false);
  });
});
