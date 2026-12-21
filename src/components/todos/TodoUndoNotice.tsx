"use client";

import { useEffect, useEffectEvent, useState, type ReactElement } from "react";
import type { UndoableTodo } from "@/components/todos/use-todo-undo";

/** 안내가 떠 있는 시간(ms) */
const NOTICE_DURATION_MS = 5000;
/** 사라지는 시간(ms). globals.css의 `todo-undo-out`과 같다 */
const NOTICE_LEAVE_MS = 170;

interface NoticeProps {
  onUndo: () => void;
  onClose: () => void;
}

const Notice = ({ onUndo, onClose }: NoticeProps): ReactElement => {
  // 키보드로 버튼에 머무는 동안 사라지면 누를 수 없고 초점도 문서 처음으로 빠진다
  const [isHeld, setIsHeld] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const handleClose = useEffectEvent(onClose);

  useEffect(() => {
    if (isHeld) return;
    const leaveTimer = setTimeout(() => setIsLeaving(true), NOTICE_DURATION_MS);
    const closeTimer = setTimeout(handleClose, NOTICE_DURATION_MS + NOTICE_LEAVE_MS);
    return () => {
      clearTimeout(leaveTimer);
      clearTimeout(closeTimer);
    };
  }, [isHeld]);

  const handleFocus = () => {
    setIsHeld(true);
    setIsLeaving(false);
  };

  return (
    <div
      className={`${isLeaving ? "todo-undo-leaving" : "todo-undo-notice"} absolute inset-x-0 bottom-2 flex items-center justify-between rounded-[10px] border border-line bg-surface py-1 pr-1 pl-4 text-[14px] text-ink shadow-lg`}
    >
      완료로 옮겼어요
      <button
        type="button"
        onClick={onUndo}
        onFocus={handleFocus}
        onBlur={() => setIsHeld(false)}
        className="press-icon h-11 shrink-0 px-3 font-display text-[14px] text-accent"
      >
        되돌리기
      </button>
    </div>
  );
};

interface TodoUndoNoticeProps extends NoticeProps {
  /** 방금 완료한 항목. 없으면 빈 자리만 남긴다 */
  undoable: UndoableTodo | undefined;
}

/**
 * 완료 직후 하단 탭 바로 위에 5초 뜨는 "완료로 옮겼어요 · 되돌리기"(#599, 시안 https://claude.ai/artifact/2SZLczLdPNmU5ctb7vZHri A).
 * 스크롤 영역 아래에 붙여 두고(iOS는 fixed 자리를 잘못 잡는다, #51) 높이가 없어 떠도 목록이 밀리지 않는다.
 * 안내가 뜰 때 읽어 주도록 status 자리는 늘 그려 둔다. 짧은 목록에서도 아래에 붙게, 감싸는 요소가 스크롤 영역을 채워야 한다(flex-1).
 *
 * @example <TodoUndoNotice undoable={undoable} onUndo={handleUndo} onClose={() => dismissUndo()} />
 */
export const TodoUndoNotice = ({ undoable, onUndo, onClose }: TodoUndoNoticeProps): ReactElement => (
  <div role="status" className="sticky bottom-0 z-10 mt-auto h-0">
    {undoable && <Notice key={`${undoable.todo.id} ${undoable.completedAt}`} onUndo={onUndo} onClose={onClose} />}
  </div>
);
