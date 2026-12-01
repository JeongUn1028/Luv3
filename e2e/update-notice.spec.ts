import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import packageJson from "../package.json";
import { HOME_PATH, SETTINGS_ABOUT_PATH } from "@/lib/auth/paths";
import { getTab, isScreenRequest, signInToHome } from "./support/actions";
import { createDisposableMember, getSeenReleaseVersion, setSeenReleaseVersion } from "./support/seed";
import { expect, openScreen, test } from "./support/test";

// 업데이트 소식 창(#517). 본 버전은 사람마다 하나라 전용 계정을 바꾸면 나란히 도는 다른 테스트에 창이 뜬다. 테스트마다 임시 계정을 쓴다
test.use({ storageState: { cookies: [], origins: [] } });

const CURRENT_VERSION = packageJson.version;

/**
 * 소식 창. 닫혀 있어도 서버가 띄우기로 했으면 문서에 있다.
 * 닫힌 창 속은 화면 읽기에서 빠져 `getByRole`로는 찾지 못하므로, 보이는지와 상관없이 제목 글자로 찾는다
 */
const getNotice = (page: Page): Locator => page.locator("dialog").filter({ has: page.locator("h2", { hasText: "새로워졌어요" }) });

/**
 * 앱이 지금 버전의 요약을 받아 두었는지. 앱 정보의 업데이트 기록과 소식 창은 같은 기억(`getReleases`)을 쓰므로 앱 정보 화면으로 확인한다.
 * GitHub의 바깥 상태라(릴리스 PR에서는 지금 버전의 릴리스가 아직 없고, CI에서 못 받을 수도 있다) 테스트가 정하지 않고 앱이 받은 대로 따른다.
 */
const isCurrentSummaryReady = async (page: Page): Promise<boolean> => {
  await openScreen(page, SETTINGS_ABOUT_PATH, page.getByRole("heading", { name: "업데이트 기록" }));
  await expect(page.locator("details").first().or(page.getByText("지금은 업데이트 기록을 불러오지 못했어요."))).toBeVisible();
  const current = page.locator("details[open]").filter({ hasText: `v${CURRENT_VERSION}` });
  return (await current.count()) > 0 && (await current.getByText("적어 둔 요약이 없어요.").count()) === 0;
};

test.describe("업데이트 소식 창", () => {
  let memberId: string;
  let removeMember: (() => Promise<void>) | undefined;

  /** 지금 버전을 본 적 없는 임시 계정으로 로그인하고, 앱이 지금 버전의 요약을 받아 두었는지 돌려준다 */
  const signInAsUnseenMember = async (page: Page): Promise<boolean> => {
    const password = randomUUID();
    const member = await createDisposableMember(password);
    memberId = member.id;
    removeMember = member.remove;
    await signInToHome(page, member.email, password);
    const isReady = await isCurrentSummaryReady(page);
    await setSeenReleaseVersion(memberId, undefined);
    return isReady;
  };

  test.afterEach(async () => {
    await removeMember?.();
    removeMember = undefined;
  });

  test("본 적 없는 사람이 앱을 열면 지금 버전 소식이 뜨고, 확인한 뒤에는 다시 열어도 뜨지 않는다", async ({ page }) => {
    // Arrange
    const isReady = await signInAsUnseenMember(page);

    // Act: 앱을 연다(문서를 새로 받는다). 받은 문서가 끝까지 와야 끝나므로 이때 서버의 판단도 끝나 있다
    await page.goto(HOME_PATH);

    // Assert
    if (!isReady) {
      test.info().annotations.push({ type: "note", description: "앱이 지금 버전의 요약을 받지 못해 '띄우지 않음'만 확인했다" });
      // 요약이 아직 없으면 띄우지 않고 본 것으로도 적지 않아, 요약을 적은 뒤에 열면 뜬다
      await expect(getNotice(page)).toHaveCount(0);
      expect(await getSeenReleaseVersion(memberId)).toBeUndefined();
      return;
    }
    const notice = getNotice(page);
    await expect(notice).toBeVisible();
    await expect(notice.getByText(`v${CURRENT_VERSION}`)).toBeVisible();
    await expect(notice.getByRole("listitem").first()).toBeVisible();

    await notice.getByRole("button", { name: "확인" }).click();
    await expect(notice).toBeHidden();
    await expect.poll(() => getSeenReleaseVersion(memberId)).toBe(CURRENT_VERSION);

    await page.reload();
    await expect(getNotice(page)).toHaveCount(0);
  });

  test("소식 창에서 업데이트 기록 전체 보기를 누르면 창이 닫히고 앱 정보가 열리며 본 것으로 적힌다", async ({ page }) => {
    // Arrange
    const isReady = await signInAsUnseenMember(page);
    test.skip(!isReady, "앱이 지금 버전의 요약을 아직 받지 못해 소식 창이 뜨지 않는다(위 테스트가 이 경우를 확인한다)");
    await page.goto(HOME_PATH);
    const notice = getNotice(page);
    await expect(notice).toBeVisible();

    // Act
    await notice.getByRole("link", { name: "업데이트 기록 전체 보기" }).click();

    // Assert
    await page.waitForURL(`**${SETTINGS_ABOUT_PATH}`);
    await expect(notice).toBeHidden();
    await expect(page.getByRole("heading", { level: 1, name: "앱 정보" })).toBeVisible();
    await expect.poll(() => getSeenReleaseVersion(memberId)).toBe(CURRENT_VERSION);
  });

  test("앱을 쓰는 중 화면을 새로 받을 때는(저장 뒤, 탭 다시 누르기 등) 본 적이 없어도 띄우지 않는다", async ({ page }) => {
    // Arrange: 앱을 열 때는 본 것으로 두어 창 없이 열고, 쓰는 사이 본 적 없는 상태가 된 것처럼 만든다(앱을 연 뒤 요약을 적은 경우와 같다)
    const isReady = await signInAsUnseenMember(page);
    test.skip(!isReady, "앱이 지금 버전의 요약을 아직 받지 못해 새로 받아도 띄울 것이 없다");
    await setSeenReleaseVersion(memberId, CURRENT_VERSION);
    await openScreen(page, HOME_PATH, getTab(page, HOME_PATH));
    await expect(getNotice(page)).toHaveCount(0);
    await setSeenReleaseVersion(memberId, undefined);

    // Act: 맨 위에서 지금 탭을 다시 누르면 화면(루트 레이아웃 포함)을 서버에서 새로 받는다(#351)
    const refreshed = page.waitForResponse((response) => isScreenRequest(response.request(), HOME_PATH));
    await getTab(page, HOME_PATH).tap();
    await refreshed;

    // Assert: 서버는 띄울 것이 있다고 답해 창이 문서에 생기지만 열지 않는다
    await expect(getNotice(page)).toHaveCount(1);
    await page.waitForTimeout(500);
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    expect(await getSeenReleaseVersion(memberId)).toBeUndefined();
  });
});
