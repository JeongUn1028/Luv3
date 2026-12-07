import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { countChars } from "@/lib/form";
import { TODO_CONTENT_MAX_LENGTH } from "@/lib/todos/form";
import { TODOS_PATH } from "@/lib/todos/list";
import { getSubmitButton } from "./support/actions";
import { createTestName } from "./support/names";
import { createDisposableTodo, deleteTodosByContent } from "./support/seed";
import { expect, openScreen, test } from "./support/test";

// 하고 싶은 것 칸은 내용만큼 늘어나는 여러 줄 칸이고 글자 수를 보여 준다. 줄 바꿈 키는 줄을 바꾼다(#552)

const getContentField = (page: Page): Locator => page.locator("#todo-content").locator("visible=true");

const getListLink = (page: Page, firstLine: string): Locator => page.locator("main li a").filter({ hasText: firstLine }).locator("visible=true");

/** 칸이 내용을 모두 보여 주는지. 칸 안에서 스크롤돼야 보이는 줄이 있으면 false다 */
const isWholeContentShown = (field: Locator): Promise<boolean> => field.evaluate((element) => element.scrollHeight <= element.clientHeight + 1);

/** 첫 줄(테스트 이름)에 줄을 이어 앞뒤 공백 없이 딱 100자가 되는 내용 */
const toFullContent = (firstLine: string): string => {
  const head = `${firstLine}\n해안도로 자전거로 성산일출봉 해돋이 보기\n`;
  return `${head}${"가".repeat(TODO_CONTENT_MAX_LENGTH - countChars(head))}`;
};

test.describe("하고 싶은 것 여러 줄 칸", () => {
  test("줄 바꿈 키를 누르면 저장하지 않고 줄을 바꾸며, 100자 내용이 칸에 모두 보이고 글자 수가 맞는다", async ({ page }, testInfo) => {
    // Arrange
    const firstLine = createTestName("E2E 여러 줄", testInfo);
    const content = toFullContent(firstLine);
    const [, ...restLines] = content.split("\n");
    const field = getContentField(page);
    await openScreen(page, `${TODOS_PATH}/new`, field);

    try {
      // Act: 줄마다 줄 바꿈 키로 넘어가며 적는다
      await field.fill(firstLine);
      for (const line of restLines) {
        await field.press("Enter");
        await page.keyboard.insertText(line);
      }

      // Assert: 저장되지 않고 폼에 남아, 줄이 나뉜 내용이 칸에 모두 보이고 글자 수가 맞는다
      await expect(page).toHaveURL(new RegExp(`${TODOS_PATH}/new$`));
      await expect(field).toHaveValue(content);
      await expect(field).toHaveAccessibleDescription(`${TODO_CONTENT_MAX_LENGTH}/${TODO_CONTENT_MAX_LENGTH}`);
      expect(await isWholeContentShown(field)).toBe(true);

      // Act
      await getSubmitButton(page).tap();

      // Assert: 목록에도 줄이 나뉘어 보인다
      await page.waitForURL(`**${TODOS_PATH}`);
      const link = getListLink(page, firstLine);
      await expect(link).toBeVisible();
      await expect.poll(() => link.innerText()).toBe(content);
    } finally {
      await deleteTodosByContent(content);
    }
  });

  test("고치기 화면을 열면 여러 줄 100자 내용이 잘리지 않고 모두 보인다", async ({ page }, testInfo) => {
    // Arrange
    const id = randomUUID();
    const content = toFullContent(createTestName("E2E 여러 줄 고치기", testInfo));
    const deleteTodo = await createDisposableTodo({ id, content });
    const field = getContentField(page);

    try {
      // Act
      await openScreen(page, `${TODOS_PATH}/${id}/edit`, field);

      // Assert
      await expect(field).toHaveValue(content);
      await expect(field).toHaveAccessibleDescription(`${TODO_CONTENT_MAX_LENGTH}/${TODO_CONTENT_MAX_LENGTH}`);
      expect(await isWholeContentShown(field)).toBe(true);
    } finally {
      await deleteTodo();
    }
  });
});
