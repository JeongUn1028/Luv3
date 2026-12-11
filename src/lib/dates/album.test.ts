import { describe, expect, it } from "vitest";
import { formatPeriodMonthDay, formatPeriodWithYear, groupByYear, toAlbumTiles, toLatestRecord, toTagSuggestions, type AlbumRow, type AlbumTile } from "./album";

const tile = (overrides: Partial<AlbumTile>): AlbumTile => ({
  id: "r",
  date: "2026-11-02",
  endDate: undefined,
  title: "기록",
  thumb: undefined,
  tags: [],
  ...overrides,
});

// 달마다 나누면 기록이 홀수인 달마다 줄 오른쪽이 비어, 한 해 안은 이어 보이고 해가 바뀌는 곳에만 연도 줄을 둔다(#611)
describe("groupByYear", () => {
  const toSummary = (years: ReturnType<typeof groupByYear>) => years.map(({ year, hasYearLine, tiles }) => [year, hasYearLine, tiles.map(({ id }) => id)]);

  it("한 해 안은 달이 달라도 한 묶음이고, 받은 순서(최신순)를 지킨다", () => {
    const years = groupByYear(
      [tile({ id: "a", date: "2026-12-10" }), tile({ id: "b", date: "2026-11-15" }), tile({ id: "c", date: "2026-10-04" })],
      "2026",
    );
    expect(toSummary(years)).toEqual([["2026", false, ["a", "b", "c"]]]);
  });

  it("맨 앞이 올해면 연도 줄 없이 두고, 해가 바뀌는 곳부터 연도 줄을 둔다", () => {
    const years = groupByYear(
      [tile({ id: "a", date: "2026-12-10" }), tile({ id: "b", date: "2025-12-24" }), tile({ id: "c", date: "2025-01-03" }), tile({ id: "d", date: "2023-05-05" })],
      "2026",
    );
    expect(toSummary(years)).toEqual([
      ["2026", false, ["a"]],
      ["2025", true, ["b", "c"]],
      ["2023", true, ["d"]],
    ]);
  });

  it("올해 기록이 없으면 맨 앞 묶음에도 연도 줄을 둔다", () => {
    const years = groupByYear([tile({ id: "a", date: "2025-12-24" }), tile({ id: "b", date: "2024-03-01" })], "2026");
    expect(toSummary(years)).toEqual([
      ["2025", true, ["a"]],
      ["2024", true, ["b"]],
    ]);
  });

  it("이어 받은 묶음이 같은 해로 이어지면 연도 줄은 한 번만 나온다", () => {
    const firstPage = [tile({ id: "a", date: "2026-01-02" }), tile({ id: "b", date: "2025-12-30" })];
    const nextPage = [tile({ id: "c", date: "2025-12-29" }), tile({ id: "d", date: "2025-06-01" })];
    expect(toSummary(groupByYear([...firstPage, ...nextPage], "2026"))).toEqual([
      ["2026", false, ["a"]],
      ["2025", true, ["b", "c", "d"]],
    ]);
  });

  it("기록이 없으면 빈 배열이다", () => {
    expect(groupByYear([], "2026")).toEqual([]);
  });
});

// 그리드 칸은 월.일만 보여 주므로, 화면 읽기에서는 이름에 연도를 넣어 어느 해 기록인지 알린다(#611)
describe("formatPeriodWithYear", () => {
  it("하루짜리는 연.월.일이다", () => {
    expect(formatPeriodWithYear({ date: "2026-11-02", endDate: undefined })).toBe("2026.11.02");
  });

  it("같은 해 기간은 끝 날짜의 연도를 뺀다", () => {
    expect(formatPeriodWithYear({ date: "2026-10-31", endDate: "2026-11-02" })).toBe("2026.10.31–11.02");
  });

  it("해가 바뀌는 기간은 끝 날짜에도 연도를 쓴다", () => {
    expect(formatPeriodWithYear({ date: "2025-12-30", endDate: "2026-01-02" })).toBe("2025.12.30–2026.01.02");
  });
});

describe("formatPeriodMonthDay", () => {
  it("하루짜리는 월.일만 쓴다", () => {
    expect(formatPeriodMonthDay({ date: "2026-11-02", endDate: undefined })).toBe("11.02");
  });

  it("같은 달 기간은 시작과 끝의 월.일을 잇는다", () => {
    expect(formatPeriodMonthDay({ date: "2026-11-01", endDate: "2026-11-03" })).toBe("11.01–11.03");
  });

  it("달이 바뀌는 기간도 같은 모양이다", () => {
    expect(formatPeriodMonthDay({ date: "2026-10-31", endDate: "2026-11-02" })).toBe("10.31–11.02");
  });

  it("해가 바뀌는 기간도 연도 없이 쓴다", () => {
    expect(formatPeriodMonthDay({ date: "2026-12-31", endDate: "2027-01-02" })).toBe("12.31–01.02");
  });
});

describe("toAlbumTiles", () => {
  const row: AlbumRow = {
    id: "a",
    date: "2026-11-02",
    end_date: null,
    title: "산책",
    tags: [],
    cover: null,
  };

  it("대표 사진 썸네일에 경로·서명 URL·만료 시각을 붙이고, 빈 끝 날짜는 undefined로 바꾼다", () => {
    const tiles = toAlbumTiles(
      [
        { ...row, id: "a", date: "2026-11-02", end_date: "2026-11-03", title: "산책", cover: { thumb_path: "a/p_thumb.jpg" } },
        { ...row, id: "b", date: "2026-11-01", title: "카페" },
      ],
      [{ path: "a/p_thumb.jpg", signedUrl: "https://example.test/a", expiresAt: 1000 }],
    );
    expect(tiles).toEqual([
      { id: "a", date: "2026-11-02", endDate: "2026-11-03", title: "산책", thumb: { path: "a/p_thumb.jpg", url: "https://example.test/a", expiresAt: 1000 }, tags: [] },
      { id: "b", date: "2026-11-01", endDate: undefined, title: "카페", thumb: undefined, tags: [] },
    ]);
  });

  it("서명 URL을 받지 못한 사진은 썸네일 없이 둔다", () => {
    const [first] = toAlbumTiles(
      [{ ...row, cover: { thumb_path: "a/p_thumb.jpg" } }],
      [{ path: "a/p_thumb.jpg", signedUrl: null, expiresAt: undefined }],
    );
    expect(first?.thumb).toBeUndefined();
  });
});

describe("toTagSuggestions", () => {
  it("많이 쓴 순서로, 수가 같으면 가나다순으로 줄 세운다", () => {
    expect(
      toTagSuggestions([
        { tag: "여행", count: 1 },
        { tag: "카페", count: 2 },
        { tag: "산책", count: 1 },
      ]),
    ).toEqual(["카페", "산책", "여행"]);
  });

  it("태그가 없으면 빈 목록이다", () => {
    expect(toTagSuggestions([])).toEqual([]);
  });
});

describe("toLatestRecord", () => {
  const latestRow: AlbumRow = {
    id: "a",
    date: "2026-11-02",
    end_date: null,
    title: "산책",
    tags: [],
    cover: { thumb_path: "a/p_thumb.jpg" },
  };

  // 홈은 휴대폰이 썸네일 주소를 경로로 기억해 다시 쓴다(#219)
  it("가장 최근 기록에 썸네일의 경로·주소·만료 시각을 붙인다", () => {
    const record = toLatestRecord([latestRow], [{ path: "a/p_thumb.jpg", signedUrl: "https://example.test/a", expiresAt: 1000 }]);

    expect(record).toMatchObject({ id: "a", title: "산책", thumb: { path: "a/p_thumb.jpg", url: "https://example.test/a", expiresAt: 1000 } });
  });

  it("대표 사진이 없거나 서명하지 못했으면 썸네일이 없고, 기록이 없으면 undefined다", () => {
    expect(toLatestRecord([{ ...latestRow, cover: null }], [])?.thumb).toBeUndefined();
    expect(toLatestRecord([latestRow], [{ path: "a/p_thumb.jpg", signedUrl: null, expiresAt: undefined }])?.thumb).toBeUndefined();
    expect(toLatestRecord([], [])).toBeUndefined();
  });
});
