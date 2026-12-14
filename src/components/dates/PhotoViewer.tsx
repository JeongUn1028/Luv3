"use client";

import useEmblaCarousel from "embla-carousel-react";
import { useEffect, useImperativeHandle, useRef, useState, type KeyboardEvent, type ReactElement, type Ref } from "react";
import { ModalDialog, type ModalDialogHandle } from "@/components/ModalDialog";
import { RememberedPhoto } from "@/components/RememberedPhoto";
import type { DetailGroup, DetailPhoto } from "@/lib/dates/detail";
import { toSlidePhotoLoad } from "@/lib/dates/detail-photo-loading";
import { toSavedPhotoFileName } from "@/lib/photos/save-to-device";
import { PhotoPlace } from "./PhotoPlace";
import { PhotoSaveButton } from "./PhotoSaveButton";
import { ZoomablePhotoFrame } from "./ZoomablePhotoFrame";

/** 크게 보기를 여는 기능 */
export interface PhotoViewerHandle {
  /** 그 순서의 사진부터 연다 */
  open: (index: number) => void;
}

interface PhotoViewerProps {
  ref: Ref<PhotoViewerHandle>;
  photos: DetailPhoto[];
  groups: DetailGroup[];
  /** 사진 대체 텍스트와 창 이름에 쓰는 기록 제목 */
  title: string;
  /** 기록 날짜(YYYY-MM-DD, 기간이면 시작일). 저장할 파일 이름에 쓴다 */
  date: string;
  /** 닫히면 마지막으로 보던 사진의 순서를 넘긴다. 상세도 그 사진으로 돌아간다 */
  onClose: (index: number) => void;
}

interface ViewerSlidesProps {
  photos: DetailPhoto[];
  title: string;
  startIndex: number;
  onSelect: (index: number) => void;
  /** 아래로 밀어 닫으면 부른다 */
  onDismiss: () => void;
  /** 원본을 다 받으면 받은 주소를 넘긴다. 저장 버튼이 같은 주소로 받아 브라우저가 받아 둔 사진을 다시 쓴다 */
  onOriginalLoaded: (photoId: string, url: string) => void;
}

/** 넘겨 보는 사진 줄. 열 때마다 새로 그려 연 사진에서 시작한다 */
const ViewerSlides = ({ photos, title, startIndex, onSelect, onDismiss, onOriginalLoaded }: ViewerSlidesProps): ReactElement => {
  // 확대한 동안에는 한 손가락 끌기로 사진을 옮기므로 사진 줄을 밀어 넘기지 않는다. 두 손가락을 대는 순간도 넘기기를 시작하지 않는다
  const isZoomedRef = useRef(false);
  // 한 손가락으로 사진 줄을 끌던 중 두 번째 손가락이 닿으면 Embla가 끈 힘으로 넘겨 버리므로, 두 손가락을 댄 사진으로 되돌린다
  const pinchIndexRef = useRef<number | undefined>(undefined);
  const [viewportRef, emblaApi] = useEmblaCarousel({
    startIndex,
    watchDrag: (_, event) => !isZoomedRef.current && !("touches" in event && event.touches.length > 1),
  });
  const focusRef = useRef<HTMLDivElement>(null);
  const [selectedIndex, setSelectedIndex] = useState(startIndex);
  // 다 받은 사진. 받기 전과 받지 못했을 때는 깨진 사진 표시 대신 빈 칸으로 둔다
  const [shownIds, setShownIds] = useState<ReadonlySet<string>>(() => new Set());
  // 받기 시작한 사진. 상세와 같이 지금 사진을 다 받은 뒤 앞뒤 한 장을 받고(#313), 받기 시작한 사진은 멀리 넘겨도 주소를 빼지 않는다
  const [requestedIds, setRequestedIds] = useState<ReadonlySet<string>>(() => new Set());
  const current = photos[selectedIndex];
  const isSelectedShown = current === undefined || current.original === undefined || shownIds.has(current.id);
  const loads = photos.map((_, index) => toSlidePhotoLoad({ index, selectedIndex, isSelectedShown }));
  const newlyRequestedIds = photos.filter(({ id }, index) => loads[index] !== "later" && !requestedIds.has(id)).map(({ id }) => id);
  if (newlyRequestedIds.length > 0) setRequestedIds(new Set([...requestedIds, ...newlyRequestedIds]));

  // Embla(외부 라이브러리)가 넘긴 위치를 화면 상태와 맞춘다
  useEffect(() => {
    if (!emblaApi) return;
    const handleSelect = () => {
      const index = emblaApi.selectedScrollSnap();
      // 넘긴 사진은 원래 크기로 시작한다
      isZoomedRef.current = false;
      setSelectedIndex(index);
      onSelect(index);
    };
    const handlePointerUp = () => {
      if (pinchIndexRef.current !== undefined) emblaApi.scrollTo(pinchIndexRef.current);
    };
    emblaApi.on("select", handleSelect);
    emblaApi.on("pointerUp", handlePointerUp);
    return () => {
      emblaApi.off("select", handleSelect);
      emblaApi.off("pointerUp", handlePointerUp);
    };
  }, [emblaApi, onSelect]);

  // 창은 연 순간 닫기 버튼에 초점을 두지만, 사진 줄이 그 뒤에 그려지므로 그려진 뒤 사진 줄로 옮겨 바로 화살표로 넘길 수 있게 한다
  useEffect(() => {
    focusRef.current?.focus();
  }, []);

  // 화면 읽기·키보드 사용자는 밀어 넘기지 못하므로 좌우 화살표로 넘긴다. 닫기 버튼에서 Tab으로 다시 돌아올 수 있다
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight") emblaApi?.scrollNext();
    else if (event.key === "ArrowLeft") emblaApi?.scrollPrev();
  };

  const markShown = (photoId: string) => setShownIds((ids) => (ids.has(photoId) ? ids : new Set(ids).add(photoId)));

  return (
    <div
      ref={focusRef}
      tabIndex={0}
      role="region"
      aria-roledescription="carousel"
      aria-label="사진, 좌우 화살표로 넘기기, 두 번 누르거나 두 손가락으로 확대"
      onKeyDown={handleKeyDown}
      // 키보드로 열 때만 초점 테두리를 그린다(#510). outline-none을 함께 두면 테두리 모양까지 없애 키보드 초점도 안 보인다
      className="flex min-h-0 flex-1 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
    >
      <div ref={viewportRef} className="min-h-0 flex-1 overflow-hidden">
        <div className="flex h-full touch-pan-y">
          {photos.map(({ id, original, display }, index) => (
            <div key={id} role="group" aria-roledescription="slide" aria-label={`${index + 1} / ${photos.length}`} className="flex h-full min-w-0 shrink-0 grow-0 basis-full items-center justify-center">
              {original ? (
                <ZoomablePhotoFrame
                  isSelected={index === selectedIndex}
                  onZoomedChange={(isZoomed) => (isZoomedRef.current = isZoomed)}
                  onPinchingChange={(isPinching) => (pinchIndexRef.current = isPinching ? index : undefined)}
                  onDismiss={onDismiss}
                >
                  {(zoomStyle) =>
                    requestedIds.has(id) && (
                      <>
                        {/* 확대 틀은 첫 자식으로 사진 크기를 재므로 원본을 먼저 둔다 */}
                        <RememberedPhoto
                          photo={original}
                          alt={`${title} 사진 ${index + 1}`}
                          draggable={false}
                          loading="eager"
                          fetchPriority={loads[index] === "now" ? "high" : "low"}
                          // 저장 버튼이 미리 받는 요청(fetch, CORS)과 같은 방식으로 받아야 브라우저가 받아 둔 원본을 저장에 다시 쓴다.
                          // 중간 크기가 없는 예전 사진은 상세 칸이 CORS 없이 받은 원본과 같은 주소다. 저장소가 Origin 없는 요청에도
                          // Access-Control-Allow-Origin: *을 보내(Vary: Origin 없음) 그 받아 둔 사진으로도 막히지 않는다
                          crossOrigin="anonymous"
                          onLoaded={(image) => {
                            markShown(id);
                            onOriginalLoaded(id, image.src);
                          }}
                          style={zoomStyle}
                          className={`max-h-full max-w-full object-contain ${shownIds.has(id) ? "" : "opacity-0"}`}
                        />
                        {/* 상세 칸은 중간 크기만 받아(#411) 원본은 여기서 처음 받는다. 받는 동안 상세에서 받은 사진을 같은 자리에 겹쳐 둔다 */}
                        {display && display.path !== original.path && !shownIds.has(id) && (
                          <RememberedPhoto
                            photo={display}
                            alt=""
                            draggable={false}
                            // 못 받아도 원본을 기다리면 되므로 화면을 새로 받지 않는다
                            onLoadFailed={() => true}
                            style={zoomStyle}
                            className="absolute inset-0 m-auto max-h-full max-w-full object-contain"
                          />
                        )}
                      </>
                    )
                  }
                </ZoomablePhotoFrame>
              ) : (
                <p className="text-[14px] text-ink-sub">사진을 불러오지 못했어요</p>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/**
 * 기록 사진 크게 보기(#350). 화면 전체에 원본을 자르지 않고 원래 비율로 보여 주고, 좌우로 넘기며 사진 아래에 장소와 모음 한마디를 둔다.
 * 두 손가락·두 번 누르기로 확대하고, 원래 크기에서 아래로 밀어 닫는다.
 * 저장 버튼(#604)은 손동작을 받는 사진 칸 밖, 아래 장소 줄 오른쪽에 둔다.
 * 초점과 Esc 닫기는 공통 전체 화면 창(`ModalDialog`)을 따른다.
 *
 * @example <PhotoViewer ref={viewerRef} photos={photos} groups={groups} title={title} date={date} onClose={(index) => emblaApi?.scrollTo(index, true)} />
 */
export const PhotoViewer = ({ ref, photos, groups, title, date, onClose }: PhotoViewerProps): ReactElement => {
  const modalRef = useRef<ModalDialogHandle>(null);
  // 닫는 움직임(약 150ms) 중에 다시 열면 isOpen이 그대로라 사진 줄이 다시 그려지지 않으므로, 열 때마다 바뀌는 열쇠로 새로 그린다
  const [openCount, setOpenCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [startIndex, setStartIndex] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(0);
  // 사진마다 원본을 받은 주소. 열 때마다 비워, 오래전에 받아 만료됐을 수 있는 주소로 저장하지 않는다
  const [loadedUrls, setLoadedUrls] = useState<ReadonlyMap<string, string>>(() => new Map());
  useImperativeHandle(
    ref,
    () => ({
      open: (index) => {
        setOpenCount((count) => count + 1);
        setStartIndex(index);
        setSelectedIndex(index);
        setLoadedUrls(new Map());
        setIsOpen(true);
        modalRef.current?.open();
      },
    }),
    [],
  );

  const current = photos[selectedIndex];
  const caption = groups.find(({ id }) => id === current?.groupId)?.caption;
  // 같은 사진에 두 번 알릴 수 있어 주소가 같으면 그대로 둔다
  const handleOriginalLoaded = (photoId: string, url: string) =>
    setLoadedUrls((urls) => (urls.get(photoId) === url ? urls : new Map(urls).set(photoId, url)));

  return (
    <ModalDialog
      ref={modalRef}
      title={`${title} 사진`}
      // 닫힌 창의 글자가 상세의 "1 / 3"과 겹쳐 찾히지 않게 열려 있을 때만 쓴다
      headerLabel={isOpen ? `${selectedIndex + 1} / ${photos.length}` : ""}
      isFullScreen
      onClose={() => {
        setIsOpen(false);
        onClose(selectedIndex);
      }}
    >
      {isOpen && (
        <ViewerSlides
          key={openCount}
          photos={photos}
          title={title}
          startIndex={startIndex}
          onSelect={setSelectedIndex}
          onDismiss={() => modalRef.current?.close()}
          onOriginalLoaded={handleOriginalLoaded}
        />
      )}
      <div className="flex min-h-[88px] shrink-0 items-start gap-3 px-4 pt-3 pb-[max(1rem,var(--bottom-safe-inset))]">
        <div aria-live="polite" className="flex min-w-0 flex-1 flex-col gap-1.5">
          {current && <PhotoPlace place={current.place} placeName={current.placeName} />}
          {caption && <p className="text-[14px] leading-[1.5] break-words whitespace-pre-line text-ink">{caption}</p>}
        </div>
        {isOpen && current?.original && (
          <PhotoSaveButton
            // 사진을 넘기거나 원본을 새 주소로 다시 받으면 받기 상태를 처음부터 시작한다
            key={`${openCount}-${current.id}-${loadedUrls.get(current.id) ?? ""}`}
            url={loadedUrls.get(current.id)}
            fileName={toSavedPhotoFileName({ date, photoId: current.id, path: current.original.path })}
          />
        )}
      </div>
    </ModalDialog>
  );
};
