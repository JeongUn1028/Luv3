/**
 * 바뀌면 PR에서도 E2E 전체를 돌리는 파일(#541). `/`로 끝나면 그 폴더 전체다. 두 가지다.
 * - 테스트를 돌리는 틀: 깨지면 고른 스펙이 0개여도 통과로 끝날 수 있다. Playwright 설정이 불러오는 파일은
 *   `--only-changed`가 따라가지 않아 직접 적는다
 * - 스펙이 불러오지 않지만 화면 전체에 영향을 주는 것(DB 구조·로컬 Supabase·앱 설정·테스트 사진): 이어진 스펙을 찾을 수 없다
 */
const FULL_RUN_PATHS = [
  "playwright.config.ts",
  "e2e/global-setup.ts",
  "e2e/web-server.mts",
  "e2e/support/constants.ts",
  "e2e/support/devices.ts",
  "e2e/support/local-supabase.ts",
  "e2e/support/run-lock.mts",
  "e2e/support/seed.ts",
  "e2e/fixtures/",
  "tsconfig.json",
  "package.json",
  "pnpm-lock.yaml",
  ".nvmrc",
  ".github/workflows/ci.yml",
  "scripts/e2e-scope/",
  "supabase/config.toml",
  "supabase/migrations/",
  "next.config.ts",
] as const;

const isFullRunPath = (changedPath: string): boolean =>
  FULL_RUN_PATHS.some((path) => (path.endsWith("/") ? changedPath.startsWith(path) : changedPath === path));

/**
 * `toE2eScopeArgs`에 넘기는 값
 *
 * @example const params: E2eScopeParams = { eventName: "pull_request", baseRef: "main", changedPaths: ["src/app/page.tsx"] };
 */
export interface E2eScopeParams {
  /** GitHub Actions 이벤트 이름(`GITHUB_EVENT_NAME`) */
  eventName: string;
  /** PR의 base 브랜치(`GITHUB_BASE_REF`). PR이 아니면 빈 문자열 */
  baseRef: string;
  /** base 브랜치와 달라진 파일 경로 */
  changedPaths: string[];
}

/**
 * CI의 `pnpm test:e2e`에 덧붙일 인자(#541). PR은 PR 전에 로컬에서 E2E 전체를 돌리므로, base 브랜치와 달라진 파일에
 * 이어진 스펙만 돈다(Playwright `--only-changed`: 바뀐 스펙과 바뀐 파일을 불러오는 스펙). 고른 스펙이 없는 대는 통과로 끝난다.
 * main에 머지된 실행과 FULL_RUN_PATHS가 바뀐 PR은 빈 문자열(전체)이다.
 *
 * @example toE2eScopeArgs({ eventName: "pull_request", baseRef: "main", changedPaths: ["src/app/page.tsx"] }) // "--only-changed=origin/main --pass-with-no-tests"
 */
export const toE2eScopeArgs = ({ eventName, baseRef, changedPaths }: E2eScopeParams): string => {
  if (eventName !== "pull_request" || baseRef === "" || changedPaths.some(isFullRunPath)) return "";
  return `--only-changed=origin/${baseRef} --pass-with-no-tests`;
};
