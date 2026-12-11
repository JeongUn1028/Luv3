# Luv3

둘이서만 보는 비공개 데이트 앨범 모바일 웹.

- 데이트 하나 = 앨범 한 장. 날짜, 장소마다 묶은 사진(모음)과 모음마다 한마디·찍은 곳, 그날의 정리 글을 남기고 시간순으로 넘겨본다.
- 로그인한 두 사람 외에는 페이지도 사진도 볼 수 없다.

기획은 [`docs/plan.md`](docs/plan.md)를 참고한다.

## 스택

Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS 4 · Supabase (Auth, Postgres, Storage) · 카카오맵(선택) · Vitest · pgTAP · Playwright

## 로컬 개발

필요한 것: Node 22.18 이상의 22 버전(`package.json`의 `engines`와 `.nvmrc`에 고정, Vercel과 CI도 22를 쓴다), pnpm, Docker Desktop(로컬 Supabase용)

```bash
pnpm install
pnpm db:start          # 로컬 Supabase 실행, 마이그레이션 자동 적용
cp .env.example .env.local
# .env.local에 db:start 출력의 Publishable key를 넣는다
pnpm dev               # http://localhost:3000
```

- 로컬 대시보드(Studio): http://127.0.0.1:54323
- 회원가입이 막혀 있으므로 테스트 계정은 Studio의 Authentication > Users > Add user > Create new user에서 이메일과 비밀번호(12자 이상)로 만든 뒤, SQL Editor에서 허용목록에 넣는다.

  ```sql
  insert into public.members (id, email, nickname)
  select id, email, '닉네임' from auth.users where email = 'me@example.com';
  ```

- dev 서버 주소는 `localhost:3000`으로 연다. Next dev 서버가 리다이렉트 주소를 localhost로 바꾸므로, `127.0.0.1:3000`으로 열면 세션 쿠키가 다른 호스트에 남는다.

## 검사

```bash
pnpm lint
pnpm knip       # 안 쓰는 파일·export·의존성 (knip.json)
pnpm type-check
pnpm test       # Vitest 단위 테스트
pnpm test:coverage  # 단위 테스트 + 커버리지. src/lib가 줄 75%·분기 80% 아래면 실패 (CI는 이 명령)
pnpm db:types   # 마이그레이션을 바꾸면 DB 타입 파일을 다시 만들어 함께 커밋 (CI가 차이를 검사)
pnpm test:db    # pgTAP RLS 테스트 (로컬 Supabase 실행 중이어야 함)
pnpm test:e2e   # Playwright E2E 테스트 (로컬 Supabase 실행 중이어야 하고, 설치된 Chrome을 쓴다)
```

E2E는 대상 기기 두 크기(아이폰 15 Pro, 아이폰 17)에서 앱을 빌드해 3100번 포트로 띄우고 화면 높이와 주요 흐름(기록·일정·날짜 창·찾기·지도·저장 실패·세션 끊김·뒤로 가기 등)을 확인한다. `.env.local`과 상관없이 로컬 Supabase만 쓰고, 전용 계정(`e2e-member@example.com`)과 데이터를 만들었다가 끝나면 지운다. 커플 사진이 비어 있으면 실행하는 동안만 넣었다가 비운다.

두 기기는 폭 9px, 높이 22px, 위 safe-area 3px만 달라서 평소(로컬·PR)에는 크기와 배치를 재는 스펙(`e2e/support/devices.ts`의 `DEVICE_SIZE_SPECS`)만 두 기기에서 돌리고, 나머지는 더 좁은 아이폰 15 Pro에서만 돌린다. main에 머지되면 CI가 두 기기 전체를 돌려 놓친 차이를 잡는다. 로컬에서 전체를 돌리려면 `E2E_ALL_DEVICES=1 pnpm test:e2e`. 기기의 `safeArea`를 읽는 스펙을 새로 만들면 이 목록에 넣는다(빠지면 단위 테스트가 실패한다).

커플 사진처럼 두 사람이 하나를 함께 쓰는 데이터를 실제로 바꾸는 스펙은 `SHARED_DATA_SPECS`(`e2e/support/devices.ts`)에 넣는다. 이 스펙은 기기 프로젝트에서 빠지고, 다른 테스트가 모두 끝난 뒤 `shared-data` 프로젝트(Playwright teardown)에서 두 기기 크기를 차례로 돈다. 나란히 돌면 커플 사진 주소를 읽는 다른 스펙이 가끔 깨지기 때문이다(#258). 스펙 하나만 돌려도 맨 끝에 함께 돌고(약 5초), CI는 대마다 한 번씩 돈다. 빼고 돌리려면 `--no-deps`, 이것만 돌리려면 `pnpm test:e2e --project=shared-data`. 테스트가 시작할 때 커플 사진을 E2E 사진으로 바꿨다가, 끝나면 테스트가 올린 파일을 지우고 로컬에 원래 있던 사진 경로로 되돌린다(원래 사진 파일은 건드리지 않는다). `switchToE2eCouplePhoto`를 쓰는 스펙이 목록에 없으면 단위 테스트가 실패한다.

오류 화면(`error.tsx`)은 화면을 옮길 때 받는 화면 내용(RSC)을 반쯤에서 끊어 띄운다(`e2e/status-screens.spec.ts`). 서버가 Supabase를 부르다 나는 오류는 서버 안의 요청이라 page.route로 만들 수 없고, 빈 응답·상태 500은 Next가 문서를 새로 받아 오류 화면이 나오지 않는다.

E2E는 실제 카카오 지도(`dapi.kakao.com`)를 부르지 않는다. 테스트 준비(`e2e/support/test.ts`)가 카카오 요청을 기본으로 막아, 지도가 있는 화면은 "지도를 불러오지 못했어요" 안내를 보여 준다. 실제 카카오에 기대면 CI에서 요청이 끝나지 않아 화면을 다 불러오기를 기다리다 시간 초과가 났다(#571, #587). 지도를 확인하는 스펙은 `fakeMapSdk`(`e2e/support/fake-kakao-map.ts`)로 가짜 SDK를 돌려준다(페이지에 단 route가 기본 막기보다 앞선다). 카카오 주소까지 잡는 페이지 route에서 넘길 때는 `route.continue()`가 아니라 `route.fallback()`을 써야 기본 막기에 닿는다. `browser.newContext()`로 따로 만든 창에는 기본 막기가 없으므로, 그 창에서 지도 화면을 열면 직접 막는다.

테스트가 만드는 기록·일정·하고 싶은 것의 이름은 `createTestName`(`e2e/support/names.ts`)으로 만들어 끝에 무작위 조각을 붙인다. 다시 돌리거나 실행이 겹쳐도 남은 데이터와 이름이 부딪치지 않고, 이름으로 찾아 지우는 정리가 그 테스트가 만든 것만 지운다. 스펙에서 기기 이름(`testInfo.project.name`)을 직접 붙여 이름을 만들면 단위 테스트가 실패한다.

로컬 Supabase는 워크트리가 달라도 하나이고 E2E는 시작할 때 전용 계정을 지우므로, 포트를 바꿔도 두 실행을 동시에 돌리면 서로 깨진다. 그래서 앱 서버 명령(`e2e/web-server.mts`)이 빌드하기 전에 3101번 포트를 실행 잠금으로 잡고, 앱 서버가 끝날 때까지 쥐고 있는다. 다른 워크트리에서 실행이 돌고 있으면 그 실행의 폴더를 알려 주며 바로 멈춘다(앞 실행의 앱이 이미 3100번에 떠 있으면 Playwright가 "already used"로 먼저 멈춘다). 포트가 잠금이라 실행을 강제로 꺼도 운영체제가 풀어 남는 것이 없다.

로컬 작업자는 Playwright 기본값(코어의 절반)에 4개 상한을 둔다. 24코어 PC에서 기본값대로 12개로 돌리면 Chrome 창이 죽거나(`Target crashed`, `ERR_INSUFFICIENT_RESOURCES`) 시간 초과로 실행마다 다른 테스트가 실패했고, 4개는 네 번 모두 실패 없이 12개와 거의 같은 시간(약 4분)에 끝났다. 2개는 1~2분 더 걸렸다(#243). 한 번에 더 적게 돌리려면 `pnpm test:e2e --workers=2`.

PR과 main push마다 GitHub Actions(`.github/workflows/ci.yml`)가 같은 검사와 `pnpm build`를 실행한다. PR에는 운영 DB 반영 체크를 보는 검사(`.github/workflows/db-apply.yml`)도 함께 돈다.

CI의 E2E는 스펙 파일 단위로 3대에 나눠 동시에 돈다(`test:e2e (1/3)`~`(3/3)`, Playwright `--shard`). 대마다 로컬 Supabase를 따로 띄우므로 서로의 데이터를 건드리지 않는다. 대마다 작업자는 2개로 고정했다(러너 기본값과 같다. 4개는 테스트 시간이 대마다 0.2~0.9분, 전체로 약 30초 줄었을 뿐이라 부하 위험을 지지 않음, #241). CI에서는 실패한 테스트를 한 번 더 돌리고(`retries: 1`, 로컬은 다시 돌리지 않음), 다시 돌아 통과하면 로그에 `flaky`로 남는다. 실행 기록(trace)은 실패한 첫 시도의 것을 남긴다. 잡마다 `timeout-minutes`가 있고(E2E를 나눈 잡은 15분), CI의 Playwright는 그보다 먼저 10분(`globalTimeout`)에 스스로 끝나 멈춘 대도 실패 보고서를 남긴다. 나눈 잡이 끝나면 `test:e2e` 잡이 결과를 모아, 셋 모두 통과해야 통과로 끝난다. 나눈 잡이 실패하거나 취소돼도 이 잡은 건너뛰지 않고 실패로 끝난다(건너뛴 잡은 필수 검사에서 통과로 쳐지기 때문이다). 실패한 대의 보고서는 실행 화면의 Artifacts에 `playwright-report-<대 번호>-of-3`으로 올라간다. 로컬에서 한 대 몫만 돌려 보려면 `pnpm test:e2e --shard=1/3`. 대 수를 바꾸면 `ci.yml`의 `shardIndex`·`shardTotal`을 함께 고친다(`e2e/support/ci-workflow.test.ts`가 둘이 어긋나면 실패한다).

PR의 CI E2E는 base 브랜치와 달라진 파일에 이어진 스펙만 돈다(#541): 바뀐 스펙과, 바뀐 파일을 불러오는 스펙(Playwright `--only-changed`). 고른 스펙이 없는 대는 앱만 띄웠다가 통과로 끝난다. E2E는 화면 부품을 직접 불러오지 않아 화면 코드만 바꾼 PR은 고른 스펙이 적거나 없으므로, **PR을 올리기 전에 로컬에서 E2E 전체(`pnpm test:e2e`, 두 기기 전체는 `E2E_ALL_DEVICES=1 pnpm test:e2e`)를 돌려 통과를 확인한다.** main에 머지되면 CI가 두 기기 전체를 돌려 마지막으로 확인한다. 테스트를 돌리는 틀(Playwright 설정과 그 설정이 불러오는 `e2e/support/` 파일, `e2e/global-setup.ts`, `package.json`, `ci.yml`, `scripts/e2e-scope/` 등)이 바뀐 PR은 고르는 기준을 믿을 수 없고, DB 구조(`supabase/migrations/`, `supabase/config.toml`)·앱 설정(`next.config.ts`, `tsconfig.json`)·테스트 사진(`e2e/fixtures/`)은 스펙이 불러오지 않아 이어진 스펙을 찾을 수 없으므로 전체를 돈다(목록은 `scripts/e2e-scope/lib.mts`의 `FULL_RUN_PATHS`). 범위는 `scripts/e2e-scope/`가 정하고 실행 로그의 "E2E 범위 정하기" 단계에 남는다. 로컬에서 같은 범위만 돌려 보려면 `pnpm test:e2e --only-changed=origin/main --pass-with-no-tests`.

main은 이 검사들을 통과해야 머지할 수 있다(GitHub 브랜치 보호의 필수 상태 검사: `lint · type-check · test · build`, `test:db (pgTAP RLS)`, `test:e2e`, `운영 DB 반영 확인`). `test:e2e`는 나눈 잡의 결과를 모으는 잡의 이름이다. 필수 검사는 잡 이름으로 등록하므로, 잡 이름을 바꾸면 보호 설정도 같이 고쳐야 PR이 "기다리는 중"에 멈추지 않는다. 그때 이미 열려 있던 PR은 main을 받아 push해야 새 이름으로 다시 검사된다. 긴급 수정은 관리자만 `gh pr merge --admin`으로 검사를 건너뛸 수 있다.

스키마를 바꾸면 `supabase/migrations/`에 새 파일을 추가하고 `pnpm db:reset && pnpm db:types`로 타입을 다시 만든다.

## 버전과 릴리스

지금 버전은 `package.json`의 `version`과 [Releases](https://github.com/JeongUn1028/Luv3/releases)에서 본다. release-please가 README를 고치지 않아 여기에는 숫자를 적지 않는다(#561). 버전은 [SemVer](https://semver.org/lang/ko/)를 따르고 태그는 `v1.0.0`처럼 앞에 `v`를 붙인다. 1.0.0은 운영 중이던 `e55ff70`에 붙였다(#330). 그래서 그 커밋의 `package.json`에는 처음 값 `0.1.0`이 남아 있다.

다음 버전은 PR마다 올리지 않고, 여러 PR을 묶어 릴리스할 때만 태그를 붙인다. 버전 계산과 태그·Release 만들기는 [release-please](https://github.com/googleapis/release-please)가 맡는다(#361, `.github/workflows/release-please.yml`, `release-please-config.json`, `.release-please-manifest.json`). PR 제목이 커밋 규칙을 따르고 squash 머지로 그대로 커밋 제목이 되므로 기계가 버전을 셀 수 있다.

- `feat`가 하나라도 있으면 MINOR를 올린다(1.0.0 → 1.1.0)
- `fix`·`perf`만 있으면 PATCH를 올린다(1.0.0 → 1.0.1)
- `refactor`·`chore`·`docs`·`test` 같은 사용자에게 보이지 않는 변경만 있으면 릴리스 PR을 만들지 않는다(`revert`와 `!`를 붙인 호환이 깨지는 변경은 만든다). release-please는 노트를 GitHub 자동 목록으로 만들 때 커밋 종류로 거르지 않아, 워크플로가 먼저 앞 태그 뒤 커밋 제목을 보고 정한다(`scripts/release/gate.mts`)

릴리스하는 법:

1. main에 머지될 때마다 "릴리스 PR"(`chore: 버전 1.3.0으로 올리기`)이 저절로 만들어지거나 고쳐진다. 본문에 들어갈 PR 목록이 보인다. `package.json`의 `version`과 `.release-please-manifest.json`만 바꾼다
2. 낼 때가 되면 그 PR을 **관리자 권한으로 머지**한다: `gh pr merge <번호> --squash --admin`(GitHub 화면은 "요건을 기다리지 않고 머지")
   - 기본 토큰(`GITHUB_TOKEN`)으로 만든 PR에서는 다른 워크플로가 돌지 않아 필수 검사(CI·운영 DB 반영 확인)가 오지 않는다. 버전 숫자와 기록 파일만 바꾸므로 검사 없이 머지한다
   - 워크플로가 PR을 만들거나 고칠 때마다 `package.json`의 `"version"` 줄과 `.release-please-manifest.json` 말고 바뀐 것이 없는지 확인한다(`scripts/release/check-pr.mts`). 이 확인은 PR의 검사가 아니라 main의 "릴리스 PR" 실행에 남으므로, 머지하기 전에 마지막 실행이 통과했는지와 `gh pr diff <번호> --name-only`가 두 파일뿐인지 본다
   - main 보호의 "관리자에게도 적용(Do not allow bypassing)"이 꺼져 있어서 된다. 그것을 켜면 관리자 머지가 막히므로, 그때는 개인 토큰(PAT)을 저장소 비밀 값으로 두고 워크플로의 `token`에 넘겨 CI가 돌게 바꿔야 한다
   - 저장소 설정 Actions > General의 "Allow GitHub Actions to create and approve pull requests"가 켜져 있어야 PR을 만들 수 있다
3. 머지하면 같은 워크플로가 머지 커밋에 태그(`v1.3.0`)와 GitHub Release를 바로 만든다. 운영 배포가 끝나기를 기다리지 않는다(2026-11-18 결정, Vercel 배포는 보통 몇 분 안에 끝난다). 노트는 버전 제목 + GitHub 자동 목록(`## What's Changed`)이다(CHANGELOG는 만들지 않는다)
   - 이 실행에서는 기록 파일이 이미 새 버전인데 태그는 아직 없으므로, `gate.mts`는 HEAD가 기록 파일을 바꾼 커밋인지 보고 커밋을 세지 않은 채 새 릴리스 PR만 건너뛴다(#469). 다음 PR은 그 뒤 main 머지 때 새 태그부터 세어 만든다
   - 실행이 실패해 태그·Release가 없으면 다음 main 머지의 실행도 "태그가 없습니다"로 실패한다. 그때는 머지 커밋에 태그를 손으로 붙이고(`git tag v1.3.0 <머지 커밋> && git push origin v1.3.0`) Actions에서 그 "릴리스 PR" 실행을 다시 돌린다. release-please가 태그를 보고 Release만 만든다(1.3.0 때 이렇게 복구했다)
4. 만든 Release의 노트 맨 위에 바뀐 것을 쉬운 글로 요약해 붙인다. 요약을 파일에 적고 아래를 실행하면 버전 제목과 자동 목록 사이에 넣는다(다시 실행하면 새 요약으로 바꾼다)

   ```bash
   pnpm release:summary v1.3.0 <요약 파일>
   ```

   앱의 설정 > 앱 정보 > 업데이트 기록이 이 요약을 읽어 보여 준다(#434). 지금 버전의 Release나 요약이 아직 없으면 1분이 지난 뒤 화면을 열 때마다 뒤에서 다시 읽는다. 그래서 요약을 붙이면 몇 분 안에, 다시 읽은 다음 방문부터 보인다. 요약을 받은 뒤에는 하루에 한 번 읽는다(#470). 요약을 붙이지 않으면 계속 자주 읽으므로 릴리스마다 붙인다. `- **이름**: 글` 줄은 이름을 굵게 보여 주고, `## ` 제목 줄과 이슈 번호가 든 괄호(`(#123)`)는 빼고 보여 준다. 요약이 없으면 "적어 둔 요약이 없어요"로 보인다

1.2.0까지는 손으로 냈다(`package.json` 버전 PR → 운영 배포 확인 → `gh release create --generate-notes` → 요약). release-please는 `.release-please-manifest.json`의 값(1.2.0)과 태그 `v1.2.0`부터 센다.

1.0.0 노트만은 `--generate-notes`를 쓰지 않았다. #295까지의 main 기록이 한 번 다시 쓰여 GitHub가 기억하는 그 PR들의 머지 커밋이 지금 기록에 없으므로, 자동 목록에 최근 17개만 나왔다. 그래서 커밋 제목의 PR 번호로 168개를 모두 뽑아 붙였다. 1.0.0 뒤로는 태그끼리 비교하므로 자동 목록을 그대로 쓰면 된다.

## 운영 Supabase 설정

마이그레이션 외에 대시보드에서 직접 맞춰야 하는 값이다.

1. 마이그레이션 적용: `pnpm exec supabase link --project-ref <ref>` 후 `pnpm exec supabase db push`
2. Authentication > Sign In / Providers: "Allow new users to sign up" 끄기, Email 공급자는 켜 두고 Minimum password length를 12로
3. Authentication > URL Configuration: Site URL을 배포 주소로
4. 비밀번호를 바꿀 때 서버가 현재 비밀번호를 확인하게 한다(#170): Authentication의 Email 설정에서 현재 비밀번호 요구(Management API 이름 `security_update_password_require_current_password`)를 켜고, Secure password change(`secure_password_change`)는 끈 채로 둔다.
   - 현재 비밀번호 요구를 켜면 접속 토큰을 빼앗긴 경우에도 현재 비밀번호 없이는 비밀번호를 바꿀 수 없다. 앱은 바꿀 때 현재 비밀번호를 함께 보내므로 켜도 그대로 동작한다. 켠 뒤 설정 > 비밀번호 바꾸기를 한 번 해 본다.
   - Secure password change는 로그인한 지 24시간이 넘은 세션에 메일 확인 코드를 요구하는 설정이다. 이 앱은 메일을 보내지 않고, 바꾸기 직전에 다시 로그인해 새 세션을 쓰므로 켜도 보호가 늘지 않는다.
   - 로컬 CLI(2.122)의 `config.toml`에는 현재 비밀번호 요구 칸이 없어 로컬에서는 꺼져 있다. 그래서 앱은 설정과 상관없이 바꾸기 전에 현재 비밀번호로 로그인해 확인한다(`src/components/settings/PasswordForm.tsx`).
5. Authentication > Users > Add user > Create new user에서 두 계정을 이메일·비밀번호(12자 이상)로 만들고("Auto Confirm User" 체크), SQL Editor에서 `members`에 추가(위 SQL)
6. Project Settings > Data API > Max rows는 1000(기본값)보다 낮추지 않는다. 긴 목록을 1000행씩 나눠 읽으며 덜 찬 쪽을 끝으로 보므로(`src/lib/supabase/read-all-rows.ts`, #344), 낮추면 목록이 안내 없이 잘린다
7. Vercel 환경 변수: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `CRON_SECRET`(무작위 32자 이상, `.env.example`의 명령으로 만든다)
   - `NEXT_PUBLIC_SUPABASE_URL`과 `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`는 빌드할 때 값이 들어가므로 값을 넣거나 바꾼 뒤에는 재배포해야 적용된다.
   - `CRON_SECRET`은 `vercel.json`의 Cron이 하루 한 번(`0 3 * * *`, Hobby 플랜이라 UTC 3시대의 어느 때, 한국 시간 낮 12시대) `/api/keepalive`를 부를 때 쓴다. 무료 플랜이 7일 동안 요청이 없어 일시정지되지 않게 한다. 값을 넣거나 바꾼 뒤에는 재배포해야 적용된다.
   - `SUPABASE_SECRET_KEY`는 서버에서만 쓰는 비밀 키다. 월 1회 주인 없는 사진 정리(`/api/photo-cleanup`)와 상대 활동 알림(`/api/push/notify`, #412)이 쓴다. 없으면 이 둘만 실패(정리 500, 알림 503)하고 앱의 나머지는 그대로 동작한다. 아래 "주인 없는 사진 정리"를 따라 만든다.
   - `PHOTO_CLEANUP_DELETE`(선택)를 `true`로 두면 정리가 실제로 파일을 지운다. 없으면 지울 목록만 돌려준다.
   - `NEXT_PUBLIC_KAKAO_MAP_KEY`(선택)는 기록 지도에 쓰는 JavaScript 키다. 없으면 오류 없이 지도 버튼만 나오지 않는다. 브라우저에 보이는 값이므로 카카오 콘솔의 SDK 도메인에 운영 주소를 등록해 제한한다. 빌드할 때 값이 들어가므로 값을 넣거나 바꾼 뒤에는 재배포해야 적용된다.
   - `HOLIDAY_API_KEY`(선택)는 캘린더·날짜 창의 공휴일 색과 이름에 쓴다. 공공데이터포털 "한국천문연구원_특일 정보"의 일반 인증키이고 Encoding·Decoding 어느 쪽을 넣어도 된다. 서버에서만 쓰며 브라우저로 보내지 않는다. 없거나 공공데이터포털이 실패하면 오류 없이 주말 색만 나오고 원인은 서버 로그에 남는다. 받은 공휴일은 하루 동안 기억해 두므로 임시공휴일은 하루 안에 반영되고, 받지 못했거나 응답 내용이 오류(상태 코드 200에 오류 결과 코드)면 몇 분만 기억해 곧 다시 묻고, 그 서버가 전에 받은 공휴일이 있으면 그것을 보여 준다. 값을 넣거나 바꾼 뒤에는 재배포해야 적용된다.
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY`·`VAPID_PRIVATE_KEY`(선택, 둘을 함께)는 웹 푸시 알림 열쇠다. 없으면 오류 없이 설정 화면에 알림 칸만 나오지 않는다. 아래 "웹 푸시 알림"을 따른다.

로그인 메일을 쓰지 않으므로 SMTP 설정은 필요 없다.

### 보안 헤더

모든 응답에 콘텐츠 보안 정책(CSP)과 기본 보안 헤더를 붙인다(`src/lib/security/headers.ts`, `next.config.ts`, #170). 스크립트·사진·요청은 앱 자신, Supabase(`NEXT_PUBLIC_SUPABASE_URL`), 카카오 지도(`dapi.kakao.com`, `*.kakaocdn.net`)에서만 받고, 다른 사이트 안에 넣는 것을 막는다. 미리 그려 둔 화면을 지키려고 요청마다 바뀌는 값(nonce)은 쓰지 않고 인라인 스크립트는 허용한다. 아이폰 사진(HEIC)을 바꾸는 heic2any가 `blob:` Worker 안에서 `new Function`을 쓰므로 `blob:` Worker와 eval도 허용한다.

- 외부 서비스(스크립트, 이미지, API)를 새로 쓰면 그 주소를 `headers.ts`에 더한다. 빠뜨리면 브라우저 콘솔에 "Content Security Policy" 오류가 나고 그 자원이 막힌다.
- E2E는 카카오 지도 SDK를 가짜로 대신하므로 실제 지도 파일·그림 주소(2026-11 확인: `t1.kakaocdn.net`, `mts.kakaocdn.net`)는 검사하지 못한다. 카카오가 이 주소를 바꾸면 지도가 안 나올 수 있다. 기록 지도가 "지도를 불러오지 못했어요"에 머물면 콘솔의 CSP 오류에 나온 주소를 더한다.
- Supabase 주소가 CSP에 들어가므로 빌드할 때 `NEXT_PUBLIC_SUPABASE_URL`이 있어야 한다(없으면 빌드가 실패한다). Vercel 미리 보기(Preview)만 예외다: PR 코드가 운영 데이터에 닿지 않게 Preview에는 Supabase 값을 두지 않아, 빌드만 통과하고 로그인은 되지 않는다.

### 웹 푸시 알림

설정 > 알림에서 기기마다 알림을 켜면 상대가 남긴 기록·댓글·일정과 하고 싶은 것 추가를 알려 준다(#363·#364·#376). 켠 뒤에는 종류별 스위치로 받을 알림을 고른다. 시험 알림 버튼은 실기기에서 알림이 오는 것을 확인한 뒤 뺐다(#403). 알림은 잠금 화면에 보이므로 글 내용(제목·댓글·날짜)을 보이지 않고 "진아님이 기록을 남겼어요"처럼 누가 무엇을 했는지만 한 줄로 알리고, 누르면 그 기록·댓글·캘린더 날짜·하고 싶은 것 화면이 열린다. 아이폰은 iOS 16.4 이상에서 홈 화면에 추가한 앱으로 열었을 때만 켤 수 있다. 서비스 워커(`public/sw.js`)는 앱을 열 때 등록돼 있지 않으면 등록하고(개발 서버 제외), 알림을 받아 보여 주는 일과 끊긴 채 켤 때 안내 화면(`public/offline.html`, #365)을 돌려주는 일만 한다. 앱 화면은 저장하지 않는다. 안내 화면을 고치면 `sw.js`의 `OFFLINE_PAGE_VERSION`을 새 내용의 SHA-256 앞 8글자로 바꾼다(`src/lib/push/service-worker.test.ts`가 맞는지 검사한다).

1. 열쇠 만들기: `pnpm exec web-push generate-vapid-keys`가 공개 키(Public Key)와 비밀 키(Private Key)를 출력한다.
2. Vercel 환경 변수에 `NEXT_PUBLIC_VAPID_PUBLIC_KEY`(공개 키)와 `VAPID_PRIVATE_KEY`(비밀 키)를 넣고 재배포한다. 비밀 키는 서버에서만 쓰며 `NEXT_PUBLIC_`을 붙이지 않는다. 하나만 넣으면 알림을 보내지 못한다. 상대 알림은 `SUPABASE_SECRET_KEY`도 있어야 보낸다(위 "운영 Supabase 설정" 7번).
3. 두 사람의 아이폰 홈 화면 앱에서 설정 > 알림 켜기 → 허용을 누른 뒤, 한 사람이 기록을 남겨 상대에게 알림이 오는지 본다. 알림이 오지 않으면 받는 쪽의 종류별 스위치를 확인하고, Vercel 함수 로그에서 `/api/push/notify`의 "상대 알림: 보내지 못한 기기가 있습니다" 줄에 이유(`reasons`, 예: `403 BadJwtToken`=열쇠 짝이 맞지 않음, `Vapid private key must be a URL safe Base 64`=비밀 키 값에 빈칸·따옴표 등이 섞임)가 남는다.

- 로그인하면(로그인 화면, 세션이 끊긴 자리의 다시 로그인) 이 기기에 알림 구독이 있을 때 지금 로그인한 사람 것으로 맞춘다. 로그아웃 없이 다른 사람이 로그인해도 설정 화면을 열기 전부터 그 사람 기준으로 알림이 온다(#409).
- 열쇠를 바꾸면 예전 열쇠로 켠 기기에는 보낼 수 없다. 그 기기의 설정 화면에 "알림 켜기"가 다시 나오고, 누르면 새 열쇠로 다시 구독한다.
- 구독은 `push_subscriptions` 표에 기기마다 한 줄이고, 각자 자기 기기의 줄만 읽고 지운다. 서버가 저장된 주소로 요청을 보내므로 주소는 애플(`web.push.apple.com`)·구글(`fcm.googleapis.com`)·모질라(`updates.push.services.mozilla.com`) 알림 서비스만 받는다(#412). 다른 브라우저(예: Windows의 Edge)는 알림을 켤 수 없다. 알림 서비스가 "없는 구독"(404·410)이라고 답한 기기는 보낼 때 지운다. 403(열쇠가 맞지 않음)은 지우지 않는다. 열쇠를 잘못 넣으면 모든 기기가 403이라 지우면 전부 사라진다.
- 상대 활동 알림(#364): 기록·댓글·새 일정·하고 싶은 것 추가(#376)를 저장한 휴대폰이 `POST /api/push/notify`로 부탁하면, DB 함수 `claim_partner_push`가 그 글이 있고 부탁한 사람이 10분 안에 썼는지, 이미 보낸 글이 아닌지(`push_sent`) 확인하고 받을 사람(나를 뺀 회원 중 그 종류를 켠 사람)의 구독을 돌려준다. 이 함수와 `release_partner_push`·`delete_push_subscriptions`는 상대 기기의 구독을 다루므로 회원이 브라우저에서 직접 부를 수 없고, 경로가 세션으로 회원을 확인한 뒤 비밀 키로 그 회원 id를 넘겨 부른다(#412). "이 날만 고치기"로 생긴 일정과 하고 싶은 것의 완료·고치기·순서 바꾸기·지우기는 알리지 않는다. 글을 읽지 못했거나 한 기기에도 보내지 못한 일시 오류(사라진 구독뿐인 경우는 빼고)면 `release_partner_push`로 보낸 기록을 지우고 올린 숫자를 내린다(#409). 같은 글로 다시 부탁하면 다시 보내지만 휴대폰이 저절로 다시 부탁하지는 않는다. 되돌리기는 확인 때 받은 한 번짜리 값(`release_token`)으로만 할 수 있어 보낸 알림을 지우고 되풀이해 보낼 수 없다.
- 앱 아이콘 숫자는 사람마다 `push_settings.badge_count`에 세어 알림에 담고, 앱을 열면(화면이 보이게 되면) `clear_push_badge`가 0으로 한다.
- 로컬은 `http://localhost`도 안전한 주소로 보아 Chrome에서 바로 확인할 수 있다. 같은 열쇠를 `.env.local`에 넣는다.

### 로그인 공개 키

서버는 로그인을 확인할 때(`proxy`, `getCurrentMember` 등) 접속 토큰의 서명을 Supabase 공개 키(JWKS, ES256)로 검사한다. 공개 키를 받으러 가는 시간을 없애려고 운영 공개 키를 `src/lib/supabase/jwks.ts`의 `SUPABASE_JWKS`에 코드 상수로 넣어 두었다(#202). 원래는 서버가 새로 뜰 때마다, 그리고 받은 키를 10분 넘게 쓰면 다시 받으러 갔다.

- 공개 키는 비밀 값이 아니다. 환경 변수로 두어도 값을 바꾸면 재배포해야 하는 것은 같아서, 설정할 곳이 하나 줄어드는 코드 상수를 골랐다.
- 토큰의 `kid`에 맞는 키가 상수에 없으면 원래대로 Supabase에서 받아 확인한다. 그래서 로컬 Supabase(키가 다르다)와 서명 키를 바꾼 직후에도 로그인은 풀리지 않고 조금 느려질 뿐이다.
- 지금 운영 키와 같은지 확인: `curl https://<프로젝트 ref>.supabase.co/auth/v1/.well-known/jwks.json`의 `kid`·`x`·`y`가 상수와 같은지 본다.

서명 키를 바꿀 때(Supabase 대시보드 Project Settings > JWT Keys)는 아래 순서를 지킨다.

1. 새 대기 키(standby key)를 만들면 위 주소에서 받은 새 공개 키를 상수의 `keys`에 더해 배포한다. 예전 키는 아직 지우지 않는다.
2. 키를 바꾼다(rotate). 새 토큰은 새 키로, 아직 남은 토큰은 예전 키로 확인된다.
3. 예전 키로 서명한 토큰이 모두 만료된 뒤(바꾼 때부터 대시보드의 접속 토큰 유지 시간이 지난 뒤, 2026-11 기준 1시간) 예전 키를 **상수에서 먼저 지우고 배포한 다음** Supabase에서 폐기(revoke)한다. 상수에 남은 키는 Supabase에서 폐기해도 이 앱의 로그인 확인이 계속 믿기 때문이다. DB 조회는 Supabase가 따로 확인해 막지만, 화면 이동은 로그인한 것처럼 지나간다.
4. 키가 새어 급히 폐기해야 하면 3번처럼 상수에서 먼저 지우고 배포한 뒤 바로 폐기한다.

### 운영 주소 저장소 변수

운영 주소를 부르는 세 워크플로(keepalive 확인, 서버 깨워 두기, 저장 공간·사진 정리 점검)는 저장소 변수 `PRODUCTION_URL`(Settings > Secrets and variables > Actions > Variables, 값 `https://luv3.vercel.app`, 끝에 `/` 없이)에서 주소를 읽는다(#359). 운영 주소를 바꾸면 이 값 하나만 고친다. 값이 없으면 keepalive 확인과 점검은 실패하며 알리고, 서버 깨워 두기는 경고만 남긴다.

### keepalive 실패 알림

Vercel Hobby의 Cron 실행 기록과 로그는 1시간 뒤 사라지고 실패해도 알림이 없다. 그래서 GitHub Actions(`.github/workflows/keepalive.yml`)가 매일 한국 시간 밤 9시 17분에 같은 `/api/keepalive`를 따로 부른다. Vercel Cron과 시간을 떨어뜨려 두어 한쪽이 멈춰도 다른 쪽이 7일 일시정지를 막는다.

실패하면 작업이 실패하고 GitHub이 메일을 보낸다(GitHub 알림 설정의 Actions 메일이 켜져 있어야 한다). 예약 실행의 메일은 이 파일의 예약 시간을 마지막으로 고친 계정에 간다. 실행 기록에서 예약 실행을 열어 실행한 계정이 메일을 받을 계정인지 확인하고, 다르면 받을 계정으로 예약 줄을 고쳐 다시 머지한다.

- 저장소 비밀 값 `CRON_SECRET`(Settings > Secrets and variables > Actions)에 Vercel과 같은 값을 넣는다. Vercel에서 값을 바꾸면 여기도 바꾼다.
- 손으로 돌리기: Actions > keepalive 확인 > Run workflow, 또는 `gh workflow run keepalive.yml`
- 실패 문구: 401이면 두 비밀 값이 다르고, 502면 Supabase를 깨우지 못한 것이다(아래 절). 비밀 값이 없으면 그렇다고 알린다.

### 서버 깨워 두기

오래 쉬었다 앱을 켜면 서버 인스턴스가 새로 떠 검은 화면이 3초까지 길어졌다(#202). 그래서 GitHub Actions(`.github/workflows/keep-warm.yml`)가 5분마다 `/api/keepalive`를 비밀 값 없이 부른다. `proxy`와 서버 함수만 깨우고 401을 받으므로 DB는 조회하지 않는다.

- 이 작업은 서버가 응답하지 않아도 실패로 끝내지 않는다. 5분마다 실패 메일이 오지 않게 하려는 것이고, 실패 알림은 위 "keepalive 확인"이 맡는다. 결과(상태 코드, 첫 응답 시간)는 실행 기록에서 보고, 연결이 안 되거나 401이 아니면 실행 기록에 경고가 남는다.
- 요청 이름(User-Agent)이 `luv3-keep-warm`이라 Vercel 로그에서 Vercel Cron(`vercel-cron`)의 401과 가릴 수 있다.
- GitHub 예약 실행은 몇 분씩 늦거나 빠질 수 있어 매번 깨어 있다고 보장하지는 않는다.
- 공개 리포라 Actions 사용 시간은 들지 않는다. Vercel 함수 호출은 한 번 부를 때 `proxy`와 서버 함수가 함께 돌아 한 달 약 1만 7천 번, Edge 요청은 약 9천 번 늘어난다. Hobby 한도(각각 월 100만 번)에 비해 작지만 월 1회 점검의 사용량에서 함께 본다.

### 받아들인 보안 결정

알고도 그대로 둔 것이다. 바꾸려면 아래 이유를 다시 따져 본다.

- **홈 사진 주소 7일**(#412): 홈의 커플 사진·최근 데이트 썸네일 주소(`HOME_PHOTO_URL_EXPIRES_IN`, `src/lib/photos/limits.ts`)는 7일 동안 열리고, 로그아웃이나 비밀번호를 바꾼 뒤에도 만료 전까지 그 주소로 사진을 볼 수 있다. 휴대폰이 주소를 기억해 앱을 며칠 만에 켜도 사진을 다시 받지 않게 하려는 선택이다(#219). 주소에는 무작위 경로와 서명이 들어 있어 주소를 가진 사람만 열 수 있고, 주소는 두 사람의 휴대폰과 서버 메모리에만 있다. 이미 나간 주소를 앞당겨 막는 방법은 두지 않았으므로, 휴대폰을 잃어버렸을 때도 그 기기에 남은 홈 사진 주소는 최대 7일 열린다. 기록 상세·앨범 사진 주소는 2시간이다(`SIGNED_URL_EXPIRES_IN`).

### 주인 없는 사진 정리

사진은 Storage에 먼저 올리고 기록을 나중에 저장한다. 업로드 중에 앱을 닫거나, 저장 결과를 몰라 일부러 남기면 기록이 가리키지 않는 파일이 `album` 버킷에 남는다(#31). 기록을 지우거나 고치기에서 뺀 사진은 앱이 바로 지우지 않고 휴지통(`photo_trash`, #311)에 남는다. Vercel Cron이 매달 1일(`0 4 1 * *`, UTC 4시대, 한국 시간 오후 1시대) `/api/photo-cleanup`을 불러 두 가지를 치운다.

- **휴지통**: 사진 행이 지워질 때(기록째 지움, 사진·모음 빼기) DB 트리거가 경로, 기록 날짜·제목, 지운 회원과 시각을 남긴다. 보관 기간 30일(`src/lib/photos/trash.ts`의 `TRASH_RETENTION_DAYS`)이 지난 파일과 그 행만 지우므로 실제로는 30~61일 남는다. 기간 안의 휴지통 파일은 아래 주인 없는 파일로 보지 않는다. 회원은 휴지통 표를 읽기만 할 수 있다. 두 사람은 설정 > 휴지통에서 남은 날과 함께 사진을 보고, 사진을 열어 "휴대폰에 저장"으로 받은 뒤 기록 고치기에서 다시 추가한다(기록으로 바로 되돌리기는 없다). 앱을 쓸 수 없으면 `photo_trash`에서 경로를 찾아 대시보드 Storage에서 내려받는다.
- 주인 없는 파일: 기록 사진(`photos.path`와 같은 id의 상세용 `_medium.jpg`·`thumb_path`)과 지금 커플 사진(`couple_photo.path`와 같은 id의 `_medium.jpg`)이 가리키지 않고, 올린 지 하루가 넘은 파일. 하루가 안 됐거나 올린 시각을 모르는 파일은 업로드 중일 수 있어 남긴다.
- 앱이 만드는 이름(`{기록 id}/{사진 id}.jpg`·`_medium.jpg`·`_thumb.jpg`, `couple/{id}.jpg`·`_medium.jpg`)이 아닌 파일은 건드리지 않고 응답의 `unknownPaths`로 알린다.
- 지울 파일이 100개를 넘거나 쓰는 파일보다 많으면 DB를 잘못 읽었을 수 있어 지우지 않고 409와 `status: "blocked"`, 이유(`reason`)를 돌려준다. Vercel 실행 기록에는 실패로 보인다. 미리 보기에서도 이 경우면 `reason`이 함께 온다. 이때는 휴지통 파일도 지우지 않는다.
- 지우기 직전에 DB를 한 번 더 읽어, 그사이 기록에 이어진 파일은 빼고 지운다.
- 사진 경로를 담는 칸을 새로 만들면 `FILE_PATH_COLUMNS`(`src/lib/photos/album-files.ts`, 백업도 같은 목록을 쓴다)와 `src/app/api/photo-cleanup/route.ts`의 `readPhotoFileReferences`에 더한다. 빠뜨리면 그 칸의 파일이 지워진다. `database.types.ts`에 이름에 `path`가 든 칸이 생기면 단위 테스트가 실패해 알려 준다.

처음 켤 때:

1. Supabase 대시보드 Project Settings > API Keys에서 이 용도의 비밀 키(`sb_secret_…`)를 새로 만들어 Vercel 환경 변수 `SUPABASE_SECRET_KEY`에 넣고 재배포한다. RLS를 넘어 모든 데이터를 읽고 지울 수 있는 키라 서버 경로(`src/lib/supabase/secret.ts`를 쓰는 곳)에만 쓰고, 새면 대시보드에서 이 키만 폐기한다.
2. `PHOTO_CLEANUP_DELETE`를 넣지 않은 채로 지울 목록을 확인한다. 응답의 `orphanPaths`가 지울 파일이다.
   ```bash
   curl -s -H "Authorization: Bearer <CRON_SECRET>" "https://<운영 주소>/api/photo-cleanup?preview=1"
   ```
3. 목록이 맞으면 Vercel 환경 변수 `PHOTO_CLEANUP_DELETE=true`를 넣고 재배포한다. 그다음 달부터 Cron이 지운다.

- 주소에 `preview`가 있으면(값과 상관없이) `PHOTO_CLEANUP_DELETE`와 상관없이 지우지 않는다. 켠 뒤에도 Cron 전에 언제든 목록을 볼 수 있다. `preview` 없이 부르면 켜져 있을 때 바로 지운다.
- `PHOTO_CLEANUP_DELETE`는 `true`만 켠 것으로 본다(대소문자·앞뒤 공백 무시). `1`·`yes`는 꺼진 것이다.
- Hobby 플랜의 Cron 로그는 1시간 뒤 사라진다. 무엇을 지웠는지는 그 안에 Vercel 로그의 "사진 정리" 줄에서 본다.
- 정리는 백업 폴더의 파일을 지우지 않는다. 지운 사진이 백업을 받은 뒤에 남은 것이면 개인 드라이브의 `album/`에는 남아 있다.
- 응답에는 목록을 읽을 때(지우기 전) 버킷 전체의 파일 수(`fileCount`)와 크기 합계(`totalBytes`, 바이트), 지울 파일 가운데 지난 정리 예약 시각(매달 1일 UTC 4시)에 이미 하루가 넘었던 수(`staleOrphanCount`), 휴지통 파일 수·크기(`trashFileCount`·`trashBytes`, 합계에 들어 있다), 보관 기간이 지난 휴지통 행 수와 경로(`expiredTrashCount`·`expiredTrashPaths`), 그 가운데 지난 정리 예약 시각에 이미 기간이 지났던 수(`overdueTrashCount`)도 들어 있다. Storage가 크기를 주지 않은 파일은 합계에서 빼고 `unsizedCount`로 센다(#310).

### 저장 공간·사진 정리 점검

무료 플랜 저장 용량은 1GB이고 기록 사진은 한 장에 파일 3개(원본·상세용·썸네일, 상세용은 #411 뒤로 올린 사진만)라 생각보다 빨리 찰 수 있다. 위 정리 Cron이 실패하거나 멈춰도 알림이 없다. 그래서 GitHub Actions(`.github/workflows/storage-check.yml`)가 매달 1일 정리 Cron 뒤(UTC 5시 23분, 한국 시간 오후 2시 23분)에 `?preview=1`을 불러, 아래 중 하나라도 있으면 실패로 끝낸다(#310). 메일은 위 "keepalive 실패 알림"과 같은 방식으로 온다.

- **사용량**: 크기 합계가 1GB의 80% 이상. 기준 값은 백업 출력과 같은 `NEAR_LIMIT_RATIO`(`scripts/backup/lib.mts`)다.
- **정리가 멈추는 상태**: 응답에 `reason`이 있다(지울 파일이 100개를 넘거나 쓰는 파일보다 많다).
- **지난 정리가 지웠어야 할 파일이 남아 있음**: `staleOrphanCount`가 0보다 크다. 1일 정리가 실패했거나(Vercel Cron Jobs 실행 기록 확인) `PHOTO_CLEANUP_DELETE`가 꺼진 것이다. 판단 기준이 점검 시각이 아니라 지난 정리 예약 시각이라, GitHub 예약이 늦거나 손으로 아무 날 돌려도 그 뒤에 생긴 파일은 실패로 보지 않고 다음 정리에 맡긴다.
- **지난 정리가 지웠어야 할 휴지통 사진이 남아 있음**: `overdueTrashCount`가 0보다 크다. 원인과 기준은 위와 같다.
- **응답 실패**: 401이면 `CRON_SECRET`이 Vercel 값과 다르고, 500이면 `SUPABASE_SECRET_KEY`가 없거나(`CLEANUP_NOT_CONFIGURED`) 함수가 실패한 것이고, 502면 파일 목록이나 DB를 읽지 못한 것이고, 504면 시간 안에 끝나지 않은 것이다. 실패 응답이 정리 결과(파일 경로가 담김)면 본문은 실행 기록에 옮기지 않는다.

이름 규칙에 없는 파일(`unknownPaths`)과 크기를 모르는 파일은 실패로 끝내지 않고 실행 기록에 경고만 남긴다. 공개 리포라 실행 기록은 누구나 볼 수 있어 파일 경로는 남기지 않고 개수만 남긴다. 목록은 위 미리 보기 명령으로 본다.

- 손으로 돌리기: Actions > 저장 공간·사진 정리 점검 > Run workflow, 또는 `gh workflow run storage-check.yml`
- 판단은 `scripts/storage-check/lib.mts`가 한다. 받아 둔 응답으로 직접 확인하려면 `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/storage-check/check.mts <응답 파일> <HTTP 상태 코드>`
- 워크플로의 `CLEANUP_PREVIEW_URL`에서 `?preview=1`을 빼면 정리가 실제로 지우므로 빼지 않는다.

### 프로젝트가 일시정지됐을 때

Cron이 멈춰 프로젝트가 일시정지되면 앱이 Supabase에 연결하지 못한다. Supabase 대시보드에서 프로젝트를 골라 Resume을 누르면 되살아난다([공식 문서](https://supabase.com/docs/guides/platform/free-project-pausing) 기준 일시정지 후 1년까지, 2026-11 확인). 되살린 뒤 Vercel 대시보드의 Cron Jobs 실행 기록과 `CRON_SECRET`을 확인해 멈춘 원인을 고친다. 기한이 지났으면 아래 "운영 프로젝트를 잃었을 때"를 따른다.

### DB를 바꾸는 PR

main에 머지하면 Vercel이 바로 배포하므로, 새 칸이나 함수를 쓰는 코드가 먼저 나가면 운영 화면이 깨진다. 아래 순서를 지킨다.

1. 먼저 적용해도 지금 배포된 코드가 동작하게 만든다. 예를 들어 함수에 인자를 더할 때는 맨 뒤에 기본값을 둔다.
2. 머지 전에 운영 DB에 반영한다. 실행 전에 `--dry-run`으로 적용될 파일을 확인한다.

   ```bash
   pnpm exec supabase db push --linked --dry-run
   pnpm exec supabase db push --linked
   ```

3. `pnpm exec supabase migration list --linked`로 로컬과 운영이 같은지 확인한다.
4. PR 본문에 아래 칸을 넣어 반영했다고 표시한 뒤 머지한다. 바뀐 마이그레이션 파일마다 체크된 줄이 있어야 `운영 DB 반영 확인` 검사가 통과하고, 본문을 고치면 다시 확인한다. 이 검사는 체크만 볼 뿐 운영 DB를 직접 들여다보지는 않으므로, 체크는 실제로 반영한 뒤에 한다. 이미 반영한 파일은 고쳐도 `db push`가 다시 실행하지 않고 이 검사도 잡지 못하므로, 고칠 내용은 새 파일로 추가한다.

   ```markdown
   ## 운영 반영
   - [x] 머지 전에 `pnpm exec supabase db push --linked`로 `20261106050000_date_record_revision.sql` 반영
   ```

워크트리에서 실행하면 연결 정보가 없으므로, 원본 클론의 `supabase/.temp` 내용을 워크트리의 같은 폴더로 복사한다. 이 폴더는 커밋되지 않는다.

### 비밀번호를 잊었을 때

기억하는 비밀번호를 바꿀 때는 앱의 설정 > 비밀번호 바꾸기를 쓴다. 같은 계정의 다른 기기는 바로 끊기지 않고, 이미 받은 접속 토큰이 끝나면(최대 1시간) 다시 로그인해야 한다. 기기를 잃어버렸을 때는 이 시간 동안 그 기기에서 계속 볼 수 있다는 점을 감안한다.

비밀번호 찾기 메일은 없다. 대시보드의 "Send password recovery"도 메일을 보내는 기능이라 쓰지 않고, SQL Editor에서 직접 바꾼다.
이 방법은 최소 길이 검사를 거치지 않으므로 12자 이상인지 직접 확인하고, 실행한 뒤 SQL Editor의 쿼리 기록에서 지운다.

```sql
update auth.users
set encrypted_password = extensions.crypt('새 비밀번호', extensions.gen_salt('bf'))
where email = 'me@example.com';
```

허용목록 이메일과 키는 리포에 커밋하지 않는다.

## 백업과 복구

무료 플랜은 자동 백업을 하지 않으므로 **월 1회** 직접 받아 **개인 클라우드 드라이브**에 둔다. 마지막 백업 이후의 내용은 되살릴 수 없다.

### 백업 받기

필요한 것: Node 22.18 이상(스크립트가 TypeScript를 바로 실행한다), Docker Desktop 실행, `pnpm exec supabase login`, `supabase link`가 끝난 원본 클론. 입력하거나 저장할 키는 없다(로그인 상태로 그때그때 받아 메모리에만 둔다).

```bash
pnpm backup "<백업 폴더>"   # 예: "G:\내 드라이브\Luv3-백업"
```

이미 받은 사진은 건너뛴다. 끝나면 표마다 행 수와 저장 용량 사용량(파일 수, MB, 1GB 중 몇 %)을 출력하고, 80%를 넘으면 경고한다. 기록이 가리키는데 받지 못한 파일이 있으면 경로를 함께 경고하니, 앨범을 쓰지 않을 때 다시 받는다.

백업을 받은 날 같은 김에 아래 "월 1회 점검"도 한다.

스크립트를 시험할 때는 `pnpm backup "<시험 폴더>" --local`로 운영 대신 로컬 Supabase에서 받는다(`pnpm db:start` 필요). 운영 백업과 섞이지 않게, 다른 곳에서 받은 백업이 있는 폴더는 거부한다.

```text
<백업 폴더>/
  album/                  사진 원본·상세용·썸네일·couple/. 시점과 상관없이 계속 쌓인다
  snapshots/<시점>/
    data.sql              public 스키마와 계정(auth.users, auth.identities)
    manifest.json         표 행 수, 그 시점의 파일 목록, 백업 때의 커밋(commit)과 DB의 마지막 마이그레이션(lastMigration). 이 파일이 없으면 중간에 끊긴 백업이다
```

- `data.sql`에는 이메일과 비밀번호 해시가, `album/`에는 사진이 들어 있다. 백업은 암호화하지 않고 드라이브 계정의 보호에 기댄다(2026-11-10 결정, #170: 암호를 잃으면 백업을 못 쓰고 되살리기가 길어진다). 드라이브 계정에 2단계 인증을 켜 두고, 폴더를 공유하지 않는다.
- 앱에서 지운 사진도 `album/`에는 계속 남는다. 백업에서도 완전히 지우려면 `album/<기록 id>/`의 그 파일을 손으로 지우고, 그 파일이 들어 있던 예전 `snapshots/<시점>`도 함께 지운다(되살리기는 시점의 파일이 하나라도 없으면 멈춘다).
- **Git 리포 안에는 만들 수 없다**(공개 리포라 스크립트가 거부한다). 공개 리포의 GitHub Actions 결과물로도 올리지 않는다.
- 세션·토큰 같은 나머지 `auth` 표는 받지 않는다.
- 오래된 `snapshots/<시점>`은 지워도 되지만, `album/`은 다른 시점도 함께 쓰므로 지우지 않는다.

### 복구 연습

```bash
pnpm db:start                                         # 로컬 Supabase가 켜져 있어야 한다
pnpm backup:restore "<백업 폴더>" --yes              # 가장 최근 시점
pnpm backup:restore "<백업 폴더>" <시점 이름> --yes  # 시점을 골라서
```

**로컬 Supabase의 내용을 지우고** 되살린 뒤, 표 행 수와 파일 수를 원본과 비교한다. 운영 프로젝트에는 쓸 수 없다. 스키마가 달라 DB 되살리기가 실패하면 `manifest.json`의 `commit`(되살리기를 시작할 때도 출력한다)으로 돌아가 다시 실행한다. 이 칸을 넣기 전에 받은 시점에는 기록이 없으니 백업 시각의 커밋을 찾는다. 끝나면 `pnpm dev`로 띄워 원래 비밀번호로 로그인해 화면을 확인하고, 다 봤으면 `pnpm db:reset`으로 비운다. 운영 데이터가 로컬에 남지 않게 하기 위해서다. 로컬 확인 계정은 위 "로컬 개발"대로 다시 만든다.

### 월 1회 점검

백업을 받는 날 함께 한다. 평소에는 사용량을 볼 곳이 대시보드뿐이고, 한도를 넘으면 앱이 멈추거나 업로드가 막힌다.

1. **사용량**: 각 대시보드의 Usage 화면에서 무료 플랜 한도와 비교한다. 80%를 넘는 항목이 있으면 이슈로 남긴다.
   - Supabase(Organization > Usage): Database Size, Storage Size, Egress(내려받은 양). 사진 저장 용량은 위 "저장 공간·사진 정리 점검"이 매달 1일 따로 보고 넘으면 메일로 알린다
   - Vercel(Usage): Fast Data Transfer, Function Invocations, Image Optimization
2. **의존성**: 원본 클론의 최신 main에서 실행한다.
   ```bash
   pnpm outdated      # 새 버전 확인
   pnpm audit --prod  # 앱에 들어가는 패키지의 알려진 보안 문제
   ```
   - 패치 버전(예: 16.4.3 → 16.4.5)은 바로 PR로 올리고 E2E로 확인한다.
   - 마이너·메이저 버전은 변경 기록을 읽고 이슈로 따로 올린다. Next.js는 `node_modules/next/dist/docs/`의 안내도 본다.
3. **보안 알림**: Dependabot 알림(Security > Dependabot)은 켜 두었고 새 알림은 GitHub 메일로 온다. 심각도 High 이상은 월 점검을 기다리지 않고 바로 올린다.
4. **keepalive**: Actions의 "keepalive 확인" 기록이 매일 성공했는지, "서버 깨워 두기" 기록이 5분 간격으로 이어지는지, "저장 공간·사진 정리 점검"이 이번 달 1일에 돌았는지 본다. 공개 리포는 60일 동안 활동이 없으면 GitHub이 예약을 끈다(끄기 전에 메일이 온다). 꺼져 있으면 Actions에서 해당 작업을 골라 Enable workflow로 다시 켠다.
5. **주인 없는 사진**: 1일 점검이 실패했거나 경고(`unknownPaths`)를 남겼으면 위 "주인 없는 사진 정리"의 `?preview=1`로 지울 목록과 `unknownPaths`를 본다. `reason`이 있으면(Cron이 지우지 않고 멈춘다) 또는 `unknownPaths`에 모르는 파일이 있으면 원인을 확인한다.

### 운영 프로젝트를 잃었을 때

새 프로젝트로 옮기는 절차다. **이 절차 전체를 실제 프로젝트에 연습해 보지는 않았고**, 명령 형식만 로컬에서 확인했다.

```bash
pnpm exec supabase link --project-ref <새 ref>
pnpm exec supabase db push --linked
pnpm db:start   # 아래 psql은 로컬 Supabase 컨테이너 안의 것을 쓴다

# DB: 접속 주소는 새 프로젝트 대시보드의 Connect에서 복사한다. 셸 기록에 비밀번호가 남으니 끝나면 DB 비밀번호를 바꾼다
docker exec -i supabase_db_Luv3 psql "<접속 주소>" --single-transaction -v ON_ERROR_STOP=1 \
  -c "truncate table public.couple_photo" -f - < "<백업 폴더>/snapshots/<시점>/data.sql"

# 사진: 절대 경로는 인식하지 못하므로 백업 폴더에서 실행한다. 받는 쪽은 버킷 이름 없이 ss:/// 이다
cd "<백업 폴더>"
find album -name "*.part" -delete   # 받다 끊겨 남은 조각
node "<리포>/node_modules/supabase/dist/supabase.js" storage cp -r album ss:/// --linked --experimental --workdir "<리포>"
```

이 명령은 `album/`을 통째로 올리므로 그동안 지운 사진도 함께 올라간다. 앱에는 보이지 않고 용량만 차지하며, #31(주인 없는 파일 정리)에서 치운다.

그다음 위 "운영 Supabase 설정"의 2·3·5번을 새 프로젝트 기준으로 다시 맞추고 Vercel에서 재배포한다. 계정은 함께 되살아나므로 4번은 건너뛴다.

## 데이터 출처

사진 좌표(EXIF GPS)에 붙이는 동네 이름(행정동 "구 + 동")은 서버 경로 `/api/places/region`이 리포에 둔 행정동 경계(`data/admdong-boundaries.json`)로 계산한다(#249). 카카오 로컬 API 결과는 저장할 수 없어(약관) 쓰지 않는다. 경계 밖(해외·바다)이면 이름 없이(`{ "name": null }`) 답하고, 기록 폼은 그 사진 위치를 "찍은 곳"으로 둔다.

- 원본: [vuski/admdongkor](https://github.com/vuski/admdongkor) `ver20261001/HangJeongDong_ver20261001.geojson`(약 35MB)
- 만드는 법: `pnpm admdong:build <내려받은 GeoJSON> <판 이름>`. 고리마다 약 10m보다 작은 굴곡을 버리고 좌표를 약 1m 정수로 적어 약 3MB로 줄인다(`scripts/admdong/build.mts`). 새 판이 나오면 다시 만들고 아래 출처와 앱 정보 화면의 판 이름(`src/lib/places/admdong.ts`의 `ADMDONG_SOURCE`)을 고친다
- 줄인 경계로 찾은 동은 경계 ±200m 안 표본 2만 개에서 원본과 99.5% 안팎 같았다(나머지는 옆 동, 여러 번 재서 99.4~99.6%). 경계 바로 밖 약 50m까지는 가장 가까운 동으로 본다

출처 표기(앱의 설정 > 앱 정보 화면에도 둔다):

> 본 데이터는 통계청 통계지리정보서비스(SGIS, https://sgis.kostat.go.kr)에서 공공누리 제1유형으로 개방한 행정동 경계를 가공한 것이며(가공: vuski/admdongkor, https://github.com/vuski/admdongkor), CC BY 4.0으로 배포됩니다.

## 오픈소스 라이선스

앱의 설정 > 앱 정보 > 오픈소스 라이선스(`/settings/about/licenses`)는 앱에 들어가는 꾸러미(`package.json`의 `dependencies`)마다 이름·버전·라이선스·저작권 문구를 보여 주고, 누르면 라이선스 전문을 펼친다(#436).

- 목록은 손으로 관리하지 않는다. `pnpm licenses:build`(`scripts/licenses/build.mts`)가 `node_modules`에 설치된 꾸러미의 `package.json`과 라이선스 파일을 읽어 `src/lib/app-info/licenses.generated.json`을 만들고, 이 파일은 커밋하지 않는다(`.gitignore`)
- `pnpm build`·`pnpm dev`·`pnpm type-check`가 매번 먼저 실행하므로 의존성을 더하거나 올리면 다음 빌드에 저절로 반영된다. 따로 실행할 일은 거의 없다
- 저작권 줄은 라이선스 파일의 `Copyright`·`(c)`·`©`로 시작하는 줄이다. 라이선스 파일이 없는 꾸러미는 저작권 줄 대신 `package.json`의 만든 사람(`author`) 이름을 보여 준다
- `package.json`에 라이선스가 적혀 있지 않은 꾸러미를 더하면 빌드가 멈춘다. 그 꾸러미의 라이선스를 직접 확인한 뒤 넣을지 정한다
