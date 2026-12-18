import { readFileSync } from "node:fs";
import { expect, type Locator, type Page, type Request } from "@playwright/test";
import { toKstDate } from "@/lib/anniversary";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/password-change";
import { CALENDAR_PATH } from "@/lib/calendar/month";
import { TODOS_PATH } from "@/lib/todos/list";
import { withJpegExif } from "@/test-utils/exif-image";
import { BASE_URL, E2E_MEMBER, PHOTO_FIXTURE_PATH } from "./constants";
import { openScreen } from "./test";

// 여러 스펙이 함께 쓰는 화면 조작 도우미(#196). 화면은 숨긴 채 남아 있을 수 있어(Activity) 보이는 것만 고른다

const MINUTE_MS = 60_000;

/**
 * 기록 탭 그리드에서 그 기록 칸의 대표 사진. 칸 이름은 "제목, 날짜"(`aria-label`)이고, 사진은 설명을 비워 둔다(#553).
 *
 * @example await expect(getRecordTilePhoto(page, PHOTO_RECORD.title)).toBeVisible()
 */
export const getRecordTilePhoto = (page: Page, title: string): Locator =>
  page
    .getByRole("link", { name: new RegExp(`^${escapeRegExp(title)}, `) })
    .locator("img")
    .locator("visible=true");

/**
 * 글자를 정규식 안에 그대로 넣을 수 있게 특수문자를 막는다. 이름의 앞부분처럼 위치를 고정해 찾을 때 쓴다.
 *
 * @example new RegExp(`^${escapeRegExp(title)}, `)
 */
export const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * 홈 화면 앱으로 돌아온 것처럼 화면이 다시 보였다고 알린다(헤드리스 브라우저는 늘 보이는 상태라 알림만 보낸다).
 *
 * @example await returnToApp(page)
 */
export const returnToApp = (page: Page): Promise<void> => page.evaluate(() => void document.dispatchEvent(new Event("visibilitychange")));

/**
 * 한국 날짜로 어제(YYYY-MM-DD). 화면에서 저장하는 기록·일정을 오늘에 두면 나란히 도는 홈 테스트의 "최근 기록"·일정 자리를 잠깐 차지하므로 어제로 둔다.
 *
 * @example await pickDate(page, "#date", getKstYesterday())
 */
export const getKstYesterday = (): string => toKstDate(new Date(Date.now() - 24 * 60 * MINUTE_MS));

/**
 * 브라우저 시계를 한국 날짜로 오늘 0시 10분 전에 맞춘다. 로그인 토큰이 만료로 보이지 않게 지난 시각을 쓴다.
 * 그 뒤 `page.clock.fastForward`로 자정을 넘긴다.
 *
 * @example await installClockBeforeMidnight(page); await page.clock.fastForward(15 * 60_000);
 */
export const installClockBeforeMidnight = async (page: Page): Promise<void> => {
  await page.clock.install({ time: new Date(`${toKstDate(new Date())}T00:00:00+09:00`).getTime() - 10 * MINUTE_MS });
};

/**
 * 하단 탭의 링크.
 *
 * @example await getTab(page, "/todos").click()
 */
export const getTab = (page: Page, href: string): Locator => page.locator(`nav a[href="${href}"]`).locator("visible=true");

/**
 * 주소가 `href`인 보이는 링크.
 *
 * @example await getVisibleLink(page, `/dates/${id}`).tap()
 */
export const getVisibleLink = (page: Page, href: string): Locator => page.locator(`a[href="${href}"]`).locator("visible=true");

/**
 * `pickPhoto`가 고르는 사진에 넣는 위치(서울숲). 모음마다 위치가 있어야 저장되므로(#297) 기본으로 넣는다.
 * 실제 사진·위치는 공개 리포에 두지 않고 시험용 사진에 직접 넣는다
 */
export const PICKED_PHOTO_LOCATION = { lat: 37.5444, lng: 127.0374 };

/**
 * 기록 폼 사진 줄의 사진 버튼. 이름은 "모음 N의 M번째 사진"이고 대표 사진이면 뒤에 " (대표)"가 붙는다(#298).
 *
 * @example await getGroupPhoto(page, 1, 2).click() // 모음 1의 2번째 사진을 눌러 순서·대표·빼기를 연다
 */
export const getGroupPhoto = (page: Page, groupNumber: number, order: number): Locator =>
  page.getByRole("button", { name: new RegExp(`^모음 ${groupNumber}의 ${order}번째 사진`) }).locator("visible=true");

/**
 * 기록 폼에서 시험용 사진 한 장을 고르고, 폼의 사진이 모두 `order`장이 될 때까지 기다린다.
 * 기본으로 새 모음을 만들고, `groupNumber`를 주면 그 모음에 더한다(#298).
 * 사진 정보에 위치(`PICKED_PHOTO_LOCATION`)가 들어 있어 모음 위치가 채워지고, `hasLocation: false`면 위치 없는 사진을 고른다.
 *
 * @example await pickPhoto(page, 1); await pickPhoto(page, 2, { groupNumber: 1 })
 */
export const pickPhoto = async (
  page: Page,
  order: number,
  { hasLocation = true, groupNumber }: { hasLocation?: boolean; groupNumber?: number } = {},
): Promise<void> => {
  const fixture = readFileSync(PHOTO_FIXTURE_PATH);
  const buffer = hasLocation ? Buffer.from(withJpegExif(PICKED_PHOTO_LOCATION, fixture)) : fixture;
  const input = groupNumber ? page.getByLabel(`모음 ${groupNumber}에 더할 사진 고르기`) : page.getByLabel("사진 고르기", { exact: true });
  await input.setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer });
  await expect(page.getByRole("button", { name: /^모음 \d+의 \d+번째 사진/ }).locator("visible=true")).toHaveCount(order);
};

/**
 * 폼의 "저장" 버튼. 누른 뒤 "저장 중…"으로 바뀌면 찾지 못하므로, 저장하는 동안의 버튼을 볼 때는 `getSubmitButton`을 쓴다.
 *
 * @example await getSaveButton(page).click()
 */
export const getSaveButton = (page: Page): Locator => page.getByRole("button", { name: "저장", exact: true }).locator("visible=true");

/**
 * 목록에서 + 를 눌러 새 할 일 폼을 연다. 저장하면 서버를 거치지 않고 뒤로 가기로 이 목록에 돌아가고(#345), 폼은 앞으로 가기 기록에 남는다.
 * 그래서 로그인이 풀려 있어도 로그인 화면으로 넘어가지 않는다. 폼 주소를 바로 열면 돌아갈 목록을 서버에서 받다가 로그인 화면으로 넘어간다(#526)
 *
 * @example await openNewTodoFromList(page)
 */
export const openNewTodoFromList = async (page: Page): Promise<void> => {
  await openScreen(page, TODOS_PATH, page.locator("main").locator("visible=true").first());
  await page.locator(`main a[href="${TODOS_PATH}/new"]`).locator("visible=true").first().tap();
  await page.waitForURL(`**${TODOS_PATH}/new`);
  await getSaveButton(page).waitFor();
};

/**
 * 화면 본문 폼의 제출 버튼. 글자가 "저장 중…"으로 바뀌어도 같은 버튼을 가리킨다.
 *
 * @example await expect(getSubmitButton(page)).toBeDisabled()
 */
export const getSubmitButton = (page: Page): Locator => page.locator('main button[type="submit"]').locator("visible=true");

/**
 * 이미 열린 로그인 화면에서 이메일과 비밀번호를 넣고 로그인을 누른다. 결과(홈으로 옮김, 오류 문구)는 부르는 쪽에서 기다린다.
 *
 * @example await submitSignIn(page, email, password)
 */
export const submitSignIn = async (page: Page, email: string, password: string): Promise<void> => {
  await page.getByLabel("이메일").fill(email);
  await page.getByLabel("비밀번호", { exact: true }).fill(password);
  await page.getByRole("button", { name: "로그인" }).click();
};

/** 비밀번호 바꾸기 화면의 새 비밀번호 칸 이름. 최소 글자 수 안내가 이름 옆에 붙는다(#600) */
export const NEW_PASSWORD_LABEL = `새 비밀번호 (${PASSWORD_MIN_LENGTH}자 이상)`;

/**
 * 로그인 화면을 열어 로그인을 누른다. 화면이 준비되기 전에 누르면 앱의 로그인 대신 브라우저 기본 제출이 일어나 다 불러올 때까지 기다린다.
 *
 * @example await signIn(page, email, wrongPassword) // 홈까지 기다릴 때는 signInToHome
 */
export const signIn = async (page: Page, email: string, password: string): Promise<void> => {
  await page.goto("/login", { waitUntil: "networkidle" });
  await submitSignIn(page, email, password);
};

/**
 * 로그인 화면을 열어 로그인하고 홈으로 옮길 때까지 기다린다.
 *
 * @example await signInToHome(page, email, password)
 */
export const signInToHome = async (page: Page, email: string, password: string): Promise<void> => {
  await signIn(page, email, password);
  await page.waitForURL(`${BASE_URL}/`);
};

/**
 * 공용 로그인 상태를 쓰지 않고 테스트 계정으로 새로 로그인해 이 테스트만의 로그인을 만든다(#520).
 * 시계를 1시간 넘게 건너뛰면 브라우저가 로그인을 연장하며 연장 토큰을 바꾼다. 같은 공용 상태를 쓰는 다른 테스트가 바뀌기 전 토큰을
 * 10초 넘게 지나 쓰면 Supabase가 재사용으로 보고 거절해, 그 테스트의 로그인이 풀린다.
 * `test.use({ storageState: { cookies: [], origins: [] } })`와 함께 쓴다.
 *
 * @example await signInWithOwnSession(page)
 */
export const signInWithOwnSession = async (page: Page): Promise<void> => {
  const password = process.env.E2E_MEMBER_PASSWORD;
  if (!password) throw new Error("E2E_MEMBER_PASSWORD가 없습니다. global-setup이 돌았는지 확인해 주세요.");
  await signInToHome(page, E2E_MEMBER.email, password);
};

/**
 * 설정에서 로그아웃을 누르면 뜨는 확인 창(#554). 창이 열린 동안 설정의 버튼과 창의 버튼 이름이 같아, 창 안 버튼은 이 창에서 찾는다.
 *
 * @example await getLogoutDialog(page).getByRole("button", { name: "취소" }).click()
 */
export const getLogoutDialog = (page: Page): Locator => page.getByRole("dialog", { name: "로그아웃할까요?" });

/**
 * 설정 화면에서 로그아웃을 누르고, 확인 창에서 한 번 더 누른다(#554). 옮기기는 기다리지 않는다.
 *
 * @example await signOutFromSettings(page); await page.waitForURL("**\/login")
 */
export const signOutFromSettings = async (page: Page): Promise<void> => {
  await page.getByRole("button", { name: "로그아웃" }).click();
  await getLogoutDialog(page).getByRole("button", { name: "로그아웃" }).click();
};

/**
 * 미리 받기가 아닌 화면 요청(이동과 다시 불러오기)인지. Next가 화면 내용(RSC)을 받는 요청만 고른다.
 *
 * @example page.on("request", (request) => isScreenRequest(request, TODOS_PATH) && refreshes.push(request))
 */
export const isScreenRequest = (request: Request, pathname: string): boolean => {
  const headers = request.headers();
  return headers["rsc"] === "1" && headers["next-router-prefetch"] === undefined && new URL(request.url()).pathname === pathname;
};

/**
 * 홈의 보이는 커플 사진.
 *
 * @example await expectImageLoaded(getCouplePhoto(page))
 */
export const getCouplePhoto = (page: Page): Locator => page.getByRole("img", { name: "커플 사진" }).locator("visible=true");

/**
 * 사진을 실제로 받아 그릴 때까지 기다린다. 깨진 사진은 `naturalWidth`가 0이다.
 *
 * @example await expectImageLoaded(getRecordTilePhoto(page, title))
 */
export const expectImageLoaded = (image: Locator): Promise<void> =>
  expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);

const returnToFailedForm = async (page: Page, { listUrl, subject, formPath }: { listUrl: string; subject: string; formPath: string }): Promise<void> => {
  await page.waitForURL(listUrl);
  const notice = page.getByRole("alert").filter({ hasText: `${subject} 저장하지 못했어요` });
  await notice.getByRole("link", { name: "돌아가기" }).tap();
  await page.waitForURL((url) => `${url.pathname}${url.search}`.startsWith(formPath));
};

/**
 * 할 일 저장이 실패한 뒤 목록 위쪽 알림의 "돌아가기"로 폼에 돌아간다.
 * 할 일은 저장을 기다리지 않고 바로 목록으로 돌아가므로(#345) 실패는 폼이 아니라 위쪽 알림이 먼저 알린다.
 *
 * @example await returnToFailedTodoForm(page, "/todos/new")
 */
export const returnToFailedTodoForm = (page: Page, formPath: string): Promise<void> =>
  returnToFailedForm(page, { listUrl: `**${TODOS_PATH}`, subject: "하고 싶은 것을", formPath });

/**
 * 일정 저장이 실패한 뒤 캘린더 위쪽 알림의 "돌아가기"로 폼에 돌아간다. 일정도 저장을 기다리지 않고 바로 캘린더로 돌아간다(#345).
 *
 * @example await returnToFailedEventForm(page, `/events/${id}/edit`)
 */
export const returnToFailedEventForm = (page: Page, formPath: string): Promise<void> =>
  returnToFailedForm(page, { listUrl: `**${CALENDAR_PATH}*`, subject: "일정을", formPath });

/**
 * 지금 문서에 표시를 남긴다. 문서를 통째로 다시 불러오면 사라지므로, `isSameDocument`가 `true`면 같은 문서 안에서 옮긴 것이다(#378).
 *
 * @example await markDocument(page); await save(); expect(await isSameDocument(page)).toBe(true)
 */
export const markDocument = (page: Page): Promise<void> =>
  page.evaluate(() => {
    Object.assign(window, { e2eSameDocument: true });
  });

/**
 * `markDocument`로 남긴 표시가 그대로 있는지(문서를 다시 불러오지 않았는지).
 *
 * @example expect(await isSameDocument(page)).toBe(true)
 */
export const isSameDocument = (page: Page): Promise<boolean> => page.evaluate(() => "e2eSameDocument" in window);

/**
 * 지우기 요청의 응답을 기다린다. 지우기를 확인하면 응답 전에 돌아가므로(#346), 바로 다른 주소를 열면 문서를 새로 불러와 요청이 끊긴다.
 * 확인을 누르기 전에 불러 두고, 다른 주소를 열거나 DB를 보기 전에 기다린다. 반복 일정의 하루 지우기는 `event_exceptions`에 POST로 간다.
 *
 * @example const deleted = waitForDeleteResponse(page, "events"); await confirm(); await deleted;
 */
export const waitForDeleteResponse = async (page: Page, table: string): Promise<void> => {
  await page.waitForResponse((response) => {
    const method = response.request().method();
    return new URL(response.url()).pathname === `/rest/v1/${table}` && (method === "DELETE" || method === "POST");
  });
};

/**
 * 인터넷이 끊긴 것처럼 `navigator.onLine`만 거짓으로 바꾼다. 요청은 그대로 나가 붙들 수 있다.
 * 지우기·저장은 인터넷이 끊겼으면 돌아가지 않고 화면에 남아 그 자리에서 알린다.
 *
 * @example await pretendOffline(page)
 */
export const pretendOffline = (page: Page): Promise<void> =>
  page.evaluate(() => {
    Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false });
  });

/**
 * 캘린더의 일정 줄을 눌러 읽기 창을 열고 "고치기"로 고치기 화면을 연다(#352). 일정 줄은 고치기로 바로 가지 않는다.
 *
 * @example await openEventEditFromCalendar(page, page.getByRole("button", { name: /저녁/ }))
 */
export const openEventEditFromCalendar = async (page: Page, row: Locator, method: "tap" | "click" = "tap"): Promise<void> => {
  await row[method]();
  await page.getByRole("dialog").getByRole("link", { name: "고치기" })[method]();
};

/**
 * 캘린더 아래 목록의 일정 줄(누르면 읽기 창, #352). 날 칸 이름에도 일정 제목이 들어 있어 목록 안에서만 찾는다.
 *
 * @example await getCalendarEventRow(page, "저녁").tap()
 */
export const getCalendarEventRow = (page: Page, title: string | RegExp): Locator =>
  page
    .locator('main section[aria-labelledby="selected-day"] li')
    .locator("visible=true")
    .getByRole("button", { name: typeof title === "string" ? new RegExp(title) : title });
