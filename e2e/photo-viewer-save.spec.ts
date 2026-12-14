import { statSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import { expectImageLoaded } from "./support/actions";
import { PHOTO_COUNT, PHOTO_FIXTURE_PATH, PHOTO_RECORD } from "./support/constants";
import { fakeFileShare, readSharedFiles, removeFileShare } from "./support/file-share";
import { getRecordDate, getRecordPhotoIds } from "./support/seed";
import { expect, test } from "./support/test";

// 크게 보기에서 휴대폰에 저장(#604). 휴지통과 같은 방법(공유 창, 없으면 내려받기)으로 원본을 넘긴다

const getViewer = (page: Page): Locator => page.getByRole("dialog", { name: `${PHOTO_RECORD.title} 사진` });
const getViewerPhoto = (page: Page, order: number): Locator => getViewer(page).getByRole("img", { name: `${PHOTO_RECORD.title} 사진 ${order}`, exact: true });
const getSaveButton = (page: Page): Locator => getViewer(page).getByRole("button", { name: "저장", exact: true });

/** 상세를 열고 크게 보기에서 `order`번째 사진까지 넘겨 원본을 다 받을 때까지 기다린다 */
const openViewerAt = async (page: Page, order: number): Promise<void> => {
  await page.goto(`/dates/${PHOTO_RECORD.id}`);
  await expectImageLoaded(page.getByRole("img", { name: `${PHOTO_RECORD.title} 사진 1` }).locator("visible=true"));
  await page.getByRole("button", { name: `${PHOTO_RECORD.title} 사진 1 크게 보기` }).locator("visible=true").click();
  for (let current = 1; current < order; current += 1) await page.keyboard.press("ArrowRight");
  await expect(getViewer(page).getByText(`${order} / ${PHOTO_COUNT}`)).toBeVisible();
  await expectImageLoaded(getViewerPhoto(page, order));
};

/** 시드 사진 기록의 `order`번째 사진을 저장할 때의 파일 이름 */
const toExpectedFileName = async (order: number): Promise<string> => {
  const photoId = (await getRecordPhotoIds(PHOTO_RECORD.id)).at(order - 1) ?? "";
  return `luv3-${await getRecordDate(PHOTO_RECORD.id)}-${photoId.slice(0, 8)}.jpg`;
};

test.describe("크게 보기에서 휴대폰에 저장", () => {
  test("크게 보기에서 저장을 누르면 공유 창에 지금 보는 사진의 원본 파일을 넘긴다", async ({ page }) => {
    // Arrange
    await fakeFileShare(page);
    await openViewerAt(page, 2);

    // Act
    await getSaveButton(page).click();

    // Assert: 줄인 사진이 아닌 올린 원본 그대로다
    await expect
      .poll(() => readSharedFiles(page))
      .toEqual([{ name: await toExpectedFileName(2), type: "image/jpeg", size: statSync(PHOTO_FIXTURE_PATH).size }]);
  });

  test("공유 창이 열려 있는 동안에는 크게 보기의 저장을 다시 누를 수 없다", async ({ page }) => {
    // Arrange
    await fakeFileShare(page, { isOpenKept: true });
    await openViewerAt(page, 1);
    const saveButton = getSaveButton(page);

    // Act
    await saveButton.click();

    // Assert
    await expect(saveButton).toBeDisabled();
    await saveButton.dispatchEvent("click");
    expect(await readSharedFiles(page)).toHaveLength(1);
  });

  test("파일 공유가 없는 브라우저에서는 크게 보기에서 저장을 누르면 사진을 내려받는다", async ({ page }) => {
    // Arrange
    await removeFileShare(page);
    await openViewerAt(page, 1);

    // Act
    const downloadEvent = page.waitForEvent("download");
    await getSaveButton(page).click();

    // Assert
    expect((await downloadEvent).suggestedFilename()).toBe(await toExpectedFileName(1));
    await expect(getViewer(page).getByRole("status").filter({ hasText: "사진을 내려받았어요." })).toBeVisible();
  });

  // 사진을 두 번 누르기·벌리기·끌어내리기로 다루는 칸에 두면 손동작이 버튼에 닿거나 버튼을 누르려다 사진이 움직인다
  test("저장 버튼은 사진 칸 아래 장소 줄 옆에 있고 44px 영역으로 눌린다", async ({ page }) => {
    // Arrange
    await fakeFileShare(page);
    await openViewerAt(page, 1);

    // Act
    const slides = getViewer(page).getByRole("region", { name: /^사진, / });
    const slidesBox = await slides.boundingBox();
    const buttonBox = await getSaveButton(page).boundingBox();
    const placeBox = await getViewer(page).getByText("E2E 기본 위치").boundingBox();

    // Assert
    if (!slidesBox || !buttonBox || !placeBox) throw new Error("사진 칸·저장 버튼·장소 줄이 화면에 없다");
    expect(buttonBox.y).toBeGreaterThanOrEqual(slidesBox.y + slidesBox.height);
    expect(buttonBox.width).toBeGreaterThanOrEqual(44);
    expect(buttonBox.height).toBeGreaterThanOrEqual(44);
    // 아래 칸 오른쪽, 장소 줄과 같은 높이에 둔다
    expect(buttonBox.x).toBeGreaterThan(placeBox.x + placeBox.width);
    expect(buttonBox.y).toBeLessThanOrEqual(placeBox.y + placeBox.height);
    expect(buttonBox.y + buttonBox.height).toBeGreaterThanOrEqual(placeBox.y);
  });
});
