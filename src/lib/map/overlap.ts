/**
 * 지도 요소 안의 화면 좌표(px). 카카오 `MapProjection.containerPointFromCoords`가 돌려주는 모양이다.
 *
 * @example const point: ScreenPoint = map.getProjection().containerPointFromCoords(latLng)
 */
export interface ScreenPoint {
  x: number;
  y: number;
}

/** 지름이 `sizePx`인 동그라미 둘이 겹치는지. 가장자리만 닿으면 겹치지 않는다 */
const isOverlapping = (left: ScreenPoint, right: ScreenPoint, sizePx: number): boolean => Math.hypot(left.x - right.x, left.y - right.y) < sizePx;

/**
 * `findOverlapping`에 넘기는 값.
 *
 * @example const params: FindOverlappingParams<Pin> = { items: pins, pressed, toPoint, sizePx: 52 }
 */
export interface FindOverlappingParams<Item> {
  /** 견줄 것. 이 순서대로 돌려준다 */
  items: Item[];
  /** 누른 것 */
  pressed: Item;
  toPoint: (item: Item) => ScreenPoint;
  /** 동그라미 지름(px) */
  sizePx: number;
}

/**
 * 누른 동그라미와 화면에서 겹친 것을 고른다(#548 "겹친 핀은 누르면 함께"). 누른 것은 목록에 없어도 넣는다.
 *
 * @example findOverlapping({ items: visiblePins, pressed, toPoint, sizePx: 52 })
 */
export const findOverlapping = <Item>({ items, pressed, toPoint, sizePx }: FindOverlappingParams<Item>): Item[] => {
  const pressedPoint = toPoint(pressed);
  const overlapping = items.filter((item) => item === pressed || isOverlapping(toPoint(item), pressedPoint, sizePx));
  return overlapping.includes(pressed) ? overlapping : [...overlapping, pressed];
};

/**
 * `groupOverlapping`에 넘기는 값.
 *
 * @example const params: GroupOverlappingParams<RoutePoint> = { items: route.points, toPoint, sizePx: 24 }
 */
export interface GroupOverlappingParams<Item> {
  items: Item[];
  toPoint: (item: Item) => ScreenPoint;
  /** 동그라미 지름(px) */
  sizePx: number;
}

/**
 * 화면에서 겹치는 동그라미끼리 무리 짓는다. 앞에서부터 보며 먼저 생긴 무리의 첫 동그라미와 겹치면 그 무리에 넣는다.
 * 무리의 첫 동그라미 자리에 하나로 그리므로, 이어 겹친 것(첫 것과는 떨어진 것)까지 끌어오지 않는다.
 *
 * @example groupOverlapping({ items: route.points, toPoint, sizePx: 24 }) // [[1번, 2번], [3번]]
 */
export const groupOverlapping = <Item>({ items, toPoint, sizePx }: GroupOverlappingParams<Item>): [Item, ...Item[]][] => {
  const groups: { anchor: ScreenPoint; items: [Item, ...Item[]] }[] = [];
  for (const item of items) {
    const point = toPoint(item);
    const group = groups.find(({ anchor }) => isOverlapping(anchor, point, sizePx));
    if (group) group.items.push(item);
    else groups.push({ anchor: point, items: [item] });
  }
  return groups.map(({ items: grouped }) => grouped);
};
