import { describe, expect, it } from "vitest";
import type { AppRelease } from "./releases";
import { compareVersions, findUpdateNotice, hasUnseenVersion } from "./update-notice";

const release = (version: string, notes: AppRelease["notes"] = [{ kind: "item", label: "새 기능", text: "생겼어요" }]): AppRelease => ({
  version,
  publishedOn: "2026-12-01",
  notes,
});

describe("compareVersions", () => {
  it("숫자 자리마다 비교해 앞이 높으면 양수, 낮으면 음수, 같으면 0을 돌려준다", () => {
    expect(compareVersions("1.7.0", "1.6.1")).toBeGreaterThan(0);
    expect(compareVersions("1.6.1", "1.7.0")).toBeLessThan(0);
    expect(compareVersions("1.6.1", "1.6.1")).toBe(0);
  });

  it("글자 순서가 아니라 숫자로 비교한다", () => {
    expect(compareVersions("1.10.0", "1.9.0")).toBeGreaterThan(0);
    expect(compareVersions("2.0.0", "10.0.0")).toBeLessThan(0);
  });
});

describe("hasUnseenVersion", () => {
  it("본 버전이 없거나 지금보다 낮을 때만 참이다", () => {
    expect(hasUnseenVersion({ currentVersion: "1.7.0", seenVersion: undefined })).toBe(true);
    expect(hasUnseenVersion({ currentVersion: "1.7.0", seenVersion: "1.6.1" })).toBe(true);
    expect(hasUnseenVersion({ currentVersion: "1.7.0", seenVersion: "1.7.0" })).toBe(false);
    expect(hasUnseenVersion({ currentVersion: "1.6.1", seenVersion: "1.7.0" })).toBe(false);
  });

  it("지금 버전이 숫자 세 자리 모양이 아니면(미리 보기 버전) 비교할 수 없어 거짓이다", () => {
    expect(hasUnseenVersion({ currentVersion: "1.8.0-beta.0", seenVersion: "1.7.0" })).toBe(false);
    expect(hasUnseenVersion({ currentVersion: "1.8.0-beta.0", seenVersion: undefined })).toBe(false);
  });

  it("본 버전이 버전 모양이 아니면 본 적 없는 것으로 본다", () => {
    expect(hasUnseenVersion({ currentVersion: "1.7.0", seenVersion: "abc" })).toBe(true);
  });
});

describe("findUpdateNotice", () => {
  it("본 버전이 없으면 지금 버전의 소식을 돌려준다", () => {
    // Arrange
    const releases = [release("1.7.0"), release("1.6.1")];

    // Act
    const notice = findUpdateNotice({ releases, currentVersion: "1.7.0", seenVersion: undefined });

    // Assert
    expect(notice?.version).toBe("1.7.0");
  });

  it("본 버전이 지금보다 낮으면 여러 버전을 건너뛰었어도 지금 버전 소식 하나만 돌려준다", () => {
    // Arrange
    const releases = [release("1.8.0"), release("1.7.0"), release("1.6.1")];

    // Act
    const notice = findUpdateNotice({ releases, currentVersion: "1.8.0", seenVersion: "1.6.1" });

    // Assert
    expect(notice?.version).toBe("1.8.0");
  });

  it("지금 버전을 이미 봤으면 돌려주지 않는다", () => {
    expect(findUpdateNotice({ releases: [release("1.7.0")], currentVersion: "1.7.0", seenVersion: "1.7.0" })).toBeUndefined();
  });

  it("본 버전이 지금보다 높으면(되돌린 배포) 돌려주지 않는다", () => {
    expect(findUpdateNotice({ releases: [release("1.7.0"), release("1.6.1")], currentVersion: "1.6.1", seenVersion: "1.7.0" })).toBeUndefined();
  });

  it("지금 버전의 요약을 아직 적지 않았으면 돌려주지 않는다", () => {
    expect(findUpdateNotice({ releases: [release("1.7.0", []), release("1.6.1")], currentVersion: "1.7.0", seenVersion: "1.6.1" })).toBeUndefined();
  });

  it("지금 버전의 릴리스가 아직 없으면 예전 버전 소식을 대신 보여 주지 않는다", () => {
    expect(findUpdateNotice({ releases: [release("1.6.1")], currentVersion: "1.7.0", seenVersion: undefined })).toBeUndefined();
  });

  it("업데이트 기록을 받지 못했으면 돌려주지 않는다", () => {
    expect(findUpdateNotice({ releases: undefined, currentVersion: "1.7.0", seenVersion: undefined })).toBeUndefined();
  });
});
