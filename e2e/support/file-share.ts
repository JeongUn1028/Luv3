import type { Page } from "@playwright/test";

/** 공유 창에 넘긴 파일 */
interface SharedFile {
  name: string;
  type: string;
  size: number;
}

/**
 * 공유 창을 지원하는 휴대폰처럼 꾸미고, 넘긴 파일을 `window.sharedFiles`에 남긴다. `isOpenKept`면 공유 창을 닫지 않는다.
 *
 * @example await fakeFileShare(page); await saveButton.click(); expect(await readSharedFiles(page)).toHaveLength(1);
 */
export const fakeFileShare = async (page: Page, { isOpenKept = false }: { isOpenKept?: boolean } = {}): Promise<void> => {
  await page.addInitScript((keepsOpen) => {
    const shared: SharedFile[] = [];
    Object.assign(window, { sharedFiles: shared });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: (data: ShareData) => (data.files?.length ?? 0) > 0 });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (data: ShareData) => {
        for (const file of data.files ?? []) shared.push({ name: file.name, type: file.type, size: file.size });
        if (keepsOpen) await new Promise(() => undefined);
      },
    });
  }, isOpenKept);
};

/**
 * 파일 공유가 없는 브라우저처럼 꾸민다.
 *
 * @example await removeFileShare(page); const download = page.waitForEvent("download");
 */
export const removeFileShare = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", { configurable: true, value: undefined });
    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
  });
};

/**
 * `fakeFileShare`로 꾸민 공유 창에 넘긴 파일들.
 *
 * @example await expect.poll(() => readSharedFiles(page)).toHaveLength(1)
 */
export const readSharedFiles = (page: Page): Promise<SharedFile[]> =>
  page.evaluate(() => (window as unknown as { sharedFiles: SharedFile[] }).sharedFiles);
