"use client";

import { useEffect, useState } from "react";
import { revealInScrollArea } from "@/components/reveal-in-scroll-area";
import { useScrollTarget } from "@/components/use-scroll-target";
import { useResetOnHide } from "@/lib/navigation/use-reset-on-hide";

/** 일정 줄에 붙이는 표시. 주소의 `#event-<id>`와 같은 id를 두지 않으려고 data 속성으로 찾는다(`scroll-target.ts`) */
export const EVENT_ROW_ATTRIBUTE = "data-event-id";

/** `useRevealTargetEvent`에 넘기는 값 */
export interface UseRevealTargetEventParams {
  /** 고른 날. 대상은 받을 때 고른 날의 것이라, 다른 날을 고르면 잊는다 */
  selectedDate: string;
  /** 고른 날 목록에 그린 일정 id. 그 달을 받는 중이거나 받지 못했으면 빈 목록 */
  eventIds: readonly string[];
}

/**
 * 알림·알림 기록 줄로 왔을 때(#543, `useScrollTarget`) 고른 날 목록의 그 일정 줄이 보이게 스크롤 영역을 내린다.
 * 받아 둔 달을 먼저 보여 주고 새로 받는 동안에는 그 일정이 아직 없어, 목록에 들어올 때까지 기다린다.
 * 다른 날을 고르거나 화면을 떠나면 잊어, 그사이 지워진 일정 때문에 한참 뒤 저절로 내려가지 않는다.
 *
 * @example useRevealTargetEvent({ selectedDate, eventIds: events.map(({ id }) => id) });
 */
export const useRevealTargetEvent = ({ selectedDate, eventIds }: UseRevealTargetEventParams): void => {
  const [target, setTarget] = useState<{ id: string; date: string }>();
  if (target !== undefined && target.date !== selectedDate) setTarget(undefined);
  useScrollTarget("event", (id) => setTarget({ id, date: selectedDate }));
  useResetOnHide(() => setTarget(undefined));
  const shownTargetId = target !== undefined && eventIds.includes(target.id) ? target.id : undefined;

  useEffect(() => {
    if (shownTargetId === undefined) return;
    // 그려진 뒤에 옮긴다. 같은 그림에서 스크롤 영역의 자리 되돌리기가 먼저 끝난다
    const frame = requestAnimationFrame(() => {
      const row = document.querySelector<HTMLElement>(`[${EVENT_ROW_ATTRIBUTE}="${CSS.escape(shownTargetId)}"]`);
      if (row) revealInScrollArea(row);
      setTarget(undefined);
    });
    return () => cancelAnimationFrame(frame);
  }, [shownTargetId]);
};
