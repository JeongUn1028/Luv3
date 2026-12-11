import { describe, expect, it } from "vitest";
import { readSource, readSourceLines } from "@/test-utils/source";

// 화면 이동 방향(앞으로·뒤로·탭)은 링크마다 붙이지 않으면 조용히 애니메이션 없이 바뀐다(#53).
// Vitest(node)로는 전환을 볼 수 없어 소스 규칙으로 고정한다. 뒤로 버튼·저장 뒤 돌아가기가 움직임 클래스를 요청하는지와 스크롤 위치 기억은
// e2e/back-navigation.spec.ts 등이 재고, 클래스마다 어느 쪽에서 들어오는지는 여기서 CSS로 고정한다(#584).
// 나머지 움직임(탭·앞으로 방향, 전환 덮개, 모션 줄이기)은 E2E로 잴 수는 있지만 시간에 기대 CI에서 흔들리기 쉬워 여기서 고정한다(#195).
// 뼈대가 화면 읽기 프로그램에 알리는지는 e2e/status-screens.spec.ts가 잰다.

const findLinks = (at: string): string[] => readSource(at).match(/<Link\b[\s\S]*?>/g) ?? [];

describe("화면 전환", () => {
  it("화면 틀은 머리글·내용과 하단 탭을 따로 움직여 탭끼리 옮길 때 하단 탭이 그대로 있다", () => {
    const shell = readSource("components/PageShell.tsx");

    // DOM 요소 안쪽의 ViewTransition은 화면이 들어오고 나갈 때 돌지 않으므로, 맨 바깥에 DOM 요소를 두지 않는다
    expect(shell).toMatch(/\(\s*(?:\n\s*)*<>\s*<ViewTransition enter=\{SCREEN_MOTION\} exit=\{SCREEN_MOTION\} default="none">\s*<main\b/);
    expect(shell).toMatch(/<ViewTransition enter=\{SLIDE_MOTION\} exit=\{SLIDE_MOTION\} default="none">\s*\{footer\}/);
  });

  it("하단 탭 링크는 탭 전환, 뒤로 가기 링크는 뒤로, 머리글 추가 버튼은 앞으로 움직인다", () => {
    expect(findLinks("components/tabs/TabBar.tsx").join()).toMatch(/transitionTypes=\{TAB_TRANSITION\}/);
    const [backLink] = findLinks("components/BackLink.tsx");
    const [headerLink] = findLinks("components/ScreenHeader.tsx");
    expect(backLink).toMatch(/transitionTypes=\{BACK_TRANSITION\}/);
    expect(headerLink).toMatch(/transitionTypes=\{FORWARD_TRANSITION\}/);
  });

  it("화면을 옮기는 링크는 방향을 빠뜨리지 않는다", () => {
    // 달 이동(scroll={false})만 같은 화면 안의 이동이라 방향이 없다
    const missing = readSourceLines().flatMap(({ at }) =>
      at.endsWith(".tsx")
        ? findLinks(at)
            .filter((link) => !link.includes("transitionTypes") && !link.includes("scroll={false}"))
            .map((link) => `${at}: ${link.slice(0, 60)}`)
        : [],
    );

    expect(missing).toEqual([]);
  });

  // 할 일·일정 저장과 지우기는 도우미가 옮긴다(#345, #346)
  it.each([
    ["components/dates/DateRecordForm.tsx"],
    ["components/ConfirmDeleteButton.tsx"],
    ["lib/navigation/use-leavable-save.ts"],
    ["lib/navigation/use-leavable-delete.ts"],
  ])("%s는 저장·삭제 뒤 뒤로 가는 방향으로 움직인다", (at) => {
    expect(readSource(at)).toMatch(/router\.replace\([^;]*transitionTypes: BACK_TRANSITION/);
  });

  it.each([["nav-forward"], ["nav-back"], ["nav-tab"]])("움직임 %s의 CSS가 있다", (name) => {
    const css = readSource("app/globals.css");

    expect(css).toContain(`::view-transition-new(.${name})`);
  });

  it.each([
    ["nav-forward", "60px", "오른쪽"],
    ["nav-back", "-60px", "왼쪽"],
  ])("움직임 클래스 %s가 붙으면 새 화면이 %s만큼 옆(%s)에서 밀려 들어온다", (name, offset) => {
    const css = readSource("app/globals.css");
    const rule = css.match(new RegExp(String.raw`::view-transition-new\(\.${name}\)\s*\{([^}]*)\}`))?.[1];

    expect(css).toMatch(/@keyframes screen-slide-in\s*\{\s*from\s*\{\s*translate: var\(--slide-offset\);/);
    expect(rule).toContain(`--slide-offset: ${offset};`);
    expect(rule).toMatch(/\d+ms [\w-]+ both screen-slide-in/);
  });

  it("이전 화면은 전환 시작부터 보이지 않아 새 화면과 겹치지 않는다", () => {
    const css = readSource("app/globals.css");

    // 화면 배경이 투명해서 이전 화면이 보이는 동안에는 새 화면과 겹쳐 비친다(#88)
    expect(css).toMatch(/::view-transition-old\(\*\)\s*\{[^}]*animation: none;[^}]*opacity: 0;/);
    expect(css.match(/::view-transition-old\([^)]*\)/g)).toEqual(["::view-transition-old(*)"]);
  });

  it("새 화면은 빈 시간 없이 바로 나타난다", () => {
    const css = readSource("app/globals.css");

    // 지연 시간이 있으면 이전 화면이 사라진 뒤 그만큼 빈 화면이 보인다. 시작 화면(#131)의 움직임은 화면 전환이 아니라 대상에서 뺀다
    const transitionRules = css.match(/::view-transition[^{]*\{[^}]*\}/g)?.join("\n");
    expect(transitionRules).toMatch(/\d+ms\s+[\w-]+\s+both/);
    expect(transitionRules).not.toMatch(/\d+ms\s+[\w-]+\s+\d+ms/);
    // 머리글·하단 탭처럼 움직이지 않는 부분은 흐려지지 않고 바로 바뀐다
    expect(css).toMatch(/::view-transition-new\(root\)\s*\{[^}]*animation: none;/);
  });

  it("뼈대는 움직임 없이 내용으로 바로 바뀐다", () => {
    // 뼈대를 내용 위에서 지우면 그동안 둘이 겹쳐 보인다(#88)
    expect(readSource("app/globals.css")).not.toContain(".reveal");
    expect(readSource("components/LoadingSuspense.tsx")).toMatch(
      /<ViewTransition enter=\{SCREEN_MOTION\} exit=\{SCREEN_MOTION\} default="none">/,
    );
    // 내용에 움직임을 주면 전환하는 동안 그 영역을 누를 수 없다(달 이동, Todo 순서 버튼)
    expect(readSource("components/PageShell.tsx")).not.toContain("update=");
  });

  it("모션 줄이기 설정이면 전환 애니메이션을 끈다", () => {
    expect(readSource("app/globals.css")).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*::view-transition-group\(\*\)[^}]*animation-duration: 0s/,
    );
  });

  it("전환 덮개가 움직이지 않는 영역의 터치를 막지 않는다", () => {
    expect(readSource("app/globals.css")).toMatch(/::view-transition\s*\{[^}]*pointer-events: none/);
  });
});

describe("로딩 표시", () => {
  it("화면은 LoadingSuspense로 불러와 기다리는 동안 뼈대를 보여 준다", () => {
    // 로그인은 세션을 기다리지 않고 주소 쿼리만 읽어 뼈대가 필요 없다
    const raw = readSourceLines().flatMap(({ at, lines }) =>
      at.startsWith("app/") && at !== "app/login/page.tsx"
        ? lines.flatMap((line, index) => (/<Suspense\b/.test(line) ? [`${at}:${index + 1}`] : []))
        : [],
    );

    expect(raw).toEqual([]);
  });

  it("뼈대의 깜빡임은 모션 줄이기 설정이면 멈춘다", () => {
    const pulses = readSourceLines().flatMap(({ at, lines }) =>
      lines.flatMap((line, index) => (/(?<!motion-safe:)animate-pulse/.test(line) ? [`${at}:${index + 1}`] : [])),
    );

    expect(pulses).toEqual([]);
    expect(readSource("components/Skeleton.tsx")).toContain("motion-safe:animate-pulse");
  });
});

describe("스크롤 위치", () => {
  it("새 기록을 저장하면 맨 위의 새 기록이 보이도록 기록 탭의 위치를 지운다", () => {
    expect(readSource("components/dates/record-form/use-record-save.ts")).toMatch(/if \(!record\) forgetScrollPosition\("records"/);
  });
});
