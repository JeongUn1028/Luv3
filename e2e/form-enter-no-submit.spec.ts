import type { Locator, Page } from "@playwright/test";
import { getSubmitButton, pickPhoto } from "./support/actions";
import { createTestName } from "./support/names";
import { expect, openScreen, test } from "./support/test";

// 기록·일정처럼 칸이 많은 폼은 한 줄 칸에서 Enter(키보드의 완료)를 눌러도 저장하지 않는다(#595).
// 반쪽짜리 글이 저장되지 않게, 저장은 저장 버튼으로만 한다(#552). Enter는 칸에서 초점을 빼 키보드만 닫는다

const FIX_FIELDS_NOTICE = "입력한 내용을 확인해 주세요.";

/** 일정·기록 저장이 보내는 요청(일정 쓰기, 기록 만들기, 사진 올리기). 화면이 읽으려고 보내는 POST(rpc 읽기 등)는 뺀다 */
const SAVE_REQUEST_PATTERN = /\/rest\/v1\/(events|rpc\/create_date_record)|\/storage\/v1\/object\//;

/**
 * 이 뒤로 나가는 저장 요청을 모은다. Enter가 폼을 보내면 저장 요청이 나가므로, 끝에 비어 있는지로 저장하지 않았음을 확인한다
 */
const collectSaveRequests = (page: Page): string[] => {
  const saves: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "GET" || !SAVE_REQUEST_PATTERN.test(request.url())) return;
    saves.push(`${request.method()} ${request.url()}`);
  });
  return saves;
};

/** 칸에 초점을 두고 Enter를 누른 뒤, 초점이 칸을 떠났는지(키보드가 닫히는지) 확인한다 */
const pressEnterAndExpectBlur = async (field: Locator): Promise<void> => {
  await field.focus();
  await field.press("Enter");
  await expect(field).not.toBeFocused();
};

test.describe("긴 폼의 한 줄 칸에서 Enter를 누르면", () => {
  test("일정 폼은 제목·시간·장소 어디서 눌러도 저장하지 않고 쓴 내용이 그대로 남는다", async ({ page }, testInfo) => {
    // Arrange: 제목만 써도 저장할 수 있다(처음에는 종일 일정)
    await openScreen(page, "/events/new", page.locator("#event-title").locator("visible=true"));
    const title = createTestName("E2E Enter 일정", testInfo);
    const titleField = page.locator("#event-title").locator("visible=true");
    const placeField = page.locator("#event-place").locator("visible=true");
    const timeField = page.locator("#event-time").locator("visible=true");
    await titleField.fill(title);
    await placeField.fill("골목 끝 카페");
    const saves = collectSaveRequests(page);

    // Act + Assert: 칸마다 Enter를 눌러도 초점만 빠진다
    for (const field of [titleField, placeField]) await pressEnterAndExpectBlur(field);

    // Arrange: 종일을 끄면 나오는 시간 칸도 채운다
    await page.getByRole("checkbox", { name: "종일" }).uncheck();
    await timeField.fill("19:30");

    // Act + Assert
    await pressEnterAndExpectBlur(timeField);

    // Assert: 저장하지 않아 폼과 쓴 내용이 그대로다
    await expect(page).toHaveURL(/\/events\/new$/);
    await expect(titleField).toHaveValue(title);
    await expect(titleField).toBeEnabled();
    await expect(getSubmitButton(page)).toBeEnabled();
    await expect(page.locator("main form").getByText(FIX_FIELDS_NOTICE)).toBeHidden();
    expect(saves).toEqual([]);
  });

  test("기록 폼은 제목·모음 장소 이름에서 눌러도 저장하지 않고 쓴 내용이 그대로 남는다", async ({ page }, testInfo) => {
    // Arrange: 사진과 제목을 넣어 저장할 수 있게 한다
    await openScreen(page, "/dates/new", page.locator("#memo").locator("visible=true"));
    await pickPhoto(page, 1);
    // 사진 정보를 읽는 동안은 저장 버튼이 잠겨 Enter도 저장하지 못한다. 저장할 수 있는 때에 눌러야 막는지 알 수 있다
    await expect(getSubmitButton(page)).toBeEnabled();
    const title = createTestName("E2E Enter 기록", testInfo);
    const titleField = page.locator("#title").locator("visible=true");
    const placeNameField = page.getByRole("textbox", { name: "장소 이름 (모음 1) (선택 · 비우면 동네 이름)" }).locator("visible=true");
    await titleField.fill(title);
    await placeNameField.fill("골목 끝 카페");
    const saves = collectSaveRequests(page);

    // Act + Assert
    for (const field of [titleField, placeNameField]) await pressEnterAndExpectBlur(field);

    // Assert
    await expect(page).toHaveURL(/\/dates\/new$/);
    await expect(titleField).toHaveValue(title);
    await expect(titleField).toBeEnabled();
    await expect(getSubmitButton(page)).toBeEnabled();
    await expect(page.locator("main form").getByText(FIX_FIELDS_NOTICE)).toBeHidden();
    expect(saves).toEqual([]);
  });
});
