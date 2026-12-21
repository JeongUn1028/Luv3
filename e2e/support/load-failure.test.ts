import { execFileSync } from "node:child_process";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { failReadsFor } from "./load-failure";

vi.mock("node:child_process", () => ({ execFileSync: vi.fn() }));

/** 지금까지 띄운 명령마다 그 안에 담긴 SQL 문장 */
const getSentStatements = (): string[][] =>
  vi.mocked(execFileSync).mock.calls.map(([, args]) => (args ?? []).filter((_, index, all) => all[index - 1] === "-c"));

describe("failReadsFor", () => {
  beforeEach(() => {
    vi.mocked(execFileSync).mockReset();
  });

  // 컴퓨터가 바쁘면 명령 하나를 띄우는 데 3초까지 걸려, 표마다 띄우면 테스트가 30초를 넘겼다(#628)
  it("표가 여러 개여도 정책 만들기와 지우기를 명령 하나씩으로 끝낸다", () => {
    // Act
    const restore = failReadsFor("member", ["couple_photo", "dates", "events", "todos"]);
    restore();

    // Assert
    const [created, dropped] = getSentStatements();
    expect(getSentStatements()).toHaveLength(2);
    expect(created).toHaveLength(4);
    expect(created?.every((statement) => statement.startsWith("create policy"))).toBe(true);
    expect(dropped).toHaveLength(4);
    expect(dropped?.every((statement) => statement.startsWith("drop policy if exists"))).toBe(true);
  });

  it("정책을 만들다 실패하면 이미 만든 것을 지우고 오류를 던진다", () => {
    // Arrange
    vi.mocked(execFileSync).mockImplementationOnce(() => {
      throw new Error("명령 실패");
    });

    // Act & Assert
    expect(() => failReadsFor("member", ["dates", "events"])).toThrow("명령 실패");
    expect(getSentStatements()[1]).toEqual([expect.stringContaining("on public.dates"), expect.stringContaining("on public.events")]);
  });
});
