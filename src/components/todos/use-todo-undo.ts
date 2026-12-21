"use client";

import { useState } from "react";
import type { Todo } from "@/lib/todos/list";

/** 되돌리기를 보여 줄, 방금 완료한 항목 */
export interface UndoableTodo {
  todo: Todo;
  /** 누를 때마다 다른 값. 같은 항목을 풀었다 다시 완료해도 안내 시간을 새로 센다 */
  completedAt: string;
}

interface UseTodoUndoParams {
  /** 지금 화면에 그리는 목록(저장을 기다리지 않고 먼저 바꾼 값) */
  shownTodos: readonly Todo[];
  /** 순서 바꾸기·일정 잡기 중인지. 그동안은 완료를 바꿀 수 없으므로 안내도 닫는다 */
  isEditing: boolean;
}

/** 되돌리기 안내 상태 */
export interface TodoUndo {
  undoable: UndoableTodo | undefined;
  offerUndo: (undoable: UndoableTodo) => void;
  /**
   * 안내를 닫는다. `completedAt`을 주면 그때 완료한 안내일 때만 닫는다.
   * 풀었다 다시 완료한 항목의 앞선 저장이 뒤늦게 실패해도 새 안내는 남긴다
   */
  dismissUndo: (completedAt?: string) => void;
}

/**
 * 방금 완료한 항목 하나를 기억해 "완료로 옮겼어요 · 되돌리기"를 보여 준다(#599). 연달아 완료하면 마지막 항목만 되돌린다.
 * 그 항목이 더는 완료가 아니거나(손으로 풀었거나 저장하지 못함) 지워졌으면 안내를 닫는다.
 *
 * @example const { undoable, offerUndo, dismissUndo } = useTodoUndo({ shownTodos, isEditing: mode !== "view" });
 */
export const useTodoUndo = ({ shownTodos, isEditing }: UseTodoUndoParams): TodoUndo => {
  const [undoable, setUndoable] = useState<UndoableTodo>();
  const isStillDone = shownTodos.some(({ id, completedAt }) => id === undoable?.todo.id && completedAt !== undefined);
  if (undoable && (isEditing || !isStillDone)) setUndoable(undefined);

  return {
    undoable,
    offerUndo: setUndoable,
    dismissUndo: (completedAt) => setUndoable((current) => (completedAt === undefined || current?.completedAt === completedAt ? undefined : current)),
  };
};
