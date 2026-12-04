import type { PlaceLocation } from "@/lib/places/location";
import { toGroupPlaceLabel } from "./group-place";
import { groupPhotosInOrder } from "./photo-groups";

/**
 * 지도의 사진 핀 하나 = 사진 모음 하나(#548). 위치가 같아도 다른 모음이면 핀을 따로 두고,
 * 화면에서 겹친 핀은 누를 때 함께 연다(`findOverlappingPhotoPins`)
 */
export interface MapPhotoSpot extends PlaceLocation {
  /** 모음 첫 사진 id(대표 사진). 핀을 다시 그릴지 가를 때도 쓴다 */
  key: string;
  /** 모음을 부르는 이름: 사용자가 붙인 장소 이름, 없으면 다듬은 동 이름(#317) */
  place: string;
  /** 모음이 속한 기록의 날짜 YYYY-MM-DD. 겹친 핀을 함께 연 사진 줄에서 모음을 가르는 띠에 쓴다 */
  date: string;
  /** 사진 순서대로. 첫 사진이 핀에 보이는 대표 사진이다 */
  photoIds: string[];
}

/** `photos` 조회 결과 한 행. 위치는 사진이 속한 모음의 위치다(#297) */
export interface MapPhotoRow {
  id: string;
  date_id: string;
  group_id: string;
  sort_order: number;
  place: string;
  place_lat: number;
  place_lng: number;
  place_name: string | null;
  record: { date: string; created_at: string };
}

/**
 * 기록을 최신순(날짜 → 작성 시각)으로 줄 세우는 비교 함수. 끝까지 나눠 읽은 기록을 화면 순서로 되돌릴 때 쓴다(#272).
 *
 * @example rows.toSorted(compareNewestFirst)
 */
export const compareNewestFirst = (
  left: { id: string; date: string; created_at: string },
  right: { id: string; date: string; created_at: string },
): number =>
  right.date.localeCompare(left.date) ||
  Date.parse(right.created_at) - Date.parse(left.created_at) ||
  // DB는 마이크로초까지 저장하지만 Date.parse는 밀리초까지만 읽어, 같아 보이는 기록도 늘 같은 순서가 되게 id로 정한다
  right.id.localeCompare(left.id);

/** 기록은 최신순, 같은 기록 안에서는 사진 순서대로 */
const comparePhotosNewestFirst = (left: MapPhotoRow, right: MapPhotoRow): number =>
  compareNewestFirst({ id: left.date_id, ...left.record }, { id: right.date_id, ...right.record }) ||
  left.sort_order - right.sort_order ||
  left.id.localeCompare(right.id);

/**
 * 사진을 모음마다 핀 하나로 묶는다(#548 사용자 결정 "핀 하나 = 모음 하나"). 위치나 장소 이름으로 모음끼리 합치지 않는다.
 * 핀은 최근 기록의 모음부터, 같은 기록 안에서는 모음 순서대로 놓는다. 모음의 사진은 위치가 하나라(#297) 핀은 그 좌표에 꽂는다.
 *
 * @example toPhotoSpots(rows) // [{ key: "p1", lat: 37.5444, lng: 127.0396, place: "성수동", date: "2026-11-08", photoIds: ["p1", "p2"] }]
 */
export const toPhotoSpots = (rows: MapPhotoRow[]): MapPhotoSpot[] =>
  groupPhotosInOrder(rows.toSorted(comparePhotosNewestFirst)).map(([first, ...rest]) => ({
    key: first.id,
    lat: first.place_lat,
    lng: first.place_lng,
    place: toGroupPlaceLabel(first),
    date: first.record.date,
    photoIds: [first.id, ...rest.map(({ id }) => id)],
  }));

/**
 * 지도에 그릴 사진 핀(자리) 목록을 나타내는 글자. 다시 불러와도 이 값이 같으면 핀을 다시 그리지 않아 보던 자리가 움직이지 않는다.
 * 핀 key는 대표 사진 id라, 사진 위치만 고쳐도 다시 그리도록 좌표도 넣는다. `MapPhotoSpot`에 화면에 보이는 칸을 더하면 여기에도 넣는다.
 *
 * @example if (toPhotoSpotsSignature(spots) !== drawnSignature) redraw()
 */
export const toPhotoSpotsSignature = (spots: MapPhotoSpot[]): string =>
  JSON.stringify(spots.map(({ key, lat, lng, place, date, photoIds }) => [key, lat, lng, place, date, photoIds]));

/**
 * 핀(모음)의 기록 날짜를 사진 줄 사진 아래 날짜와 같은 모양(YYYY.MM.DD)으로 적는다. 같은 곳의 다른 해 기록도 가를 수 있게 연도를 둔다.
 *
 * @example formatSpotDate("2026-11-22") // "2026.11.22"
 */
export const formatSpotDate = (date: string): string => date.replaceAll("-", ".");

/**
 * 사진 핀과 스크린 리더 목록의 이름. 같은 곳의 다른 모음 핀도 구분되게 기록 날짜를 붙인다(#548).
 *
 * @example toPhotoSpotLabel(spot) // "골목 끝 카페 사진 3장 · 2026.11.22"
 */
export const toPhotoSpotLabel = ({ place, photoIds, date }: MapPhotoSpot): string =>
  `${place} 사진 ${photoIds.length.toString()}장 · ${formatSpotDate(date)}`;

/**
 * 사진 줄에서 한 핀(모음)의 사진.
 *
 * @example const { spot, photos } = toStripSpotPhotos(spots, photos)[0]
 */
export interface StripSpotPhotos<Photo> {
  spot: MapPhotoSpot;
  photos: Photo[];
}

/**
 * 받은 사진을 핀(모음)별로 나눈다. 겹친 핀을 함께 연 사진 줄이 모음마다 이름 띠를 붙일 때 쓴다(#548).
 * 핀 순서대로 두고, 아직 받지 않았거나 모두 지워져 사진이 없는 핀은 뺀다.
 *
 * @example toStripSpotPhotos(spots, photos) // [{ spot: 최근 모음, photos: [...] }, { spot: 예전 모음, photos: [...] }]
 */
export const toStripSpotPhotos = <Photo extends { id: string }>(spots: MapPhotoSpot[], photos: Photo[]): StripSpotPhotos<Photo>[] =>
  spots
    .map((spot) => {
      const ids = new Set(spot.photoIds);
      return { spot, photos: photos.filter(({ id }) => ids.has(id)) };
    })
    .filter(({ photos: spotPhotos }) => spotPhotos.length > 0);
