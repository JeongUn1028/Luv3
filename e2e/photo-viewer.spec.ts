import type { CDPSession, Locator, Page } from "@playwright/test";
import { expectImageLoaded } from "./support/actions";
import { PHOTO_COUNT, PHOTO_RECORD } from "./support/constants";
import { expect, test } from "./support/test";

// 기록 사진 크게 보기(#350). 상세 사진을 누르면 화면 전체에 원래 비율로 보여 주고, 넘겨 본 사진에서 닫으면 상세도 그 사진으로 돌아온다

const DETAIL_PATH = `/dates/${PHOTO_RECORD.id}`;

const getViewer = (page: Page): Locator => page.getByRole("dialog", { name: `${PHOTO_RECORD.title} 사진` });
const getViewerPhoto = (page: Page, order: number): Locator => getViewer(page).getByRole("img", { name: `${PHOTO_RECORD.title} 사진 ${order}`, exact: true });
const getOpenButton = (page: Page, order: number): Locator =>
  page.getByRole("button", { name: `${PHOTO_RECORD.title} 사진 ${order} 크게 보기` }).locator("visible=true");

interface TouchPoint {
  x: number;
  y: number;
}

interface SendTouchParams {
  type: "touchStart" | "touchMove" | "touchEnd";
  points: TouchPoint[];
  /** 페이지가 받는 이벤트 시각(`event.timeStamp`)으로 쓸 값(초, 1970년부터). 없으면 보낸 때 */
  timestamp?: number;
}

/**
 * Playwright의 touchscreen은 한 손가락만 누르므로, 두 손가락은 Chrome 개발자 도구 명령으로 보낸다.
 * 빠르기를 재는 테스트는 보내는 데 걸린 시간 대신 정한 시각(`timestamp`)을 써야 부하에 흔들리지 않는다(#572, #589)
 */
const sendTouch = (session: CDPSession, { type, points, timestamp }: SendTouchParams): Promise<unknown> =>
  session.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(({ x, y }, id) => ({ x, y, id })), timestamp });

/**
 * 지금을 0으로 두고 몇 ms 뒤의 이벤트 시각을 돌려주는 함수를 만든다.
 *
 * @example const toEventTime = startEventClock(); await sendTouch(session, { type: "touchMove", points, timestamp: toEventTime(10) });
 */
const startEventClock = (): ((afterMs: number) => number) => {
  const startedAt = Date.now() / 1000;
  return (afterMs) => startedAt + afterMs / 1000;
};

/** 움직임이 한 프레임(60Hz에서 약 16.7ms)에 합쳐져 빠르기를 잴 자리나 첫 움직임의 방향이 바뀌지 않게 프레임마다 하나씩 보낸다 */
const FRAME_MS = 17;

/** 손가락들을 처음 자리에서 끝 자리로 여러 번에 나눠 옮긴다 */
const dragTouches = async (page: Page, from: TouchPoint[], to: TouchPoint[]): Promise<void> => {
  const session = await page.context().newCDPSession(page);
  const STEPS = 8;
  await sendTouch(session, { type: "touchStart", points: from });
  for (let step = 1; step <= STEPS; step += 1) {
    await sendTouch(session, {
      type: "touchMove",
      points: from.map((point, index) => {
        const target = to[index];
        if (!target) throw new Error("시작점과 끝점의 손가락 수가 다르다");
        return { x: point.x + ((target.x - point.x) * step) / STEPS, y: point.y + ((target.y - point.y) * step) / STEPS };
      }),
    });
  }
  await sendTouch(session, { type: "touchEnd", points: [] });
  await session.detach();
};

const getBox = async (locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> => {
  const box = await locator.boundingBox();
  if (!box) throw new Error("사진이 화면에 없다");
  return box;
};

const openViewer = async (page: Page): Promise<Locator> => {
  await openDetail(page);
  await getOpenButton(page, 1).click();
  const photo = getViewerPhoto(page, 1);
  await expectImageLoaded(photo);
  return photo;
};

const openDetail = async (page: Page): Promise<void> => {
  await page.goto(DETAIL_PATH);
  await expectImageLoaded(page.getByRole("img", { name: `${PHOTO_RECORD.title} 사진 1` }).locator("visible=true"));
};

test.describe("기록 사진 크게 보기", () => {
  test("상세 사진을 누르면 화면 전체에 그 사진을 원래 비율로 보여 주고, 몇 번째 사진인지와 장소를 함께 보인다", async ({ page }) => {
    // Arrange
    await openDetail(page);

    // Act
    await getOpenButton(page, 1).click();

    // Assert
    const viewer = getViewer(page);
    await expect(viewer).toBeVisible();
    await expect(viewer.getByText(`1 / ${PHOTO_COUNT}`)).toBeVisible();
    await expect(viewer.getByText("E2E 기본 위치")).toBeVisible();
    const photo = getViewerPhoto(page, 1);
    await expectImageLoaded(photo);
    // 자르지 않고 원래 비율 그대로다
    expect(await photo.evaluate((image: HTMLImageElement) => getComputedStyle(image).objectFit)).toBe("contain");
    const box = await photo.boundingBox();
    const ratio = await photo.evaluate((image: HTMLImageElement) => image.naturalWidth / image.naturalHeight);
    expect((box?.width ?? 0) / (box?.height ?? 1)).toBeCloseTo(ratio, 1);
  });

  test("크게 보기에서 다음 사진으로 넘긴 뒤 닫으면 상세도 그 사진으로 돌아오고 초점도 그 사진에 둔다", async ({ page }) => {
    // Arrange
    await openDetail(page);
    await getOpenButton(page, 1).click();
    const viewer = getViewer(page);
    await expect(viewer).toBeVisible();

    // Act
    await page.keyboard.press("ArrowRight");
    await expect(viewer.getByText(`2 / ${PHOTO_COUNT}`)).toBeVisible();
    await expectImageLoaded(getViewerPhoto(page, 2));
    await viewer.getByRole("button", { name: "닫기" }).click();

    // Assert
    await expect(viewer).toBeHidden();
    await expect(page.getByText(`2 / ${PHOTO_COUNT}`).locator("visible=true")).toBeVisible();
    await expect(getOpenButton(page, 2)).toBeInViewport();
    await expect(getOpenButton(page, 2)).toBeFocused();
  });

  test("키보드로 크게 보기를 열면 사진 칸에 초점 테두리를 그리고, 손가락으로 열면 그리지 않는다(#510)", async ({ page }) => {
    // Arrange
    await openDetail(page);
    const region = getViewer(page).getByRole("region", { name: /^사진, 좌우 화살표로 넘기기/ });
    const viewer = getViewer(page);

    // Act: 키보드로 연다
    await getOpenButton(page, 1).focus();
    await page.keyboard.press("Enter");

    // Assert
    await expect(region).toBeFocused();
    await expect(region).toHaveCSS("outline-style", "solid");

    // Act: 닫고 손가락으로 다시 연다
    await viewer.getByRole("button", { name: "닫기" }).click();
    await expect(viewer).toBeHidden();
    await getOpenButton(page, 1).tap();

    // Assert
    await expect(region).toBeFocused();
    await expect(region).toHaveCSS("outline-style", "none");
  });

  test("상세 사진을 옆으로 밀어 넘기면 크게 보기를 열지 않는다", async ({ page }) => {
    // Arrange
    await openDetail(page);
    const box = await getOpenButton(page, 1).boundingBox();
    const y = (box?.y ?? 0) + (box?.height ?? 0) / 2;

    // Act
    await page.mouse.move((box?.x ?? 0) + (box?.width ?? 0) - 20, y);
    await page.mouse.down();
    await page.mouse.move((box?.x ?? 0) + 20, y, { steps: 8 });
    await page.mouse.up();

    // Assert
    await expect(page.getByText(`2 / ${PHOTO_COUNT}`).locator("visible=true")).toBeVisible();
    await expect(getViewer(page)).toBeHidden();
  });

  test("크게 보기 사진을 두 번 누르면 확대하고, 다시 두 번 누르면 원래 크기로 돌아간다", async ({ page }) => {
    // Arrange
    const photo = await openViewer(page);
    const before = await getBox(photo);
    const center = { x: before.x + before.width / 2, y: before.y + before.height / 2 };

    // Act
    await page.touchscreen.tap(center.x, center.y);
    await page.touchscreen.tap(center.x, center.y);

    // Assert
    await expect.poll(async () => (await getBox(photo)).width / before.width).toBeCloseTo(2.5, 1);

    // Act: 다시 두 번 누른다
    await page.touchscreen.tap(center.x, center.y);
    await page.touchscreen.tap(center.x, center.y);

    // Assert
    await expect.poll(async () => (await getBox(photo)).width / before.width).toBeCloseTo(1, 1);
  });

  test("크게 보기 사진을 두 손가락으로 벌리면 그만큼 키우고, 확대한 동안 한 손가락으로 끌면 넘기지 않고 사진을 옮긴다", async ({ page }) => {
    // Arrange
    const photo = await openViewer(page);
    const before = await getBox(photo);
    const center = { x: before.x + before.width / 2, y: before.y + before.height / 2 };

    // Act: 사이 80px을 240px로 벌린다
    await dragTouches(
      page,
      [
        { x: center.x - 40, y: center.y },
        { x: center.x + 40, y: center.y },
      ],
      [
        { x: center.x - 120, y: center.y },
        { x: center.x + 120, y: center.y },
      ],
    );

    // Assert
    await expect.poll(async () => (await getBox(photo)).width / before.width).toBeCloseTo(3, 1);
    const zoomed = await getBox(photo);

    // Act: 한 손가락으로 왼쪽으로 끈다
    await dragTouches(page, [center], [{ x: center.x - 100, y: center.y }]);

    // Assert
    await expect.poll(async () => (await getBox(photo)).x - zoomed.x).toBeCloseTo(-100, -1);
    await expect(getViewer(page).getByText(`1 / ${PHOTO_COUNT}`)).toBeVisible();
  });

  test("확대한 사진은 다른 사진으로 넘겼다 돌아오면 원래 크기로 보인다", async ({ page }) => {
    // Arrange
    const photo = await openViewer(page);
    const before = await getBox(photo);
    const center = { x: before.x + before.width / 2, y: before.y + before.height / 2 };
    await page.touchscreen.tap(center.x, center.y);
    await page.touchscreen.tap(center.x, center.y);
    await expect.poll(async () => (await getBox(photo)).width / before.width).toBeCloseTo(2.5, 1);
    const viewer = getViewer(page);

    // Act
    await page.keyboard.press("ArrowRight");
    await expect(viewer.getByText(`2 / ${PHOTO_COUNT}`)).toBeVisible();
    await page.keyboard.press("ArrowLeft");
    await expect(viewer.getByText(`1 / ${PHOTO_COUNT}`)).toBeVisible();

    // Assert
    await expect.poll(async () => (await getBox(photo)).width / before.width).toBeCloseTo(1, 1);
  });

  test("한 손가락으로 조금 끌다가 두 번째 손가락을 대고 벌리면 넘기지 않고 지금 사진을 키운다", async ({ page }) => {
    // Arrange: 실제 손가락은 차례로 닿는다
    const photo = await openViewer(page);
    const before = await getBox(photo);
    const center = { x: before.x + before.width / 2, y: before.y + before.height / 2 };
    const session = await page.context().newCDPSession(page);

    // Act: 첫 손가락을 왼쪽으로 10ms마다 15px씩(1.5px/ms) 빠르게 끌다가 두 번째 손가락을 대고 벌린다.
    // 이벤트 시각을 정해 보낸다. 실제 간격을 쓰면 많이 돌려 느려질 때 빠르게 끈 경우를 확인하지 못한다(#589)
    const toEventTime = startEventClock();
    await sendTouch(session, { type: "touchStart", points: [{ x: center.x + 40, y: center.y }], timestamp: toEventTime(0) });
    for (let step = 1; step <= 4; step += 1) {
      await page.waitForTimeout(FRAME_MS);
      await sendTouch(session, { type: "touchMove", points: [{ x: center.x + 40 - step * 15, y: center.y }], timestamp: toEventTime(step * 10) });
    }
    await sendTouch(session, {
      type: "touchStart",
      points: [
        { x: center.x - 20, y: center.y },
        { x: center.x + 60, y: center.y },
      ],
      timestamp: toEventTime(50),
    });
    for (let step = 1; step <= 8; step += 1) {
      await page.waitForTimeout(FRAME_MS);
      await sendTouch(session, {
        type: "touchMove",
        points: [
          { x: center.x - 20 - step * 10, y: center.y },
          { x: center.x + 60 + step * 10, y: center.y },
        ],
        timestamp: toEventTime(50 + step * 10),
      });
    }
    await sendTouch(session, { type: "touchEnd", points: [], timestamp: toEventTime(140) });
    await session.detach();

    // Assert
    await expect(getViewer(page).getByText(`1 / ${PHOTO_COUNT}`)).toBeVisible();
    await expect.poll(async () => (await getBox(photo)).width / before.width).toBeGreaterThan(1.8);
    await page.waitForTimeout(500);
    await expect(getViewer(page).getByText(`1 / ${PHOTO_COUNT}`)).toBeVisible();
  });

  test("크게 보기 사진을 아래로 밀면 닫히고 상세도 보던 사진에 초점을 둔다", async ({ page }) => {
    // Arrange
    await openViewer(page);
    const viewer = getViewer(page);
    await page.keyboard.press("ArrowRight");
    await expect(viewer.getByText(`2 / ${PHOTO_COUNT}`)).toBeVisible();
    const photo = getViewerPhoto(page, 2);
    await expectImageLoaded(photo);
    await expect(photo).toBeInViewport({ ratio: 1 });
    const box = await getBox(photo);
    const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };

    // Act
    await dragTouches(page, [start], [{ x: start.x + 10, y: start.y + 200 }]);

    // Assert
    await expect(viewer).toBeHidden();
    await expect(getOpenButton(page, 2)).toBeFocused();
  });

  test("크게 보기 사진을 조금만 천천히 내렸다 놓으면 닫지 않고 제자리로 돌아간다", async ({ page }) => {
    // Arrange
    const photo = await openViewer(page);
    const before = await getBox(photo);
    const start = { x: before.x + before.width / 2, y: before.y + before.height / 2 };
    const session = await page.context().newCDPSession(page);

    // Act: 40px을 천천히 내린 뒤 잠깐 멈췄다 놓는다
    await sendTouch(session, { type: "touchStart", points: [start] });
    for (let step = 1; step <= 8; step += 1) {
      await sendTouch(session, { type: "touchMove", points: [{ x: start.x, y: start.y + step * 5 }] });
      await page.waitForTimeout(30);
    }
    await page.waitForTimeout(200);
    await sendTouch(session, { type: "touchEnd", points: [] });
    await session.detach();

    // Assert
    await expect(getViewer(page)).toBeVisible();
    await expect.poll(async () => (await getBox(photo)).y).toBeCloseTo(before.y, 0);
  });

  test("확대한 사진은 아래로 밀어도 닫지 않고 사진을 옮긴다", async ({ page }) => {
    // Arrange
    const photo = await openViewer(page);
    const before = await getBox(photo);
    const center = { x: before.x + before.width / 2, y: before.y + before.height / 2 };
    await page.touchscreen.tap(center.x, center.y);
    await page.touchscreen.tap(center.x, center.y);
    await expect.poll(async () => (await getBox(photo)).width / before.width).toBeCloseTo(2.5, 1);

    // Act
    await dragTouches(page, [center], [{ x: center.x, y: center.y + 200 }]);

    // Assert
    await expect(getViewer(page)).toBeVisible();
    await expect.poll(async () => (await getBox(photo)).width / before.width).toBeCloseTo(2.5, 1);
  });

  test("옆으로 조금 끌기 시작했다가 아래로 내리면 넘기기로 보고 닫지도 넘기지도 않는다", async ({ page }) => {
    // Arrange: 엄지가 살짝 옆으로 출발한 뒤 아래로 내려간다
    const photo = await openViewer(page);
    const box = await getBox(photo);
    const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const session = await page.context().newCDPSession(page);

    // Act: 10ms마다 20px씩(2px/ms) 빠르게 내린다. 이벤트 시각을 정해 보내 많이 돌려 느려져도 빠르기가 같다(#589)
    const toEventTime = startEventClock();
    await sendTouch(session, { type: "touchStart", points: [start], timestamp: toEventTime(0) });
    await page.waitForTimeout(FRAME_MS);
    await sendTouch(session, { type: "touchMove", points: [{ x: start.x + 3, y: start.y + 1 }], timestamp: toEventTime(10) });
    for (let step = 1; step <= 8; step += 1) {
      await page.waitForTimeout(FRAME_MS);
      await sendTouch(session, { type: "touchMove", points: [{ x: start.x + 3 + step, y: start.y + 1 + step * 20 }], timestamp: toEventTime(10 + step * 10) });
    }
    await sendTouch(session, { type: "touchEnd", points: [], timestamp: toEventTime(100) });
    await session.detach();

    // Assert
    await page.waitForTimeout(500);
    await expect(getViewer(page)).toBeVisible();
    await expect(getViewer(page).getByText(`1 / ${PHOTO_COUNT}`)).toBeVisible();
    await expect.poll(async () => (await getBox(photo)).y).toBeCloseTo(box.y, 0);
  });
});
