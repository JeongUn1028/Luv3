import { randomUUID } from "node:crypto";
import type { Locator, Page, Request } from "@playwright/test";
import { E2E_MEMBER, E2E_TODOS } from "./support/constants";
import { createComment, createDisposableEvent, createDisposableRecord, createNonMemberAccount, deleteTodosByContent } from "./support/seed";
import { expect, openScreen, test } from "./support/test";
import {
  getCalendarEventRow,
  getGroupPhoto,
  getSaveButton,
  isScreenRequest,
  openEventEditFromCalendar,
  openNewTodoFromList,
  pickPhoto,
  returnToFailedTodoForm,
} from "./support/actions";
import { createTestName } from "./support/names";
import { readViewTransitionClasses, recordViewTransitionClasses } from "./support/motion";

const [, , TODO] = E2E_TODOS;

const getDialog = (page: Page): Locator => page.getByRole("dialog", { name: "다시 로그인해 주세요" });

/** 앱을 오래 켜 둔 사이 세션이 끊긴 상태를 만든다 */
const dropSession = (page: Page): Promise<void> => page.context().clearCookies();

/**
 * 목록에서 연 하고 싶은 것 폼에서 저장을 눌러 다시 로그인 창을 띄운다. 저장은 응답을 기다리지 않고 목록으로 돌아가는데(#345),
 * 느리면 창이 먼저 뜨고 돌아가는 화면 전환이 뒤에 온다. 전환 도중에 적는 경우는 위의 #591 테스트가 따로 확인하므로,
 * 여기서는 전환이 화면을 바꿀 때까지 기다려 테스트가 전환 시점에 따라 다른 길을 타지 않게 한다(#526과 같은 방식)
 */
const saveTodoUntilSessionDialog = async (page: Page): Promise<void> => {
  await recordViewTransitionClasses(page);
  await getSaveButton(page).click();
  await expect(getDialog(page)).toBeVisible();
  await expect.poll(() => readViewTransitionClasses(page)).toContain("main:nav-back");
};

const getMemberPassword = (): string => {
  const password = process.env.E2E_MEMBER_PASSWORD;
  if (!password) throw new Error("E2E_MEMBER_PASSWORD가 없습니다. global-setup이 돌았는지 확인해 주세요.");
  return password;
};

const signInAgain = async (page: Page, password: string, email: string = E2E_MEMBER.email): Promise<void> => {
  const dialog = getDialog(page);
  await dialog.getByLabel("이메일").fill(email);
  await dialog.getByLabel("비밀번호", { exact: true }).fill(password);
  await dialog.getByRole("button", { name: "로그인" }).click();
};

/**
 * 다음 뒤로 돌아가는 화면 전환(`nav-back`)을 화면을 바꾸기 직전(`startViewTransition`에 넘긴 update 앞)에서 붙든다. 돌려준 함수로 놓는다.
 * 느린 기기에서 한두 프레임 동안 생기는 틈을 테스트가 일부러 길게 만든다(#591). 다른 전환은 붙들지 않고 그대로 보낸다
 */
const holdNextViewTransition = async (page: Page): Promise<{ waitUntilHeld: () => Promise<void>; release: () => Promise<void> }> => {
  await page.evaluate(() => {
    const state = window as unknown as { isViewTransitionHeld?: boolean; releaseViewTransition?: () => void };
    const startViewTransition = document.startViewTransition.bind(document);
    const holdingStart: Document["startViewTransition"] = (callbackOptions) => {
      const isBack = typeof callbackOptions === "object" && (callbackOptions.types ?? []).includes("nav-back");
      if (!isBack) return startViewTransition(callbackOptions);
      document.startViewTransition = startViewTransition;
      const update = callbackOptions.update;
      const held = new Promise<void>((resolve) => {
        state.releaseViewTransition = resolve;
      });
      return startViewTransition({
        ...callbackOptions,
        update: async () => {
          state.isViewTransitionHeld = true;
          await held;
          await update?.();
        },
      });
    };
    document.startViewTransition = holdingStart;
  });
  return {
    waitUntilHeld: () => expect.poll(() => page.evaluate(() => (window as unknown as { isViewTransitionHeld?: boolean }).isViewTransitionHeld)).toBe(true),
    release: () => page.evaluate(() => (window as unknown as { releaseViewTransition?: () => void }).releaseViewTransition?.()),
  };
};

/**
 * 앱이 다음에 부르는 `history.go`(뒤로 돌아가기)를 붙들었다가 `release`로 보낸다.
 * 느린 기기에서는 저장 실패로 창이 먼저 뜨고 돌아가는 전환이 뒤에 오는데, 그 순서를 테스트가 만든다(#591).
 * 앱은 뒤로 버튼을 누른 뒤 1초 안에 시작된 되돌아가기에만 뒤로 움직임을 붙이므로, 붙든 동안 흐른 시간은 앱의 시계에서 뺐다가
 * `restoreClock`으로 되돌린다. 그래야 창이 늦게 떠도 실제 앱처럼 뒤로 움직임이 붙는다
 */
const holdNextHistoryGo = async (page: Page): Promise<{ release: () => Promise<void>; restoreClock: () => Promise<void> }> => {
  await page.evaluate(() => {
    const state = window as unknown as { releaseHistoryGo?: () => void; restoreClock?: () => void };
    const go = history.go.bind(history);
    const realNow = Date.now.bind(Date);
    history.go = (delta?: number) => {
      history.go = go;
      const heldAt = realNow();
      state.releaseHistoryGo = () => {
        const heldFor = realNow() - heldAt;
        Date.now = () => realNow() - heldFor;
        state.restoreClock = () => {
          Date.now = realNow;
        };
        go(delta);
      };
    };
  });
  return {
    release: async () => {
      const isReleased = await page.evaluate(() => {
        const release = (window as unknown as { releaseHistoryGo?: () => void }).releaseHistoryGo;
        release?.();
        return release !== undefined;
      });
      if (!isReleased) throw new Error("앱이 history.go로 돌아가지 않았습니다. 저장 뒤 돌아가는 길이 바뀌었는지 확인해 주세요.");
    },
    restoreClock: () => page.evaluate(() => (window as unknown as { restoreClock?: () => void }).restoreClock?.()),
  };
};

test.describe("쓰는 중에 로그인이 풀리면", () => {
  test("돌아가는 화면 전환이 화면을 바꾸기 전에 다시 로그인 창에 적어도 적은 값으로 로그인한다", async ({ page }) => {
    // Arrange: 목록에서 연 폼은 저장하면 응답을 기다리지 않고 목록으로 돌아가고(#345), 저장이 실패하면 다시 로그인 창이 뜬다.
    // 느린 기기에서는 창이 먼저 뜨고 돌아가는 전환이 뒤에 오므로 그 순서를 만들고, 전환을 화면을 바꾸기 직전에 붙든다
    await openNewTodoFromList(page);
    await page.locator("main").getByRole("textbox").locator("visible=true").fill("E2E 저장하지 않는 전환 중 입력");
    await dropSession(page);
    const goBack = await holdNextHistoryGo(page);
    const transition = await holdNextViewTransition(page);
    await getSaveButton(page).click();
    const dialog = getDialog(page);
    await expect(dialog.getByLabel("이메일")).toBeVisible();
    await goBack.release();
    await transition.waitUntilHeld();
    await goBack.restoreClock();

    // Act: 전환이 화면을 바꾸기 전에 이메일을 적고, 화면이 바뀐 뒤 비밀번호를 적어 로그인한다
    await dialog.getByLabel("이메일").fill(E2E_MEMBER.email);
    await transition.release();
    await expect(page.getByText(TODO.content).locator("visible=true")).toBeVisible();
    await dialog.getByLabel("비밀번호", { exact: true }).fill(getMemberPassword());
    await dialog.getByRole("button", { name: "로그인" }).click();

    // Assert: 칸에 보이던 이메일이 비었다고 막지 않고 로그인한다
    await expect(dialog.getByLabel("이메일")).toHaveValue(E2E_MEMBER.email);
    await expect(dialog).toBeHidden();
  });

  test("하고 싶은 것을 저장할 때 다시 로그인하면 적은 내용이 남아 있고 그대로 저장된다", async ({ page }, testInfo) => {
    // Arrange
    const content = createTestName("E2E 세션", testInfo);

    try {
      await openNewTodoFromList(page);
      await page.locator("main").getByRole("textbox").locator("visible=true").fill(content);
      await dropSession(page);

      // Act: 먼저 틀린 비밀번호로 시도한다
      await saveTodoUntilSessionDialog(page);
      await signInAgain(page, "wrong-password");
      await expect(getDialog(page).getByRole("alert")).toContainText("맞지 않아요");
      await expect(getDialog(page).getByLabel("비밀번호", { exact: true })).toHaveValue("");
      await expect(getDialog(page).getByLabel("이메일")).toHaveValue(E2E_MEMBER.email);
      await signInAgain(page, getMemberPassword());
      await expect(getDialog(page)).toBeHidden();

      // Assert: 할 일은 바로 목록으로 돌아가므로(#345) 위쪽 알림의 "돌아가기"로 폼에 돌아가면 적은 내용이 남아 있다
      await returnToFailedTodoForm(page, "/todos/new");
      await expect(page.locator("main").getByRole("textbox").locator("visible=true")).toHaveValue(content);
      await getSaveButton(page).click();
      await page.waitForURL("**/todos");
      await expect(page.locator("main").locator("visible=true").getByText(content).first()).toBeVisible();
    } finally {
      await deleteTodosByContent(content);
    }
  });

  test("일정을 저장할 때 창이 나오고 닫아도 로그인 화면으로 넘어가지 않고 적은 내용이 남아 있다고 알린다", async ({ page }) => {
    // Arrange: 일정도 저장하면 뒤로 가기로 캘린더에 돌아가므로(#345) 캘린더에서 폼을 연다. 서버를 거쳐 옮기면 로그인 화면으로 넘어간다
    await openScreen(page, "/calendar", page.locator("main").locator("visible=true").first());
    await page.locator('main a[href^="/events/new?date="]').locator("visible=true").first().tap();
    await page.locator("#event-title").locator("visible=true").fill("E2E 저장하지 않는 일정");
    await dropSession(page);

    // Act
    await getSaveButton(page).click();
    await expect(getDialog(page)).toBeVisible();
    await getDialog(page).getByRole("button", { name: "닫기" }).click();

    // Assert
    await expect(getDialog(page)).toBeHidden();
    const notice = page.getByRole("alert").filter({ hasText: "일정을 저장하지 못했어요" });
    await expect(notice).toContainText("쓴 내용은 그대로 있어요");
    expect(new URL(page.url()).pathname).toBe("/calendar");
  });

  test("다시 로그인 창에서도 보기를 누르면 적은 비밀번호가 보이고, 그 값으로 로그인한다(#600)", async ({ page }) => {
    // Arrange: 저장하지 않으므로 지울 할 일이 없다
    await openNewTodoFromList(page);
    await page.locator("main").getByRole("textbox").locator("visible=true").fill("E2E 저장하지 않는 할 일");
    await dropSession(page);
    await saveTodoUntilSessionDialog(page);
    const dialog = getDialog(page);
    const passwordField = dialog.getByLabel("비밀번호", { exact: true });
    await dialog.getByLabel("이메일").fill(E2E_MEMBER.email);
    await passwordField.fill(getMemberPassword());

    // Act
    await dialog.getByRole("button", { name: "비밀번호 보기" }).tap();

    // Assert
    await expect(passwordField).toHaveAttribute("type", "text");
    await expect(passwordField).toHaveValue(getMemberPassword());
    await expect(passwordField).toBeFocused();
    await dialog.getByRole("button", { name: "로그인" }).tap();
    await expect(dialog).toBeHidden();
  });

  // 로그인 화면(#555)처럼 칸 오류와 창 안내를 함께 보여 준다. 브라우저 말풍선은 쓰지 않는다(#576)
  test("빈칸으로 로그인을 누르면 보내지 않고 칸 아래 앱 문구와 창 안내를 보여 주며 첫 빈칸으로 초점을 옮기고, 모두 채우면 안내를 지운다", async ({ page }) => {
    // Arrange: 저장하지 않으므로 지울 할 일이 없다
    await openNewTodoFromList(page);
    await page.locator("main").getByRole("textbox").locator("visible=true").fill("E2E 저장하지 않는 할 일");
    await dropSession(page);
    await saveTodoUntilSessionDialog(page);
    const dialog = getDialog(page);
    const emailField = dialog.getByLabel("이메일");
    const passwordField = dialog.getByLabel("비밀번호", { exact: true });
    let signInRequestCount = 0;
    await page.route(
      (url) => url.pathname.endsWith("/auth/v1/token") && url.searchParams.get("grant_type") === "password",
      (route) => {
        signInRequestCount += 1;
        return route.fallback();
      },
    );
    // 창이 열리면 이메일 칸에 초점이 있으므로, 초점을 옮겨 둬야 첫 빈칸으로 옮기는지 알 수 있다
    await passwordField.focus();

    // Act
    await dialog.getByRole("button", { name: "로그인" }).tap();

    // Assert
    await expect(emailField).toBeFocused();
    await expect(emailField).toHaveAccessibleDescription("이메일을 적어 주세요.");
    await expect(passwordField).toHaveAccessibleDescription("비밀번호를 적어 주세요.");
    await expect(dialog.getByRole("alert")).toHaveText("입력한 내용을 확인해 주세요.");

    // Act: 이메일만 채우고 다시 누른다
    await emailField.fill(E2E_MEMBER.email);
    await dialog.getByRole("button", { name: "로그인" }).tap();

    // Assert: 고친 칸의 오류만 지우고 남은 빈칸으로 초점을 옮긴다
    await expect(passwordField).toBeFocused();
    await expect(emailField).not.toHaveAccessibleDescription("이메일을 적어 주세요.");
    await expect(dialog.getByRole("alert")).toHaveText("입력한 내용을 확인해 주세요.");

    // Act
    await passwordField.fill("비밀번호");

    // Assert: 로그인 요청은 클라이언트를 받은 뒤에 나가므로, 두 번 누른 뒤 화면을 몇 번 확인한 끝에 센다
    await expect(passwordField).not.toHaveAccessibleDescription("비밀번호를 적어 주세요.");
    await expect(dialog.getByRole("alert")).toBeHidden();
    await expect(dialog.getByRole("button", { name: "로그인" })).toBeVisible();
    expect(signInRequestCount).toBe(0);
  });

  test("사진이 있는 기록을 저장할 때 다시 로그인하면 고른 사진이 남아 있다", async ({ page }) => {
    await openScreen(page, "/dates/new", page.locator("#memo"));
    await pickPhoto(page, 1);
    await page.locator("main").getByLabel("제목").fill("E2E 저장하지 않는 기록");
    await dropSession(page);

    await getSaveButton(page).click();
    await expect(getDialog(page)).toBeVisible();
    await signInAgain(page, getMemberPassword());

    await expect(getDialog(page)).toBeHidden();
    await expect(getGroupPhoto(page, 1, 1)).toBeVisible();
    await expect(page.locator("main").getByLabel("제목")).toHaveValue("E2E 저장하지 않는 기록");
  });

  test("목록에서 순서를 바꿀 때도 창이 나온다", async ({ page }) => {
    await openScreen(page, "/todos", page.getByText(TODO.content));
    // 위·아래 버튼은 순서 바꾸기 편집 중에만 나온다(#497)
    await page.locator("main").getByRole("button", { name: "순서 바꾸기", exact: true }).click();
    await dropSession(page);

    await page.getByRole("button", { name: /아래로/ }).first().click();

    await expect(getDialog(page)).toBeVisible();
    // 실패 뒤 목록을 다시 불러오면 로그인 화면으로 넘어가, 창에서 로그인해도 그 화면에 남는다
    await page.waitForLoadState("networkidle");
    expect(new URL(page.url()).pathname).toBe("/todos");
    await expect(page.getByText(TODO.content)).toBeVisible();

    await signInAgain(page, getMemberPassword());
    await expect(getDialog(page)).toBeHidden();
    await page.getByRole("button", { name: /아래로/ }).first().click();
    await page.waitForLoadState("networkidle");
    expect(new URL(page.url()).pathname).toBe("/todos");
    await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
  });

  test("댓글을 남기거나 지울 때 화면을 다시 받지 않아 쓴 글과 댓글이 그대로 남는다", async ({ page }, testInfo) => {
    // Arrange
    const recordId = randomUUID();
    const deleteRecord = await createDisposableRecord({ id: recordId, title: createTestName("E2E 세션 댓글", testInfo) });
    const screenRequests: Request[] = [];

    try {
      await createComment({ recordId, content: "지우지 못한 댓글" });
      const commentInput = page.locator("#comment-content").locator("visible=true");
      await openScreen(page, `/dates/${recordId}`, commentInput);
      await dropSession(page);
      page.on("request", (request) => {
        if (isScreenRequest(request, `/dates/${recordId}`)) screenRequests.push(request);
      });

      // Act: 남기기
      await commentInput.fill("못 남긴 댓글");
      await page.getByRole("button", { name: /^남기/ }).locator("visible=true").click();

      // Assert: 먼저 붙인 댓글은 빠지고 쓴 글이 돌아온다
      await expect(getDialog(page)).toBeVisible();
      await expect(commentInput).toHaveValue("못 남긴 댓글");
      await getDialog(page).getByRole("button", { name: "닫기" }).click();

      // Act: 지우기
      const comment = page.getByRole("listitem").filter({ hasText: "지우지 못한 댓글" }).locator("visible=true");
      await comment.getByRole("button", { name: "댓글 지우기" }).click();
      await page.getByRole("dialog", { name: "이 댓글을 지울까요?" }).getByRole("button", { name: "지우기", exact: true }).click();

      // Assert: 댓글이 다시 나타나고, 실패 뒤 화면을 다시 받지 않아 로그인 화면으로 넘어가지 않는다
      await expect(getDialog(page)).toBeVisible();
      await expect(comment).toHaveCount(1);
      await page.waitForLoadState("networkidle");
      expect(new URL(page.url()).pathname).toBe(`/dates/${recordId}`);
      expect(screenRequests).toHaveLength(0);
    } finally {
      await deleteRecord();
    }
  });

  test("지우기를 확인할 때 로그인이 풀렸으면 돌아간 화면에 다시 로그인 창이 나온다", async ({ page }, testInfo) => {
    // Arrange: 지우기가 성공하면 공유 시드 일정이 사라져 다른 테스트가 흔들리므로 이 테스트만 쓰는 일정을 지운다.
    // 오늘 일정을 세는 홈·캘린더 테스트에 끼지 않게 지난 날에 둔다
    // 지우기를 확인하면 응답을 기다리지 않고 돌아가므로(#346), 서버를 거치지 않고 뒤로 가기로 돌아갈 캘린더에서 연다
    const id = randomUUID();
    const title = createTestName("E2E 세션 지우기", testInfo);
    const deleteEvent = await createDisposableEvent({ id, title, date: "2015-03-10" });

    try {
      const row = getCalendarEventRow(page, title);
      await openScreen(page, "/calendar?month=2015-03&date=2015-03-10", row);
      await openEventEditFromCalendar(page, row);
      await page.locator("#event-memo").locator("visible=true").waitFor();
      await dropSession(page);

      // Act
      await page.getByRole("button", { name: "지우기" }).click();
      await page.getByRole("dialog", { name: "이 일정을 지울까요?" }).getByRole("button", { name: "지우기" }).click();

      // Assert
      await expect(getDialog(page)).toBeVisible();
    } finally {
      await deleteEvent();
    }
  });
});

test("허용목록 밖 계정으로 다시 로그인하면 알리고 로그아웃한다", async ({ page }) => {
  // Arrange
  const email = `e2e-outsider-${randomUUID()}@example.com`;
  const password = randomUUID();
  const deleteAccount = await createNonMemberAccount(email, password);
  try {
    await openNewTodoFromList(page);
    await page.locator("main").getByRole("textbox").locator("visible=true").fill("E2E 저장되지 않는 항목");
    await dropSession(page);
    await saveTodoUntilSessionDialog(page);

    // Act
    await signInAgain(page, password, email);

    // Assert
    await expect(getDialog(page).getByRole("alert")).toContainText("허용된 계정이 아닙니다");
    const cookies = await page.context().cookies();
    expect(cookies.filter(({ name }) => name.includes("auth-token"))).toEqual([]);
  } finally {
    await deleteAccount();
  }
});

test.describe("로그인 문제가 아니면", () => {
  for (const { name, handle } of [
    { name: "인터넷이 끊겼을 때", handle: { abort: true } },
    { name: "서버 오류일 때", handle: { abort: false } },
  ]) {
    test(`${name}는 다시 로그인 창 없이 저장 실패만 알린다`, async ({ page }) => {
      await openScreen(page, "/todos/new", getSaveButton(page));
      await page.getByRole("textbox").fill("E2E 저장되지 않는 항목");
      await page.route("**/rest/v1/todos**", (route) => (handle.abort ? route.abort() : route.fulfill({ status: 500, json: {} })));

      await getSaveButton(page).click();
      await returnToFailedTodoForm(page, "/todos/new");

      // 끊긴 요청과 5xx는 서버가 저장했는지 알 수 없어 그렇게 알린다(#161)
      await expect(page.locator("main").getByRole("alert").locator("visible=true")).toContainText("저장됐는지 확인하지 못했어요");
      await expect(getDialog(page)).toBeHidden();
    });
  }

  test("세션은 있는데 401이 오면 창을 띄우지 않는다", async ({ page }) => {
    await openScreen(page, "/todos/new", getSaveButton(page));
    await page.getByRole("textbox").fill("E2E 저장되지 않는 항목");
    await page.route("**/rest/v1/todos**", (route) => route.fulfill({ status: 401, json: { code: "42501", message: "x" } }));
    const checked = page.waitForResponse("**/auth/v1/user");

    await getSaveButton(page).click();
    await checked;
    await returnToFailedTodoForm(page, "/todos/new");

    await expect(page.locator("main").getByRole("alert").locator("visible=true")).toContainText("저장하지 못했어요");
    await expect(getDialog(page)).toBeHidden();
  });
});
