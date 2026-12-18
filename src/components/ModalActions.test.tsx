import { describe, expect, it } from "vitest";
import { readSourceLines } from "@/test-utils/source";

// 버튼 색은 화면 캡처로 확인한다. 여기서는 어느 확인 창이 위험 모양을 쓰는지만 고정한다(#597)

/** 되돌릴 수 없는 확인 버튼 이름에 들어가는 말. 지우면 되돌릴 수 없고, 나가면 쓰던 내용이 사라진다 */
const DESTRUCTIVE_WORD = /지우기|나가기|비우기|삭제/;

/** 확인 버튼 이름(`confirmLabel`)에 되돌릴 수 없는 말이 있는지. 취소 버튼 이름은 보지 않는다 */
const hasDestructiveConfirm = (block: string): boolean => DESTRUCTIVE_WORD.test(/confirmLabel=(\{[^}]*\}|"[^"]*")/.exec(block)?.[1] ?? "");

/** `src`의 `<ModalActions … />` 한 덩어리마다 파일 위치와 내용 */
const findModalActionsBlocks = (): { at: string; block: string }[] =>
  readSourceLines().flatMap(({ at, lines }) => {
    const source = lines.join("\n");
    // 끝은 앞에 빈칸이 있는 "/>"로 찾아, 속성 안에 그린 요소(<Icon/>)에서 끊기지 않게 한다
    return [...source.matchAll(/<ModalActions\b[\s\S]*?\s\/>/g)].map((match) => ({
      at: `${at}:${source.slice(0, match.index).split("\n").length}`,
      block: match[0],
    }));
  });

describe("확인 창 버튼 모양", () => {
  it("확인이 지우기·나가기처럼 되돌릴 수 없으면 위험 모양으로 그린다", () => {
    // Arrange
    const blocks = findModalActionsBlocks();

    // Act
    const missing = blocks.filter(({ block }) => hasDestructiveConfirm(block) && !/\bisDestructive\b/.test(block)).map(({ at }) => at);

    // Assert
    expect(blocks.length).toBeGreaterThan(0);
    expect(missing).toEqual([]);
  });

  // 되돌릴 수 있는 확인(로그아웃·연결 끊기 등)까지 빨갛게 하면 빨강이 "조심"이라는 뜻을 잃는다
  it("확인이 되돌릴 수 있으면 위험 모양을 쓰지 않는다", () => {
    // Arrange
    const blocks = findModalActionsBlocks();

    // Act
    const extra = blocks.filter(({ block }) => !hasDestructiveConfirm(block) && /\bisDestructive\b/.test(block)).map(({ at }) => at);

    // Assert
    expect(extra).toEqual([]);
  });
});
