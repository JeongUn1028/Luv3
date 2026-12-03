"use client";

import { useEffect } from "react";
import { revealInScrollArea } from "@/components/reveal-in-scroll-area";
import { COMMENTS_HEADING_ID } from "@/lib/comments/comment";
import { replaceScreenAddress } from "@/lib/navigation/screen-freshness";

/**
 * 주소가 댓글 자리(`#record-comments`, 댓글 알림·알림 기록 줄)로 열리면 댓글 제목을 스크롤 영역 맨 위에 맞춘다(#543).
 * 댓글은 기록을 읽은 뒤 늦게 그려져, 문서를 새로 열 때 브라우저가 `#` 자리를 찾지 못하고 맨 위에 머물렀다.
 * 옮긴 뒤 주소의 `#` 조각을 지운다. 남겨 두면 다른 화면에 다녀와 뒤로 돌아올 때마다 읽던 자리 대신 댓글로 다시 옮긴다.
 * 이미 그린 상세에서 `#` 뒤만 바뀌는 경우는 라우터가 옮긴다.
 *
 * @example useRevealCommentsOnOpen();
 */
export const useRevealCommentsOnOpen = (): void => {
  useEffect(() => {
    // 그려진 뒤에 옮긴다. 같은 그림에서 스크롤 영역이 맨 위로 맞추기를 먼저 끝낸다.
    // 효과가 곧바로 정리되면(개발 모드의 두 번 실행) 주소를 그대로 두고 다음 실행이 옮긴다
    const frame = requestAnimationFrame(() => {
      if (window.location.hash !== `#${COMMENTS_HEADING_ID}`) return;
      replaceScreenAddress(`${window.location.pathname}${window.location.search}`);
      const heading = document.getElementById(COMMENTS_HEADING_ID);
      if (heading) revealInScrollArea(heading, "start");
    });
    return () => cancelAnimationFrame(frame);
  }, []);
};
