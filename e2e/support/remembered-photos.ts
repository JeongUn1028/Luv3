import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { decodeHomePhotoCookie, HOME_PHOTO_COOKIE, type HomePhotoCookie } from "@/lib/photos/home-photo-cookie";
import { REMEMBERED_PHOTO_URLS_KEY, type RememberedUrls } from "@/lib/photos/remembered-url";
import { PHOTO_FIXTURE_PATH } from "./constants";

/** 휴대폰이 기억한 것처럼 심어 두는 주소의 표시. 실제 서명 주소가 아니라 이 테스트가 응답을 정한다 */
const PLANTED_TOKEN = "e2e-remembered";

/**
 * 휴대폰이 경로로 기억한 사진 주소를 읽는다.
 *
 * @example const remembered = await readRememberedPhotoUrls(page)
 */
export const readRememberedPhotoUrls = (page: Page): Promise<RememberedUrls> =>
  page.evaluate((key) => JSON.parse(window.localStorage.getItem(key) ?? "{}") as RememberedUrls, REMEMBERED_PHOTO_URLS_KEY);

/**
 * 홈 사진 두 칸의 주소를 기억한 쿠키를 읽는다(#356).
 *
 * @example const { couple } = await readHomePhotoCookie(page)
 */
export const readHomePhotoCookie = async (page: Page): Promise<HomePhotoCookie> => {
  const cookie = (await page.context().cookies()).find(({ name }) => name === HOME_PHOTO_COOKIE);
  return decodeHomePhotoCookie(cookie?.value);
};

/**
 * 받은 사진 주소를 기억한 경로를 찾는다.
 *
 * @example const path = await findRememberedPath(page, serverUrl)
 */
export const findRememberedPath = async (page: Page, url: string): Promise<string | undefined> => {
  const remembered = await readRememberedPhotoUrls(page);
  return Object.keys(remembered).find((key) => remembered[key]?.url === url);
};

interface WriteRememberedEntryParams {
  key: string;
  entry: { path: string; url: string; expiresAt: number };
  /**
   * 있으면 이 표시가 없는 맨 위 문서에서 한 번만 쓴다. 받지 못한 주소를 앱이 잊는지 보는 테스트가 그 뒤 화면에서 다시 심긴 값을 보지 않게 하려고,
   * 새로고침에도 남는 sessionStorage에 표시한다
   */
  onceKey?: string;
}

/** 휴대폰 저장소의 기억에 한 경로를 써 넣는다. 브라우저 안에서 도는 함수라 바깥 값을 쓰지 않는다 */
const writeRememberedEntry = ({ key, entry, onceKey }: WriteRememberedEntryParams): void => {
  if (onceKey && (window !== window.top || window.sessionStorage.getItem(onceKey))) return;
  const remembered = JSON.parse(window.localStorage.getItem(key) ?? "{}") as Record<string, unknown>;
  window.localStorage.setItem(key, JSON.stringify({ ...remembered, [entry.path]: { url: entry.url, expiresAt: entry.expiresAt } }));
  // 쓴 뒤에 표시한다. 쓰다 던지면 다음 화면에서 다시 심는다
  if (onceKey) window.sessionStorage.setItem(onceKey, "1");
};

interface PlantRememberedUrlParams {
  path: string;
  /** 서버가 준 주소. 토큰만 바꿔 같은 파일의 다른 주소를 만든다 */
  serverUrl: string;
  expiresAt: number;
  /** true면 심은 주소는 만료된 서명처럼 400을 돌려준다 */
  isBroken?: boolean;
}

/**
 * 같은 경로에 다른 주소를 기억해 둔 것처럼 바꾸고, 그 주소의 응답을 정한다.
 *
 * @returns 심은 주소
 * @example const planted = await plantRememberedUrl(page, { path, serverUrl, expiresAt: Date.now() + DAY_MS })
 */
export const plantRememberedUrl = async (page: Page, { path, serverUrl, expiresAt, isBroken = false }: PlantRememberedUrlParams): Promise<string> => {
  const planted = new URL(serverUrl);
  planted.searchParams.set("token", PLANTED_TOKEN);
  await page.route(
    (url) => url.searchParams.get("token") === PLANTED_TOKEN,
    (route) =>
      isBroken
        ? route.fulfill({ status: 400, json: { statusCode: "400", error: "InvalidJWT", message: '"exp" claim timestamp check failed' } })
        : route.fulfill({ status: 200, contentType: "image/jpeg", body: readFileSync(PHOTO_FIXTURE_PATH) }),
  );
  // 서버는 쿠키를 보고 HTML에 넣을 주소를 고르므로 쿠키에도 같은 기억을 심는다(#356)
  const cookie = await readHomePhotoCookie(page);
  const slot = cookie.latest?.path === path ? "latest" : "couple";
  await page.evaluate(
    ({ name, value }) => {
      document.cookie = `${name}=${value}; Path=/; SameSite=Lax`;
    },
    { name: HOME_PHOTO_COOKIE, value: encodeURIComponent(JSON.stringify({ ...cookie, [slot]: { path, url: planted.toString(), expiresAt } })) },
  );
  const storageEntry = { key: REMEMBERED_PHOTO_URLS_KEY, entry: { path, url: planted.toString(), expiresAt } };
  await page.evaluate(writeRememberedEntry, storageEntry);
  // 앱은 기억을 메모리에 한 번 읽어 두고 사진을 다 받을 때마다 저장소에 통째로 쓴다. 같은 창에서 쓴 값은 storage 이벤트가 오지 않아
  // 메모리에 들어가지 않으므로, 새로고침 전에 다른 사진을 늦게 다 받으면 심은 값이 덮인다(#567). 다음에 여는 화면에서 앱 코드보다 먼저 다시 심는다
  await page.addInitScript(writeRememberedEntry, { ...storageEntry, onceKey: `e2e-replanted:${planted.toString()}` });
  return planted.toString();
};
