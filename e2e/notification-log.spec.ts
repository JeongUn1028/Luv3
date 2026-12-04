import { randomUUID } from "node:crypto";
import type { Request } from "@playwright/test";
import { COMMENTS_HEADING_ID } from "@/lib/comments/comment";
import { E2E_MEMBER } from "./support/constants";
import { isScreenRequest, signInToHome } from "./support/actions";
import { createTestName } from "./support/names";
import { createComment, createDisposableMember, createDisposableRecord, setRecordSearchFields } from "./support/seed";
import { expect, test } from "./support/test";

// 알림 기록(#522): 상대가 남긴 것이 있으면 홈 종이 분홍(이름 "알림, 새 소식 있음")이고, 종을 누르면 새 소식 표시와 함께 보이며,
// 화면을 열면 본 것으로 적어 다음에는 새 소식이 아니다. 줄을 누르면 알림을 눌렀을 때와 같은 곳(댓글 자리)으로 간다.
// 종이 다시 회색이 되는지는 나란히 도는 다른 테스트가 상대 글을 만들 수 있어 여기서 보지 않고 pgTAP(has_unseen_partner_activity)이 맡는다.
// 본 시각은 사람마다 하나라, 기기마다 나란히 돌 때 서로의 새 소식을 지우지 않게 테스트마다 임시 계정으로 로그인해 본다.
// 상대는 E2E 전용 계정이다(두 사람 앱이라 나 말고는 모두 상대다). 나란히 도는 테스트가 만든 글도 줄로 보이므로, 버튼은 이름 전체로 찾는다

const PARTNER_TITLE = `${E2E_MEMBER.nickname}님이 댓글을 남겼어요`;

test.describe("알림 기록", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("상대가 댓글을 남기면 종으로 새 소식을 보고, 본 뒤에는 새 소식이 아니며, 줄을 누르면 그 댓글로 간다", async ({ page }, testInfo) => {
    // Arrange: 상대가 기록에 댓글을 단다
    const recordId = randomUUID();
    const title = createTestName("E2E 알림 기록", testInfo);
    const content = createTestName("E2E 알림 댓글", testInfo);
    const password = randomUUID();
    const me = await createDisposableMember(password, "알림나");
    const deleteRecord = await createDisposableRecord({ id: recordId, title });
    try {
      // 글이 길어 댓글이 첫 화면 아래에 있어야, 줄을 누른 뒤 댓글 자리로 내려갔는지 알 수 있다
      await setRecordSearchFields(recordId, { memo: Array.from({ length: 40 }, (_, index) => `긴 글 ${index}번째 줄`).join("\n"), caption: "" });
      await createComment({ recordId, content });
      const newBell = page.getByRole("link", { name: "알림, 새 소식 있음", exact: true }).locator("visible=true");
      await signInToHome(page, me.email, password);
      await expect(newBell).toBeVisible();

      // Act: 종을 눌러 알림 기록을 연다
      const markSeen = page.waitForResponse((response) => response.url().includes("/rest/v1/rpc/mark_partner_activity_seen"));
      await newBell.tap();

      // Assert: 상대 댓글이 새 소식으로 보이고, 본 시각을 적는다
      const newRow = page.getByRole("link", { name: new RegExp(`^새 소식, ${PARTNER_TITLE}\\s*“${content}” · ${title}`) });
      await expect(newRow).toBeVisible();
      expect((await markSeen).ok()).toBe(true);

      // Act: 홈으로 돌아가면 받아 둔 홈(분홍 종)을 쓰지 않고 새로 받는다
      const homeRequests: Request[] = [];
      page.on("request", (request) => {
        if (isScreenRequest(request, "/")) homeRequests.push(request);
      });
      await page.getByRole("link", { name: "뒤로", exact: true }).locator("visible=true").tap();
      await expect(page).toHaveURL(/\/$/);
      await expect.poll(() => homeRequests.length).toBeGreaterThan(0);

      // Assert: 다시 열면 그 댓글은 새 소식이 아니다
      await page.getByRole("link", { name: /^알림(, 새 소식 있음)?$/ }).locator("visible=true").tap();
      const seenRow = page.getByRole("link", { name: new RegExp(`^${PARTNER_TITLE}\\s*“${content}”`) });
      await expect(seenRow).toBeVisible();

      // Act: 줄을 누른다
      await seenRow.tap();

      // Assert: 알림을 눌렀을 때와 같이 그 기록의 댓글 자리로 가서 댓글이 보인다.
      // 상세는 댓글로 내려간 뒤 주소의 `#` 조각을 지우므로(#545) `#`이 붙은 주소는 잠깐만 보인다. 경로와 댓글 제목이 화면에 들어왔는지로 본다(#560)
      await expect.poll(() => new URL(page.url()).pathname).toBe(`/dates/${recordId}`);
      await expect(page.locator(`#${COMMENTS_HEADING_ID}`).locator("visible=true")).toBeInViewport();
      await expect(page.getByText(content).locator("visible=true")).toBeVisible();
      await expect.poll(() => new URL(page.url()).hash).toBe("");
    } finally {
      await deleteRecord();
      await me.remove();
    }
  });
});
