import { flushSync } from "react-dom";

/**
 * 누른 버튼이 항목과 함께 사라지고 이웃 항목도 없을 때 초점을 받을 곳을 찾는 함수(예: 모음이 모두 빠지면 새 모음 만들기 버튼).
 * 그릴 때가 아니라 누를 때 찾아야 ref가 가리키는 지금의 노드를 받으므로 함수로 넘긴다.
 *
 * @example const focusFallback: FocusFallback = () => pickRef.current;
 */
export type FocusFallback = () => HTMLElement | null;

interface RunKeepingFocusParams {
  /** 누른 버튼 */
  button: HTMLElement;
  /** 목록을 바꾸는 동작(빼기, 붙이기, 순서 바꾸기) */
  change: () => void;
  /** 누른 버튼이 목록 항목(`li`)과 함께 사라지면, 다음(없으면 이전) 항목에서 초점을 받을 버튼 */
  neighborSelector?: string;
  /** 이웃 항목도 없을 때 초점을 받을 곳 */
  fallback?: HTMLElement | null;
}

/**
 * 목록을 바꾼 뒤에도 초점을 지킨다. 바꾼 결과를 바로 그린 뒤, 누른 버튼이 남아 있으면 그 버튼에, 사라졌으면 이웃 항목의 같은 버튼에 초점을 준다.
 * 그대로 두면 사라진 버튼이나 다시 꽂힌 항목(Safari는 옮긴 노드의 초점을 뺀다)에서 초점이 문서 처음으로 빠져 키보드·화면 읽기 프로그램 사용자가 자리를 잃는다.
 * 그린 뒤에 옮기므로 화면 읽기 프로그램이 바뀐 이름("모음 1 아래로 옮기기")을 읽고, 붙이기가 거절돼 버튼이 남으면 초점도 그대로다.
 * 버튼에 초점이 있었을 때만 옮긴다. 아이폰 Safari는 버튼을 눌러도 초점을 주지 않으므로, 입력 칸으로 옮겨 키보드가 갑자기 열리지 않는다.
 *
 * @example
 * runKeepingFocus({ button: event.currentTarget, change: () => onRemove(tag), neighborSelector: "[data-tag-remove]", fallback: inputRef.current });
 */
export const runKeepingFocus = ({ button, change, neighborSelector, fallback }: RunKeepingFocusParams): void => {
  const hadFocus = document.activeElement === button;
  const item = button.closest("li");
  // 그린 뒤에는 사라진 항목의 이웃을 찾을 수 없어 미리 찾는다. 이웃 항목은 key가 같아 그린 뒤에도 같은 노드다
  const neighbor = neighborSelector
    ? (item?.nextElementSibling?.querySelector<HTMLElement>(neighborSelector) ?? item?.previousElementSibling?.querySelector<HTMLElement>(neighborSelector))
    : undefined;
  flushSync(change);
  if (!hadFocus || document.activeElement === button) return;
  if (button.isConnected) button.focus();
  else (neighbor ?? fallback)?.focus();
};

/** 받을 칸이 이 안에 초점을 가져가지 않으면 잡아 둔 키보드를 닫는다(찾기가 열리지 않은 경우) */
const KEYBOARD_HOLD_MS = 3000;

interface HoldKeyboardForNextFieldParams {
  /** 곧 초점을 받을 칸의 이름. 잠깐 초점을 가진 동안 화면 읽기 프로그램이 읽는다 */
  label: string;
  /** 곧 초점을 받을 칸의 키보드 Enter 키. 같게 두어 초점을 넘길 때 키보드 모양이 바뀌지 않게 한다 */
  enterKeyHint: "search" | "done";
}

/**
 * 누르는 동작 안에서 보이지 않는 칸에 잠깐 초점을 주어 키보드를 먼저 연다. 곧 그려질 칸이 초점을 가져가면 이 칸은 사라진다.
 * iOS는 누르는 동작 안에서 준 초점에만 키보드를 여는데, 주소를 바꿔 그리는 칸(기록 찾기)은 누른 뒤에야 생긴다.
 * 키보드가 열린 뒤에 옮긴 초점은 키보드를 그대로 둔다(#596).
 *
 * @example holdKeyboardForNextField({ label: "기록 찾기", enterKeyHint: "search" }); replaceScreenAddress(toRecordSearchHref());
 */
export const holdKeyboardForNextField = ({ label, enterKeyHint }: HoldKeyboardForNextFieldParams): void => {
  const holder = document.createElement("input");
  holder.type = "text";
  holder.tabIndex = -1;
  holder.enterKeyHint = enterKeyHint;
  holder.setAttribute("aria-label", label);
  // 보이지 않는 칸이라 자동 완성·맞춤법 막대를 띄우지 않는다. 띄우면 초점을 넘길 때 키보드가 들썩인다
  holder.autocomplete = "off";
  holder.spellcheck = false;
  holder.setAttribute("autocorrect", "off");
  holder.setAttribute("autocapitalize", "off");
  // 화면 밖에 두면 iOS가 그 자리로 화면을 밀고, 16px보다 작으면 확대한다. 문서 맨 위(앱 틀 위쪽)에 투명하게 둔다
  holder.style.cssText = "position:absolute;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px;";
  holder.addEventListener("blur", () => holder.remove(), { once: true });
  document.body.append(holder);
  holder.focus({ preventScroll: true });
  setTimeout(() => {
    if (document.activeElement === holder) holder.blur();
    else holder.remove();
  }, KEYBOARD_HOLD_MS);
};
