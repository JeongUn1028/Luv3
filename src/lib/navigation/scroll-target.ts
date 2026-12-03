import { isUuid } from "@/lib/guards";
import { replaceScreenAddress } from "./screen-freshness";

/**
 * "이 줄로 내려가 보여 달라"는 대상(#543). 알림과 알림 기록 줄은 주소의 `#` 뒤에 담고(`#todo-<id>`),
 * 다른 화면은 옮기기 전에 남긴다(캘린더 일정 읽기 창의 하고 싶은 것 줄, 하고 싶은 것에 일정을 잡고 돌아갈 때, #471).
 * 같은 이름의 요소 id를 두지 않는다. 브라우저·라우터가 `scrollIntoView`로 옮기면 홈 화면 앱의 고정된 틀이 밀릴 수 있어(#51) 화면이 직접 옮긴다.
 */
export type ScrollTargetKind = "todo" | "event";

const SCROLL_TARGET_KINDS: readonly ScrollTargetKind[] = ["todo", "event"];

/** 주소에서 꺼낸 대상 */
export interface ScrollTarget {
  kind: ScrollTargetKind;
  id: string;
}

/**
 * 대상 줄을 가리키는 `#` 조각을 만든다.
 *
 * @example toScrollTargetHash("todo", todoId) // "#todo-<id>"
 */
export const toScrollTargetHash = (kind: ScrollTargetKind, id: string): string => `#${kind}-${id}`;

/**
 * 주소의 `#` 조각에서 대상을 꺼낸다. 대상 모양이 아니거나 id가 uuid가 아니면 undefined.
 *
 * @example parseScrollTarget("#todo-<id>") // { kind: "todo", id: "<id>" }
 */
export const parseScrollTarget = (hash: string): ScrollTarget | undefined => {
  for (const kind of SCROLL_TARGET_KINDS) {
    const prefix = `#${kind}-`;
    if (!hash.startsWith(prefix)) continue;
    const id = hash.slice(prefix.length);
    return isUuid(id) ? { kind, id } : undefined;
  }
  return undefined;
};

// 옮기기 전에 남긴 대상. 화면이 한 번 꺼내면 비운다
const requested = new Map<ScrollTargetKind, string>();
const listeners = new Set<() => void>();

/**
 * 대상을 남기고, 지금 보이는 화면이 있으면 알린다. 다른 화면으로 옮기기 전에 남기면 그 화면이 보일 때 꺼낸다.
 * 여러 번 남기면 마지막 것만 남는다.
 *
 * @example <Link href={TODOS_PATH} onClick={() => requestScrollTarget("todo", todo.id)}>
 */
export const requestScrollTarget = (kind: ScrollTargetKind, id: string): void => {
  requested.set(kind, id);
  for (const listener of listeners) listener();
};

/**
 * 대상이 새로 남겨지면 부를 함수를 등록한다. 보고 있는 화면에서 같은 화면의 알림을 눌렀을 때 쓴다. 돌려준 함수는 등록을 지운다.
 *
 * @example useEffect(() => subscribeScrollTarget(take), []);
 */
export const subscribeScrollTarget = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** 주소를 읽고 고치는 곳. 테스트에서 바꿔 넣는다 */
export interface ScrollTargetAddress {
  location: Pick<Location, "pathname" | "search" | "hash">;
  /** `#` 조각을 뺀 주소로 바꾼다. 라우터가 아는 주소도 함께 바뀌어야 한다 */
  replaceAddress: (href: string) => void;
}

const BROWSER_ADDRESS: () => ScrollTargetAddress = () => ({ location: window.location, replaceAddress: replaceScreenAddress });

/**
 * 그 종류의 대상을 꺼낸다. 남긴 대상과 주소의 `#` 조각을 둘 다 비우고, 둘 다 있으면 남긴 것을 쓴다.
 * 주소의 `#` 조각은 지워 둬야 다른 화면에 다녀와 뒤로 돌아왔을 때 같은 줄로 다시 옮기지 않는다.
 *
 * @example const todoId = takeScrollTarget("todo");
 */
export const takeScrollTarget = (kind: ScrollTargetKind, address: ScrollTargetAddress = BROWSER_ADDRESS()): string | undefined => {
  const { location, replaceAddress } = address;
  const fromAddress = parseScrollTarget(location.hash);
  const addressId = fromAddress?.kind === kind ? fromAddress.id : undefined;
  if (addressId !== undefined) replaceAddress(`${location.pathname}${location.search}`);
  const requestedId = requested.get(kind);
  requested.delete(kind);
  return requestedId ?? addressId;
};
