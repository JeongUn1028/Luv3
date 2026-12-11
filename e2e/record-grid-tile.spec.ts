import { randomUUID } from "node:crypto";
import { RECORDS_PATH } from "@/lib/dates/album";
import { escapeRegExp, getRecordTilePhoto } from "./support/actions";
import { createDisposableRecord } from "./support/seed";
import { createTestName } from "./support/names";
import { expect, openScreen, test } from "./support/test";

// 기록 탭 칸에 날짜만 보여 어떤 데이트인지 들어가 봐야 알았다(#553)

test("사진이 있는 기록을 기록 탭에서 보면 칸에 제목과 날짜를 보여 주고, 화면 읽기는 제목을 한 번만 읽는다", async ({ page }, testInfo) => {
  // Arrange
  const id = randomUUID();
  const title = createTestName("E2E 칸 제목", testInfo);
  const deleteRecord = await createDisposableRecord({ id, title });

  try {
    // Act
    await openScreen(page, RECORDS_PATH, getRecordTilePhoto(page, title));

    // Assert: 사진 설명을 비워 칸 이름이 "제목, 날짜" 하나다. 칸에는 월·일만 보여 이름의 날짜에는 연도를 넣는다(#611)
    const tile = page.getByRole("link", { name: new RegExp(`^${escapeRegExp(title)}, `) }).locator("visible=true");
    await expect(tile).toHaveAccessibleName(new RegExp(`^${escapeRegExp(title)}, \\d{4}\\.\\d{2}\\.\\d{2}$`));
    await expect(tile.getByText(title, { exact: true })).toBeVisible();
    await expect(getRecordTilePhoto(page, title)).toHaveAttribute("alt", "");
  } finally {
    await deleteRecord();
  }
});
