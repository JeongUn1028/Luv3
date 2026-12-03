import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { toCalendarHref } from "@/lib/calendar/month";
import { COMMENTS_HEADING_ID } from "@/lib/comments/comment";
import { RECORDS_PATH } from "@/lib/dates/album";
import { toScrollTargetHash } from "@/lib/navigation/scroll-target";
import { PUSH_OPEN_MESSAGE } from "@/lib/push/message";
import { TODOS_PATH } from "@/lib/todos/list";
import { getTab } from "./support/actions";
import { createTestName } from "./support/names";
import { createDisposableEvent, createDisposableRecord, createDisposableTodo, setRecordSearchFields } from "./support/seed";
import { expect, openScreen, test } from "./support/test";

// 알림(과 알림 기록 줄)을 누르면 화면만 열지 않고 상대가 남긴 그 줄로 내려간다(#543).
// 그 줄이 처음 화면 아래에 있도록 앞에 줄을 여러 개 깔고, 알림 주소로 열었을 때 그 줄이 화면 안에 들어오는지 본다.
// 앱을 새로 여는 경우(서비스 워커가 그 주소로 창을 연다)는 주소로 바로 열고, 켜 둔 앱은 서비스 워커와 같은 메시지를 보낸다(push-open.spec.ts)

/** 대상보다 앞에 깔 줄 수. 아이폰 두 크기에서 대상이 처음 화면 아래로 밀릴 만큼 */
const FILLER_COUNT = 14;
/** 하고 싶은 것 '아직' 구역은 순서 칸이 작은 것부터다. 다른 테스트가 만든 항목보다 뒤에 오게 크게 잡는다 */
const LAST_SORT_ORDER = 9_000_000_000_000;

const getTodoRow = (page: Page, todoId: string): Locator => page.locator(`li:has(#todo-${todoId}-done)`).locator("visible=true");
const getEventRow = (page: Page, eventId: string): Locator => page.locator(`[data-event-id="${eventId}"]`).locator("visible=true");

/** 서비스 워커처럼 앱 창에 알림 주소 메시지를 보낸다 */
const sendPushOpenMessage = (page: Page, path: string): Promise<void> =>
  page.evaluate(
    ({ type, url }) => {
      const channel = new MessageChannel();
      navigator.serviceWorker.dispatchEvent(new MessageEvent("message", { data: { type, url }, ports: [channel.port2] }));
    },
    { type: PUSH_OPEN_MESSAGE, url: new URL(path, page.url()).href },
  );

/** 끝에 정리할 함수들을 모아 두고 한 번에 부른다 */
const createCleanup = () => {
  const tasks: (() => Promise<void>)[] = [];
  return {
    add: (task: () => Promise<void>) => void tasks.push(task),
    run: () => Promise.all(tasks.map((task) => task())),
  };
};

/** 대상 하고 싶은 것과 그 앞에 깔 항목을 만든다. 대상은 '아직' 구역의 맨 끝이다 */
const createTodosWithTarget = async (label: string, cleanup: ReturnType<typeof createCleanup>): Promise<string> => {
  for (let index = 0; index < FILLER_COUNT; index += 1) {
    cleanup.add(await createDisposableTodo({ id: randomUUID(), content: `${label} 앞 ${index}`, sortOrder: LAST_SORT_ORDER - FILLER_COUNT + index }));
  }
  const targetId = randomUUID();
  cleanup.add(await createDisposableTodo({ id: targetId, content: `${label} 대상`, sortOrder: LAST_SORT_ORDER }));
  return targetId;
};

test.describe("알림을 누르면 그 줄로 내려가기", () => {
  test("하고 싶은 것 알림 주소로 앱을 열면 그 줄이 화면 안에 보이고 주소의 # 조각은 지운다", async ({ page }, testInfo) => {
    // Arrange
    const cleanup = createCleanup();
    try {
      const targetId = await createTodosWithTarget(createTestName("E2E 알림 줄", testInfo), cleanup);

      // Act
      await page.goto(`${TODOS_PATH}${toScrollTargetHash("todo", targetId)}`);

      // Assert
      await expect(getTodoRow(page, targetId)).toBeInViewport();
      await expect.poll(() => new URL(page.url()).hash).toBe("");

      // Act: 화면을 새로 받는다(보고 있는 화면의 알림)
      await sendPushOpenMessage(page, TODOS_PATH);
      await page.waitForLoadState("networkidle");

      // Assert: 지운 # 조각이 라우터에서 되살아나지 않는다
      expect(new URL(page.url()).hash).toBe("");
    } finally {
      await cleanup.run();
    }
  });

  // 같은 화면이라 주소의 # 뒤만 바꾸면 목록이 새로 그려지지 않아 내려가지 않고 방문 기록만 늘었다
  test("하고 싶은 것 목록을 보는 중 그 화면의 새 항목 알림을 누르면 방문 기록을 늘리지 않고 들어온 줄로 내려간다", async ({ page }, testInfo) => {
    // Arrange
    const cleanup = createCleanup();
    try {
      await openScreen(page, TODOS_PATH, getTab(page, TODOS_PATH));
      const historyLength = await page.evaluate(() => history.length);
      const targetId = await createTodosWithTarget(createTestName("E2E 보는 중 알림 줄", testInfo), cleanup);

      // Act
      await sendPushOpenMessage(page, `${TODOS_PATH}${toScrollTargetHash("todo", targetId)}`);

      // Assert
      await expect(getTodoRow(page, targetId)).toBeInViewport();
      expect(await page.evaluate(() => history.length)).toBe(historyLength);
      expect(new URL(page.url()).hash).toBe("");
    } finally {
      await cleanup.run();
    }
  });

  // 30초 안에 본 탭은 받아 둔 목록을 먼저 보여 주고 새로 받는다(#405). 새 항목은 새로 받은 뒤에야 목록에 들어온다
  test("켜 둔 앱에서 받아 둔 하고 싶은 것 목록에 없던 항목의 알림을 누르면 들어온 뒤 그 줄로 내려간다", async ({ page }, testInfo) => {
    // Arrange
    const cleanup = createCleanup();
    try {
      await openScreen(page, TODOS_PATH, getTab(page, TODOS_PATH));
      await getTab(page, RECORDS_PATH).tap();
      await page.waitForURL(`**${RECORDS_PATH}`);
      const targetId = await createTodosWithTarget(createTestName("E2E 켜 둔 알림 줄", testInfo), cleanup);

      // Act
      await sendPushOpenMessage(page, `${TODOS_PATH}${toScrollTargetHash("todo", targetId)}`);

      // Assert
      await expect(getTodoRow(page, targetId)).toBeInViewport();
    } finally {
      await cleanup.run();
    }
  });

  test("일정 알림 주소로 앱을 열면 고른 날 목록의 그 일정 줄이 화면 안에 보인다", async ({ page }, testInfo) => {
    // Arrange: 다른 테스트와 겹치지 않는 먼 날에 시간이 이른 일정을 깔고, 대상은 가장 늦은 시간이다
    const cleanup = createCleanup();
    const date = "2033-05-17";
    const label = createTestName("E2E 알림 일정", testInfo);
    try {
      for (let index = 0; index < FILLER_COUNT; index += 1) {
        cleanup.add(await createDisposableEvent({ id: randomUUID(), title: `${label} 앞 ${index}`, date, startTime: "09:00" }));
      }
      const targetId = randomUUID();
      cleanup.add(await createDisposableEvent({ id: targetId, title: `${label} 대상`, date, startTime: "23:30" }));

      // Act
      await page.goto(`${toCalendarHref({ date })}${toScrollTargetHash("event", targetId)}`);

      // Assert
      await expect(getEventRow(page, targetId)).toBeInViewport();
      await expect.poll(() => new URL(page.url()).hash).toBe("");
    } finally {
      await cleanup.run();
    }
  });

  test("댓글 알림 주소로 앱을 열면 글이 길어도 댓글 자리가 화면 안에 보인다", async ({ page }, testInfo) => {
    // Arrange: 사진 한 장과 긴 글로 댓글 자리를 처음 화면 아래로 민다
    const recordId = randomUUID();
    const deleteRecord = await createDisposableRecord({ id: recordId, title: createTestName("E2E 알림 댓글 자리", testInfo) });
    try {
      await setRecordSearchFields(recordId, { memo: Array.from({ length: 40 }, (_, index) => `긴 글 ${index}번째 줄`).join("\n"), caption: "" });

      // Act
      await page.goto(`/dates/${recordId}#${COMMENTS_HEADING_ID}`);

      // Assert: 맞춘 뒤 # 조각을 지워, 뒤로 돌아올 때 다시 댓글로 옮기지 않는다
      await expect(page.locator(`#${COMMENTS_HEADING_ID}`).locator("visible=true")).toBeInViewport();
      await expect.poll(() => new URL(page.url()).hash).toBe("");
    } finally {
      await deleteRecord();
    }
  });
});
