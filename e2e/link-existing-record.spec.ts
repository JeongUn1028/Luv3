import { randomUUID } from "node:crypto";
import type { Locator, Page, TestInfo } from "@playwright/test";
import { TODOS_PATH } from "@/lib/todos/list";
import { getCalendarEventRow, isScreenRequest } from "./support/actions";
import { MODAL_OPEN_GUARD_WAIT_MS } from "./support/constants";
import { createDisposableEvent, createDisposableRecord, createDisposableTodo, linkTodoEvent } from "./support/seed";
import { expect, openScreen, test } from "./support/test";
import { getDoneToggle } from "./support/todos";
import { createTestName } from "./support/names";

// 다른 테스트가 쓰지 않는 지난 달. 기기마다 달을 나눠 두 기기가 함께 돌아도 서로의 기록이 후보로 섞이지 않는다
const getMonth = (testInfo: TestInfo): string => (testInfo.project.name === "iphone-17" ? "2019-06" : "2019-05");
const openDay = (page: Page, date: string, ready: Locator): Promise<void> =>
  openScreen(page, `/calendar?month=${date.slice(0, 7)}&date=${date}`, ready);
const getLeaveLink = (page: Page, title: string): Locator =>
  page.getByRole("link", { name: `${title} 기록 남기기`, exact: true }).locator("visible=true");
const getViewLink = (page: Page, title: string): Locator =>
  page.getByRole("link", { name: `${title} 기록 보기`, exact: true }).locator("visible=true");
// 기록 줄의 이름은 "기록 {제목} {작성자}"다
const getRecordRow = (page: Page, title: string): Locator =>
  page.getByRole("link", { name: new RegExp(`^기록 ${title}( |$)`) }).locator("visible=true");
const getDialog = (page: Page): Locator => page.getByRole("dialog").locator("visible=true");

/**
 * 화면을 새로 받는 요청을 붙든다. 잇기·끊기가 새 화면을 기다리지 않고 결과를 먼저 보여 주는지 본다(#346).
 * 돌려준 함수로 풀고, 그 뒤 새 화면 응답이 올 때까지 기다린다. 실패해도 남은 요청이 멈추지 않게 finally에서 한 번 더 부른다
 */
const holdScreenRefresh = async (page: Page, pathname: string): Promise<() => Promise<void>> => {
  let open = (): void => undefined;
  const released = new Promise<void>((resolve) => {
    open = resolve;
  });
  let isReleased = false;
  const release = async (): Promise<void> => {
    if (isReleased) return;
    isReleased = true;
    const refreshed = page.waitForResponse((response) => isScreenRequest(response.request(), pathname));
    open();
    await refreshed;
  };
  await page.route(
    (url) => url.pathname === pathname,
    async (route) => {
      if (route.request().method() === "GET" && isScreenRequest(route.request(), pathname)) await released;
      await route.fallback();
    },
  );
  return release;
};

// 고르면 바로 잇는 창은 두 번 누르기를 막으려고 열린 직후 잠깐 누름을 받지 않으므로 그 시간을 기다린다
const openChooser = async (page: Page, trigger: Locator): Promise<void> => {
  await trigger.click();
  await getDialog(page).waitFor();
  await page.waitForTimeout(MODAL_OPEN_GUARD_WAIT_MS);
};

test.describe("이미 쓴 기록을 일정에 잇기", () => {
  test("일정의 기록 남기기에서 그날 쓴 기록을 고르면 캘린더가 일정 줄 하나로 바뀌고 기록 보기가 그 기록을 연다", async ({ page }, testInfo) => {
    // Arrange: 기록 탭에서 바로 쓴 기록이라 일정과 이어지지 않았다
    const date = `${getMonth(testInfo)}-04`;
    const eventId = randomUUID();
    const recordId = randomUUID();
    const title = createTestName("E2E 잇기 일정", testInfo);
    const recordTitle = createTestName("E2E 잇기 기록", testInfo);
    const deleteEvent = await createDisposableEvent({ id: eventId, title, date });
    const deleteRecord = await createDisposableRecord({ id: recordId, title: recordTitle, date });

    try {
      await openDay(page, date, getLeaveLink(page, title));
      await expect(getRecordRow(page, recordTitle)).toBeVisible();

      // Act
      await openChooser(page, getLeaveLink(page, title));
      await expect(getDialog(page)).toContainText("기록을 어떻게 남길까요?");
      await getDialog(page).getByRole("button", { name: `${recordTitle} 기록과 잇기` }).click();

      // Assert
      await expect(getViewLink(page, title)).toHaveAttribute("href", `/dates/${recordId}`);
      await expect(getRecordRow(page, recordTitle)).toHaveCount(0);
      await expect(getDialog(page)).toHaveCount(0);
      await getViewLink(page, title).click();
      await page.waitForURL(`**/dates/${recordId}`);
    } finally {
      await deleteRecord();
      await deleteEvent();
    }
  });

  test("일정 고치기 화면에서 기록을 이어도 고치던 내용은 그대로 두고 버튼이 기록 보기가 된다", async ({ page }, testInfo) => {
    // Arrange
    const date = `${getMonth(testInfo)}-07`;
    const eventId = randomUUID();
    const recordId = randomUUID();
    const title = createTestName("E2E 고치기 잇기 일정", testInfo);
    const recordTitle = createTestName("E2E 고치기 잇기 기록", testInfo);
    const deleteEvent = await createDisposableEvent({ id: eventId, title, date });
    const deleteRecord = await createDisposableRecord({ id: recordId, title: recordTitle, date });
    const titleField = page.locator("#event-title").locator("visible=true");
    const leaveLink = page.getByRole("link", { name: "기록 남기기", exact: true }).locator("visible=true");

    try {
      await openScreen(page, `/events/${eventId}/edit`, leaveLink);
      await titleField.fill(`${title} 고치는 중`);

      // Act
      await openChooser(page, leaveLink);
      await getDialog(page).getByRole("button", { name: `${recordTitle} 기록과 잇기` }).click();

      // Assert
      await expect(page.getByRole("link", { name: "기록 보기", exact: true }).locator("visible=true")).toHaveAttribute("href", `/dates/${recordId}`);
      await expect(titleField).toHaveValue(`${title} 고치는 중`);
    } finally {
      await deleteRecord();
      await deleteEvent();
    }
  });

  test("일정 고치기 화면에서 기록을 이은 뒤 돌아간 캘린더와 하고 싶은 것 탭은 받아 둔 옛 화면을 보여 주지 않는다(#509)", async ({ page }, testInfo) => {
    // Arrange: 지난 일정에 하고 싶은 것이 이어져 있어 목록이 "다녀오셨나요?"를 묻는다. 기록을 이으면 그 하고 싶은 것이 완료된다(#473)
    const date = `${getMonth(testInfo)}-10`;
    const eventId = randomUUID();
    const recordId = randomUUID();
    const todoId = randomUUID();
    const title = createTestName("E2E 고치기 잇기 탭", testInfo);
    const recordTitle = createTestName("E2E 고치기 잇기 탭 기록", testInfo);
    const deleteEvent = await createDisposableEvent({ id: eventId, title, date });
    const deleteRecord = await createDisposableRecord({ id: recordId, title: recordTitle, date });
    const deleteTodo = await createDisposableTodo({ id: todoId, content: title });
    const getMain = (): Locator => page.locator("main").locator("visible=true");
    const getTodoRow = (): Locator => getMain().locator("li").filter({ hasText: title });
    const ask = getMain().getByRole("group", { name: `${title}, 다녀오셨나요? 완료로 옮길까요?` });

    try {
      await linkTodoEvent(todoId, eventId);
      await openScreen(page, TODOS_PATH, ask);
      // 하고 싶은 것 → 고치기 → 일정 보기(캘린더의 그날) → 읽기 창 → 일정 고치기. 탭 화면 둘을 받아 둔 채 고치기 화면에 간다
      await getTodoRow().getByRole("link", { name: new RegExp(title) }).first().tap();
      await getMain().getByRole("link", { name: "일정 보기" }).tap();
      await getCalendarEventRow(page, title).tap();
      await page.getByRole("dialog").getByRole("link", { name: "고치기", exact: true }).tap();
      const leaveLink = getMain().getByRole("link", { name: "기록 남기기", exact: true });
      await leaveLink.waitFor();

      // Act: 고치기 화면에서 이미 쓴 기록을 잇고, 30초가 지나기 전에 캘린더·하고 싶은 것 탭으로 돌아간다
      await openChooser(page, leaveLink);
      await getDialog(page).getByRole("button", { name: `${recordTitle} 기록과 잇기` }).click();
      await expect(getMain().getByRole("link", { name: "기록 보기", exact: true })).toBeVisible();
      await getMain().getByRole("link", { name: "뒤로" }).tap();

      // Assert: 캘린더는 "기록 남기기" 대신 "기록 보기", 하고 싶은 것은 완료로 옮겨 묻지 않는다
      await expect(getViewLink(page, title)).toBeVisible();
      await expect(getLeaveLink(page, title)).toHaveCount(0);
      await page.getByRole("link", { name: "하고 싶은 것", exact: true }).locator("visible=true").tap();
      await page.waitForURL(`**${TODOS_PATH}`);
      // 완료 구역은 접혀 있어 펼쳐서 본다(#599)
      await getDoneToggle(page).tap();
      await expect(getMain().getByRole("link", { name: `${title} 기록 보기` })).toBeVisible();
      await expect(ask).toHaveCount(0);
    } finally {
      await deleteTodo();
      await deleteRecord();
      await deleteEvent();
    }
  });

  test("잇는 동안에는 창 바깥을 눌러도 닫히지 않고, 이으면 새 화면을 기다리지 않고 닫히며 기록 보기가 된다", async ({ page }, testInfo) => {
    // Arrange: 느린 연결에서 잇기 응답이 늦게 오는 경우다
    const date = `${getMonth(testInfo)}-25`;
    const recordId = randomUUID();
    const title = createTestName("E2E 잇는 중 일정", testInfo);
    const recordTitle = createTestName("E2E 잇는 중 기록", testInfo);
    const deleteEvent = await createDisposableEvent({ id: randomUUID(), title, date });
    const deleteRecord = await createDisposableRecord({ id: recordId, title: recordTitle, date });
    let releaseLink = (): void => undefined;
    let releaseRefresh = async (): Promise<void> => undefined;
    const linkHeld = new Promise<void>((resolve) => {
      releaseLink = resolve;
    });
    await page.route("**/rest/v1/rpc/link_date_record", async (route) => {
      await linkHeld;
      await route.continue();
    });

    try {
      await openDay(page, date, getLeaveLink(page, title));
      await openChooser(page, getLeaveLink(page, title));
      await getDialog(page).getByRole("button", { name: `${recordTitle} 기록과 잇기` }).click();

      // Act
      await page.mouse.click(4, 4);

      // Assert
      await expect(getDialog(page)).toContainText("잇는 중…");

      // Act: 이은 뒤 새 화면은 붙들어 둔다
      releaseRefresh = await holdScreenRefresh(page, "/calendar");
      releaseLink();

      // Assert: 새 화면이 오기 전에 창이 닫히고 버튼이 기록 보기가 된다
      await expect(getDialog(page)).toHaveCount(0);
      await expect(getViewLink(page, title)).toHaveAttribute("href", `/dates/${recordId}`);
      await expect(getLeaveLink(page, title)).toHaveCount(0);
      await releaseRefresh();
      // 새 화면이 오면 이어진 기록 줄은 일정 줄에 합쳐진다
      await expect(getRecordRow(page, recordTitle)).toHaveCount(0);
    } finally {
      releaseLink();
      await releaseRefresh();
      await deleteRecord();
      await deleteEvent();
    }
  });

  test("그날 이을 기록이 없으면 기록 남기기가 바로 작성 화면을 연다", async ({ page }, testInfo) => {
    // Arrange: 다른 날의 기록은 후보가 아니다
    const month = getMonth(testInfo);
    const title = createTestName("E2E 잇기 없음", testInfo);
    const deleteEvent = await createDisposableEvent({ id: randomUUID(), title, date: `${month}-11` });
    const deleteRecord = await createDisposableRecord({ id: randomUUID(), title: `${title} 다른 날`, date: `${month}-12` });

    try {
      await openDay(page, `${month}-11`, getLeaveLink(page, title));

      // Act
      await getLeaveLink(page, title).click();

      // Assert
      await page.waitForURL("**/dates/new?**");
      await expect(page.locator("#title").locator("visible=true")).toHaveValue(title);
    } finally {
      await deleteRecord();
      await deleteEvent();
    }
  });

  test("기록 상세에서 잇기·끊기는 새 화면을 기다리지 않고 창을 닫고 결과를 먼저 보여 준다", async ({ page }, testInfo) => {
    // Arrange
    const date = `${getMonth(testInfo)}-21`;
    const eventId = randomUUID();
    const recordId = randomUUID();
    const title = createTestName("E2E 바로 잇기 일정", testInfo);
    const recordTitle = createTestName("E2E 바로 잇기 기록", testInfo);
    const deleteEvent = await createDisposableEvent({ id: eventId, title, date });
    const deleteRecord = await createDisposableRecord({ id: recordId, title: recordTitle, date });
    const linkButton = page.getByRole("button", { name: "일정과 잇기", exact: true }).locator("visible=true");
    const unlinkButton = page.getByRole("button", { name: "연결 끊기", exact: true }).locator("visible=true");
    const eventLink = page.locator("main").getByRole("link", { name: title, exact: true }).locator("visible=true");
    let releaseRefresh = async (): Promise<void> => undefined;

    try {
      await openScreen(page, `/dates/${recordId}`, linkButton);
      releaseRefresh = await holdScreenRefresh(page, `/dates/${recordId}`);

      // Act: 잇기
      await openChooser(page, linkButton);
      await getDialog(page).getByRole("button", { name: `${title} 일정과 잇기` }).click();

      // Assert: 새 화면이 오기 전에 이어진 일정 줄이 나온다
      await expect(getDialog(page)).toHaveCount(0);
      await expect(eventLink).toHaveAttribute("href", `/events/${eventId}/edit`);
      await expect(unlinkButton).toBeVisible();
      await expect(linkButton).toHaveCount(0);

      // Act: 끊기
      await unlinkButton.click();
      await getDialog(page).getByRole("button", { name: "연결 끊기" }).click();

      // Assert: 새 화면이 오기 전에 줄이 사라지고 잇기 버튼이 돌아온다
      await expect(getDialog(page)).toHaveCount(0);
      await expect(eventLink).toHaveCount(0);
      await expect(linkButton).toBeVisible();

      // Assert: 새 화면이 온 뒤에도 서버가 그린 잇기 버튼이 있고 이어진 줄은 없다
      await releaseRefresh();
      await expect(linkButton).toBeVisible();
      await expect(unlinkButton).toHaveCount(0);
    } finally {
      await releaseRefresh();
      await deleteRecord();
      await deleteEvent();
    }
  });

  // 이은 직후 연 끊기 창이 뒤늦게 온 새 화면 때문에 사라지면 안 된다(#537). 새 화면을 붙잡아 순서를 정한다
  test("기록 상세에서 이은 직후 연 끊기 창은 새 화면이 와도 열린 채 남고, 끊을 수 있다", async ({ page }, testInfo) => {
    // Arrange
    const date = `${getMonth(testInfo)}-12`;
    const recordId = randomUUID();
    const title = createTestName("E2E 끊기 창 일정", testInfo);
    const recordTitle = createTestName("E2E 끊기 창 기록", testInfo);
    const deleteEvent = await createDisposableEvent({ id: randomUUID(), title, date });
    const deleteRecord = await createDisposableRecord({ id: recordId, title: recordTitle, date });
    const linkButton = page.getByRole("button", { name: "일정과 잇기", exact: true }).locator("visible=true");
    const unlinkButton = page.getByRole("button", { name: "연결 끊기", exact: true }).locator("visible=true");
    let releaseRefresh = async (): Promise<void> => undefined;

    try {
      await openScreen(page, `/dates/${recordId}`, linkButton);
      releaseRefresh = await holdScreenRefresh(page, `/dates/${recordId}`);
      await openChooser(page, linkButton);
      await getDialog(page).getByRole("button", { name: `${title} 일정과 잇기` }).click();
      await unlinkButton.click();
      await expect(getDialog(page)).toBeVisible();

      // Act: 잇기 뒤의 새 화면이 끊기 창을 연 뒤에 온다
      await releaseRefresh();

      // Assert
      await expect(getDialog(page)).toBeVisible();
      await getDialog(page).getByRole("button", { name: "연결 끊기" }).click();
      await expect(getDialog(page)).toHaveCount(0);
      await expect(unlinkButton).toHaveCount(0);
      await expect(linkButton).toBeVisible();
    } finally {
      await releaseRefresh();
      await deleteRecord();
      await deleteEvent();
    }
  });

  // 잇기 뒤의 새 화면이 끊은 뒤에 늦게 오면, 이미 끊은 줄을 잠깐이라도 다시 그리면 안 된다
  test("기록 상세에서 이은 뒤 바로 끊으면, 늦게 온 잇기 뒤의 새 화면이 끊은 줄을 다시 그리지 않는다", async ({ page }, testInfo) => {
    // Arrange
    const date = `${getMonth(testInfo)}-13`;
    const recordId = randomUUID();
    const title = createTestName("E2E 늦은 화면 일정", testInfo);
    const recordTitle = createTestName("E2E 늦은 화면 기록", testInfo);
    const deleteEvent = await createDisposableEvent({ id: randomUUID(), title, date });
    const deleteRecord = await createDisposableRecord({ id: recordId, title: recordTitle, date });
    const linkButton = page.getByRole("button", { name: "일정과 잇기", exact: true }).locator("visible=true");
    const unlinkButton = page.getByRole("button", { name: "연결 끊기", exact: true }).locator("visible=true");
    let releaseRefresh = async (): Promise<void> => undefined;

    try {
      await openScreen(page, `/dates/${recordId}`, linkButton);
      releaseRefresh = await holdScreenRefresh(page, `/dates/${recordId}`);
      await openChooser(page, linkButton);
      await getDialog(page).getByRole("button", { name: `${title} 일정과 잇기` }).click();
      await unlinkButton.click();
      await getDialog(page).getByRole("button", { name: "연결 끊기" }).click();
      await expect(linkButton).toBeVisible();
      // 이 뒤로 끊기 버튼이 한 번이라도 다시 그려지는지 적는다
      await page.evaluate(() => {
        const isUnlinkShown = () => [...document.querySelectorAll("main button")].some((button) => button.textContent === "연결 끊기");
        new MutationObserver(() => {
          if (isUnlinkShown()) Object.assign(window, { unlinkReappeared: true });
        }).observe(document.body, { childList: true, subtree: true });
      });

      // Act: 잇기·끊기 뒤의 새 화면이 차례로 온다
      await releaseRefresh();
      await page.waitForLoadState("networkidle");

      // Assert
      await expect(linkButton).toBeVisible();
      await expect(unlinkButton).toHaveCount(0);
      expect(await page.evaluate(() => (window as unknown as { unlinkReappeared?: boolean }).unlinkReappeared ?? false)).toBe(false);
    } finally {
      await releaseRefresh();
      await deleteRecord();
      await deleteEvent();
    }
  });

  test("기록 상세에서 일정과 잇고, 연결을 끊으면 기록과 일정은 남고 캘린더에 다시 두 줄로 보인다", async ({ page }, testInfo) => {
    // Arrange
    const date = `${getMonth(testInfo)}-18`;
    const recordId = randomUUID();
    const title = createTestName("E2E 상세 잇기 일정", testInfo);
    const recordTitle = createTestName("E2E 상세 잇기 기록", testInfo);
    const deleteEvent = await createDisposableEvent({ id: randomUUID(), title, date });
    const deleteRecord = await createDisposableRecord({ id: recordId, title: recordTitle, date });
    const linkButton = page.getByRole("button", { name: "일정과 잇기", exact: true }).locator("visible=true");
    const unlinkButton = page.getByRole("button", { name: "연결 끊기", exact: true }).locator("visible=true");

    try {
      await openScreen(page, `/dates/${recordId}`, linkButton);

      // Act: 잇기
      await openChooser(page, linkButton);
      await getDialog(page).getByRole("button", { name: `${title} 일정과 잇기` }).click();

      // Assert
      await expect(unlinkButton).toBeVisible();
      await expect(page.locator("main").getByText(title, { exact: true }).locator("visible=true")).toBeVisible();
      await expect(linkButton).toHaveCount(0);

      // Act: 끊기
      await unlinkButton.click();
      await getDialog(page).getByRole("button", { name: "연결 끊기" }).click();

      // Assert
      await expect(linkButton).toBeVisible();
      await openDay(page, date, getLeaveLink(page, title));
      await expect(getRecordRow(page, recordTitle)).toBeVisible();
    } finally {
      await deleteRecord();
      await deleteEvent();
    }
  });
});
