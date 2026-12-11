import { EVENT_MEMO_MAX_LENGTH, EVENT_TITLE_MAX_LENGTH } from "@/lib/events/form";
import { getSubmitButton } from "./support/actions";
import { expect, openScreen, test } from "./support/test";

// 일정 제목·메모에도 기록·하고 싶은 것처럼 글자 수를 보여, 한도를 넘었는지 저장하기 전에 안다(#602).
// 제목은 글만큼 늘어나는 칸이라 긴 제목도 뒷부분이 잘리지 않는다. 일정 제목은 한 줄 글이라 줄 바꿈은 넣지 않는다

/** 띄어쓰기까지 세는 메모(8자) */
const MEMO = "메모 일곱 글자";
/** 두 기기 폭에서 두 줄 넘게 꺾이는 제목(100자 안) */
const LONG_TITLE = "성수동에 새로 생긴 전시를 보고 근처 골목 끝 카페에서 케이크를 먹은 뒤 한강까지 걸어가기";

test.describe("일정 폼의 제목·메모", () => {
  test.beforeEach(async ({ page }) => {
    await openScreen(page, "/events/new", page.locator("#event-title").locator("visible=true"));
  });

  test("빈 폼에서 제목·메모 글자 수가 0부터 보이고 칸이 그 글자 수를 함께 읽는다", async ({ page }) => {
    // Assert
    await expect(page.locator("#event-title-count")).toHaveText(`0/${EVENT_TITLE_MAX_LENGTH}`);
    await expect(page.locator("#event-memo-count")).toHaveText(`0/${EVENT_MEMO_MAX_LENGTH.toLocaleString("ko-KR")}`);
    await expect(page.locator("#event-title").locator("visible=true")).toHaveAccessibleDescription(`0/${EVENT_TITLE_MAX_LENGTH}`);
    await expect(page.locator("#event-memo").locator("visible=true")).toHaveAccessibleDescription(`0/${EVENT_MEMO_MAX_LENGTH.toLocaleString("ko-KR")}`);
  });

  test("긴 제목을 쓰면 칸이 글만큼 늘어나 뒷부분이 잘리지 않고 글자 수가 따라 바뀐다", async ({ page }) => {
    // Arrange
    const titleField = page.locator("#event-title").locator("visible=true");
    const emptyHeight = await titleField.evaluate((element) => element.clientHeight);

    // Act
    await titleField.fill(LONG_TITLE);
    await page.locator("#event-memo").locator("visible=true").fill(MEMO);

    // Assert: 칸 안에서 스크롤해야 보이는 줄이 없다
    await expect(page.locator("#event-title-count")).toHaveText(`${Array.from(LONG_TITLE).length}/${EVENT_TITLE_MAX_LENGTH}`);
    await expect(page.locator("#event-memo-count")).toHaveText(`${Array.from(MEMO).length}/${EVENT_MEMO_MAX_LENGTH.toLocaleString("ko-KR")}`);
    const { clientHeight, scrollHeight } = await titleField.evaluate((element) => ({ clientHeight: element.clientHeight, scrollHeight: element.scrollHeight }));
    expect(clientHeight).toBeGreaterThan(emptyHeight);
    expect(scrollHeight).toBeLessThanOrEqual(clientHeight);
  });

  test("제목이 한도를 넘으면 글자 수로 미리 보이고, 저장하면 칸 아래에 알린다", async ({ page }) => {
    // Arrange
    const titleField = page.locator("#event-title").locator("visible=true");
    const tooLong = "가".repeat(EVENT_TITLE_MAX_LENGTH + 1);

    // Act
    await titleField.fill(tooLong);

    // Assert: 저장하기 전에 넘친 것이 보인다
    await expect(page.locator("#event-title-count")).toHaveText(`${EVENT_TITLE_MAX_LENGTH + 1}/${EVENT_TITLE_MAX_LENGTH}`);

    // Act
    await getSubmitButton(page).tap();

    // Assert: 오류가 있어도 글자 수와 오류를 함께 읽는다(칸이 여럿인 폼, #559)
    await expect(titleField).toBeFocused();
    await expect(titleField).toHaveAccessibleDescription(`${EVENT_TITLE_MAX_LENGTH + 1}/${EVENT_TITLE_MAX_LENGTH} 제목은 ${EVENT_TITLE_MAX_LENGTH}자까지 적을 수 있어요.`);
  });

  test("제목에 줄 바꿈이 든 글이 들어오면 한 줄로 바꾼다", async ({ page }) => {
    // Arrange
    const titleField = page.locator("#event-title").locator("visible=true");

    // Act
    await titleField.fill("제주 여행\n우도 자전거");

    // Assert
    await expect(titleField).toHaveValue("제주 여행 우도 자전거");
  });

  test("제목 가운데에 줄 바꿈이 든 글을 붙여 넣으면 한 줄로 넣고 커서는 붙여 넣은 글 뒤에 둔다", async ({ page }) => {
    // Arrange: "제주 " 뒤에 커서를 둔다
    const titleField = page.locator("#event-title").locator("visible=true");
    await titleField.fill("제주 우도");
    await titleField.evaluate((element: HTMLTextAreaElement) => element.setSelectionRange(3, 3));

    // Act: 클립보드에서 붙여 넣는다
    await titleField.evaluate((element) => {
      const data = new DataTransfer();
      data.setData("text/plain", "여행\n자전거 ");
      element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    });

    // Assert
    await expect(titleField).toHaveValue("제주 여행 자전거 우도");
    expect(await titleField.evaluate((element: HTMLTextAreaElement) => element.selectionStart)).toBe("제주 여행 자전거 ".length);
  });
});
