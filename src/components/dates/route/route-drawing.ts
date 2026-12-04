import type { PhotoRoute } from "@/lib/dates/route";
import type { KakaoMap, KakaoMaps } from "@/lib/map/kakao-sdk";
import { groupOverlapping } from "@/lib/map/overlap";

/**
 * 날마다의 선 색(#251 시안). 카카오가 선을 SVG 속성으로 그려 CSS 변수를 쓸 수 없어 색 값을 직접 둔다.
 * 밝은 지도 위에서 잘 보이고, 날짜 설명(어두운 바탕)에서도 구분되도록 밝기를 조금씩 달리 골랐다. 날이 더 많으면 처음 색부터 다시 쓴다
 */
const ROUTE_LINE_COLORS = ["#d6457a", "#2f6fde", "#e08a1e", "#2a9d6e"] as const;
const [FIRST_LINE_COLOR] = ROUTE_LINE_COLORS;

/** 선 굵기(px)와 범위를 맞출 때 가장자리 여백(px). 번호 점(24px)이 잘리지 않을 만큼 */
const LINE_WEIGHT = 4;
/** 번호 점 지름(px, size-6). 가운데끼리 이보다 가까운 점은 번호를 함께 적은 점 하나로 그린다 */
const POINT_SIZE_PX = 24;
const BOUNDS_PADDING = 28;

/**
 * 몇 번째 날의 선 색.
 *
 * @example getRouteLineColor(1) // "#2f6fde"
 */
export const getRouteLineColor = (lineIndex: number): string => ROUTE_LINE_COLORS[lineIndex % ROUTE_LINE_COLORS.length] ?? FIRST_LINE_COLOR;

/**
 * 번호 점 요소. 카카오 지도의 CustomOverlay 안에 들어가 React가 그리지 않으므로 DOM으로 직접 만든다. 순서는 지도 아래 목록이 읽어 준다.
 * 겹친 점의 번호("2·3")는 길어지므로 높이는 그대로 두고 옆으로 늘린다
 */
const createPointElement = (label: string, color: string): HTMLSpanElement => {
  const element = document.createElement("span");
  element.ariaHidden = "true";
  element.className =
    "inline-flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-white px-1 font-display text-[13px] text-white shadow-[0_1px_4px_rgba(0,0,0,0.35)]";
  element.style.backgroundColor = color;
  element.textContent = label;
  return element;
};

/**
 * 동선(날마다의 선과 번호 점)을 지도에 그리고, 모든 점이 보이게 범위를 맞춘다. 돌려준 함수를 부르면 지운다.
 * 점은 모음마다 하나지만(#548), 범위를 맞춘 화면에서 겹치는 점은 첫 점 자리에 번호를 함께 적은 점 하나("2·3")로 그린다(#548 사용자 결정).
 * 색은 그 첫 점의 날 색이고, 번호가 클수록 위에 놓인다.
 * 점이 모두 같은 좌표면(날마다 같은 자리에서만 찍은 여행) 넓이 없는 범위에 맞추면 가장 크게 확대되므로 그 자리로 옮기기만 한다.
 *
 * @example useEffect(() => kakao && drawRoute({ ...kakao, route }), [kakao, route])
 */
export const drawRoute = ({ maps, map, route }: { maps: KakaoMaps; map: KakaoMap; route: PhotoRoute }): (() => void) => {
  const toLatLng = ({ lat, lng }: { lat: number; lng: number }) => new maps.LatLng(lat, lng);

  const polylines = route.lines
    .map((line, lineIndex) => ({ path: line.path, color: getRouteLineColor(lineIndex) }))
    // 첫날 점이 하나뿐이면 이을 선이 없다. 그날은 점 색으로만 보인다(다음 날 줄은 전날 마지막 점에서 시작해 늘 둘 이상이다)
    .filter(({ path }) => path.length > 1)
    .map(({ path, color }) => new maps.Polyline({ path: path.map(toLatLng), strokeWeight: LINE_WEIGHT, strokeColor: color, strokeOpacity: 0.9 }));
  polylines.forEach((polyline) => polyline.setMap(map));

  const bounds = new maps.LatLngBounds();
  route.points.forEach((point) => bounds.extend(toLatLng(point)));
  // 숨겨졌다 돌아온 화면은 지도가 크기를 다시 재기 전에 여기로 올 수 있어, 범위를 맞추기 전에 잰다
  map.relayout();
  const [firstPoint] = route.points;
  const isSingleSpot = route.points.every(({ lat, lng }) => lat === firstPoint?.lat && lng === firstPoint.lng);
  if (firstPoint && isSingleSpot) map.setCenter(toLatLng(firstPoint));
  else map.setBounds(bounds, BOUNDS_PADDING, BOUNDS_PADDING, BOUNDS_PADDING, BOUNDS_PADDING);

  // 겹침은 범위를 맞춘 뒤의 화면으로 가른다. 지도는 움직일 수 없지만, 휴대폰을 돌려 지도 폭이 바뀌어도 다시 가르지 않는다(세로로 쓰는 앱이라 두었다)
  const projection = map.getProjection();
  const overlays = groupOverlapping({
    items: route.points,
    toPoint: (point) => projection.containerPointFromCoords(toLatLng(point)),
    sizePx: POINT_SIZE_PX,
  }).map(([first, ...rest]) => {
    const overlay = new maps.CustomOverlay({
      position: toLatLng(first),
      content: createPointElement([first, ...rest].map(({ number }) => number).join("·"), getRouteLineColor(first.lineIndex)),
      xAnchor: 0.5,
      yAnchor: 0.5,
      clickable: false,
      zIndex: rest.at(-1)?.number ?? first.number,
    });
    overlay.setMap(map);
    return overlay;
  });
  return () => [...polylines, ...overlays].forEach((shape) => shape.setMap(null));
};
