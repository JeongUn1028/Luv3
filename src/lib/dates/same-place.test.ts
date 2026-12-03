import { describe, expect, it } from "vitest";
import { isSamePlace, SAME_SPOT_RADIUS_M, toPlaceNameKey } from "./same-place";

describe("toPlaceNameKey", () => {
  it("띄어쓰기와 대소문자만 다른 이름은 같은 열쇠가 된다", () => {
    expect(toPlaceNameKey("스타벅스 성수점")).toBe(toPlaceNameKey("스타벅스성수점"));
    expect(toPlaceNameKey(" Onion ")).toBe(toPlaceNameKey("onion"));
  });

  it("이름이 없거나 공백뿐이면 undefined를 돌려준다", () => {
    expect(toPlaceNameKey(null)).toBeUndefined();
    expect(toPlaceNameKey(undefined)).toBeUndefined();
    expect(toPlaceNameKey("  ")).toBeUndefined();
  });
});

describe("isSamePlace", () => {
  it("거리 안이고 이름이 같거나 한쪽에 없으면 같은 곳으로 본다", () => {
    expect(isSamePlace({ distanceMeters: 15, radiusMeters: 20, placeNameKeys: ["카페", "카페"] })).toBe(true);
    expect(isSamePlace({ distanceMeters: 15, radiusMeters: 20, placeNameKeys: ["카페", undefined] })).toBe(true);
    expect(isSamePlace({ distanceMeters: 15, radiusMeters: 20, placeNameKeys: [undefined, undefined] })).toBe(true);
  });

  it("거리 안이어도 둘 다 이름이 있고 다르면 다른 곳으로 본다", () => {
    expect(isSamePlace({ distanceMeters: 15, radiusMeters: 20, placeNameKeys: ["카페", "빵집"] })).toBe(false);
  });

  // 같은 건물의 두 가게는 핀이 겹쳐 아래 핀을 눌러 열 수 없다
  it("아주 가까우면 이름이 달라도 같은 곳으로 본다", () => {
    expect(isSamePlace({ distanceMeters: SAME_SPOT_RADIUS_M, radiusMeters: 20, placeNameKeys: ["카페", "빵집"] })).toBe(true);
  });

  it("거리보다 멀면 이름이 같아도 다른 곳으로 본다", () => {
    expect(isSamePlace({ distanceMeters: 21, radiusMeters: 20, placeNameKeys: ["카페", "카페"] })).toBe(false);
  });
});
