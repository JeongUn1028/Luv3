"use client";

import { useState } from "react";
import { revealInScrollArea } from "@/components/reveal-in-scroll-area";
import { toSectionListId } from "@/components/todos/TodoSection";

/** 완료 구역 제목(h2) id. 펼치고 접는 버튼과 목록의 id도 이 값으로 만든다 */
export const DONE_SECTION_ID = "todos-done";

/** 펼쳤을 때 적어도 보이게 할 줄 수. 제목 줄은 화면 맨 아래에 있기 쉬워, 그대로 두면 펼친 줄이 화면 밖에 생긴다 */
const REVEALED_ROW_COUNT = 3;
/** 되돌리기 안내(`TodoUndoNotice`)가 덮는 아래 높이(px). 완료 직후 펼쳐도 줄이 안내에 가려지지 않게 비운다 */
const UNDO_NOTICE_SPACE = 72;

const revealFirstRows = (): void => {
  const rows = document.getElementById(toSectionListId(DONE_SECTION_ID))?.children;
  const row = rows?.[Math.min(REVEALED_ROW_COUNT, rows.length) - 1];
  if (row instanceof HTMLElement) revealInScrollArea(row, "nearest", UNDO_NOTICE_SPACE);
};

/** 완료 구역을 펼쳤는지와 바꾸는 함수 */
export interface DoneSection {
  isDoneOpen: boolean;
  /** 제목 줄을 눌렀을 때. 펼치면 첫 몇 줄이 보이게 스크롤한다 */
  toggleDone: () => void;
  /** 다른 화면이 완료한 항목을 가리켜 왔을 때(그 줄로 스크롤하는 것은 `useJustAddedTodo`가 한다) */
  openDone: () => void;
  /** 화면을 떠날 때. 다시 열면 늘 접힌 채다 */
  closeDone: () => void;
}

/**
 * 구역 보기의 완료 구역 접기(#599). 완료한 것이 쌓이면 목록이 길어지므로 화면을 열 때마다 접어 두고, 제목 줄을 눌러 펼친다.
 *
 * @example const { isDoneOpen, toggleDone } = useDoneSection();
 */
export const useDoneSection = (): DoneSection => {
  const [isDoneOpen, setIsDoneOpen] = useState(false);
  return {
    isDoneOpen,
    toggleDone: () => {
      setIsDoneOpen(!isDoneOpen);
      // 누른 동작의 화면 갱신은 다음 그림 전에 끝나므로, 그때는 목록이 있다
      if (!isDoneOpen) requestAnimationFrame(revealFirstRows);
    },
    openDone: () => setIsDoneOpen(true),
    closeDone: () => setIsDoneOpen(false),
  };
};
