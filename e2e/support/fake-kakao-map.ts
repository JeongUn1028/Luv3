import type { Page } from "@playwright/test";

/** 카카오 지도 SDK 주소. 테스트가 이 요청을 붙잡아 가짜 SDK를 돌려준다 */
export const KAKAO_SDK_URL = "**/dapi.kakao.com/v2/maps/sdk.js*";
/** 카카오 지도의 모든 요청. 테스트 준비(`support/test.ts`)가 기본으로 막는다(#587) */
export const KAKAO_MAP_HOST_URL = "**/dapi.kakao.com/**";

/** 가짜 지도에서 "화면 안"으로 칠 범위. 없으면 모든 좌표가 화면 안이다 */
export interface FakeViewBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

interface FakeSdkOptions {
  viewBox?: FakeViewBox;
  /** 화면 안 핀을 숫자 동그라미 하나로 묶을지. 기본은 묶지 않는다 */
  isClusteringInView?: boolean;
}

/** 가짜 화면 좌표의 축척. 위도 1도(약 111km)가 이만큼의 px라 1m가 약 20px다(가장 가까이 당긴 실제 지도와 비슷하다) */
const PIXELS_PER_DEGREE = 2_200_000;

/**
 * 실제 카카오를 부르지 않게 지도 SDK를 대신하는 스크립트. 그린 핀과 지도 수를 창에 남겨 테스트가 읽고 누른다.
 * 사진 핀(CustomOverlay)은 실제처럼 지도 요소 안에 붙여 버튼을 누를 수 있다. 위치는 흉내 내지 않아 핀이 모두 왼쪽 위에 겹친다.
 * 다만 화면 좌표(`getProjection`)는 1m가 약 20px인 고정 축척으로 계산해, 겹친 핀·동선 점을 가르는 계산은 실제처럼 거리로 갈린다(#548).
 * 선(Polyline)은 그린 좌표와 색만 남긴다(#251).
 * 묶음 기능(MarkerClusterer)은 기본으로 묶지 않고 모든 핀을 낱개로 보여 주며, 핀을 넣을 때와 `fakeMap.idle()` 때 `clustered`를 알린다.
 * `isClusteringInView`를 켜면 실제처럼 화면 안 핀을 숫자 동그라미 하나(`data-fake-cluster`)로 묶고, 글자는 실제 기본값처럼 핀 개수로 쓴 뒤
 * 묶음 목록과 함께 알린다(#343). 실제도 핀을 넣는 그 자리에서 묶고 알린다.
 * "화면 안"은 `fakeMap.viewBox`로 정한다(`bounds.contain`).
 */
const buildFakeSdk = ({ viewBox, isClusteringInView }: FakeSdkOptions): string => `
const handlersOf = (target) => (target.__handlers ??= {});
const fire = (target, type, argument) => [...(handlersOf(target)[type] ?? [])].forEach((handler) => handler(argument));
window.fakeMap = {
  markers: [], overlays: [], polylines: [], mapCount: 0, boundsCount: 0, centerCount: 0, viewBox: ${JSON.stringify(viewBox ?? null)},
  fire,
  idle: () => {
    fire(window.fakeMap.map, "idle");
    window.fakeMap.clusterer?.cluster();
  },
};
class LatLngBounds {
  extend() {}
  contain(latLng) {
    const box = window.fakeMap.viewBox;
    return !box || (latLng.lat >= box.minLat && latLng.lat <= box.maxLat && latLng.lng >= box.minLng && latLng.lng <= box.maxLng);
  }
}
window.kakao = {
  maps: {
    load: (callback) => callback(),
    LatLng: class { constructor(lat, lng) { this.lat = lat; this.lng = lng; } getLat() { return this.lat; } getLng() { return this.lng; } },
    LatLngBounds,
    Map: class {
      constructor(container) { this.container = container; window.fakeMap.map = this; window.fakeMap.mapCount += 1; }
      setBounds() { window.fakeMap.boundsCount += 1; }
      setCenter(latLng) { this.center = latLng; window.fakeMap.centerCount += 1; }
      getCenter() { return this.center ?? new window.kakao.maps.LatLng(37.5665, 126.978); }
      getBounds() { return new LatLngBounds(); }
      getProjection() { return { containerPointFromCoords: (latLng) => ({ x: latLng.lng * ${PIXELS_PER_DEGREE}, y: -latLng.lat * ${PIXELS_PER_DEGREE} }) }; }
      relayout() {}
    },
    Marker: class {
      constructor({ position, title }) { this.position = position; this.title = title; }
      setMap(map) {
        window.fakeMap.markers = window.fakeMap.markers.filter((marker) => marker !== this);
        if (map) window.fakeMap.markers.push(this);
      }
    },
    CustomOverlay: class {
      constructor({ position, content }) { this.position = position; this.content = content; this.map = null; }
      setMap(map) {
        this.map = map;
        window.fakeMap.overlays = window.fakeMap.overlays.filter((overlay) => overlay !== this);
        if (map) { map.container.append(this.content); window.fakeMap.overlays.push(this); } else { this.content.remove(); }
      }
      getMap() { return this.map; }
      getPosition() { return this.position; }
    },
    Polyline: class {
      constructor({ path, strokeColor }) { this.path = path.map(({ lat, lng }) => ({ lat, lng })); this.strokeColor = strokeColor; }
      setMap(map) {
        window.fakeMap.polylines = window.fakeMap.polylines.filter((polyline) => polyline !== this);
        if (map) window.fakeMap.polylines.push(this);
      }
    },
    MarkerClusterer: class {
      constructor({ map }) { this.map = map; this.items = []; this.clusterElement = undefined; window.fakeMap.clusterer = this; }
      addMarkers(items) { this.items.push(...items); items.forEach((item) => item.setMap(this.map)); this.cluster(); }
      clear() { this.clusterElement?.remove(); this.clusterElement = undefined; this.items.forEach((item) => item.setMap(null)); this.items = []; }
      cluster() {
        if (!${JSON.stringify(Boolean(isClusteringInView))}) {
          fire(this, "clustered", []);
          return;
        }
        this.clusterElement?.remove();
        this.clusterElement = undefined;
        const inView = this.items.filter((item) => new LatLngBounds().contain(item.getPosition()));
        const clustered = inView.length >= 2 ? inView : [];
        this.items.forEach((item) => {
          const map = clustered.includes(item) ? null : this.map;
          if (item.getMap() !== map) item.setMap(map);
        });
        if (clustered.length === 0) {
          fire(this, "clustered", []);
          return;
        }
        const element = document.createElement("div");
        element.dataset.fakeCluster = "";
        element.innerHTML = String(clustered.length);
        this.map.container.append(element);
        this.clusterElement = element;
        fire(this, "clustered", [{ getMarkers: () => clustered, getClusterMarker: () => ({ getContent: () => element }) }]);
      }
    },
    event: {
      addListener: (target, type, handler) => { (handlersOf(target)[type] ??= []).push(handler); },
      removeListener: (target, type, handler) => { handlersOf(target)[type] = (handlersOf(target)[type] ?? []).filter((item) => item !== handler); },
    },
  },
};
`;

/** 페이지에서 읽는 가짜 지도의 모양 */
export interface FakeWindow extends Window {
  fakeMap: {
    markers: { title: string }[];
    /** 지도에 올라 있는 HTML 요소(사진 핀, 동선 번호 점) */
    overlays: { content: HTMLElement }[];
    polylines: { path: { lat: number; lng: number }[]; strokeColor: string }[];
    mapCount: number;
    boundsCount: number;
    centerCount: number;
    viewBox: FakeViewBox | null;
    /** 마지막으로 만든 지도. `fire(map, "click")`으로 지도의 빈 곳 누름을 흉내 낸다 */
    map: unknown;
    fire: (target: unknown, type: string) => void;
    idle: () => void;
  };
}

/**
 * 지도 SDK 요청에 가짜 SDK를 돌려준다. 받은 SDK 주소를 돌려준다.
 *
 * @example await fakeMapSdk(page, { viewBox, isClusteringInView: true })
 */
export const fakeMapSdk = async (page: Page, options: FakeSdkOptions = {}): Promise<string[]> => {
  const urls: string[] = [];
  await page.route(KAKAO_SDK_URL, (route) => {
    urls.push(route.request().url());
    return route.fulfill({ contentType: "text/javascript", body: buildFakeSdk(options) });
  });
  return urls;
};

/**
 * 가짜 지도의 "화면 안" 범위를 바꾸고 지도가 멈춘 것처럼 알린다(사용자가 지도를 옮긴 것과 같다).
 *
 * @example await moveFakeMap(page, { minLat: 33, maxLat: 34, minLng: 126, maxLng: 127 })
 */
export const moveFakeMap = async (page: Page, viewBox: FakeViewBox): Promise<void> => {
  await page.evaluate((box) => {
    const { fakeMap } = window as unknown as FakeWindow;
    fakeMap.viewBox = box;
    fakeMap.idle();
  }, viewBox);
};

/** 나란히 도는 다른 테스트의 기록과 같은 핀으로 묶이지 않도록 테스트마다 자리를 따로 쓴다 */
export const createUniqueLocation = (): { lat: number; lng: number } => ({ lat: 33 + Math.random() * 5, lng: 125 + Math.random() * 5 });

/**
 * 좌표 둘레의 작은 범위. 다른 테스트의 핀은 이 안에 들어오지 않는다.
 *
 * @example const viewBox = toViewBoxAround(location)
 */
export const toViewBoxAround = ({ lat, lng }: { lat: number; lng: number }): FakeViewBox => ({
  minLat: lat - 0.0001,
  maxLat: lat + 0.0001,
  minLng: lng - 0.0001,
  maxLng: lng + 0.0001,
});
