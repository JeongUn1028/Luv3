import { describe, expect, it } from "vitest";
import { formatSpotDate, toPhotoSpotLabel, toPhotoSpots, toStripSpotPhotos, type MapPhotoRow, type MapPhotoSpot } from "./map-spots";

const SEONGSU = { lat: 37.5444, lng: 127.0396 };
const OLDER = { date: "2026-03-14", created_at: "2026-03-14T10:00:00+00:00" };
const NEWER = { date: "2026-11-10", created_at: "2026-11-10T10:00:00+00:00" };

const createPhotoRow = (overrides: Partial<MapPhotoRow> = {}): MapPhotoRow => ({
  id: "p1",
  date_id: "r1",
  group_id: "g1",
  sort_order: 0,
  place: "성동구 성수1가1동",
  place_lat: SEONGSU.lat,
  place_lng: SEONGSU.lng,
  place_name: null,
  record: { date: "2026-11-01", created_at: "2026-11-01T10:00:00+00:00" },
  ...overrides,
});

describe("toPhotoSpots", () => {
  // 핀을 누르면 뜨는 사진 줄 머리에 이 이름이 나온다(#317)
  it("핀 이름은 모음에 붙인 장소 이름을, 없으면 다듬은 동 이름을 쓴다", () => {
    const named = toPhotoSpots([createPhotoRow({ place_name: "골목 끝 카페" })]);
    const unnamed = toPhotoSpots([createPhotoRow()]);

    expect(named.map(({ place }) => place)).toEqual(["골목 끝 카페"]);
    expect(unnamed.map(({ place }) => place)).toEqual(["성수동"]);
  });

  it("한 모음의 사진은 핀 하나에 모이고, 모음 첫 사진 좌표에 꽂아 기록 날짜를 함께 담는다", () => {
    // Arrange: 한 모음의 사진 3장
    const rows = [
      createPhotoRow({ id: "p3", sort_order: 2 }),
      createPhotoRow({ id: "p1", sort_order: 0 }),
      createPhotoRow({ id: "p2", sort_order: 1 }),
    ];

    // Act
    const spots = toPhotoSpots(rows);

    // Assert
    expect(spots).toEqual([{ key: "p1", lat: SEONGSU.lat, lng: SEONGSU.lng, place: "성수동", date: "2026-11-01", photoIds: ["p1", "p2", "p3"] }]);
  });

  // 사진을 따로 올렸으면 위치가 같아도 따로 둔다(#548 사용자 결정)
  it("같은 좌표여도 다른 기록의 모음은 핀을 따로 둔다", () => {
    const rows = [
      createPhotoRow({ id: "예전", date_id: "r-old", group_id: "g-old", record: OLDER }),
      createPhotoRow({ id: "최근", date_id: "r-new", group_id: "g-new", record: NEWER }),
    ];
    expect(toPhotoSpots(rows).map(({ key, photoIds }) => ({ key, photoIds }))).toEqual([
      { key: "최근", photoIds: ["최근"] },
      { key: "예전", photoIds: ["예전"] },
    ]);
  });

  it("같은 기록 안 같은 좌표의 두 모음도 핀을 따로 두고 모음 순서대로 둔다", () => {
    const rows = [
      createPhotoRow({ id: "둘째 모음", group_id: "g2", sort_order: 2, place_name: "골목 끝 카페" }),
      createPhotoRow({ id: "첫째 모음 1", group_id: "g1", sort_order: 0, place_name: "골목 끝 카페" }),
      createPhotoRow({ id: "첫째 모음 2", group_id: "g1", sort_order: 1, place_name: "골목 끝 카페" }),
    ];
    expect(toPhotoSpots(rows).map(({ photoIds }) => photoIds)).toEqual([["첫째 모음 1", "첫째 모음 2"], ["둘째 모음"]]);
  });

  it("최근 기록의 모음부터 두고, 같은 날 쓴 기록은 나중에 쓴 기록의 모음이 먼저다", () => {
    // Arrange
    const rows = [
      createPhotoRow({ id: "예전", date_id: "r-old", group_id: "g-old", record: OLDER }),
      createPhotoRow({ id: "먼저 쓴", date_id: "r1", group_id: "g1", record: { date: "2026-11-01", created_at: "2026-11-01T09:00:00+00:00" } }),
      createPhotoRow({ id: "나중 쓴", date_id: "r2", group_id: "g2", record: { date: "2026-11-01", created_at: "2026-11-01T18:00:00+00:00" } }),
    ];

    // Act & Assert
    expect(toPhotoSpots(rows).map(({ key }) => key)).toEqual(["나중 쓴", "먼저 쓴", "예전"]);
  });
});

describe("formatSpotDate", () => {
  it("기록 날짜를 연도까지 점으로 이어 적는다", () => {
    expect(formatSpotDate("2026-11-22")).toBe("2026.11.22");
  });
});

describe("toStripSpotPhotos", () => {
  const createSpot = (key: string, photoIds: string[]): MapPhotoSpot => ({ key, lat: 0, lng: 0, place: "성수동", date: "2026-11-01", photoIds });

  it("받은 사진을 핀 순서대로 핀별로 나누고, 받은 사진이 없는 핀은 뺀다", () => {
    // Arrange: 셋째 핀은 아직 받지 않았다
    const spots = [createSpot("a1", ["a1", "a2"]), createSpot("b1", ["b1"]), createSpot("c1", ["c1"])];
    const photos = [{ id: "a1" }, { id: "a2" }, { id: "b1" }];

    // Act
    const grouped = toStripSpotPhotos(spots, photos);

    // Assert
    expect(grouped.map(({ spot, photos: spotPhotos }) => [spot.key, spotPhotos.map(({ id }) => id)])).toEqual([
      ["a1", ["a1", "a2"]],
      ["b1", ["b1"]],
    ]);
  });
});

describe("toPhotoSpotLabel", () => {
  // 같은 곳의 다른 모음 핀이 같은 이름으로 읽혔다(#548)
  it("장소·장수에 기록 날짜를 붙인다", () => {
    const spot: MapPhotoSpot = { key: "p1", lat: 0, lng: 0, place: "골목 끝 카페", date: "2026-11-22", photoIds: ["p1", "p2", "p3"] };
    expect(toPhotoSpotLabel(spot)).toBe("골목 끝 카페 사진 3장 · 2026.11.22");
  });
});
