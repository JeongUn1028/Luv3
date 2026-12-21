/** 사용자가 "동작 줄이기"를 켰는지 */
export const isMotionReduced = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 가장 가까운 세로 스크롤 영역(화면 틀의 ScrollArea) */
const findScrollParent = (element: HTMLElement): HTMLElement | undefined => {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(parent).overflowY)) return parent;
  }
  return undefined;
};

/** `revealInScrollArea`의 맞출 자리. `nearest`는 다 보이게 가장 적게 옮기고, `start`는 영역 맨 위에 맞춘다(뒤따르는 내용까지 보이게) */
export type RevealAlign = "nearest" | "start";

/**
 * 그 요소가 스크롤 영역 안에 보이게 그 영역만 옮긴다. `nearest`는 이미 다 보이면 옮기지 않는다.
 * `scrollIntoView`는 문서까지 옮겨 아이폰 홈 화면 앱의 고정된 틀이 밀릴 수 있다(#51).
 *
 * `bottomInset`은 영역 아래를 덮고 있는 것(되돌리기 안내, #599)의 높이(px)다. `nearest`에서 그 위까지 올린다.
 *
 * @example revealInScrollArea(row);
 * @example revealInScrollArea(heading, "start");
 */
export const revealInScrollArea = (element: HTMLElement, align: RevealAlign = "nearest", bottomInset = 0): void => {
  const scroller = findScrollParent(element);
  if (!scroller) return;
  const rect = element.getBoundingClientRect();
  const scrollerRect = scroller.getBoundingClientRect();
  const offset =
    align === "start" || rect.top < scrollerRect.top ? rect.top - scrollerRect.top : Math.max(0, rect.bottom + bottomInset - scrollerRect.bottom);
  if (offset !== 0) scroller.scrollTo({ top: scroller.scrollTop + offset, behavior: isMotionReduced() ? "auto" : "smooth" });
};
