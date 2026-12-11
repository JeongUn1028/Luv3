import { LOGIN_PATH, SETTINGS_PATH, SIGN_OUT_PATH } from "@/lib/auth/paths";
import { getLogoutDialog, signInWithOwnSession, signOutFromSettings } from "./support/actions";
import { E2E_MEMBER } from "./support/constants";
import { expect, openScreen, test } from "./support/test";

// 로그아웃이 확인 없이 바로 되어, 잘못 누르면 홈 화면 앱에서 12자 비밀번호를 다시 쳐야 했다(#554)

const FAILURE_TEXT = "로그아웃하지 못했어요. 잠시 후 다시 시도해 주세요.";

// 함께 쓰는 로그인 상태를 끊지 않도록 따로 로그인한 세션으로 잰다. 취소가 고장 나 로그아웃돼도 다른 테스트는 그대로다
test.use({ storageState: { cookies: [], origins: [] } });

// 계정 칸 바로 아래에 있으면 아래 설정을 보러 내려가다 누르기 쉽다. 보통 로그아웃이 있는 설정 맨 아래에 둔다(#598)
test("로그아웃은 계정 칸이 아니라 설정 맨 아래, 앱 정보 뒤에 있다", async ({ page }) => {
  // Arrange
  await signInWithOwnSession(page);

  // Act
  await openScreen(page, SETTINGS_PATH, page.getByText(E2E_MEMBER.nickname, { exact: true }));

  // Assert: 계정 칸을 못 찾아 0개로 통과하지 않게 칸이 있는지부터 본다
  const accountSection = page.getByRole("region", { name: "계정" });
  await expect(accountSection).toBeVisible();
  await expect(accountSection.getByRole("button", { name: "로그아웃" })).toHaveCount(0);
  const controlNames = await page
    .locator("main")
    .locator("a, button")
    .locator("visible=true")
    .evaluateAll((elements) => elements.map((element) => (element.textContent ?? "").replace(/\s+/g, " ").trim()));
  expect(controlNames.at(-1)).toBe("로그아웃");
  expect(controlNames.at(-2)).toMatch(/^앱 정보/);
});

test("로그아웃을 누르고 확인 창에서 취소하면 로그인한 채 설정에 남는다", async ({ page }) => {
  // Arrange
  const signOutRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === SIGN_OUT_PATH) signOutRequests.push(request.url());
  });
  await signInWithOwnSession(page);
  await openScreen(page, SETTINGS_PATH, page.getByText(E2E_MEMBER.nickname, { exact: true }));

  // Act
  await page.getByRole("button", { name: "로그아웃" }).click();
  const dialog = getLogoutDialog(page);
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAccessibleDescription("다시 들어오려면 비밀번호를 입력해야 해요. 켜 둔 알림도 이 기기로 오지 않아요.");
  await dialog.getByRole("button", { name: "취소" }).click();

  // Assert: 창만 닫히고 로그아웃 요청은 가지 않는다
  await expect(dialog).toBeHidden();
  expect(new URL(page.url()).pathname).toBe(SETTINGS_PATH);
  expect(signOutRequests).toEqual([]);
  await page.reload();
  await expect(page.getByText(E2E_MEMBER.nickname, { exact: true })).toBeVisible();
});

test("확인 창에서 로그아웃을 누르면 로그아웃하고 로그인 화면으로 간다", async ({ page, context }) => {
  // Arrange
  await signInWithOwnSession(page);
  await openScreen(page, SETTINGS_PATH, page.getByText(E2E_MEMBER.nickname, { exact: true }));

  // Act
  await signOutFromSettings(page);

  // Assert
  await page.waitForURL(`**${LOGIN_PATH}`);
  const cookies = await context.cookies();
  expect(cookies.filter(({ name }) => name.includes("auth-token"))).toEqual([]);
});

test("끊긴 채 로그아웃하지 못하면 창에 남아 알리고, 다시 연결된 뒤 창에서 다시 누르면 로그아웃한다", async ({ page, context }) => {
  // Arrange
  await signInWithOwnSession(page);
  await openScreen(page, SETTINGS_PATH, page.getByText(E2E_MEMBER.nickname, { exact: true }));
  await context.setOffline(true);
  await signOutFromSettings(page);
  const dialog = getLogoutDialog(page);
  await expect(dialog.getByRole("alert")).toHaveText(FAILURE_TEXT);

  // Act
  await context.setOffline(false);
  await dialog.getByRole("button", { name: "로그아웃" }).click();

  // Assert
  await page.waitForURL(`**${LOGIN_PATH}`);
});

// 기다리는 동안 다른 화면에 다녀오면 창이 닫힌다(useCloseDialogOnHide). 실패를 모르면 로그아웃된 줄 안다
test("로그아웃을 기다리는 동안 다른 화면에 다녀왔는데 실패하면 버튼 아래에 알린다", async ({ page }) => {
  // Arrange: 앱 안에서 옮겨야 설정 화면이 숨겨진 채 남는다
  await signInWithOwnSession(page);
  await page.getByRole("link", { name: "설정" }).click();
  await expect(page.getByText(E2E_MEMBER.nickname, { exact: true })).toBeVisible();
  await page.route(`**${SIGN_OUT_PATH}`, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    await route.abort("connectionreset");
  });
  const signOutFailed = page.waitForEvent("requestfailed", (request) => new URL(request.url()).pathname === SIGN_OUT_PATH);

  // Act
  await signOutFromSettings(page);
  await expect(getLogoutDialog(page).getByRole("button", { name: "로그아웃하는 중…" })).toBeVisible();
  await page.goBack();
  await page.waitForURL((url) => url.pathname === "/");
  await signOutFailed;
  await page.getByRole("link", { name: "설정" }).click();

  // Assert
  await expect(page.getByRole("alert").filter({ hasText: FAILURE_TEXT })).toBeVisible();
  await expect(getLogoutDialog(page)).toBeHidden();
});
