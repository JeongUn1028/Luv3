"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactElement } from "react";
import { ModalDialog, type ModalDialogHandle } from "@/components/ModalDialog";
import { ReleaseNoteList } from "@/components/settings/ReleaseHistory";
import { formatReleaseDate, type AppRelease } from "@/lib/app-info/releases";
import { SETTINGS_ABOUT_PATH } from "@/lib/auth/paths";
import { FORWARD_TRANSITION } from "@/lib/navigation/transition";
import { waitForStartupSplash } from "@/lib/pwa/startup-splash";
import { withLoadedClient } from "@/lib/supabase/load-client";

interface UpdateNoticeDialogProps {
  /** 보여 줄 지금 버전의 릴리스. 요약(notes)이 있는 것만 온다(`findUpdateNotice`) */
  release: AppRelease;
}

/** 본 버전을 적는다. 적지 못해도 창은 닫고, 다음에 앱을 열 때 한 번 더 뜰 뿐이라 원인만 남긴다 */
const saveSeenVersion = async (version: string): Promise<void> => {
  const error = await withLoadedClient<unknown>({
    request: async (supabase) => (await supabase.rpc("set_seen_release_version", { p_version: version })).error ?? undefined,
    onLoadFailed: () => new Error("Supabase 라이브러리를 받지 못했습니다."),
  }).catch((thrown: unknown) => thrown ?? new Error("본 버전 저장이 멈췄습니다."));
  if (error) console.error(new Error("본 업데이트 버전을 적지 못했습니다.", { cause: error }));
};

const subscribeNothing = (): (() => void) => () => undefined;

/**
 * 앱이 새 버전이 된 뒤 처음 열 때 지금 버전에서 바뀐 것을 보여 주는 가운데 창(#517, 시안 A).
 * 켜자마자 뜨되 시작 화면이 끝난 뒤 연다. 어떻게 닫든(확인, Esc, 업데이트 기록 링크) 본 것으로 적어 같은 버전으로는 다시 뜨지 않는다.
 * 앱을 쓰는 중 화면을 새로 받으면(저장 뒤, 앱으로 돌아올 때, 탭 다시 누르기) 루트 레이아웃도 다시 그려져 이 창이 새로 생길 수 있다.
 * 그때 열면 쓰던 화면을 갑자기 가리므로, 앱을 열 때 받은 문서에 있던 창(하이드레이션으로 붙은 것)만 연다.
 *
 * @example {release && <UpdateNoticeDialog release={release} />}
 */
export const UpdateNoticeDialog = ({ release }: UpdateNoticeDialogProps): ReactElement => {
  const modalRef = useRef<ModalDialogHandle>(null);
  // 하이드레이션 중에는 서버 값(false)을, 브라우저에서 새로 그릴 때는 true를 읽는다. 처음 그릴 때의 값만 기억한다
  const isClientRendered = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const [isFromOpenedDocument] = useState(!isClientRendered);
  // 닫기는 여러 번 올 수 있어(닫는 움직임 중 링크 누름 등) 한 번만 적는다
  const isSavedRef = useRef(false);

  useEffect(() => {
    if (!isFromOpenedDocument) return;
    let isCancelled = false;
    void waitForStartupSplash().then(() => {
      if (!isCancelled) modalRef.current?.open();
    });
    return () => {
      isCancelled = true;
    };
  }, [isFromOpenedDocument]);

  const handleClose = () => {
    // 다른 앱으로 가거나 화면이 꺼져 창이 저절로 닫힌 것은 읽은 것이 아니라, 적지 않고 다음에 열 때 다시 보여 준다
    if (isSavedRef.current || document.visibilityState === "hidden") return;
    isSavedRef.current = true;
    void saveSeenVersion(release.version);
  };

  return (
    <ModalDialog ref={modalRef} title="새로워졌어요" onClose={handleClose}>
      <p className="mt-1.5 flex items-center gap-2 text-[13px] text-ink-sub">
        <span className="shrink-0 rounded-full bg-accent px-2.5 font-display text-[14px] leading-[22px] text-background tabular-nums">
          v{release.version}
        </span>
        {formatReleaseDate(release.publishedOn)}
      </p>
      {/* 요약이 길면 창 안에서만 스크롤해 확인 버튼이 화면 밖으로 밀리지 않게 한다 */}
      <div className="relative mt-4 flex max-h-[340px] flex-col gap-2 overflow-y-auto overscroll-contain text-[14px] leading-[1.55] text-ink">
        <ReleaseNoteList notes={release.notes} />
      </div>
      <button
        type="button"
        onClick={() => modalRef.current?.close()}
        className="press-wide mt-5 h-12 w-full rounded-[10px] bg-accent font-display text-[15px] text-background"
      >
        확인
      </button>
      <Link
        href={SETTINGS_ABOUT_PATH}
        transitionTypes={FORWARD_TRANSITION}
        // 창은 루트 레이아웃에 있어 화면을 옮겨도 남으므로, 옮기기 전에 닫는다
        onClick={() => modalRef.current?.closeImmediately()}
        className="mt-1 flex h-11 items-center justify-center text-[13px] text-ink-sub underline underline-offset-2"
      >
        업데이트 기록 전체 보기
      </Link>
    </ModalDialog>
  );
};
