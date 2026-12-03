"use client";

import { useEffect, useEffectEvent } from "react";
import { subscribeScrollTarget, takeScrollTarget, type ScrollTargetKind } from "@/lib/navigation/scroll-target";

/**
 * 보이는 화면이 그 종류의 대상(#543, `scroll-target.ts`)을 받는다. 받은 id로 `onTarget`을 부른다.
 * - 화면이 보이면(처음 그리거나 숨겼다 다시 보일 때) 다음 그림에서 꺼낸다. 그때는 라우터가 주소를 바꾼 뒤이고,
 *   효과가 곧바로 정리되면(개발 모드의 두 번 실행) 꺼내지 않고 다음 실행이 꺼낸다
 * - 보고 있는 동안 같은 화면의 알림을 누르면 남긴 대상을 바로 꺼낸다(`PushOpenListener`)
 * - 브라우저가 `#` 뒤만 바꾸면(서비스 워커가 창을 옮긴 경우) 그때 꺼낸다
 *
 * @example useScrollTarget("todo", setRequestedId);
 */
export const useScrollTarget = (kind: ScrollTargetKind, onTarget: (id: string) => void): void => {
  const handleTarget = useEffectEvent(onTarget);

  useEffect(() => {
    const take = () => {
      const id = takeScrollTarget(kind);
      if (id !== undefined) handleTarget(id);
    };
    const frame = requestAnimationFrame(take);
    const unsubscribe = subscribeScrollTarget(take);
    window.addEventListener("hashchange", take);
    return () => {
      cancelAnimationFrame(frame);
      unsubscribe();
      window.removeEventListener("hashchange", take);
    };
  }, [kind]);
};
