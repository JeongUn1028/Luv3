import { describe, expect, it } from "vitest";
import { toE2eScopeArgs } from "./lib.mts";

const BASE_REF = "main";
const ONLY_CHANGED = "--only-changed=origin/main --pass-with-no-tests";

describe("toE2eScopeArgs", () => {
  it("PR에서 앱 코드·스펙만 바뀌면 base 브랜치와 달라진 파일에 이어진 스펙만 돌리고, 고른 스펙이 없는 대는 통과로 끝낸다", () => {
    // Act
    const args = toE2eScopeArgs({ eventName: "pull_request", baseRef: BASE_REF, changedPaths: ["src/app/page.tsx", "e2e/home-upcoming.spec.ts"] });

    // Assert
    expect(args).toBe(ONLY_CHANGED);
  });

  it("main에 머지되어 push로 돌면 바뀐 파일과 상관없이 전체를 돈다", () => {
    // Act
    const args = toE2eScopeArgs({ eventName: "push", baseRef: "", changedPaths: ["src/app/page.tsx"] });

    // Assert
    expect(args).toBe("");
  });

  // 테스트를 돌리는 틀이 깨지면 고른 스펙이 0개여도 통과로 끝나고, DB 구조·설정·테스트 사진은 이어진 스펙을 찾을 수 없다(#541)
  it.each([
    "playwright.config.ts",
    "e2e/global-setup.ts",
    "e2e/web-server.mts",
    "e2e/support/constants.ts",
    "e2e/support/devices.ts",
    "e2e/support/local-supabase.ts",
    "e2e/support/run-lock.mts",
    "e2e/support/seed.ts",
    "e2e/fixtures/photo.jpg",
    "tsconfig.json",
    "package.json",
    "pnpm-lock.yaml",
    ".nvmrc",
    ".github/workflows/ci.yml",
    "scripts/e2e-scope/lib.mts",
    "supabase/config.toml",
    "supabase/migrations/20261203000000_partner_activity.sql",
    "next.config.ts",
  ])("PR이라도 %s가 바뀌면 전체를 돈다", (path) => {
    // Act
    const args = toE2eScopeArgs({ eventName: "pull_request", baseRef: BASE_REF, changedPaths: ["src/app/page.tsx", path] });

    // Assert
    expect(args).toBe("");
  });

  it("이름만 비슷한 파일이 바뀌면 전체로 돌리지 않는다", () => {
    // Act
    const args = toE2eScopeArgs({
      eventName: "pull_request",
      baseRef: BASE_REF,
      changedPaths: ["src/package.json.ts", "e2e/global-setup-notes.md", "docs/.github/workflows/ci.yml", "supabase/tests/partner_activity.test.sql", "e2e/support/actions.ts"],
    });

    // Assert
    expect(args).toBe(ONLY_CHANGED);
  });

  it("PR인데 base 브랜치를 모르면 고를 기준이 없어 전체를 돈다", () => {
    // Act
    const args = toE2eScopeArgs({ eventName: "pull_request", baseRef: "", changedPaths: ["src/app/page.tsx"] });

    // Assert
    expect(args).toBe("");
  });
});
