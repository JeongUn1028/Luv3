"use client";

import type { ReactElement } from "react";
import { DownloadIcon } from "@/components/icons";
import { usePhotoFileSave } from "@/components/use-photo-file-save";

interface PhotoSaveButtonProps {
  /** 크게 보기가 원본을 받은 주소. 받기 전이면 undefined라 누를 수 없다 */
  url: string | undefined;
  fileName: string;
}

const BUTTON_CLASS_NAME = "press-icon -mt-3 -mr-2 flex h-11 items-center gap-1 px-2 text-[14px] text-ink-sub hover:text-ink disabled:opacity-50";

/**
 * 사진 크게 보기의 휴대폰에 저장 버튼(#604). 휴지통과 같이 공유 창("이미지 저장")을 열고, 없으면 내려받는다.
 * 크게 보기가 원본을 다 받은 뒤 같은 주소로 미리 받아 두므로, 브라우저가 받아 둔 사진을 다시 쓴다.
 * 사진을 넘기면 새로 받도록 사진마다 새로 만든다(`key`).
 *
 * @example <PhotoSaveButton key={photo.id} url={loadedUrl} fileName={fileName} />
 */
export const PhotoSaveButton = ({ url, fileName }: PhotoSaveButtonProps): ReactElement => {
  const { photoFile, notice, isSaving, save, retry } = usePhotoFileSave({ url, fileName, logLabel: "크게 보기 사진" });

  const button =
    photoFile.status === "failed" ? (
      <button type="button" onClick={retry} className={BUTTON_CLASS_NAME}>
        다시 받기
      </button>
    ) : (
      <button
        type="button"
        disabled={photoFile.status !== "ready" || isSaving}
        onClick={() => {
          if (photoFile.status === "ready") void save(photoFile.file);
        }}
        className={BUTTON_CLASS_NAME}
      >
        <DownloadIcon className="size-[18px]" />
        저장
      </button>
    );

  return (
    <div className="flex max-w-[9.5rem] shrink-0 flex-col items-end">
      {button}
      {photoFile.status === "failed" && (
        <p role="alert" className="text-right text-[12px] text-accent">
          사진을 받지 못했어요.
        </p>
      )}
      {notice === "downloaded" && (
        <p role="status" className="text-right text-[12px] text-ink-sub">
          사진을 내려받았어요.
        </p>
      )}
      {notice === "save-failed" && (
        <p role="alert" className="text-right text-[12px] text-accent">
          저장하지 못했어요. 다시 눌러 주세요.
        </p>
      )}
    </div>
  );
};
