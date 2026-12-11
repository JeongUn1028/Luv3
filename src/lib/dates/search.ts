import { createExternalValue } from "@/lib/external-value";
import { RECORDS_PATH } from "./album";

const SEARCH_PARAM = "search";
const TAG_PARAM = "tag";

/** 기록 탭 주소에 담긴 찾기 상태 */
export interface RecordFilter {
  /** 검색 칸과 태그 줄이 열려 있는지 */
  isOpen: boolean;
  /** 고른 태그. 전체면 undefined */
  tag: string | undefined;
}

/**
 * 기록 탭 주소에서 찾기 상태를 읽는다.
 *
 * @example parseRecordFilter(new URLSearchParams("search=1&tag=카페")) // { isOpen: true, tag: "카페" }
 */
export const parseRecordFilter = (params: Pick<URLSearchParams, "get" | "has">): RecordFilter => ({
  isOpen: params.has(SEARCH_PARAM),
  tag: params.get(TAG_PARAM) || undefined,
});

/**
 * 찾기를 연 기록 탭 주소. 태그를 주면 그 태그를 고른 주소다.
 *
 * @example toRecordSearchHref("카페") // "/records?search=1&tag=%EC%B9%B4%ED%8E%98"
 */
export const toRecordSearchHref = (tag?: string): string => {
  const params = new URLSearchParams({ [SEARCH_PARAM]: "1", ...(tag && { [TAG_PARAM]: tag }) });
  return `${RECORDS_PATH}?${params.toString()}`;
};

/**
 * 상세의 태그로 기록 탭을 연 횟수. 찾기 화면은 이 수가 바뀌면 새 목록을 보러 온 것으로 보고 쓰던 검색어를 지운다.
 * 이미 같은 태그를 고른 채라면 주소가 그대로여서 주소만으로는 알 수 없다(#533).
 *
 * @example recordTagLinkCount.set(recordTagLinkCount.get() + 1)
 */
export const recordTagLinkCount = createExternalValue(0);

/** 돋보기를 누른 뒤 이 안에 찾기가 열려야 그 요청으로 본다. 찾기는 주소만 바꿔 바로 열린다 */
const SEARCH_FOCUS_REQUEST_TTL_MS = 3000;

/** 돋보기를 누른 시각. 요청이 없으면 undefined */
let searchFocusRequestedAt: number | undefined;

/**
 * 돋보기로 찾기를 열었다고 남긴다. 찾기 칸은 주소가 바뀐 뒤에 그려지므로, 그려질 때 이 요청을 보고 초점을 준다(#596).
 *
 * @example requestRecordSearchFocus();
 */
export const requestRecordSearchFocus = (now: number = Date.now()): void => {
  searchFocusRequestedAt = now;
};

/**
 * 찾기 칸이 그려질 때 초점을 줄지. 돋보기로 막 연 때만 한 번 true다.
 * 주소로 연 찾기(상세의 태그, 새로 고침)는 태그만 보러 온 경우가 많아 키보드가 결과를 가리지 않게 초점을 주지 않는다.
 *
 * @example if (takeRecordSearchFocusRequest()) searchBoxRef.current?.focus();
 */
export const takeRecordSearchFocusRequest = (now: number = Date.now()): boolean => {
  const requestedAt = searchFocusRequestedAt;
  searchFocusRequestedAt = undefined;
  return requestedAt !== undefined && now - requestedAt <= SEARCH_FOCUS_REQUEST_TTL_MS;
};

/**
 * 기록 탭에 보이는 조회 실패 문구의 수. 0보다 크면 찾을 기록이 없으므로 돋보기는 찾기를 열지 않는다(#533).
 * 다시 불러오는 사이 예전 문구와 새 문구가 잠깐 함께 있을 수 있어, 켜고 끄는 값이 아니라 수로 센다.
 *
 * @example const isFailed = useSyncExternalStore(recordsLoadFailedCount.subscribe, recordsLoadFailedCount.get, () => 0) > 0;
 */
export const recordsLoadFailedCount = createExternalValue(0);
