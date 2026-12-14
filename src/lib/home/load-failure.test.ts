import { describe, expect, it } from "vitest";
import { toHomeLoadFailureMessage } from "./load-failure";

describe("toHomeLoadFailureMessage", () => {
  it("한 칸만 실패하면 그 칸 이름으로 알린다", () => {
    expect(toHomeLoadFailureMessage(new Set(["events"]))).toBe("일정 칸을 불러오지 못했어요");
  });

  it("여러 칸이 실패하면 실패한 순서가 아닌 홈에 놓인 순서로 이름을 잇는다", () => {
    expect(toHomeLoadFailureMessage(new Set(["todos", "couple-photo", "latest-record"]))).toBe("커플 사진·최근 데이트·하고 싶은 것 칸을 불러오지 못했어요");
  });

  it("네 칸이 모두 실패하면 홈을 불러오지 못했다고 알린다", () => {
    expect(toHomeLoadFailureMessage(new Set(["events", "todos", "latest-record", "couple-photo"]))).toBe("홈을 불러오지 못했어요");
  });

  // 다시 시도해 일부만 되살아나도 아직 못 불러온 칸을 알 수 있게 칸 이름을 남긴다
  it("다시 시도가 또 실패하면 다시 시도했다는 말을 앞에 붙이고 남은 칸 이름은 그대로 둔다", () => {
    expect(toHomeLoadFailureMessage(new Set(["todos"]), { hasRetryFailed: true })).toBe("다시 시도했지만 하고 싶은 것 칸을 불러오지 못했어요");
    expect(toHomeLoadFailureMessage(new Set(["events", "todos", "latest-record", "couple-photo"]), { hasRetryFailed: true })).toBe("다시 시도했지만 홈을 불러오지 못했어요");
  });
});
