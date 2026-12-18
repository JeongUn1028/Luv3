"use client";

import { useId, useImperativeHandle, useLayoutEffect, useRef, type ReactElement, type ReactNode, type Ref } from "react";
import { CloseIcon } from "@/components/icons";
import { closeWithMotion, isClosingDialog, isOutsideClick, stopClosing } from "@/lib/modal-close";
import { useCloseDialogOnHide } from "@/lib/navigation/use-close-dialog-on-hide";
import { useSheetDrag } from "./use-sheet-drag";

/** 칸을 두 번 누르면 두 번째가 칸 자리에 뜬 창에 닿는다. 이 시간 안의 누름은 창이 받지 않는다 */
const DOUBLE_TAP_GUARD_MS = 300;
const STEP_IN_CLASS_NAME = "modal-step-in";

/**
 * 고르기 창(`isPicker`)의 줄 목록. 창 안쪽 좌우 여백(16px)만큼 바깥으로 나가 줄이 창 양끝에 닿고, 줄 사이는 구분선으로 나눈다(#506).
 * 창 여백을 바꾸면 `-mx-4`도 함께 바꾼다. 길면 목록 안에서 스크롤한다.
 *
 * @example <ul aria-label="이을 일정" className={PICKER_LIST_CLASS_NAME}>…</ul>
 */
export const PICKER_LIST_CLASS_NAME = "relative -mx-4 mt-4 max-h-[300px] divide-y divide-line overflow-y-auto overscroll-contain border-y border-line";

/**
 * 고르기 창의 줄 버튼(정렬·높이는 쓰는 쪽이 정한다). 줄이 창 끝까지 닿으므로 작아지는 누름 대신 배경으로 누름을 보이고,
 * 목록이 스크롤 영역이라 바깥에 그린 초점 테두리는 잘리므로 줄 안쪽에 그린다(#506). 글자 크기·색 같은 내용 모양은 쓰는 쪽이 더한다.
 *
 * @example <button type="button" className={`${PICKER_ROW_CLASS_NAME} min-h-[52px] items-center text-[15px] text-ink`}>회 먹기</button>
 */
export const PICKER_ROW_CLASS_NAME =
  "flex w-full px-4 py-2 text-left [-webkit-tap-highlight-color:transparent] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent active:enabled:bg-line disabled:opacity-50";

/** 창을 쓰는 쪽이 부르는 기능. 열기·닫기를 한곳에 두어 창 움직임 같은 변경이 이 파일과 `@/lib/modal-close`에서 끝나게 한다 */
export interface ModalDialogHandle {
  open: () => void;
  /** 움직임이 끝난 뒤 닫는다. `onClose`와 초점 되돌리기도 그때 일어난다 */
  close: () => void;
  /** 움직임 없이 바로 닫는다. 파일 선택처럼 창이 닫힌 뒤에 바로 이어지는 동작 앞에 쓴다 */
  closeImmediately: () => void;
  /** 닫히는 중이면 false다. 이때 `open`을 부르면 닫기를 멈추고 그대로 연다 */
  isOpen: () => boolean;
}

interface ModalDialogProps {
  ref: Ref<ModalDialogHandle>;
  title: string;
  description?: string;
  /** 작업 중이면 Esc나 바깥 누름으로 닫혀 결과를 놓치지 않게 막는다 */
  isBusy?: boolean;
  onClose?: () => void;
  /** 창 바깥을 누르면 닫는다. 닫아도 잃는 것이 없는 창에만 쓴다 */
  shouldCloseOnOutsideClick?: boolean;
  /** 열린 직후의 누름을 받지 않는다. 고르면 바로 값이 바뀌는 창이 두 번 누르기로 눌리지 않게 한다 */
  shouldGuardDoubleTap?: boolean;
  /** 화면 전체를 덮는다(지도에서 위치 고르기, #298). 머리글에 닫기 버튼을 두고, 내용은 남은 높이를 세로로 채운다 */
  isFullScreen?: boolean;
  /** 화면 전체 창의 머리글 가운데에 제목 대신 보일 글자(사진 크게 보기의 "1 / 3", #350). 제목은 화면 읽기 프로그램에만 남는다 */
  headerLabel?: ReactNode;
  /** 아래에서 올라오는 창(일정 읽기, #352). 머리글을 끌어내리거나 닫기 버튼으로 닫는다 */
  isBottomSheet?: boolean;
  /** 아래 창 제목 옆에 붙일 것(이름표 등) */
  titleAccessory?: ReactNode;
  /** 줄 목록에서 하나를 고르는 가운데 창(하고 싶은 것·일정·기록 잇기, #503). 줄이 좁아 보이지 않게 창을 넓히고 창 안 좌우 여백을 줄인다 */
  isPicker?: boolean;
  children: ReactNode;
}

/**
 * 앱의 모달 창. 네이티브 `<dialog>`라 바깥 초점을 막고 Esc로 닫히며, 화면이 숨겨지면 함께 닫힌다.
 *
 * @example
 * const modalRef = useRef<ModalDialogHandle>(null);
 * <button type="button" onClick={() => modalRef.current?.open()}>지우기</button>
 * <ModalDialog ref={modalRef} title="이 기록을 지울까요?" description="되돌릴 수 없어요.">
 *   <ModalActions cancelLabel="취소" onCancel={() => modalRef.current?.close()} confirmLabel="지우기" onConfirm={handleConfirm} isDestructive />
 * </ModalDialog>
 */
export const ModalDialog = ({
  ref,
  title,
  description,
  isBusy = false,
  onClose,
  shouldCloseOnOutsideClick = false,
  shouldGuardDoubleTap = false,
  isFullScreen = false,
  headerLabel,
  isBottomSheet = false,
  titleAccessory,
  isPicker = false,
  children,
}: ModalDialogProps): ReactElement => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const openedAtRef = useRef(0);
  // 한 화면에 창이 여러 개 있어도 제목·설명이 서로 섞이지 않게 id를 따로 만든다
  const titleId = useId();
  const descriptionId = useId();
  // 숨겨질 때는 움직임을 기다리지 않고 바로 닫는다. 기다리는 사이 창이 앱 전체를 막는다(#155)
  useCloseDialogOnHide(dialogRef);
  const sheetDragHandlers = useSheetDrag({
    sheetRef: dialogRef,
    onDismiss: () => {
      // Esc·바깥 누름과 같이 작업 중에는 닫지 않는다
      if (dialogRef.current && !isBusy) closeWithMotion(dialogRef.current, closeTimerRef);
    },
    isLocked: () => dialogRef.current !== null && isClosingDialog(dialogRef.current),
  });
  const closeButton = (
    <button
      type="button"
      disabled={isBusy}
      onClick={() => {
        if (dialogRef.current) closeWithMotion(dialogRef.current, closeTimerRef);
      }}
      className="press-icon flex size-11 shrink-0 items-center justify-center text-ink disabled:opacity-50"
    >
      <CloseIcon className="size-[22px]" />
      <span className="sr-only">닫기</span>
    </button>
  );
  useImperativeHandle(
    ref,
    () => ({
      open: () => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        openedAtRef.current = performance.now();
        stopClosing(dialog, closeTimerRef);
        dialog.showModal();
      },
      close: () => {
        if (dialogRef.current) closeWithMotion(dialogRef.current, closeTimerRef);
      },
      closeImmediately: () => dialogRef.current?.close(),
      isOpen: () => {
        const dialog = dialogRef.current;
        return dialog !== null && dialog.open && !isClosingDialog(dialog);
      },
    }),
    [],
  );

  // 열려 있는 채로 제목이 바뀌면 다음 단계로 넘어간 것이다(커플 사진 메뉴 → 지우기 확인). 처음 열릴 때는 창 전체가 움직이므로 건너뛴다
  useLayoutEffect(() => {
    const content = contentRef.current;
    // 아래 창은 다른 일정을 열 때마다 제목이 바뀌지만 단계가 넘어간 것이 아니다. 올라오는 움직임만 준다
    if (!content || !dialogRef.current?.open || isBottomSheet) return;
    content.classList.remove(STEP_IN_CLASS_NAME);
    // 클래스를 다시 붙여도 움직임이 처음부터 돌도록 스타일을 한 번 계산시킨다
    void content.offsetWidth;
    content.classList.add(STEP_IN_CLASS_NAME);
  }, [title, isBottomSheet]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      // Chrome은 Esc를 연달아 누르면 세 번째부터 cancel을 막을 수 없어 작업 중에도 닫힌다. 작업 중에는 Esc 닫기 자체를 끈다.
      // closedby를 모르는 브라우저(아이폰 Safari)는 아래 onCancel이 막는다
      closedby={isBusy ? "none" : "closerequest"}
      onCancel={(event) => {
        // 브라우저가 바로 닫지 않게 하고 같은 움직임으로 닫는다. 작업 중이면 닫지 않는다
        event.preventDefault();
        if (!isBusy) closeWithMotion(event.currentTarget, closeTimerRef);
      }}
      onClose={(event) => {
        stopClosing(event.currentTarget, closeTimerRef);
        // 끌어내리다 닫은 아래 창은 다음에 열 때 제자리에서 올라오게 한다
        event.currentTarget.style.translate = "";
        contentRef.current?.classList.remove(STEP_IN_CLASS_NAME);
        onClose?.();
      }}
      onClickCapture={(event) => {
        // 키보드 누름(detail 0)은 두 번 누르기와 상관없다
        if (shouldGuardDoubleTap && event.detail > 0 && event.timeStamp - openedAtRef.current < DOUBLE_TAP_GUARD_MS) event.stopPropagation();
      }}
      onClick={(event) => {
        // 작업 중이면 Esc와 같이 닫지 않는다. 닫힌 창에 실패 문구가 남아 결과를 놓친다
        if (shouldCloseOnOutsideClick && !isBusy && isOutsideClick(event)) closeWithMotion(event.currentTarget, closeTimerRef);
      }}
      className={
        isFullScreen
          ? // 화면 높이는 h-app 하나로 정한다(#51). 위쪽은 다른 화면의 머리글처럼 시스템 흐림 자리를 비운다
            "modal-dialog m-0 h-app max-h-none w-full max-w-none bg-background p-0 text-ink backdrop:bg-background"
          : isBottomSheet
            ? // 화면 아래에 붙인다. 열렸을 때만 세로로 쌓아(닫힌 창은 숨긴 채로 둔다) 내용이 길면 머리글 아래만 스크롤한다
              "modal-dialog modal-bottom-sheet m-0 mt-auto max-h-[80%] w-full max-w-none flex-col rounded-t-[16px] border-t border-line bg-surface p-0 text-ink backdrop:bg-background/70 open:flex"
            : `modal-dialog m-auto rounded-[14px] border border-line bg-surface text-ink backdrop:bg-background/70 ${
                isPicker ? "w-[calc(100%-24px)] max-w-[400px] px-4 py-5" : "w-[calc(100%-32px)] max-w-[360px] p-5"
              }`
      }
    >
      {isBottomSheet ? (
        <div ref={contentRef} className="flex min-h-0 flex-1 flex-col">
          {/* 머리글을 끌어내려 닫는다. 끄는 동안 브라우저가 스크롤로 가져가지 않게 막는다 */}
          <div className="shrink-0 touch-none pl-4" {...sheetDragHandlers}>
            <span aria-hidden="true" className="mx-auto mt-2 block h-1 w-9 -translate-x-2 rounded-full bg-line" />
            <div className="flex items-center gap-2">
              <h2 id={titleId} className="min-w-0 flex-1 font-display text-[17px] break-words">
                {title}
              </h2>
              {titleAccessory}
              {closeButton}
            </div>
          </div>
          {/* 아래쪽은 홈 표시줄 자리를 비운다 */}
          <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(20px,var(--bottom-safe-inset))]">
            {description && (
              <p id={descriptionId} className="text-[14px] leading-[1.6] break-words break-keep text-ink-sub">
                {description}
              </p>
            )}
            {children}
          </div>
        </div>
      ) : isFullScreen ? (
        <div ref={contentRef} className="flex h-full flex-col pt-(--screen-top-inset)">
          <div className="flex h-14 shrink-0 items-center justify-between px-2">
            {/* Esc·바깥 누름과 같이 작업 중에는 닫지 않는다 */}
            {closeButton}
            <h2 id={titleId} className={headerLabel === undefined ? "min-w-0 truncate font-display text-[19px]" : "sr-only"}>
              {title}
            </h2>
            {headerLabel !== undefined && <span className="min-w-0 font-display text-[15px] tracking-[2px] text-ink-sub">{headerLabel}</span>}
            <span aria-hidden="true" className="w-11 shrink-0" />
          </div>
          {/* 두 줄이 되어도 낱말 중간에서 끊지 않는다. 띄어쓰기 없이 긴 제목(일정 이름 등)은 break-words가 나눈다 */}
          {description && (
            <p id={descriptionId} className="shrink-0 px-4 pb-3 text-[14px] leading-[1.6] break-words break-keep text-ink-sub">
              {description}
            </p>
          )}
          {children}
        </div>
      ) : (
        <div ref={contentRef}>
          <h2 id={titleId} className="font-display text-[17px] break-words">
            {title}
          </h2>
          {/* 두 줄이 되어도 낱말 중간에서 끊지 않는다. 띄어쓰기 없이 긴 제목(일정 이름 등)은 break-words가 나눈다 */}
          {description && (
            <p id={descriptionId} className="mt-2 text-[14px] leading-[1.6] break-words break-keep text-ink-sub">
              {description}
            </p>
          )}
          {children}
        </div>
      )}
    </dialog>
  );
};
