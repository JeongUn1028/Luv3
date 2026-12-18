import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { SETTINGS_PASSWORD_PATH } from "@/lib/auth/paths";
import { NEW_PASSWORD_LABEL } from "./support/actions";
import { expect, openScreen, test } from "./support/test";

const NO_SESSION = { cookies: [], origins: [] };

/** 비밀번호 바꾸기 화면의 세 칸. 보기 버튼 이름은 칸 이름 뒤에 "보기"를 붙인다 */
const getPasswordChangeFields = (page: Page): { current: Locator; next: Locator; confirm: Locator } => ({
  current: page.getByLabel("현재 비밀번호", { exact: true }),
  next: page.getByLabel(NEW_PASSWORD_LABEL, { exact: true }),
  confirm: page.getByLabel("새 비밀번호 확인", { exact: true }),
});

test.describe("비밀번호 보기", () => {
  test.describe("로그인 화면", () => {
    test.use({ storageState: NO_SESSION });

    test("보기를 누르면 적은 글자가 보이고 칸에 초점이 남아 이어 적을 수 있으며, 숨기기를 누르면 다시 가린다", async ({ page }) => {
      // Arrange
      await page.goto("/login", { waitUntil: "networkidle" });
      const field = page.getByLabel("비밀번호", { exact: true });
      await field.fill("love-1234");

      // Act
      await page.getByRole("button", { name: "비밀번호 보기" }).tap();

      // Assert: 휴대폰 키보드가 닫히지 않게 초점이 칸에 남고, 글자를 끝에 이어 적는다
      await expect(field).toHaveAttribute("type", "text");
      await expect(field).toBeFocused();
      await page.keyboard.type("x");
      await expect(field).toHaveValue("love-1234x");

      // Act & Assert: 다시 누르면 가린다
      await page.getByRole("button", { name: "비밀번호 숨기기" }).tap();
      await expect(field).toHaveAttribute("type", "password");
      await expect(field).toBeFocused();
      await expect(field).toHaveValue("love-1234x");
    });

    // 보이는 채로 보내면 비밀번호 관리자가 비밀번호 칸으로 알아보지 못하고, 실패해 비운 칸에 다음 비밀번호가 보인 채로 적힌다
    test("보기를 켠 채 로그인을 누르면 다시 가리고, 실패해 비운 칸도 가린 채로 남는다", async ({ page }) => {
      // Arrange
      await page.goto("/login", { waitUntil: "networkidle" });
      await page.getByLabel("이메일").fill(`wrong-${randomUUID()}@example.com`);
      const field = page.getByLabel("비밀번호", { exact: true });
      await field.fill(randomUUID());
      await page.getByRole("button", { name: "비밀번호 보기" }).tap();
      await expect(field).toHaveAttribute("type", "text");

      // Act
      await page.getByRole("button", { name: "로그인" }).tap();

      // Assert
      await expect(page.locator("main").getByRole("alert")).toContainText("맞지 않아요");
      await expect(field).toHaveValue("");
      await expect(field).toHaveAttribute("type", "password");
      await expect(page.getByRole("button", { name: "비밀번호 보기" })).toBeVisible();
    });

    test("보기 버튼은 칸 안 오른쪽에 있고, 적은 글자는 버튼 밑으로 들어가지 않는다", async ({ page }) => {
      // Arrange
      await page.goto("/login", { waitUntil: "networkidle" });
      const field = page.getByLabel("비밀번호", { exact: true });
      const button = page.getByRole("button", { name: "비밀번호 보기" });

      // Act
      const [fieldBox, buttonBox] = await Promise.all([field.boundingBox(), button.boundingBox()]);
      const paddingRight = await field.evaluate((input) => Number.parseFloat(getComputedStyle(input).paddingRight));

      // Assert
      if (!fieldBox || !buttonBox) throw new Error("비밀번호 칸이나 보기 버튼이 그려지지 않았습니다.");
      expect(buttonBox.x).toBeGreaterThanOrEqual(fieldBox.x);
      expect(buttonBox.x + buttonBox.width).toBeLessThanOrEqual(fieldBox.x + fieldBox.width);
      expect(buttonBox.y).toBeGreaterThanOrEqual(fieldBox.y);
      expect(buttonBox.y + buttonBox.height).toBeLessThanOrEqual(fieldBox.y + fieldBox.height);
      expect(fieldBox.x + fieldBox.width - paddingRight).toBeLessThanOrEqual(buttonBox.x);
    });
  });

  test.describe("비밀번호 바꾸기", () => {
    test("칸마다 보기 버튼이 따로 있어 누른 칸만 보인다", async ({ page }) => {
      // Arrange
      await openScreen(page, SETTINGS_PASSWORD_PATH, getPasswordChangeFields(page).current);
      const { current, next, confirm } = getPasswordChangeFields(page);
      await current.fill("current-password-1");
      await next.fill("new-password-1234");
      await confirm.fill("new-password-1243");

      // Act
      await page.getByRole("button", { name: "새 비밀번호 확인 보기" }).tap();

      // Assert
      await expect(confirm).toHaveAttribute("type", "text");
      await expect(confirm).toHaveValue("new-password-1243");
      await expect(current).toHaveAttribute("type", "password");
      await expect(next).toHaveAttribute("type", "password");
      await expect(page.getByRole("button", { name: "현재 비밀번호 보기" })).toBeVisible();
      await expect(page.getByRole("button", { name: "새 비밀번호 보기" })).toBeVisible();
    });

    test("보기를 켠 채 바꾸기를 누르면 보이던 칸을 모두 다시 가린다", async ({ page }) => {
      // Arrange: 짧은 새 비밀번호라 서버에 보내지 않고 안내만 보인다
      await openScreen(page, SETTINGS_PASSWORD_PATH, getPasswordChangeFields(page).current);
      const { current, next, confirm } = getPasswordChangeFields(page);
      await current.fill("current-password-1");
      await next.fill("short-pass");
      await confirm.fill("short-pass");
      await page.getByRole("button", { name: "새 비밀번호 보기" }).tap();
      await page.getByRole("button", { name: "새 비밀번호 확인 보기" }).tap();

      // Act
      await page.getByRole("button", { name: "비밀번호 바꾸기" }).tap();

      // Assert
      await expect(page.getByText("12자 이상 적어 주세요")).toBeVisible();
      for (const field of [current, next, confirm]) await expect(field).toHaveAttribute("type", "password");
    });

    test("새 비밀번호의 12자 안내는 칸 이름 옆에 있어 글자를 적어도 사라지지 않는다", async ({ page }) => {
      // Arrange
      await openScreen(page, SETTINGS_PASSWORD_PATH, getPasswordChangeFields(page).current);
      const { next } = getPasswordChangeFields(page);

      // Act
      await next.fill("a");

      // Assert
      await expect(page.locator("label").filter({ hasText: NEW_PASSWORD_LABEL })).toBeVisible();
      await expect(next).not.toHaveAttribute("placeholder");
    });

    test("보기를 켠 채 화면을 떠났다가 다시 열면 칸이 가려져 있다", async ({ page }) => {
      // Arrange
      await openScreen(page, "/settings", page.getByRole("link", { name: "비밀번호 바꾸기" }));
      await page.getByRole("link", { name: "비밀번호 바꾸기" }).click();
      const { current } = getPasswordChangeFields(page);
      await current.fill("current-password-1");
      await page.getByRole("button", { name: "현재 비밀번호 보기" }).tap();
      await expect(current).toHaveAttribute("type", "text");

      // Act
      await page.getByRole("link", { name: "뒤로" }).click();
      await page.waitForURL("**/settings");
      await page.getByRole("link", { name: "비밀번호 바꾸기" }).click();

      // Assert
      await expect(current).toHaveValue("");
      await expect(current).toHaveAttribute("type", "password");
      await expect(page.getByRole("button", { name: "현재 비밀번호 보기" })).toBeVisible();
    });
  });
});
