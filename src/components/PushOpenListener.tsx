"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect } from "react";
import { refreshOutsideForm } from "@/lib/navigation/refresh-outside-form";
import { markAllScreensStale } from "@/lib/navigation/screen-freshness";
import { FORWARD_TRANSITION } from "@/lib/navigation/transition";
import { PUSH_OPEN_MESSAGE } from "@/lib/push/message";
import { parseScrollTarget, requestScrollTarget } from "@/lib/navigation/scroll-target";
import { getPushOpenAction, type PushOpenRequest, readPendingPushOpen, readPushOpen } from "@/lib/push/open-message";
import { takePendingPushOpen } from "@/lib/push/pending-open";

// 앱이 앞으로 나온 뒤 맡긴 주소를 한 번 더 찾기까지 기다리는 시간.
// 알림을 누르면 앱이 먼저 앞으로 나오고 서비스 워커가 그 뒤에 주소를 맡길 수 있어서다
const PENDING_RECHECK_MS = 1000;

/**
 * 알림을 누르면 그 주소로 앱 안에서 옮긴다. 화면에 내용을 그리지 않는다.
 * - 앱을 켜 둔 채 누르면 서비스 워커가 주소 메시지를 보낸다(#406). 받았다고 답해야 서비스 워커가 창을 통째로 옮기지 않는다(`public/sw.js`).
 *   창을 통째로 옮기면 쓰던 글·고른 사진이 사라지지만, 앱 안 이동은 쓰던 폼을 숨겨 둔 채 남기고 하던 저장도 이어 간다.
 * - 아이폰에서 멈춰 있던 앱은 그 메시지를 놓칠 수 있어, 서비스 워커가 누를 때 맡겨 둔 주소를 앱이 열리거나 앞으로 나올 때 꺼내 옮긴다(#519).
 *
 * @example <PushOpenListener />
 */
export const PushOpenListener = (): null => {
  const router = useRouter();

  useEffect(() => {
    // 서비스 워커를 지원하지 않는 브라우저는 알림도 받지 않는다
    if (!("serviceWorker" in navigator)) return;
    const { serviceWorker } = navigator;
    // 메시지와 맡긴 주소는 같은 누르기에서 함께 온다. 먼저 온 것으로 옮기고 나머지는 건너뛰어 방문 기록이 두 번 늘지 않게 한다
    let lastClickId: string | undefined;
    let recheckTimer: ReturnType<typeof setTimeout> | undefined;

    const refreshScreen = () => refreshOutsideForm(() => startTransition(() => router.refresh()));

    /** `isJustLoaded`: 문서를 막 받은 참이라, 보고 있는 화면이면 서버에서 다시 받지 않는다 */
    const open = ({ path, id }: PushOpenRequest, isJustLoaded: boolean) => {
      if (id !== undefined) {
        if (id === lastClickId) return;
        lastClickId = id;
      }
      const action = getPushOpenAction(path, window.location);
      // 방금 그 화면으로 문서를 받았으면 이미 새것이고, `#` 자리는 화면이 맞춘 뒤 지웠을 수 있다(#543). 다시 옮기면 방문 기록만 늘어난다
      if (isJustLoaded && action !== "navigate") return;
      // 보고 있는 화면의 알림(새 댓글 등)이면 옮기지 않고 새로 받는다. 같은 주소로 옮기면 방문 기록만 하나 늘어난다
      if (action === "refresh") {
        refreshScreen();
        return;
      }
      if (action === "move-and-refresh") {
        // 보고 있는 목록의 한 줄을 가리키면(#543) 주소는 두고 그 줄을 남긴 뒤 새로 받는다. 화면이 새 줄이 들어오면 그리로 내려간다
        const target = parseScrollTarget(path.slice(path.indexOf("#")));
        if (target) requestScrollTarget(target.kind, target.id);
        // `#` 뒤만 다르면 라우터는 자리만 옮기고 서버에서 다시 받지 않는다(#519). 댓글 알림은 상세 + `#record-comments`다
        else router.push(path);
        refreshScreen();
        return;
      }
      // 알림은 상대가 바꾼 것을 보라는 뜻이다. 30초 안에 본 탭은 받아 둔 내용을 다시 쓰므로(#405) 도착한 뒤 새로 받게 한다
      markAllScreensStale();
      router.push(path, { transitionTypes: FORWARD_TRANSITION });
    };

    const openPending = (isJustLoaded: boolean) => {
      takePendingPushOpen()
        .then((data) => {
          const request = data === undefined ? undefined : readPendingPushOpen(data, window.location.origin, Date.now());
          if (request !== undefined) open(request, isJustLoaded);
        })
        // 맡긴 주소는 메시지를 놓쳤을 때의 대비라, 저장소를 읽지 못하면(사생활 보호 모드 등) 건너뛴다
        .catch(() => undefined);
    };

    const handleMessage = (event: MessageEvent<unknown>) => {
      const request = readPushOpen(event.data, window.location.origin);
      if (request === undefined) return;
      // 답을 받은 서비스 워커가 이 누르기의 맡긴 주소를 지운다. 그 전에 앞으로 나오며 꺼낸 것은 같은 누르기 표시로 건너뛴다
      event.ports[0]?.postMessage({ type: PUSH_OPEN_MESSAGE });
      open(request, false);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      openPending(false);
      clearTimeout(recheckTimer);
      recheckTimer = setTimeout(() => openPending(false), PENDING_RECHECK_MS);
    };

    // 뒤로·앞으로 저장본(bfcache)에서 되살아난 문서는 새로 마운트하지 않는다
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) openPending(false);
    };

    openPending(true);
    serviceWorker.addEventListener("message", handleMessage);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      clearTimeout(recheckTimer);
      serviceWorker.removeEventListener("message", handleMessage);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [router]);

  return null;
};
