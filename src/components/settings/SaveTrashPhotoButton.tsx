"use client";

import type { ReactElement } from "react";
import { usePhotoFileSave } from "@/components/use-photo-file-save";

interface SaveTrashPhotoButtonProps {
  /** 원본 서명 주소 */
  url: string;
  fileName: string;
}

const BUTTON_CLASS_NAME = "press-wide h-[52px] w-full rounded-[10px] bg-accent font-display text-[15px] text-background disabled:opacity-50";

/**
 * 휴지통 사진을 휴대폰에 저장하는 버튼. 아이폰은 공유 창을 누른 순간에 열어야 해서, 화면을 열 때 원본을 미리 받아 둔다.
 *
 * @example <SaveTrashPhotoButton url={photo.url} fileName={photo.fileName} />
 */
export const SaveTrashPhotoButton = ({ url, fileName }: SaveTrashPhotoButtonProps): ReactElement => {
  const { photoFile, notice, isSaving, save, retry } = usePhotoFileSave({ url, fileName, logLabel: "휴지통 사진" });

  if (photoFile.status === "failed") {
    return (
      <div className="flex flex-col gap-2.5">
        <p role="alert" className="text-center text-[13px] text-accent">
          사진을 받지 못했어요. 다시 시도해 주세요.
        </p>
        <button type="button" onClick={retry} className={BUTTON_CLASS_NAME}>
          다시 받기
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      {notice === "downloaded" && (
        <p role="status" className="text-center text-[13px] text-ink-sub">
          사진을 내려받았어요.
        </p>
      )}
      {notice === "save-failed" && (
        <p role="alert" className="text-center text-[13px] text-accent">
          사진을 저장하지 못했어요. 다시 눌러 주세요.
        </p>
      )}
      {photoFile.status === "ready" ? (
        <button type="button" disabled={isSaving} onClick={() => void save(photoFile.file)} className={BUTTON_CLASS_NAME}>
          휴대폰에 저장
        </button>
      ) : (
        <button type="button" disabled className={BUTTON_CLASS_NAME}>
          사진 준비 중…
        </button>
      )}
    </div>
  );
};
