// CI의 E2E 범위를 정해 `E2E_SCOPE_ARGS`로 다음 단계에 넘긴다(#541). PR은 base 브랜치를 먼저 받아 둬야 한다.
// 기준은 실행 시점의 base 브랜치라, PR 뒤에 base에 들어온 변경도 바뀐 파일로 섞일 수 있다. 더 많이 고르는 쪽이라 빠뜨리는 스펙은 없다
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { toE2eScopeArgs } from "./lib.mts";

const eventName = process.env.GITHUB_EVENT_NAME ?? "";
const baseRef = process.env.GITHUB_BASE_REF ?? "";
const envFile = process.env.GITHUB_ENV;
if (!envFile) throw new Error("환경 변수 GITHUB_ENV가 없습니다. GitHub Actions에서만 돌립니다");

const changedPaths =
  eventName === "pull_request" && baseRef !== ""
    ? execFileSync("git", ["diff", "--name-only", `origin/${baseRef}`, "HEAD"], { encoding: "utf8" }).split("\n").filter(Boolean)
    : [];
const args = toE2eScopeArgs({ eventName, baseRef, changedPaths });

appendFileSync(envFile, `E2E_SCOPE_ARGS=${args}\n`);
console.log(args === "" ? "E2E 전체를 돕니다" : `base 브랜치와 커밋 기준으로 달라진 파일 ${changedPaths.length}개에 이어진 스펙만 돕니다(고른 스펙이 0개면 통과로 끝남): ${args}`);
