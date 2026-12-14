"use client";

import { useEffect, useState } from "react";
import { fetchPhotoFile, savePhotoToDevice } from "@/lib/photos/save-to-device";

/** 미리 받는 사진 파일. 주소가 아직 없으면 받지 않고 준비 중으로 둔다 */
type PhotoFileState = { status: "loading" } | { status: "ready"; file: File } | { status: "failed" };

/** 저장을 누른 뒤 알릴 것. 공유 창은 저장 여부를 알려 주지 않아 알리지 않는다 */
type PhotoSaveNotice = "downloaded" | "save-failed";

interface UsePhotoFileSaveParams {
  /** 원본 서명 주소. 아직 정하지 못했으면(사진을 받는 중) undefined */
  url: string | undefined;
  fileName: string;
  /** 실패를 기록할 때 붙이는 이름("휴지통 사진" 등) */
  logLabel: string;
}

interface PhotoFileSave {
  photoFile: PhotoFileState;
  notice: PhotoSaveNotice | undefined;
  /** 공유 창이 열려 있는 동안 true. 또 누르면 두 번째 share()가 실패해 저장 실패로 보이므로 막는다 */
  isSaving: boolean;
  save: (file: File) => Promise<void>;
  /** 받지 못한 사진을 다시 받는다 */
  retry: () => void;
}

const downloadFile = (file: File): void => {
  const objectUrl = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = file.name;
  link.click();
  // 내려받기가 시작된 뒤에 풀어야 파일이 비지 않는다
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
};

/**
 * 사진을 휴대폰에 저장하는 상태(휴지통 #328, 크게 보기 #604). 아이폰은 공유 창을 누른 순간에 열어야 해서, 원본을 미리 받아 둔다.
 * 사진마다 상태가 새로 시작돼야 하므로 쓰는 컴포넌트를 사진마다 새로 만든다(`key`).
 *
 * @example const { photoFile, notice, isSaving, save, retry } = usePhotoFileSave({ url, fileName, logLabel: "휴지통 사진" })
 */
export const usePhotoFileSave = ({ url, fileName, logLabel }: UsePhotoFileSaveParams): PhotoFileSave => {
  const [attempt, setAttempt] = useState(0);
  const [photoFile, setPhotoFile] = useState<PhotoFileState>({ status: "loading" });
  const [notice, setNotice] = useState<PhotoSaveNotice>();
  const [isSaving, setIsSaving] = useState(false);

  // 서명 주소의 사진 파일(외부 저장소)을 받아 둔다. 다시 받기를 누르면 attempt가 바뀌어 다시 받는다
  useEffect(() => {
    if (url === undefined) return;
    let isCurrent = true;
    fetchPhotoFile({ url, fileName }).then(
      (file) => {
        if (isCurrent) setPhotoFile({ status: "ready", file });
      },
      (error: unknown) => {
        // 화면을 떠났거나 다시 받기를 누른 뒤의 실패는 보이지 않으므로 기록하지 않는다
        if (!isCurrent) return;
        console.error(`${logLabel} 받기 실패`, error);
        setPhotoFile({ status: "failed" });
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [url, fileName, logLabel, attempt]);

  const retry = () => {
    setPhotoFile({ status: "loading" });
    setNotice(undefined);
    setAttempt((count) => count + 1);
  };

  const save = async (file: File) => {
    if (isSaving) return;
    setIsSaving(true);
    setNotice(undefined);
    try {
      const outcome = await savePhotoToDevice(file, {
        canShare: typeof navigator.canShare === "function" ? (data) => navigator.canShare(data) : undefined,
        share: typeof navigator.share === "function" ? (data) => navigator.share(data) : undefined,
        download: downloadFile,
      });
      if (outcome === "downloaded") setNotice("downloaded");
    } catch (error) {
      console.error(`${logLabel} 저장 실패`, error);
      setNotice("save-failed");
    } finally {
      setIsSaving(false);
    }
  };

  return { photoFile, notice, isSaving, save, retry };
};
