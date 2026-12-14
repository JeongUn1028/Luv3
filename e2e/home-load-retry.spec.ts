import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { signInToHome } from "./support/actions";
import { failReadsFor } from "./support/load-failure";
import { createDisposableMember } from "./support/seed";
import { expect, test } from "./support/test";

// 홈 칸을 불러오지 못했을 때 맨 위 한 줄 안내와 다시 시도 하나(#603, 시안 A)

// 임시 회원으로 로그인해 그 회원의 조회만 실패하게 한다
test.use({ storageState: { cookies: [], origins: [] } });

const getHomeTile = (page: Page, title: string): Locator => page.getByRole("region", { name: title, exact: true });
const getRetryButton = (page: Page): Locator => page.getByRole("button", { name: "다시 시도" });
/** 화면 안의 알림. Next가 화면을 옮길 때 쓰는 안내(main 밖의 role="alert")는 뺀다 */
const getAlerts = (page: Page): Locator => page.getByRole("main").getByRole("alert");

test.describe("홈 불러오기 실패", () => {
  test("일정 칸만 불러오지 못하면 맨 위 한 줄로 알리고, 다시 시도하면 일정 칸을 그리고 안내를 없앤다", async ({ page }) => {
    // Arrange
    const password = randomUUID();
    const member = await createDisposableMember(password);
    let restore = (): void => undefined;

    try {
      restore = failReadsFor(member.id, ["events"]);
      // Act
      await signInToHome(page, member.email, password);

      // Assert: 안내는 맨 위 한 줄 하나, 칸에는 짧은 문구만 남는다
      const alert = getAlerts(page);
      await expect(alert).toHaveText("일정 칸을 불러오지 못했어요");
      await expect(getHomeTile(page, "일정")).toContainText("불러오지 못했어요");
      await expect(getRetryButton(page)).toHaveCount(1);
      // 다른 칸보다 위(커플 사진 위)에 있다
      const alertBox = await alert.boundingBox();
      const photoBox = await page.getByRole("region", { name: "커플 사진" }).boundingBox();
      expect(alertBox?.y ?? Infinity).toBeLessThan(photoBox?.y ?? 0);

      // Act
      restore();
      await getRetryButton(page).click();

      // Assert
      await expect(page.getByRole("region", { name: "다음 일정" })).toBeVisible();
      await expect(getAlerts(page)).toHaveCount(0);
      await expect(getRetryButton(page)).toHaveCount(0);
    } finally {
      restore();
      await member.remove();
    }
  });

  test("홈 칸을 모두 불러오지 못하면 한 번만 알리고, 다시 시도가 또 실패하면 다시 시도했다고 알린다", async ({ page }) => {
    // Arrange
    const password = randomUUID();
    const member = await createDisposableMember(password);
    let restore = (): void => undefined;

    try {
      restore = failReadsFor(member.id, ["couple_photo", "dates", "events", "todos"]);
      // Act
      await signInToHome(page, member.email, password);

      // Assert: 칸마다 알리지 않고 맨 위 하나만 알린다
      await expect(getAlerts(page)).toHaveText("홈을 불러오지 못했어요");
      for (const title of ["최근 데이트", "일정", "하고 싶은 것"]) await expect(getHomeTile(page, title)).toContainText("불러오지 못했어요");
      await expect(page.getByText("커플 사진을 불러오지 못했어요")).toBeVisible();
      await expect(getAlerts(page)).toHaveCount(1);

      // Act
      await getRetryButton(page).click();

      // Assert
      await expect(getAlerts(page)).toHaveText("다시 시도했지만 홈을 불러오지 못했어요");
      await expect(getAlerts(page)).toHaveCount(1);
    } finally {
      restore();
      await member.remove();
    }
  });
});
