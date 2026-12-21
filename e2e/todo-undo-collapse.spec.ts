import { randomInt, randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { HOME_PATH } from "@/lib/auth/paths";
import { TODOS_PATH } from "@/lib/todos/list";
import { getTab } from "./support/actions";
import { createTestName } from "./support/names";
import { createDisposableTodo, isTodoCompleted } from "./support/seed";
import { expect, getScrollArea, openScreen, test } from "./support/test";
import { getDoneToggle } from "./support/todos";

// 하고 싶은 것 완료 되돌리기와 완료 구역 접기(#599). 탭 보기의 되돌리기는 todo-list-view.spec.ts에 있다

/** 나란히 도는 테스트의 항목이 사이에 끼지 않게 아주 큰 값에서 이어진 순서 값을 고른다 */
const pickAdjacentSortOrders = (): [number, number, number] => {
  const first = 4_000_000_000_000 + randomInt(1_000_000_000) * 3;
  return [first, first + 1, first + 2];
};

const getMain = (page: Page): Locator => page.locator("main").locator("visible=true");
const getOpenList = (page: Page): Locator => getMain(page).getByRole("list", { name: "아직", exact: true });
const getDoneList = (page: Page): Locator => getMain(page).getByRole("list", { name: "완료", exact: true });
const getCheckbox = (page: Page, content: string): Locator => page.getByRole("checkbox", { name: `${content} 완료` }).locator("visible=true");
const getUndoNotice = (page: Page): Locator => getMain(page).getByRole("status").filter({ hasText: "완료로 옮겼어요" });
const getUndoButton = (page: Page): Locator => getUndoNotice(page).getByRole("button", { name: "되돌리기", exact: true });

/** 하지 않은 목록에서 `contents`가 보이는 차례(다른 테스트 항목은 뺀다) */
const readOrder = async (page: Page, contents: string[]): Promise<string[]> =>
  (await getOpenList(page).getByRole("link").allTextContents()).filter((text) => contents.includes(text));

test.describe("완료 되돌리기", () => {
  test("체크하면 하단 탭 바로 위에 안내가 뜨고, 되돌리기를 누르면 원래 자리로 돌아와 저장된다", async ({ page }, testInfo) => {
    // Arrange
    const names = ["위", "가운데", "아래"].map((position) => createTestName(`E2E 되돌리기 ${position}`, testInfo));
    const [, middle] = names as [string, string, string];
    const middleId = randomUUID();
    const sortOrders = pickAdjacentSortOrders();
    const deletes = await Promise.all(
      names.map((content, index) => createDisposableTodo({ id: content === middle ? middleId : randomUUID(), content, sortOrder: sortOrders[index] })),
    );
    try {
      await openScreen(page, TODOS_PATH, page.getByRole("link", { name: middle, exact: true }));

      // Act
      await getCheckbox(page, middle).tap();

      // Assert: 안내가 하단 탭을 가리지 않고 바로 위에 붙는다
      await expect(getOpenList(page).getByRole("link", { name: middle, exact: true })).toHaveCount(0);
      await expect(getUndoButton(page)).toBeInViewport({ ratio: 1 });
      await expect.poll(() => isTodoCompleted(middleId)).toBe(true);
      const [button, tabs] = [await getUndoButton(page).boundingBox(), await getTab(page, TODOS_PATH).boundingBox()];
      const gap = (tabs?.y ?? 0) - ((button?.y ?? 0) + (button?.height ?? 0));
      expect(gap).toBeGreaterThan(0);
      expect(gap).toBeLessThan(40);

      // Act
      await getUndoButton(page).tap();

      // Assert
      await expect(getUndoNotice(page)).toHaveCount(0);
      await expect(getCheckbox(page, middle)).not.toBeChecked();
      await expect.poll(() => readOrder(page, names)).toEqual(names);
      await expect.poll(() => isTodoCompleted(middleId)).toBe(false);
    } finally {
      await Promise.all(deletes.map((remove) => remove()));
    }
  });

  test("안내는 몇 초 뒤 저절로 사라지고, 다른 탭에 다녀와도 남아 있지 않다", async ({ page }, testInfo) => {
    // Arrange
    const names = ["먼저", "나중"].map((order) => createTestName(`E2E 안내 ${order}`, testInfo)) as [string, string];
    const deletes = await Promise.all(names.map((content) => createDisposableTodo({ id: randomUUID(), content })));
    try {
      await openScreen(page, TODOS_PATH, page.getByRole("link", { name: names[1], exact: true }));

      // Act
      await getCheckbox(page, names[0]).tap();

      // Assert
      await expect(getUndoButton(page)).toBeVisible();
      await expect(getUndoNotice(page)).toHaveCount(0, { timeout: 8_000 });

      // Act
      await getCheckbox(page, names[1]).tap();
      await expect(getUndoButton(page)).toBeVisible();
      await getTab(page, HOME_PATH).tap();
      await page.locator(`nav a[href="${HOME_PATH}"][aria-current="page"]`).locator("visible=true").waitFor();
      await getTab(page, TODOS_PATH).tap();

      // Assert
      await expect(getDoneToggle(page)).toBeVisible();
      await expect(getUndoNotice(page)).toHaveCount(0);
    } finally {
      await Promise.all(deletes.map((remove) => remove()));
    }
  });

  test("저장하지 못하면 안내가 사라지고 하지 않은 항목으로 돌아온다", async ({ page }, testInfo) => {
    // Arrange
    const content = createTestName("E2E 완료 저장 실패", testInfo);
    const remove = await createDisposableTodo({ id: randomUUID(), content });
    try {
      await openScreen(page, TODOS_PATH, page.getByRole("link", { name: content, exact: true }));
      await page.route("**/rest/v1/todos*", (route) => (route.request().method() === "PATCH" ? route.fulfill({ status: 500, body: "{}" }) : route.fallback()));

      // Act
      await getCheckbox(page, content).tap();

      // Assert
      await expect(getMain(page).getByRole("alert").filter({ hasText: "저장하지 못했어요" })).toBeVisible();
      await expect(getUndoNotice(page)).toHaveCount(0);
      await expect(getCheckbox(page, content)).not.toBeChecked();
    } finally {
      await remove();
    }
  });

  test("키보드로 완료한 것을 저장하지 못해 항목이 돌아오면 초점도 그 항목의 체크로 돌아온다", async ({ page }, testInfo) => {
    // Arrange: 접힌 완료 구역이 있어야 초점이 잠깐 '보기'로 간다
    const names = ["실패할 것", "이미 완료"].map((role) => createTestName(`E2E 실패 초점 ${role}`, testInfo)) as [string, string];
    const deletes = await Promise.all([
      createDisposableTodo({ id: randomUUID(), content: names[0] }),
      createDisposableTodo({ id: randomUUID(), content: names[1], completedAt: new Date().toISOString() }),
    ]);
    try {
      await openScreen(page, TODOS_PATH, page.getByRole("link", { name: names[0], exact: true }));
      await page.route("**/rest/v1/todos*", (route) => (route.request().method() === "PATCH" ? route.fulfill({ status: 500, body: "{}" }) : route.fallback()));

      // Act
      await getCheckbox(page, names[0]).focus();
      await page.keyboard.press("Space");
      await expect(getDoneToggle(page)).toBeFocused();

      // Assert
      await expect(getCheckbox(page, names[0])).not.toBeChecked();
      await expect(getCheckbox(page, names[0])).toBeFocused();
    } finally {
      await Promise.all(deletes.map((remove) => remove()));
    }
  });

  test("긴 목록을 맨 아래까지 내려도 안내가 완료 구역의 보기 버튼과 펼친 줄을 덮지 않는다", async ({ page }, testInfo) => {
    // Arrange
    const opens = Array.from({ length: 12 }, (_, index) => createTestName(`E2E 긴 목록 ${index + 1}`, testInfo));
    const dones = Array.from({ length: 3 }, (_, index) => createTestName(`E2E 긴 목록 완료 ${index + 1}`, testInfo));
    const deletes = await Promise.all([
      ...opens.map((content) => createDisposableTodo({ id: randomUUID(), content })),
      ...dones.map((content) => createDisposableTodo({ id: randomUUID(), content, completedAt: new Date().toISOString() })),
    ]);
    try {
      await openScreen(page, TODOS_PATH, page.getByRole("link", { name: opens[0], exact: true }));
      await getScrollArea(page).evaluate((element) => element.scrollTo({ top: element.scrollHeight }));
      const getTop = async (target: Locator): Promise<number> => (await target.boundingBox())?.y ?? 0;
      const getBottom = async (target: Locator): Promise<number> => {
        const box = await target.boundingBox();
        return (box?.y ?? 0) + (box?.height ?? 0);
      };

      // Act
      await getCheckbox(page, opens[5] ?? "").tap();
      await expect(getUndoButton(page)).toBeVisible();
      await getScrollArea(page).evaluate((element) => element.scrollTo({ top: element.scrollHeight }));

      // Assert
      expect(await getBottom(getDoneToggle(page))).toBeLessThanOrEqual(await getTop(getUndoButton(page)));

      // Act
      await getDoneToggle(page).tap();

      // Assert: 펼친 첫 세 줄이 안내 위에 다 보인다
      await expect(getDoneToggle(page)).toHaveAttribute("aria-expanded", "true");
      const thirdRow = getDoneList(page).getByRole("listitem").nth(2);
      await expect.poll(async () => (await getBottom(thirdRow)) <= (await getTop(getUndoButton(page)))).toBe(true);
    } finally {
      await Promise.all(deletes.map((remove) => remove()));
    }
  });

  test("키보드로 되돌리기에 머무는 동안은 안내가 사라지지 않고, 누르면 그 항목의 체크로 초점이 간다", async ({ page }, testInfo) => {
    // Arrange
    const content = createTestName("E2E 되돌리기 초점", testInfo);
    const remove = await createDisposableTodo({ id: randomUUID(), content });
    try {
      await openScreen(page, TODOS_PATH, page.getByRole("link", { name: content, exact: true }));
      await getCheckbox(page, content).tap();

      // Act
      await getUndoButton(page).focus();
      await page.waitForTimeout(6_000);
      await expect(getUndoButton(page)).toBeFocused();
      await page.keyboard.press("Enter");

      // Assert
      await expect(getCheckbox(page, content)).not.toBeChecked();
      await expect(getCheckbox(page, content)).toBeFocused();
    } finally {
      await remove();
    }
  });

  test("안내가 떠 있을 때 일정 잡기를 시작하면 고르기 버튼을 가리지 않게 안내를 닫는다", async ({ page }, testInfo) => {
    // Arrange
    const names = ["완료할 것", "남을 것"].map((role) => createTestName(`E2E 고르기 전 ${role}`, testInfo)) as [string, string];
    const deletes = await Promise.all(names.map((content) => createDisposableTodo({ id: randomUUID(), content })));
    try {
      await openScreen(page, TODOS_PATH, page.getByRole("link", { name: names[1], exact: true }));
      await getCheckbox(page, names[0]).tap();
      await expect(getUndoButton(page)).toBeVisible();

      // Act
      await getMain(page).getByRole("button", { name: "일정 잡기", exact: true }).tap();

      // Assert
      await expect(getMain(page).getByRole("button", { name: "잡을 것을 골라 주세요" })).toBeVisible();
      await expect(getUndoNotice(page)).toHaveCount(0);
    } finally {
      await Promise.all(deletes.map((remove) => remove()));
    }
  });
});

test.describe("완료 구역 접기", () => {
  test("완료 구역은 접힌 채 열리고, 제목 줄을 누르면 펼쳐지며, 다른 탭에 다녀오면 다시 접혀 있다", async ({ page }, testInfo) => {
    // Arrange
    const [done, open] = [createTestName("E2E 접힌 완료", testInfo), createTestName("E2E 접힌 완료 옆", testInfo)];
    const deletes = await Promise.all([
      createDisposableTodo({ id: randomUUID(), content: done, completedAt: new Date().toISOString() }),
      createDisposableTodo({ id: randomUUID(), content: open }),
    ]);
    try {
      // Act
      await openScreen(page, TODOS_PATH, page.getByRole("link", { name: open, exact: true }));

      // Assert
      await expect(getDoneToggle(page)).toHaveAttribute("aria-expanded", "false");
      await expect(getDoneList(page)).toHaveCount(0);

      // Act
      await getDoneToggle(page).tap();

      // Assert
      await expect(getDoneToggle(page)).toHaveAttribute("aria-expanded", "true");
      await expect(getDoneList(page).getByRole("link", { name: done, exact: true })).toBeVisible();

      // Act
      await getTab(page, HOME_PATH).tap();
      await page.locator(`nav a[href="${HOME_PATH}"][aria-current="page"]`).locator("visible=true").waitFor();
      await getTab(page, TODOS_PATH).tap();

      // Assert
      await expect(getDoneToggle(page)).toHaveAttribute("aria-expanded", "false");
      await expect(getDoneList(page)).toHaveCount(0);
    } finally {
      await Promise.all(deletes.map((remove) => remove()));
    }
  });

  test("알림에서 완료한 항목을 가리켜 오면 완료 구역이 펼쳐져 그 줄을 보여 주고, 다시 접을 수 있다", async ({ page }, testInfo) => {
    // Arrange
    const id = randomUUID();
    const content = createTestName("E2E 가리킨 완료", testInfo);
    const remove = await createDisposableTodo({ id, content, completedAt: new Date().toISOString() });
    try {
      // Act
      await openScreen(page, `${TODOS_PATH}#todo-${id}`, getMain(page).getByRole("link", { name: content, exact: true }));

      // Assert
      await expect(getDoneList(page).getByRole("link", { name: content, exact: true })).toBeInViewport();

      // Act: 표시가 끝나기 전에 접어도 다시 펼쳐지지 않는다
      await getDoneToggle(page).tap();

      // Assert
      await expect(getDoneToggle(page)).toHaveAttribute("aria-expanded", "false");
      await expect(getDoneList(page)).toHaveCount(0);
    } finally {
      await remove();
    }
  });
});
