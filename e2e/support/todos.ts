import type { Locator, Page } from "@playwright/test";

/**
 * 구역 보기의 완료 제목 줄 버튼. 화면을 열면 접혀 있어 완료한 항목은 이 버튼으로 펼쳐야 보인다(#599).
 * 이름은 개수까지 읽히므로("완료 3 보기") 개수와 상관없이 찾는다.
 *
 * @example await getDoneToggle(page).tap()
 */
export const getDoneToggle = (page: Page): Locator => page.getByRole("button", { name: /^완료 \d+ ?(보기|접기)$/ }).locator("visible=true");
