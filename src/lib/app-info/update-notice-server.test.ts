import { beforeEach, describe, expect, it, vi } from "vitest";
import { findCurrentMember, MemberLoadError, type Member } from "@/lib/auth/member";
import { getReleases } from "./releases-server";
import type { AppRelease } from "./releases";
import { loadUpdateNotice } from "./update-notice-server";

vi.mock("server-only", () => ({}));
vi.mock("./version", () => ({ APP_VERSION: "1.7.0" }));
vi.mock("./releases-server", () => ({ getReleases: vi.fn() }));
vi.mock("@/lib/auth/member", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/member")>()),
  findCurrentMember: vi.fn(),
}));

const RELEASE: AppRelease = { version: "1.7.0", publishedOn: "2026-12-01", notes: [{ kind: "item", label: "소식 창", text: "생겼어요" }] };
const toMember = (seenReleaseVersion: string | undefined): Member => ({ id: "member-1", nickname: "하나", todoListView: "sections", seenReleaseVersion });

describe("loadUpdateNotice", () => {
  beforeEach(() => {
    vi.mocked(getReleases).mockReset().mockResolvedValue([RELEASE]);
    vi.mocked(findCurrentMember).mockReset();
  });

  it("본 적 없는 멤버면 지금 버전 소식을 돌려준다", async () => {
    // Arrange
    vi.mocked(findCurrentMember).mockResolvedValue(toMember(undefined));

    // Act & Assert
    expect(await loadUpdateNotice()).toEqual(RELEASE);
  });

  it("지금 버전을 이미 봤으면 업데이트 기록을 받지 않고 돌려주지 않는다", async () => {
    // Arrange
    vi.mocked(findCurrentMember).mockResolvedValue(toMember("1.7.0"));

    // Act & Assert
    expect(await loadUpdateNotice()).toBeUndefined();
    expect(getReleases).not.toHaveBeenCalled();
  });

  it("로그인하지 않았거나 허용목록 밖이면 돌려주지 않는다", async () => {
    // Arrange
    vi.mocked(findCurrentMember).mockResolvedValue(undefined);

    // Act & Assert
    expect(await loadUpdateNotice()).toBeUndefined();
    expect(getReleases).not.toHaveBeenCalled();
  });

  it("허용목록 조회가 실패하면 화면 오류로 번지지 않게 원인만 남기고 돌려주지 않는다", async () => {
    // Arrange
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(findCurrentMember).mockRejectedValue(new MemberLoadError("timeout"));

    // Act & Assert
    expect(await loadUpdateNotice()).toBeUndefined();
    expect(consoleError).toHaveBeenCalledOnce();
    consoleError.mockRestore();
  });

  it("허용목록 조회 실패가 아닌 오류(Next 내부 신호 등)는 잡지 않고 그대로 던진다", async () => {
    // Arrange
    const internal = new Error("During prerendering, `connection()` rejects when the prerender is complete.");
    vi.mocked(findCurrentMember).mockRejectedValue(internal);

    // Act & Assert
    await expect(loadUpdateNotice()).rejects.toBe(internal);
  });
});
