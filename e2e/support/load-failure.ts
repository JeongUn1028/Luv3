import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";

/** 로컬 Supabase의 DB 컨테이너. `supabase/config.toml`의 project_id로 이름이 정해진다(CI도 같은 설정으로 띄운다) */
const DB_CONTAINER = "supabase_db_Luv3";

/**
 * SQL 문장들을 명령 하나로 차례로 실행한다. 컴퓨터가 바쁘면 `docker exec`를 띄우는 데만 한 번에 3초까지 걸려,
 * 문장마다 띄우면 테스트 시간(30초)을 넘긴다(#628). `-c`를 나눠 문장마다 따로 커밋하므로 여러 표를 한꺼번에 잠그지 않는다.
 */
const runSql = (statements: readonly string[]): void => {
  const commands = statements.flatMap((statement) => ["-c", statement]);
  execFileSync("docker", ["exec", DB_CONTAINER, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-q", ...commands], { stdio: "pipe" });
};

/** 조회를 실패하게 할 수 있는 표 */
type FailableTable = "couple_photo" | "dates" | "events" | "todos";

/**
 * 그 회원이 표를 읽으면 DB 오류가 나게 한다. 서버 화면이 Supabase에서 읽다 실패하는 경우(#603)를 만든다.
 * 그 회원에게만 걸리는 제한 정책이라, 나란히 도는 다른 테스트의 조회는 그대로다.
 * 정책은 읽는 줄마다 검사하므로, 그 조회가 읽는 줄이 하나 이상 있어야 실패한다(시드 데이터가 있다).
 * 돌려준 함수는 정책을 지운다. 여러 번 불러도 된다.
 *
 * @example const restore = failReadsFor(memberId, ["events"]); try { … } finally { restore(); }
 */
export const failReadsFor = (memberId: string, tables: readonly FailableTable[]): (() => void) => {
  const policy = `e2e_fail_${randomUUID().slice(0, 8)}`;
  const restore = (): void => runSql(tables.map((table) => `drop policy if exists ${policy} on public.${table}`));
  try {
    // CASE 안에서만 오류를 내야 다른 회원은 읽고, 상수가 아니라서 실행 계획을 세울 때 미리 계산되지 않는다
    runSql(
      tables.map(
        (table) =>
          `create policy ${policy} on public.${table} as restrictive for select to authenticated ` +
          `using (case when auth.uid() = '${memberId}'::uuid then (auth.uid()::text)::int > 0 else true end)`,
      ),
    );
  } catch (error) {
    // 중간에 실패해도 이미 만든 정책을 남기지 않는다
    restore();
    throw error;
  }
  return restore;
};
