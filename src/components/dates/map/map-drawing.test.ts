import { describe, expect, it, vi } from "vitest";
import type { KakaoMap, KakaoMaps } from "@/lib/map/kakao-sdk";
import { createClusterer } from "./map-drawing";

describe("createClusterer", () => {
  // 장소 이름이 달라 따로 둔 10m 거리 핀이 끝까지 당겨도 숫자 동그라미 하나로 묶였다(#544)
  it("레벨 3보다 가까이 당긴 지도에서는 핀을 묶지 않는 묶음 기능을 만든다", () => {
    // Arrange
    const MarkerClusterer = vi.fn();
    const maps = { MarkerClusterer, event: { addListener: vi.fn(), removeListener: vi.fn() } } as unknown as KakaoMaps;

    // Act
    createClusterer(maps, {} as KakaoMap);

    // Assert
    expect(MarkerClusterer).toHaveBeenCalledWith(expect.objectContaining({ minLevel: 3 }));
  });
});
