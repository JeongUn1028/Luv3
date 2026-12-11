import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AlbumGrid } from "@/components/dates/AlbumGrid";
import type { AlbumTile } from "@/lib/dates/album";

// 글자 크기·어둡게 까는 정도는 캡처로 확인한다. Vitest(node)는 HTML로 그려 칸 글자와 칸 이름만 고정한다(서버에서는 사진을 그리지 않아 사진 설명은 E2E가 본다)

const createTile = (overrides: Partial<AlbumTile> = {}): AlbumTile => ({
  id: "r1",
  date: "2026-11-28",
  endDate: undefined,
  title: "성수 산책",
  tags: [],
  thumb: { path: "r1/p1_thumb.jpg", url: "https://example.test/r1/p1_thumb.jpg", expiresAt: Date.UTC(2099, 0, 1) },
  ...overrides,
});

/** 그린 HTML에서 태그를 지운 글자 */
const toText = (html: string): string => html.replace(/<[^>]+>/g, "");

/** 화면에 넘기는 올해. 시계와 상관없이 넘긴 해를 올해로 보는지 보려고 지금과 다른 해로 둔다. 맨 앞 올해 묶음에는 연도 줄이 없다 */
const thisYear = 2030;
const lastYear = thisYear - 1;

/** 그린 HTML의 제목(h2) 글자 */
const readHeadings = (html: string): string[] => Array.from(html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/g), ([, text = ""]) => toText(text));

/** 칸 링크 하나의 HTML */
const readTileLink = (html: string): string => /<a\b[\s\S]*?<\/a>/.exec(html)?.[0] ?? "";

describe("AlbumGrid", () => {
  // 날짜만 보여 어떤 데이트인지 들어가 봐야 알았다(#553)
  it("기간 기록을 그리면 칸에 제목과 기간을 쓰고 칸 이름은 제목, 기간 순이다", () => {
    // Arrange
    const tiles = [createTile({ date: "2026-11-21", endDate: "2026-11-24", title: "제주도 3박 4일" })];

    // Act
    const link = readTileLink(renderToStaticMarkup(<AlbumGrid tiles={tiles} currentYear={String(thisYear)} />));

    // Assert
    expect(toText(link)).toBe("제주도 3박 4일11.21–11.24");
    expect(link).toContain('aria-label="제주도 3박 4일, 2026.11.21–11.24"');
  });

  it("사진이 없는 기록을 그리면 사진 없이 같은 자리에 제목과 날짜를 쓴다", () => {
    // Arrange
    const tiles = [createTile({ title: "집에서 영화 보기", date: "2026-11-09", thumb: undefined })];

    // Act
    const link = readTileLink(renderToStaticMarkup(<AlbumGrid tiles={tiles} currentYear={String(thisYear)} />));

    // Assert
    expect(link).not.toContain("<img");
    expect(toText(link)).toBe("집에서 영화 보기11.09");
    expect(link).toContain('aria-label="집에서 영화 보기, 2026.11.09"');
  });

  // 달마다 나누면 기록이 홀수인 달마다 줄 오른쪽이 비었다(#611)
  it("올해 기록은 달이 달라도 연도 줄 없이 한 목록으로 이어 그린다", () => {
    // Arrange
    const tiles = [createTile({ id: "a", date: `${thisYear}-12-01` }), createTile({ id: "b", date: `${thisYear}-11-01` }), createTile({ id: "c", date: `${thisYear}-01-01` })];

    // Act
    const html = renderToStaticMarkup(<AlbumGrid tiles={tiles} currentYear={String(thisYear)} />);

    // Assert
    expect(readHeadings(html)).toEqual([]);
    expect(html.match(/<ul\b/g)).toHaveLength(1);
  });

  it("해가 바뀌는 곳에만 그해 연도 줄을 둔다", () => {
    // Arrange
    const tiles = [
      createTile({ id: "a", date: `${thisYear}-01-02` }),
      createTile({ id: "b", date: `${lastYear}-12-30` }),
      createTile({ id: "c", date: `${lastYear}-03-01` }),
      createTile({ id: "d", date: `${lastYear - 2}-05-05` }),
    ];

    // Act
    const html = renderToStaticMarkup(<AlbumGrid tiles={tiles} currentYear={String(thisYear)} />);

    // Assert
    expect(readHeadings(html)).toEqual([String(lastYear), String(lastYear - 2)]);
    expect(html.match(/<ul\b/g)).toHaveLength(3);
  });

  it("올해 기록이 없으면 맨 위에도 연도 줄을 둔다", () => {
    // Arrange
    const tiles = [createTile({ id: "a", date: `${lastYear}-12-30` })];

    // Act
    const html = renderToStaticMarkup(<AlbumGrid tiles={tiles} currentYear={String(thisYear)} />);

    // Assert
    expect(readHeadings(html)).toEqual([String(lastYear)]);
  });
});
