import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { toShortRegionName } from "@/lib/places/region-name";
import { addRecordPhoto, createDisposableRecord } from "./support/seed";
import { expect, openScreen, test } from "./support/test";

// 사진 장소 줄(#551). 장소 이름이 길어도 핀 아이콘·장소 이름·동 이름이 한 문장처럼 이어서 흐른다.
// 예전에는 셋이 따로 줄을 바꿔, 핀이 혼자 한 줄을 차지하고 동 이름이 남은 자리를 두고 다음 줄로 떨어졌다

/** 30자 장소 이름. 두 기기 모두 상세에서 두 줄로 꺾이고 마지막 줄 뒤에 동 이름이 들어갈 자리가 남는다 */
const LONG_PLACE_NAME = "을지로 골목 끝 오래된 노포 곰탕집 이층 창가 쪽 자리";
/** 띄어쓰기 없는 30자 장소 이름. 낱말 단위로 줄을 바꾸면 한 낱말이라 핀 뒤에서 줄이 바뀌기 쉽다 */
const SPACELESS_PLACE_NAME = "을지로골목끝오래된노포곰탕집이층창가쪽자리맞은편작은방하나더";
const LONG_REGION = "서울특별시 종로구 종로1·2·3·4가동";
/** 동 이름 앞의 가운뎃점과 줄바꿈 없는 빈칸. 장소 이름 안의 "·"와 헷갈리지 않게 빈칸까지 함께 찾는다 */
const SEPARATOR = `·${String.fromCharCode(0xa0)}`;
const LOCATION = { place: LONG_REGION, lat: 37.57, lng: 126.99 };

interface Box {
  top: number;
  bottom: number;
}

interface PlaceLine {
  icon: Box;
  /** 글의 첫 글자 */
  firstChar: Box;
  /** 장소 이름의 마지막 글자. 이름이 없으면 undefined */
  nameLastChar: Box | undefined;
  /** 동 이름 앞의 가운뎃점. 이름이 없으면 undefined */
  separator: Box | undefined;
  /** 동 이름의 첫 글자와 마지막 글자. 한 낱말이라 같은 줄에 있어야 한다 */
  regionFirstChar: Box;
  regionLastChar: Box;
}

const getPlaceLine = (scope: Page | Locator): Locator => scope.locator("p", { hasText: "찍은 곳:" }).locator("visible=true");

/** 장소 줄에서 아이콘과 글자 몇 개의 위치를 잰다. 글자는 줄 단위로 비교하려고 한 글자씩 잰다 */
const measurePlaceLine = (line: Locator, { placeName, region }: { placeName: string | undefined; region: string }): Promise<PlaceLine> =>
  line.evaluate(
    (paragraph, { placeName, region, separator }) => {
      const toBox = (rect: DOMRect) => ({ top: rect.top, bottom: rect.bottom });
      // 핀과 첫 글자를 따로 묶어 한 이름이 여러 글 조각으로 나뉘므로, 문단 전체 글에서 찾은 뒤 그 글자가 든 조각을 잰다
      const textNodes: Text[] = [];
      const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node instanceof Text) textNodes.push(node);
      }
      const fullText = textNodes.map((node) => node.data).join("");
      const measureChar = (text: string, position: "first" | "last") => {
        const start = fullText.indexOf(text);
        if (start < 0) throw new Error(`장소 줄에 "${text}"가 없다`);
        let rest = position === "first" ? start : start + text.length - 1;
        for (const node of textNodes) {
          if (rest < node.data.length) {
            const range = document.createRange();
            range.setStart(node, rest);
            range.setEnd(node, rest + 1);
            return toBox(range.getBoundingClientRect());
          }
          rest -= node.data.length;
        }
        throw new Error(`장소 줄에서 "${text}"의 위치를 찾지 못했다`);
      };
      const icon = paragraph.querySelector("svg");
      if (!icon) throw new Error("장소 줄에 핀 아이콘이 없다");
      return {
        icon: toBox(icon.getBoundingClientRect()),
        firstChar: measureChar(placeName ?? region, "first"),
        nameLastChar: placeName ? measureChar(placeName, "last") : undefined,
        separator: placeName ? measureChar(separator, "first") : undefined,
        regionFirstChar: measureChar(region, "first"),
        regionLastChar: measureChar(region, "last"),
      };
    },
    { placeName, region, separator: SEPARATOR },
  );

/**
 * 두 상자의 세로 가운데가 작은 쪽 높이의 절반보다 가까우면 같은 줄이다.
 * 글자 상자는 줄 간격보다 커서 위아래 줄끼리도 조금 겹치므로, 겹침이 아니라 가운데로 견준다
 */
const isSameLine = (a: Box | undefined, b: Box | undefined): boolean => {
  if (a === undefined || b === undefined) return false;
  const center = (box: Box) => (box.top + box.bottom) / 2;
  const halfHeight = Math.min(a.bottom - a.top, b.bottom - b.top) / 2;
  return Math.abs(center(a) - center(b)) < halfHeight;
};

const openRecordAtPlacePhoto = async (page: Page, { placeName }: { placeName: string | undefined }): Promise<{ title: string; remove: () => Promise<void> }> => {
  const id = randomUUID();
  const title = `E2E 장소 줄 ${id.slice(0, 6)}`;
  const remove = await createDisposableRecord({ id, title });
  // 첫 사진은 기본 위치 모음이라, 장소를 붙인 모음의 사진을 두 번째로 더하고 그 사진을 지정한 주소로 연다.
  // "다음 사진"을 누르면 부하가 클 때 화면이 준비되기 전에 눌려 첫 사진에 머물 수 있다
  const photoId = await addRecordPhoto(id, { sortOrder: 1, location: LOCATION, groupPlaceName: placeName });
  await openScreen(page, `/dates/${id}?photo=${photoId}`, page.getByRole("heading", { name: title }));
  await expect(getPlaceLine(page)).toContainText(placeName ?? toShortRegionName(LONG_REGION));
  return { title, remove };
};

test.describe("사진 장소 줄", () => {
  test("장소 이름이 길면 핀은 이름 첫 줄에 붙고, 동 이름은 끊기지 않고 이름 마지막 줄 뒤에 이어진다(상세와 크게 보기)", async ({ page }) => {
    // Arrange
    const { title, remove } = await openRecordAtPlacePhoto(page, { placeName: LONG_PLACE_NAME });
    const region = toShortRegionName(LONG_REGION);

    try {
      // Act
      const detail = await measurePlaceLine(getPlaceLine(page), { placeName: LONG_PLACE_NAME, region });
      await page.getByRole("button", { name: `${title} 사진 2 크게 보기` }).locator("visible=true").click();
      const viewer = page.getByRole("dialog", { name: `${title} 사진` });
      await expect(getPlaceLine(viewer)).toContainText(LONG_PLACE_NAME);
      const enlarged = await measurePlaceLine(getPlaceLine(viewer), { placeName: LONG_PLACE_NAME, region });

      // Assert: 상세는 이름이 두 줄로 꺾이고 마지막 줄 뒤에 동 이름이 들어갈 자리가 남는다.
      // 크게 보기는 폭이 넓어 이름이 한 줄을 거의 채우므로, 동 이름이 글처럼 통째로 다음 줄로 넘어가도 된다
      expect(isSameLine(detail.firstChar, detail.nameLastChar)).toBe(false);
      expect(isSameLine(detail.nameLastChar, detail.separator)).toBe(true);
      for (const line of [detail, enlarged]) {
        expect(isSameLine(line.icon, line.firstChar)).toBe(true);
        // 가운뎃점만 줄 끝에 남지 않는다
        expect(isSameLine(line.separator, line.regionFirstChar)).toBe(true);
        // 한국어는 글자마다 줄을 바꿀 수 있어, 낱말 단위로 바꾸지 않으면 "종로 / 동"처럼 끊긴다
        expect(isSameLine(line.regionFirstChar, line.regionLastChar)).toBe(true);
      }
    } finally {
      await remove();
    }
  });

  test("띄어쓰기 없는 긴 장소 이름도 핀은 이름 첫 줄에 붙는다(상세와 크게 보기)", async ({ page }) => {
    // Arrange
    const { title, remove } = await openRecordAtPlacePhoto(page, { placeName: SPACELESS_PLACE_NAME });
    const region = toShortRegionName(LONG_REGION);

    try {
      // Act
      const detail = await measurePlaceLine(getPlaceLine(page), { placeName: SPACELESS_PLACE_NAME, region });
      await page.getByRole("button", { name: `${title} 사진 2 크게 보기` }).locator("visible=true").click();
      const viewer = page.getByRole("dialog", { name: `${title} 사진` });
      await expect(getPlaceLine(viewer)).toContainText(SPACELESS_PLACE_NAME);
      const enlarged = await measurePlaceLine(getPlaceLine(viewer), { placeName: SPACELESS_PLACE_NAME, region });

      // Assert: 한 낱말이 줄보다 길어도 핀 뒤가 아니라 이름 안에서 줄을 바꾼다
      for (const line of [detail, enlarged]) {
        expect(isSameLine(line.firstChar, line.nameLastChar)).toBe(false);
        expect(isSameLine(line.icon, line.firstChar)).toBe(true);
      }
    } finally {
      await remove();
    }
  });

  test("장소 이름이 없으면 핀은 동 이름과 같은 줄에 있다", async ({ page }) => {
    // Arrange
    const { remove } = await openRecordAtPlacePhoto(page, { placeName: undefined });

    try {
      // Act
      const line = await measurePlaceLine(getPlaceLine(page), { placeName: undefined, region: toShortRegionName(LONG_REGION) });

      // Assert
      expect(isSameLine(line.icon, line.firstChar)).toBe(true);
    } finally {
      await remove();
    }
  });
});
