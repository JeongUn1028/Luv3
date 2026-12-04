import { toPhotoSpotLabel, type MapPhotoSpot } from "@/lib/dates/map-spots";
import { sumClusterPhotoCount } from "@/lib/map/cluster-count";
import { findOverlapping } from "@/lib/map/overlap";
import type { KakaoCluster, KakaoClusterItem, KakaoClusterStyle, KakaoCustomOverlay, KakaoMap, KakaoMarkerClusterer, KakaoMaps } from "@/lib/map/kakao-sdk";
import { createPhotoPinElement, type PhotoPinElement } from "./photo-pin";

/** 핀이 하나일 때의 확대 레벨. 동네가 보이는 정도다 */
export const SINGLE_PIN_LEVEL = 3;

/** 사진 핀 지름(px, `photo-pin.ts`의 size-[52px]). 가운데끼리 이보다 가까우면 겹친 핀이다 */
const PHOTO_PIN_SIZE_PX = 52;

/** 이 화면 픽셀 칸 안에 들어온 핀끼리 숫자 동그라미로 묶는다. 사진 핀(52px)이 겹치지 않을 만큼 */
const CLUSTER_GRID_SIZE = 60;

/**
 * 이 확대 레벨보다 더 가까이 당기면 숫자 동그라미로 묶지 않고 핀을 낱개로 보인다(#544).
 * 장소 이름이 달라 따로 둔 10m 거리 핀도 화면 칸(60px)으로는 끝까지 한 동그라미에 묶여, 동그라미를 눌러 당겨도 나뉘지 않았다.
 * 레벨 1·2(축척 20·30m)에서는 낱개로 보여 핀이 조금 겹쳐도 둘 다 누를 수 있다
 */
const CLUSTER_MIN_LEVEL = 3;

/** 숫자 동그라미(#249 시안: 분홍 바탕에 진한 숫자). 카카오가 요소에 그대로 붙이는 CSS라 색은 토큰 변수로 준다 */
const CLUSTER_STYLE: KakaoClusterStyle = {
  width: "40px",
  height: "40px",
  lineHeight: "40px",
  borderRadius: "50%",
  background: "var(--color-accent)",
  color: "var(--color-background)",
  textAlign: "center",
  // 숫자는 다른 화면처럼 주아로 쓴다. 주아는 굵기가 하나뿐이라 굵게 하지 않는다(#134)
  fontFamily: "var(--font-display)",
  fontSize: "14px",
  boxShadow: "0 2px 6px rgba(0,0,0,0.35)",
};

/** 사진 핀(묶음 기능에 넣은 것) → 그 핀의 사진 수. 핀을 지우면 함께 사라지게 핀을 열쇠로 둔다 */
const photoCountByPin = new WeakMap<KakaoClusterItem, number>();

/** 숫자 동그라미의 글자를 묶인 핀 개수에서 사진 수 합으로 바꾼다(#343). 묶음 기능은 다시 묶을 때마다 핀 개수로 되돌려 쓴다 */
const showClusterPhotoCounts = (clusters: KakaoCluster[]): void => {
  for (const cluster of clusters) {
    const content = cluster.getClusterMarker().getContent();
    if (typeof content === "string") continue;
    content.textContent = sumClusterPhotoCount({ pins: cluster.getMarkers(), photoCountOf: (pin) => photoCountByPin.get(pin) }).toString();
  }
};

/** 그린 사진 핀 하나 */
export interface DrawnPhotoPin {
  spot: MapPhotoSpot;
  overlay: KakaoCustomOverlay;
  pin: PhotoPinElement;
}

/** 그린 핀 전체. 다시 그릴 때 지우려고 들고 있는다 */
export interface DrawnPins {
  photoPins: DrawnPhotoPin[];
}

interface DrawPinsParams {
  maps: KakaoMaps;
  map: KakaoMap;
  clusterer: KakaoMarkerClusterer;
  spots: MapPhotoSpot[];
  onPressSpot: (spot: MapPhotoSpot) => void;
}

/**
 * 묶음 기능을 만든다. 지도 하나에 한 번만 만들고, 핀을 다시 그릴 때는 비우고 다시 넣는다.
 * 숫자 동그라미에는 묶인 사진 수 합을 보인다. 묶음 기능은 핀을 넣는 그 자리에서 묶고 알리므로, 알림은 핀을 넣기 전인 여기서 받는다.
 *
 * @example const clusterer = createClusterer(maps, map)
 */
export const createClusterer = (maps: KakaoMaps, map: KakaoMap): KakaoMarkerClusterer => {
  const clusterer = new maps.MarkerClusterer({
    map,
    gridSize: CLUSTER_GRID_SIZE,
    minLevel: CLUSTER_MIN_LEVEL,
    minClusterSize: 2,
    averageCenter: true,
    styles: [CLUSTER_STYLE],
  });
  maps.event.addListener(clusterer, "clustered", showClusterPhotoCounts);
  return clusterer;
};

/**
 * 사진 핀(동그라미)을 묶음 기능에 넣고, 모든 핀이 보이게 범위를 맞춘다. 앞서 그린 핀은 지운다.
 * 사진 핀은 대표 사진 좌표 한가운데에 놓는다.
 *
 * @example drawn = drawPins({ maps, map, clusterer, spots, onPressSpot })
 */
export const drawPins = ({ maps, map, clusterer, spots, onPressSpot }: DrawPinsParams): DrawnPins => {
  clusterer.clear();
  const bounds = new maps.LatLngBounds();

  const photoPins = spots.map((spot) => {
    const position = new maps.LatLng(spot.lat, spot.lng);
    const pin = createPhotoPinElement({ label: toPhotoSpotLabel(spot), count: spot.photoIds.length, onPress: () => onPressSpot(spot) });
    // clickable: 핀을 누를 때 지도의 누름(열린 칸 닫기)까지 일어나지 않게 한다. 휴대폰에서는 지도의 누름이 늦게 올 수 있어
    // RecordMapPins가 핀을 누른 직후의 지도 누름을 한 번 더 거른다(#300, `isMapClickFromPinPress`)
    const overlay = new maps.CustomOverlay({ position, content: pin.element, xAnchor: 0.5, yAnchor: 0.5, clickable: true });
    photoCountByPin.set(overlay, spot.photoIds.length);
    bounds.extend(position);
    return { spot, overlay, pin };
  });

  clusterer.addMarkers(photoPins.map(({ overlay }) => overlay));

  // 핀 하나로 범위를 맞추면 가장 크게 확대되므로 자리만 옮기고 레벨은 그대로 둔다
  const [onlySpot] = spots;
  if (photoPins.length === 1 && onlySpot) map.setCenter(new maps.LatLng(onlySpot.lat, onlySpot.lng));
  else if (photoPins.length > 1) map.setBounds(bounds);
  return { photoPins };
};

/**
 * 지금 화면 안에 낱개로 보이는 사진 핀. 숫자 동그라미 안으로 들어간 핀은 묶음 기능이 지도에서 내려 두므로 빠진다.
 *
 * @example const visible = findVisiblePhotoPins(map, drawn.photoPins)
 */
export const findVisiblePhotoPins = (map: KakaoMap, photoPins: DrawnPhotoPin[]): DrawnPhotoPin[] => {
  const bounds = map.getBounds();
  return photoPins.filter(
    ({ overlay, pin }) =>
      Boolean(overlay.getMap()) &&
      bounds.contain(overlay.getPosition()) &&
      // 화면이 숨겨지는 순간(Activity) 크기가 0이 된 지도를 다시 묶으면 모든 핀이 낱개로 풀려 보인다. 실제로 그려진 핀만 센다
      pin.element.getClientRects().length > 0,
  );
};

/**
 * 누른 사진 핀과 지금 화면에서 겹친 사진 핀(누른 핀 포함)을 핀 순서대로 고른다(#548 사용자 결정 "화면에서 겹친 핀").
 * 같은 곳의 모음 핀은 가장 가까이 당겨도 겹쳐 아래 핀을 누를 수 없어, 누르면 함께 연다. 레벨 3부터는 겹치는 핀이 숫자 동그라미로 묶인다.
 * 가운데가 화면 밖이어도 누른 핀 아래에 걸친 핀이 있어, `findVisiblePhotoPins`와 달리 화면 범위로 거르지 않고 지도에 그려진 핀을 모두 본다.
 *
 * @example const spots = findOverlappingPhotoPins({ map, photoPins, pressed }).map(({ spot }) => spot)
 */
export const findOverlappingPhotoPins = ({ map, photoPins, pressed }: { map: KakaoMap; photoPins: DrawnPhotoPin[]; pressed: DrawnPhotoPin }): DrawnPhotoPin[] => {
  const projection = map.getProjection();
  return findOverlapping({
    // 숫자 동그라미 안으로 들어간 핀과 숨겨진 화면의 핀은 뺀다
    items: photoPins.filter(({ overlay, pin }) => Boolean(overlay.getMap()) && pin.element.getClientRects().length > 0),
    pressed,
    toPoint: ({ overlay }) => projection.containerPointFromCoords(overlay.getPosition()),
    sizePx: PHOTO_PIN_SIZE_PX,
  });
};
