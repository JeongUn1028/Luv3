import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { RECORDS_MAP_PATH } from "@/lib/dates/map";
import { MAP_PHOTOS_PATH } from "@/lib/dates/map-photos";
import { createUniqueLocation, fakeMapSdk, moveFakeMap, toViewBoxAround, type FakeWindow } from "./support/fake-kakao-map";
import { addLocatedPhotoRows, addRecordPhoto, createDisposableRecord, deleteFirstPhotoGroup, getRecordPhotoIds, setRecordGroupsLocation } from "./support/seed";
import { expect, openScreen, test } from "./support/test";

/** 위도 0.0001도는 약 11m */
const northOf = ({ lat, lng }: { lat: number; lng: number }, meters: number) => ({ lat: lat + (meters / 11.1) * 0.0001, lng });

interface LocatedRecord {
  id: string;
  photoIds: string[];
  remove: () => Promise<void>;
}

/** 사진 1장짜리 일회용 기록을 만들고 그 사진에 위치를 넣는다 */
const createPhotoLocatedRecord = async ({
  title,
  place,
  location,
  date,
}: {
  title: string;
  place: string;
  location: { lat: number; lng: number };
  date?: string;
}): Promise<LocatedRecord> => {
  const id = randomUUID();
  const remove = await createDisposableRecord(date ? { id, title, date } : { id, title });
  await setRecordGroupsLocation(id, { place, ...location });
  return { id, photoIds: await getRecordPhotoIds(id), remove };
};

const openMap = async (page: Page): Promise<void> => {
  await openScreen(page, RECORDS_MAP_PATH, page.getByRole("heading", { name: "지도" }));
};

/** 지도 위 사진 핀. 이름은 "<장소> 사진 N장 · <기록 날짜>"다. 같은 이름의 스크린 리더용 목록 버튼은 글자로 이름을 가져 aria-label로만 고른다 */
const getPhotoPin = (page: Page, place: string, count: number): Locator => page.locator(`[aria-label^="${place} 사진 ${count.toString()}장 · "]`);

/**
 * 사진 핀 안에 보이는 장수 글자가 어디 있는지 돌려준다. 사진을 받기 전에는 핀 가운데("center"),
 * 받은 뒤에는 오른쪽 위 표시("corner")에 있다(#331). 보이는 장수 글자가 하나가 아니면 실패한다
 */
const getVisibleCountPlace = async (pin: Locator, count: number): Promise<"center" | "corner"> => {
  const visibleCount = pin.getByText(count.toString(), { exact: true }).filter({ visible: true });
  await expect(visibleCount).toHaveCount(1);
  const [pinBox, countBox] = await Promise.all([pin.boundingBox(), visibleCount.boundingBox()]);
  if (!pinBox || !countBox) throw new Error("핀이나 장수 글자의 자리를 읽지 못했다");
  return countBox.y < pinBox.y ? "corner" : "center";
};

/** 가짜 지도는 핀을 모두 왼쪽 위에 겹쳐 두므로, 다른 핀에 가리지 않게 요소에 바로 누름을 보낸다 */
const pressPhotoPin = async (pin: Locator): Promise<void> => {
  await pin.dispatchEvent("click");
};

const getStrip = (page: Page, place: string): Locator => page.getByRole("region", { name: `${place} 사진` });

/** 지도 사진 API로 보낸 사진 id 묶음을 보낸 순서대로 남긴다 */
const recordMapPhotoRequests = (page: Page): string[][] => {
  const requests: string[][] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === MAP_PHOTOS_PATH) requests.push(url.searchParams.get("ids")?.split(",") ?? []);
  });
  return requests;
};

test.describe("지도 사진 핀", () => {
  test("한 모음의 사진은 한 사진 핀으로 모아 장수를 붙인다", async ({ page }) => {
    // Arrange: 위치를 주지 않고 더한 사진은 첫 모음에 들어간다
    const place = `E2E 사진 핀 ${randomUUID()}`;
    const location = createUniqueLocation();
    const record = await createPhotoLocatedRecord({ title: "E2E 사진 핀 기록", place, location });
    await addRecordPhoto(record.id, { sortOrder: 1 });
    await fakeMapSdk(page, { viewBox: toViewBoxAround(location) });

    try {
      // Act
      await openMap(page);

      // Assert
      const pin = getPhotoPin(page, place, 2);
      await expect(pin).toBeAttached();
      await expect(pin.locator("img")).toBeVisible();
      expect(await getVisibleCountPlace(pin, 2)).toBe("corner");
      expect((await pin.boundingBox())?.width).toBeGreaterThanOrEqual(44);
    } finally {
      await record.remove();
    }
  });

  // 사진을 따로 올렸으면 위치·이름이 같아도 따로 둔다(#548)
  test("같은 기록에서 같은 자리·같은 이름의 두 모음은 사진 핀을 따로 둔다", async ({ page }) => {
    // Arrange: 기록을 만들 때 붙은 시드 모음을 지우고, 같은 좌표·같은 이름의 두 모음을 둔다
    const cafe = `E2E 같은 카페 ${randomUUID().slice(0, 8)}`;
    const location = createUniqueLocation();
    const id = randomUUID();
    const remove = await createDisposableRecord({ id, title: "E2E 같은 자리 두 모음 기록" });
    try {
      await addRecordPhoto(id, { sortOrder: 1, groupPlaceName: cafe, location: { place: "성동구 성수1가1동", ...location } });
      await addRecordPhoto(id, { sortOrder: 2, groupPlaceName: cafe, location: { place: "성동구 성수1가1동", ...location } });
      await deleteFirstPhotoGroup(id);
      await fakeMapSdk(page, { viewBox: toViewBoxAround(location) });

      // Act
      await openMap(page);

      // Assert
      await expect(getPhotoPin(page, cafe, 1)).toHaveCount(2);
    } finally {
      await remove();
    }
  });

  test("화면에서 떨어져 보이는 핀은 눌러도 그 핀의 사진만 보여 준다", async ({ page }) => {
    // Arrange: 8m 떨어진 두 모음(가짜 지도에서 약 160px, 핀 지름 52px보다 멀다)
    const suffix = randomUUID().slice(0, 8);
    const cafe = `E2E 카페 ${suffix}`;
    const bakery = `E2E 베이커리 ${suffix}`;
    const location = createUniqueLocation();
    const id = randomUUID();
    const remove = await createDisposableRecord({ id, title: "E2E 이웃 가게 기록" });
    try {
      await addRecordPhoto(id, { sortOrder: 1, groupPlaceName: cafe, location: { place: "성동구 성수1가1동", ...location } });
      await addRecordPhoto(id, { sortOrder: 2, groupPlaceName: bakery, location: { place: "성동구 성수1가1동", ...northOf(location, 8) } });
      await deleteFirstPhotoGroup(id);
      await fakeMapSdk(page, { viewBox: toViewBoxAround(location) });
      await openMap(page);

      // Act
      await pressPhotoPin(getPhotoPin(page, cafe, 1));

      // Assert
      const strip = getStrip(page, cafe);
      await expect(strip.getByRole("link")).toHaveCount(1);
      await expect(strip.getByText("사진 1장", { exact: true })).toBeVisible();
    } finally {
      await remove();
    }
  });

  test("2장 자리와 1장 자리가 한 묶음이 되면 묶음 숫자는 사진 수 합 3이고, 확대해 묶음이 풀리면 2장 핀이 보인다", async ({ page }) => {
    // Arrange: 100m 떨어져 핀은 둘이지만 화면 안에서는 한 묶음이 되는 두 자리
    const twoPhotoPlace = `E2E 묶음 2장 ${randomUUID()}`;
    const onePhotoPlace = `E2E 묶음 1장 ${randomUUID()}`;
    const location = createUniqueLocation();
    const farLocation = northOf(location, 100);
    const twoPhotoRecord = await createPhotoLocatedRecord({ title: "E2E 묶음 2장 기록", place: twoPhotoPlace, location });
    await addRecordPhoto(twoPhotoRecord.id, { sortOrder: 1 });
    const onePhotoRecord = await createPhotoLocatedRecord({ title: "E2E 묶음 1장 기록", place: onePhotoPlace, location: farLocation });
    const bothViewBox = { ...toViewBoxAround(location), maxLat: farLocation.lat + 0.0001 };
    await fakeMapSdk(page, { viewBox: bothViewBox, isClusteringInView: true });
    const cluster = page.locator("[data-fake-cluster]");

    try {
      // Act
      await openMap(page);

      // Assert: 핀 수(2)가 아닌 사진 수 합(3)
      await expect(cluster).toHaveText("3");
      await expect(getPhotoPin(page, twoPhotoPlace, 2)).not.toBeAttached();

      // Act: 확대해 2장 자리만 보이면 묶음이 풀린다
      await moveFakeMap(page, toViewBoxAround(location));

      // Assert: 화면 밖 핀이 지도에 남는지는 가짜 지도마다 달라 화면 안 핀만 본다
      await expect(cluster).not.toBeAttached();
      await expect(getPhotoPin(page, twoPhotoPlace, 2)).toBeAttached();

      // Act: 다시 둘 다 보이게 옮기면 다시 묶는다
      await moveFakeMap(page, bothViewBox);

      // Assert
      await expect(cluster).toHaveText("3");
    } finally {
      await twoPhotoRecord.remove();
      await onePhotoRecord.remove();
    }
  });

  test("사진을 받기 전 사진 핀은 가운데에 장수를 보여 주고, 사진을 받으면 사진으로 바꾼다", async ({ page }) => {
    // Arrange: 핀 썸네일 요청을 테스트가 풀어 줄 때까지 붙잡는다(느린 서버)
    const place = `E2E 받기 전 핀 ${randomUUID()}`;
    const location = createUniqueLocation();
    const record = await createPhotoLocatedRecord({ title: "E2E 받기 전 핀 기록", place, location });
    const release = Promise.withResolvers<void>();
    await page.route(`**${MAP_PHOTOS_PATH}?*`, async (route) => {
      await release.promise;
      await route.continue();
    });
    await fakeMapSdk(page, { viewBox: toViewBoxAround(location) });

    try {
      // 붙잡은 요청이 있어 네트워크가 조용해지기를 기다리는 openMap 대신 화면만 연다
      await page.goto(RECORDS_MAP_PATH);
      const pin = getPhotoPin(page, place, 1);
      await expect(pin).toBeAttached();

      // Assert: 1장이어도 빈 동그라미 대신 장수를 보인다
      expect(await getVisibleCountPlace(pin, 1)).toBe("center");
      await expect(pin.locator("img")).toBeHidden();

      // Act
      release.resolve();

      // Assert: 1장짜리는 사진만 보이고 장수 표시는 없다
      await expect(pin.locator("img")).toBeVisible();
      await expect(pin.getByText("1", { exact: true })).toBeHidden();
    } finally {
      release.resolve();
      await record.remove();
    }
  });

  test("사진 핀의 사진을 받지 못하면 빈 동그라미 대신 가운데 장수로 둔다", async ({ page }) => {
    // Arrange: 핀 썸네일 주소를 받을 수 없는 주소로 바꾼다
    const place = `E2E 못 받은 핀 ${randomUUID()}`;
    const location = createUniqueLocation();
    const record = await createPhotoLocatedRecord({ title: "E2E 못 받은 핀 기록", place, location });
    await addRecordPhoto(record.id, { sortOrder: 1 });
    const missingThumbUrl = "/e2e-missing-thumb.jpg";
    await page.route(`**${MAP_PHOTOS_PATH}?*`, async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as { items: { id: string; thumbUrl?: string }[] };
      await route.fulfill({ response, json: { items: body.items.map((item) => ({ ...item, thumbUrl: missingThumbUrl })) } });
    });
    await fakeMapSdk(page, { viewBox: toViewBoxAround(location) });

    try {
      // Act
      await openMap(page);
      const pin = getPhotoPin(page, place, 2);
      const pinImage = pin.locator("img");
      await expect(pinImage).toHaveAttribute("src", missingThumbUrl);
      await expect.poll(() => pinImage.evaluate((image: HTMLImageElement) => image.complete)).toBe(true);

      // Assert
      await expect(pinImage).toBeHidden();
      expect(await getVisibleCountPlace(pin, 2)).toBe("center");
    } finally {
      await record.remove();
    }
  });

  // 같은 곳의 모음 핀은 끝까지 당겨도 겹쳐 아래 핀을 누를 수 없다(#548)
  test("겹친 모음 핀을 누르면 겹친 핀들의 사진을 최근 기록부터 모음별 띠와 함께 보여 주고, 사진을 누르면 그 사진이 펼쳐진 기록 상세로 간다", async ({ page }) => {
    // Arrange: 같은 자리의 예전 기록 모음 하나와 최근 기록 모음 둘(위치를 주어 더한 사진은 새 모음이다)
    const place = `E2E 사진 줄 ${randomUUID()}`;
    const location = createUniqueLocation();
    const older = await createPhotoLocatedRecord({ title: "E2E 예전 데이트", place, location, date: "2026-01-02" });
    const newer = await createPhotoLocatedRecord({ title: "E2E 최근 데이트", place, location });
    const secondPhotoId = await addRecordPhoto(newer.id, { sortOrder: 1, location: { place, ...location }, takenAt: "2026-11-10T05:03:22+00:00" });
    await fakeMapSdk(page, { viewBox: toViewBoxAround(location) });

    try {
      await openMap(page);
      const pins = getPhotoPin(page, place, 1);
      await expect(pins).toHaveCount(3);

      // Act: 맨 아래(마지막) 핀을 눌러도
      await pressPhotoPin(pins.last());

      // Assert
      const strip = getStrip(page, place);
      await expect(strip.getByText("모음 3개 · 사진 3장")).toBeVisible();
      const links = strip.getByRole("link");
      await expect(links).toHaveCount(3);
      await expect(links.nth(0)).toContainText("E2E 최근 데이트");
      await expect(links.nth(1)).toContainText("2026.11.10 · 오후 2:03");
      await expect(links.nth(2)).toContainText("E2E 예전 데이트");
      await expect(strip.getByRole("list", { name: `${place} · 2026.01.02` }).getByRole("link")).toContainText("E2E 예전 데이트");

      // Act
      await links.nth(1).click();

      // Assert
      await page.waitForURL(`**/dates/${newer.id}?photo=${secondPhotoId}`);
      await expect(page.getByRole("region", { name: "사진" }).getByText("2 / 2")).toBeVisible();
    } finally {
      await older.remove();
      await newer.remove();
    }
  });

  test("상세에서 다른 사진으로 넘긴 뒤 돌아와 같은 사진을 다시 누르면 그 사진부터 보인다", async ({ page }) => {
    // Arrange
    const place = `E2E 다시 열기 ${randomUUID()}`;
    const location = createUniqueLocation();
    const record = await createPhotoLocatedRecord({ title: "E2E 다시 연 기록", place, location });
    await addRecordPhoto(record.id, { sortOrder: 1 });
    await fakeMapSdk(page, { viewBox: toViewBoxAround(location) });
    const carousel = page.getByRole("region", { name: "사진" });

    try {
      await openMap(page);
      await pressPhotoPin(getPhotoPin(page, place, 2));
      const secondLink = getStrip(page, place).getByRole("link").nth(1);
      await secondLink.click();
      await expect(carousel.getByText("2 / 2")).toBeVisible();
      await carousel.getByRole("button", { name: "이전 사진" }).click();
      await expect(carousel.getByText("1 / 2")).toBeVisible();
      await page.goBack();
      await page.waitForURL(`**${RECORDS_MAP_PATH}`);

      // Act
      await secondLink.click();

      // Assert
      await page.waitForURL(`**/dates/${record.id}?photo=*`);
      await expect(carousel.getByText("2 / 2")).toBeVisible();
    } finally {
      await record.remove();
    }
  });

  test("뒤로 가기로 상세에 돌아오면 넘겨 보던 사진을 그대로 둔다", async ({ page }) => {
    // Arrange
    const place = `E2E 되돌아오기 ${randomUUID()}`;
    const location = createUniqueLocation();
    const record = await createPhotoLocatedRecord({ title: "E2E 되돌아온 기록", place, location });
    await addRecordPhoto(record.id, { sortOrder: 1 });
    await fakeMapSdk(page, { viewBox: toViewBoxAround(location) });
    const carousel = page.getByRole("region", { name: "사진" });

    try {
      await openMap(page);
      await pressPhotoPin(getPhotoPin(page, place, 2));
      await getStrip(page, place).getByRole("link").nth(1).click();
      await carousel.getByRole("button", { name: "이전 사진" }).click();
      await expect(carousel.getByText("1 / 2")).toBeVisible();
      await page.goBack();
      await page.waitForURL(`**${RECORDS_MAP_PATH}`);

      // Act
      await page.goForward();

      // Assert
      await page.waitForURL(`**/dates/${record.id}?photo=*`);
      await expect(carousel.getByText("1 / 2")).toBeVisible();
    } finally {
      await record.remove();
    }
  });

  test("사진 핀을 누르면 받아 둔 대표 사진과 기록 제목·날짜를 바로 보여 주고, 대표 사진은 다시 내려받지 않는다", async ({ page }) => {
    // Arrange: 핀 썸네일을 받은 뒤의 사진 줄 요청은 테스트가 풀어 줄 때까지 붙잡아 둔다(느린 서버)
    const place = `E2E 바로 보기 ${randomUUID()}`;
    const location = createUniqueLocation();
    const record = await createPhotoLocatedRecord({ title: "E2E 바로 보기 기록", place, location, date: "2026-03-04" });
    await addRecordPhoto(record.id, { sortOrder: 1 });
    let isHolding = false;
    const release = Promise.withResolvers<void>();
    await page.route(`**${MAP_PHOTOS_PATH}?*`, async (route) => {
      if (isHolding) await release.promise;
      await route.continue();
    });
    await fakeMapSdk(page, { viewBox: toViewBoxAround(location) });

    try {
      await openMap(page);
      const pin = getPhotoPin(page, place, 2);
      const pinImage = pin.locator("img");
      await expect(pinImage).toHaveAttribute("src", /.+/);
      const pinThumbUrl = await pinImage.getAttribute("src");
      isHolding = true;

      // Act
      await pressPhotoPin(pin);

      // Assert: 서버 응답 전에 대표 사진 칸이 이미 있다
      const links = getStrip(page, place).getByRole("link");
      await expect(links).toHaveCount(1);
      await expect(links.first()).toContainText("E2E 바로 보기 기록");
      await expect(links.first()).toContainText("2026.03.04");
      await expect(links.first().locator("img")).toHaveAttribute("src", pinThumbUrl ?? "");

      // Act
      release.resolve();

      // Assert: 나머지 사진이 이어 붙고, 대표 사진 주소는 그대로다
      await expect(links).toHaveCount(2);
      await expect(links.first().locator("img")).toHaveAttribute("src", pinThumbUrl ?? "");
    } finally {
      release.resolve();
      await record.remove();
    }
  });

  test("핀 누름이 지도의 누름으로도 이어져도 방금 연 사진 줄을 닫지 않고, 그 뒤에 빈 곳을 누르면 닫는다", async ({ page }) => {
    // Arrange
    const place = `E2E 누름 겹침 ${randomUUID()}`;
    const location = createUniqueLocation();
    const record = await createPhotoLocatedRecord({ title: "E2E 누름 겹침 기록", place, location });
    await fakeMapSdk(page, { viewBox: toViewBoxAround(location) });
    const fireMapClick = () =>
      page.evaluate(() => {
        const { fakeMap } = window as unknown as FakeWindow;
        fakeMap.fire(fakeMap.map, "click");
      });

    try {
      await openMap(page);
      const pin = getPhotoPin(page, place, 1);
      await expect(pin).toBeAttached();

      // Act: 휴대폰에서 핀을 누르면 지도도 누름을 받는 경우를 흉내 낸다
      await pin.evaluate((element: HTMLElement) => {
        element.click();
        const { fakeMap } = window as unknown as FakeWindow;
        fakeMap.fire(fakeMap.map, "click");
      });

      // Assert
      const strip = getStrip(page, place);
      await expect(strip).toBeVisible();

      // Act + Assert: 조금 지나 빈 곳을 누르면 닫는다
      await expect(async () => {
        await fireMapClick();
        await expect(strip).toBeHidden({ timeout: 200 });
      }).toPass();
    } finally {
      await record.remove();
    }
  });

  test("화면 안에 낱개로 보이는 사진 핀의 썸네일만 받고, 지도를 옮기면 새로 보이는 핀만 받는다", async ({ page }) => {
    // Arrange
    const locations = [createUniqueLocation(), createUniqueLocation(), createUniqueLocation()] as const;
    const records = await Promise.all(
      locations.map((location, index) => createPhotoLocatedRecord({ title: `E2E 썸네일 ${index}`, place: `E2E 썸네일 ${index} ${randomUUID()}`, location })),
    );
    const [first, second, third] = records.map(({ photoIds }) => photoIds[0] ?? "");
    const requests = recordMapPhotoRequests(page);
    await fakeMapSdk(page, { viewBox: toViewBoxAround(locations[0]) });

    try {
      // Act
      await openMap(page);

      // Assert: 처음에는 화면 안의 첫 핀만 받는다
      await expect.poll(() => requests).toEqual([[first]]);

      // Act: 둘째 핀 쪽으로 옮겼다가 첫 핀으로 돌아온 뒤 셋째 핀으로 옮긴다
      await moveFakeMap(page, toViewBoxAround(locations[1]));
      await expect.poll(() => requests).toEqual([[first], [second]]);
      await moveFakeMap(page, toViewBoxAround(locations[0]));
      await moveFakeMap(page, toViewBoxAround(locations[2]));

      // Assert: 받아 둔 첫 핀은 다시 받지 않는다(받았다면 셋째보다 먼저 보냈다)
      await expect.poll(() => requests).toEqual([[first], [second], [third]]);
    } finally {
      for (const record of records) await record.remove();
    }
  });

  test("사진이 많은 자리는 사진 줄을 옆으로 넘겨 끝에 가까워지면 이어 받는다", async ({ page }) => {
    // Arrange: 첫 모음(1장)과 같은 자리의 13장 모음. 겹친 핀이라 함께 열려 14장을 이어 받는다
    const place = `E2E 이어 받기 ${randomUUID()}`;
    const location = createUniqueLocation();
    const record = await createPhotoLocatedRecord({ title: "E2E 사진 많은 기록", place, location });
    await addLocatedPhotoRows(record.id, { count: 13, location: { place, ...location } });
    await fakeMapSdk(page, { viewBox: toViewBoxAround(location) });
    const requests = recordMapPhotoRequests(page);

    try {
      await openMap(page);
      await expect(getPhotoPin(page, place, 13).locator("img")).toHaveAttribute("src", /.+/);

      // Act
      await pressPhotoPin(getPhotoPin(page, place, 13));
      const links = getStrip(page, place).getByRole("link");
      await expect(links).toHaveCount(12);
      await links.last().scrollIntoViewIfNeeded();

      // Assert
      await expect(links).toHaveCount(14);
      expect(requests.slice(-2).map((ids) => ids.length)).toEqual([12, 2]);
    } finally {
      await record.remove();
    }
  });

  test("주소가 없던 대표 사진은 지도를 옮겼다 돌아와도 다시 받지 않는다", async ({ page }) => {
    // Arrange: 받는 사이 지워진 것처럼 첫 응답을 비운다
    const place = `E2E 없는 썸네일 ${randomUUID()}`;
    const location = createUniqueLocation();
    const record = await createPhotoLocatedRecord({ title: "E2E 없는 썸네일 기록", place, location });
    await page.route(`**${MAP_PHOTOS_PATH}?*`, (route) => route.fulfill({ json: { items: [] } }));
    const requests = recordMapPhotoRequests(page);
    await fakeMapSdk(page, { viewBox: toViewBoxAround(location) });

    try {
      await openMap(page);
      await expect.poll(() => requests).toEqual([record.photoIds]);

      // Act
      await moveFakeMap(page, toViewBoxAround(createUniqueLocation()));
      await moveFakeMap(page, toViewBoxAround(location));

      // Assert: 옮긴 뒤 다시 받았다면 이 사이에 요청이 남는다
      await page.waitForTimeout(500);
      expect(requests).toEqual([record.photoIds]);
    } finally {
      await record.remove();
    }
  });

  test("사진 줄의 썸네일 주소가 만료돼 받지 못하면 그 사진만 새 주소를 받아 다시 그린다", async ({ page }) => {
    // Arrange: 사진 줄의 첫 응답에서 둘째 사진 주소를 받을 수 없는 주소로 바꾼다
    const place = `E2E 만료 주소 ${randomUUID()}`;
    const location = createUniqueLocation();
    const record = await createPhotoLocatedRecord({ title: "E2E 만료 주소 기록", place, location });
    const secondPhotoId = await addRecordPhoto(record.id, { sortOrder: 1 });
    let isExpiredSent = false;
    await page.route(`**${MAP_PHOTOS_PATH}?*`, async (route) => {
      const ids = new URL(route.request().url()).searchParams.get("ids")?.split(",") ?? [];
      if (isExpiredSent || ids.length < 2) return route.continue();
      isExpiredSent = true;
      const response = await route.fetch();
      const body = (await response.json()) as { items: { id: string; thumbUrl?: string }[] };
      const items = body.items.map((item) => (item.id === secondPhotoId ? { ...item, thumbUrl: "/e2e-expired-thumb.jpg" } : item));
      await route.fulfill({ response, json: { items } });
    });
    const requests = recordMapPhotoRequests(page);
    await fakeMapSdk(page, { viewBox: toViewBoxAround(location) });

    try {
      await openMap(page);

      // Act
      await pressPhotoPin(getPhotoPin(page, place, 2));

      // Assert
      const secondImage = getStrip(page, place).getByRole("link").nth(1).locator("img");
      await expect(secondImage).toHaveAttribute("src", /^(?!\/e2e-expired-thumb).+/);
      await expect.poll(() => secondImage.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
      expect(requests.at(-1)).toEqual([secondPhotoId]);
    } finally {
      await record.remove();
    }
  });

  test("핀을 그린 뒤 사진이 모두 지워진 자리를 누르면 지워졌다고 알려 준다", async ({ page }) => {
    // Arrange
    const place = `E2E 지워진 자리 ${randomUUID()}`;
    const location = createUniqueLocation();
    const record = await createPhotoLocatedRecord({ title: "E2E 지워진 자리 기록", place, location });
    await fakeMapSdk(page, { viewBox: toViewBoxAround(location) });

    try {
      await openMap(page);
      const pin = getPhotoPin(page, place, 1);
      await expect(pin).toBeAttached();
      await record.remove();

      // Act
      await pressPhotoPin(pin);

      // Assert
      const strip = getStrip(page, place);
      await expect(strip.getByText("이 자리 사진이 모두 지워졌어요.")).toBeVisible();
      await expect(strip.getByText("사진 0장")).toBeVisible();
    } finally {
      await record.remove();
    }
  });
});
