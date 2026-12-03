/**
 * 이 거리(m) 안이면 장소 이름이 달라도 같은 곳으로 본다(#544).
 * 같은 건물의 두 가게처럼 좌표가 거의 같으면 따로 둔 지도 핀이 겹쳐, 아래 핀은 눌러 열 수 없다
 */
export const SAME_SPOT_RADIUS_M = 5;

/**
 * 장소 이름을 견줄 때 쓰는 열쇠. 띄어쓰기와 대소문자만 다른 이름("스타벅스 성수점"·"스타벅스성수점")은 같은 가게로 본다.
 * 이름이 없거나 공백뿐이면 undefined.
 *
 * @example toPlaceNameKey(" Onion 성수 ") // "onion성수"
 */
export const toPlaceNameKey = (placeName: string | null | undefined): string | undefined =>
  placeName?.normalize("NFC").replace(/\s+/g, "").toLocaleLowerCase() || undefined;

/** `isSamePlace`에 넘기는 값 */
export interface IsSamePlaceParams {
  /** 두 곳 사이의 거리(m) */
  distanceMeters: number;
  /** 이름이 같거나 한쪽에 없을 때 같은 곳으로 볼 거리(m) */
  radiusMeters: number;
  /** 두 곳의 장소 이름 열쇠(`toPlaceNameKey`) */
  placeNameKeys: [string | undefined, string | undefined];
}

/**
 * 두 곳을 같은 곳(지도 핀 하나·동선 점 하나)으로 볼지 정한다(#544).
 * 거리 안이어도 둘 다 장소 이름이 있고 서로 다르면 다른 가게라 나눈다. 다만 아주 가까우면(`SAME_SPOT_RADIUS_M`) 이름과 상관없이 합친다.
 *
 * @example isSamePlace({ distanceMeters: 10, radiusMeters: 20, placeNameKeys: ["카페", "빵집"] }) // false
 */
export const isSamePlace = ({ distanceMeters, radiusMeters, placeNameKeys: [left, right] }: IsSamePlaceParams): boolean => {
  if (distanceMeters <= SAME_SPOT_RADIUS_M) return true;
  if (distanceMeters > radiusMeters) return false;
  return left === undefined || right === undefined || left === right;
};
