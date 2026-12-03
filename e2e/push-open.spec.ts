import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { SETTINGS_PATH } from "@/lib/auth/paths";
import { COMMENTS_HEADING_ID } from "@/lib/comments/comment";
import { RECORDS_PATH } from "@/lib/dates/album";
import { PUSH_OPEN_MESSAGE, PUSH_OPEN_PENDING_CACHE, PUSH_OPEN_PENDING_KEY, PUSH_OPEN_PENDING_MAX_AGE_MS } from "@/lib/push/message";
import { TODOS_PATH } from "@/lib/todos/list";
import { getTab } from "./support/actions";
import { createTestName } from "./support/names";
import { createComment, createDisposableRecord, createDisposableTodo } from "./support/seed";
import { expect, openScreen, test } from "./support/test";

// 앱을 켜 둔 채 알림을 누르면(#406) 서비스 워커(public/sw.js)가 앱 창에 주소를 넘기고, 앱이 받았다고 답하면 창을 옮기지 않는다.
// 실제 알림 누르기는 Playwright로 만들 수 없어, 서비스 워커가 보내는 것과 같은 메시지를 앱 창에 보낸다.
// 서비스 워커 쪽(답이 없으면 창 옮기기)은 src/lib/push/service-worker.test.ts가 맡는다

const getTodoContent = (page: Page): Locator => page.locator("#todo-content").locator("visible=true");

/** 서비스 워커처럼 앱 창에 주소 메시지를 보내고, 앱이 함께 넘긴 포트로 답한 내용을 돌려준다(1초 안에 답이 없으면 undefined) */
const sendPushOpenMessage = (page: Page, url: string, id?: string): Promise<unknown> =>
  page.evaluate(
    ({ type, url: href, id: clickId }) =>
      new Promise<unknown>((resolve) => {
        const channel = new MessageChannel();
        const timer = setTimeout(() => resolve(undefined), 1000);
        channel.port1.onmessage = (event: MessageEvent<unknown>) => {
          clearTimeout(timer);
          resolve(event.data);
        };
        navigator.serviceWorker.dispatchEvent(new MessageEvent("message", { data: { type, url: href, id: clickId }, ports: [channel.port2] }));
      }),
    { type: PUSH_OPEN_MESSAGE, url, id },
  );

const getCommentHeading = (page: Page): Locator => page.locator(`#${COMMENTS_HEADING_ID}`).locator("visible=true");
const getCommentList = (page: Page): Locator => page.getByRole("list", { name: "댓글 목록" }).locator("visible=true");
const toCommentsUrl = (page: Page, recordId: string): string => new URL(`/dates/${recordId}#${COMMENTS_HEADING_ID}`, page.url()).href;

/** 서비스 워커처럼 알림을 누를 때 열 주소를 브라우저 저장소에 맡긴다(#519). `ageMs`만큼 전에 누른 것으로 적는다 */
const putPendingOpen = (page: Page, { url, id, ageMs = 0 }: { url: string; id: string; ageMs?: number }): Promise<void> =>
  page.evaluate(
    async ({ cacheName, key, entry, ageMs: age }) => {
      const cache = await caches.open(cacheName);
      await cache.put(key, new Response(JSON.stringify({ ...entry, savedAt: Date.now() - age })));
    },
    { cacheName: PUSH_OPEN_PENDING_CACHE, key: PUSH_OPEN_PENDING_KEY, entry: { type: PUSH_OPEN_MESSAGE, url, id }, ageMs },
  );

const hasPendingOpen = (page: Page): Promise<boolean> =>
  page.evaluate(
    async ({ cacheName, key }) => (await (await caches.open(cacheName)).match(key)) !== undefined,
    { cacheName: PUSH_OPEN_PENDING_CACHE, key: PUSH_OPEN_PENDING_KEY },
  );

/** 다른 앱에 갔다가 이 앱이 다시 앞으로 나온 것처럼 알린다. Playwright 창은 늘 보이는 상태라 알림만 보낸다 */
const showAppAgain = (page: Page): Promise<void> => page.evaluate(() => void document.dispatchEvent(new Event("visibilitychange")));

test.describe("앱을 켜 둔 채 알림 누르기", () => {
  test("쓰던 폼에서 알림 주소를 받으면 앱 안에서 옮기고, 돌아오면 쓰던 내용이 남아 있다", async ({ page }) => {
    // Arrange
    await openScreen(page, "/todos/new", getTodoContent(page));
    await getTodoContent(page).fill("알림 오기 전에 쓰던 하고 싶은 것");
    // 문서를 새로 열면 사라지는 표시. 창을 통째로 옮기지 않았는지 본다
    await page.evaluate(() => Object.assign(window, { pushOpenMarker: true }));

    // Act
    const reply = await sendPushOpenMessage(page, new URL(SETTINGS_PATH, page.url()).href);

    // Assert
    expect(reply).toEqual({ type: PUSH_OPEN_MESSAGE });
    await page.waitForURL(`**${SETTINGS_PATH}`);
    await page.goBack();
    await page.waitForURL("**/todos/new");
    await expect(getTodoContent(page)).toHaveValue("알림 오기 전에 쓰던 하고 싶은 것");
    expect(await page.evaluate(() => (window as unknown as { pushOpenMarker?: boolean }).pushOpenMarker)).toBe(true);
  });

  // 탭 화면은 받은 지 30초가 안 됐으면 받아 둔 내용을 다시 쓴다(#405). 알림은 상대가 바꾼 것을 보라는 뜻이라 받아 둔 내용을 보여 주면 안 된다
  test("30초 안에 본 탭의 알림을 누르면 상대가 더한 항목이 보인다", async ({ page }, testInfo) => {
    // Arrange
    const content = createTestName("E2E 알림 탭", testInfo);
    await openScreen(page, TODOS_PATH, getTab(page, TODOS_PATH));
    await getTab(page, RECORDS_PATH).tap();
    await page.waitForURL(`**${RECORDS_PATH}`);
    const deleteTodo = await createDisposableTodo({ id: randomUUID(), content });
    try {
      // Act
      await sendPushOpenMessage(page, new URL(TODOS_PATH, page.url()).href);
      await page.waitForURL(`**${TODOS_PATH}`);

      // Assert
      await expect(page.locator("main").locator("visible=true").getByText(content)).toBeVisible();
    } finally {
      await deleteTodo();
    }
  });

  // 같은 주소로 한 번 더 옮기면 방문 기록이 하나 늘어, 뒤로 가기를 한 번 눌러도 그대로인 것처럼 보인다
  test("지금 보는 화면의 주소가 오면 방문 기록을 늘리지 않는다", async ({ page }) => {
    // Arrange
    await openScreen(page, SETTINGS_PATH, page.getByRole("heading", { name: "설정" }));
    const historyLength = await page.evaluate(() => history.length);

    // Act
    const reply = await sendPushOpenMessage(page, page.url());

    // Assert
    expect(reply).toEqual({ type: PUSH_OPEN_MESSAGE });
    await page.waitForLoadState("networkidle");
    expect(await page.evaluate(() => history.length)).toBe(historyLength);
  });

  test("다른 사이트 주소가 오면 답하지 않고 옮기지 않는다", async ({ page }) => {
    // Arrange
    await openScreen(page, "/todos/new", getTodoContent(page));

    // Act
    const reply = await sendPushOpenMessage(page, "https://evil.example/settings");

    // Assert
    expect(reply).toBeUndefined();
    expect(new URL(page.url()).pathname).toBe("/todos/new");
  });

  // 댓글 알림 주소는 기록 상세 + `#record-comments`다. `#` 뒤만 바뀌면 라우터가 서버에서 다시 받지 않아 새 댓글이 안 보였다(#519)
  test("그 기록 상세를 보는 중 댓글 알림 주소가 오면 새 댓글이 보인다", async ({ page }, testInfo) => {
    // Arrange
    const recordId = randomUUID();
    const deleteRecord = await createDisposableRecord({ id: recordId, title: createTestName("E2E 댓글 알림 기록", testInfo) });
    try {
      await openScreen(page, `/dates/${recordId}`, getCommentHeading(page));
      await createComment({ recordId, content: "보는 중에 달린 댓글" });

      // Act
      await sendPushOpenMessage(page, toCommentsUrl(page, recordId));

      // Assert
      await expect(getCommentList(page).getByText("보는 중에 달린 댓글")).toBeVisible();
      expect(new URL(page.url()).hash).toBe(`#${COMMENTS_HEADING_ID}`);
    } finally {
      await deleteRecord();
    }
  });
});

// 아이폰에서 멈춰 있던 앱은 서비스 워커의 주소 메시지를 놓칠 수 있다(#519). 서비스 워커가 알림을 누를 때 열 주소를 맡겨 두고(public/sw.js),
// 앱은 열릴 때와 앞으로 나올 때 그 주소를 꺼내 옮긴다. 맡기는 쪽은 src/lib/push/service-worker.test.ts가 맡는다
test.describe("알림을 누를 때 맡긴 주소로 옮기기", () => {
  test("앱이 앞으로 나올 때 맡긴 주소가 있으면 그리로 옮기고 맡긴 주소를 지운다", async ({ page }) => {
    // Arrange
    await openScreen(page, TODOS_PATH, getTab(page, TODOS_PATH));
    await putPendingOpen(page, { url: new URL(SETTINGS_PATH, page.url()).href, id: "click-visible" });

    // Act
    await showAppAgain(page);

    // Assert
    await page.waitForURL(`**${SETTINGS_PATH}`);
    await expect.poll(() => hasPendingOpen(page)).toBe(false);
  });

  test("앱을 새로 열 때 맡긴 주소가 있으면 그리로 옮긴다", async ({ page }) => {
    // Arrange
    await openScreen(page, TODOS_PATH, getTab(page, TODOS_PATH));
    await putPendingOpen(page, { url: new URL(SETTINGS_PATH, page.url()).href, id: "click-load" });

    // Act
    await page.reload();

    // Assert
    await page.waitForURL(`**${SETTINGS_PATH}`);
    await expect.poll(() => hasPendingOpen(page)).toBe(false);
  });

  // 알림을 누르고도 앱이 옮기지 못한 채 그 화면에 남아 있던 경우다. 창은 앞으로 나왔지만 화면은 예전 내용이다
  test("맡긴 주소가 보고 있는 화면이면 앞으로 나올 때 새로 받아 새 댓글이 보인다", async ({ page }, testInfo) => {
    // Arrange
    const recordId = randomUUID();
    const deleteRecord = await createDisposableRecord({ id: recordId, title: createTestName("E2E 맡긴 댓글 알림 기록", testInfo) });
    try {
      await openScreen(page, `/dates/${recordId}#${COMMENTS_HEADING_ID}`, getCommentHeading(page));
      await createComment({ recordId, content: "멈춘 사이 달린 댓글" });
      await putPendingOpen(page, { url: toCommentsUrl(page, recordId), id: "click-same" });

      // Act
      await showAppAgain(page);

      // Assert
      await expect(getCommentList(page).getByText("멈춘 사이 달린 댓글")).toBeVisible();
    } finally {
      await deleteRecord();
    }
  });

  // 알림을 누른 뒤 한참 지나 앱을 따로 열었으면, 그 사이 사용자가 고른 화면을 빼앗지 않는다
  test("오래된 맡긴 주소는 쓰지 않고 지운다", async ({ page }) => {
    // Arrange
    await openScreen(page, TODOS_PATH, getTab(page, TODOS_PATH));
    await putPendingOpen(page, { url: new URL(SETTINGS_PATH, page.url()).href, id: "click-old", ageMs: PUSH_OPEN_PENDING_MAX_AGE_MS + 1000 });

    // Act
    await showAppAgain(page);

    // Assert
    await expect.poll(() => hasPendingOpen(page)).toBe(false);
    expect(new URL(page.url()).pathname).toBe(TODOS_PATH);
  });

  // 메시지와 맡긴 주소는 같은 누르기에서 함께 온다. 서비스 워커가 맡긴 주소를 지우기 전에 앱이 앞으로 나오면 둘 다 받는다.
  // 둘 다 옮기면 같은 곳으로 두 번 옮겨 방문 기록이 하나 더 는다
  test("메시지로 옮긴 누르기의 맡긴 주소는 앞으로 나와도 다시 옮기지 않고 지운다", async ({ page }) => {
    // Arrange
    await openScreen(page, TODOS_PATH, getTab(page, TODOS_PATH));
    const settingsUrl = new URL(SETTINGS_PATH, page.url()).href;
    await sendPushOpenMessage(page, settingsUrl, "click-both");
    await page.waitForURL(`**${SETTINGS_PATH}`);
    await page.goBack();
    await page.waitForURL(`**${TODOS_PATH}`);
    await putPendingOpen(page, { url: settingsUrl, id: "click-both" });

    // Act
    await showAppAgain(page);

    // Assert
    await expect.poll(() => hasPendingOpen(page)).toBe(false);
    await page.waitForLoadState("networkidle");
    expect(new URL(page.url()).pathname).toBe(TODOS_PATH);
  });
});
