import { expect, type Page, type Route } from "@playwright/test";

/**
 * 그 뒤로 시작하는 CSS 움직임의 이름을 모은다. 짧게 끝나는 움직임도 놓치지 않는다.
 *
 * @example await recordAnimations(page);
 */
export const recordAnimations = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const root = document.documentElement;
    root.dataset.startedAnimations = "";
    document.addEventListener(
      "animationstart",
      (event) => {
        root.dataset.startedAnimations += `${event.animationName} `;
      },
      true,
    );
  });

/**
 * `recordAnimations` 뒤로 시작한 움직임 이름을 돌려준다.
 *
 * @example await expect.poll(() => readAnimations(page)).toContain("tab-pop");
 */
export const readAnimations = async (page: Page): Promise<string[]> => {
  const names = await page.locator("html").getAttribute("data-started-animations");
  return (names ?? "").trim().split(/\s+/).filter(Boolean);
};

/**
 * 그 뒤로 시작하는 화면 전환(View Transition)에서 보이는 요소에 붙은 움직임 클래스(`view-transition-class`)를 `태그:클래스`로 모은다.
 * 테스트용 Chrome은 앱이 요청한 전환을 가끔 움직임 없이 한 프레임 만에 끝내서, 움직임 이벤트로 재면 앱이 맞아도 실패한다(#578).
 * 그래서 앱이 어떤 움직임을 요청했는지 본다. 클래스별 움직임은 `page-transition.test.ts`가 CSS로 확인한다.
 *
 * @example await recordViewTransitionClasses(page);
 */
export const recordViewTransitionClasses = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const root = document.documentElement;
    root.dataset.viewTransitionClasses = "";
    const startViewTransition = document.startViewTransition.bind(document);
    const recordingStart: Document["startViewTransition"] = (callbackOptions) => {
      const transition = startViewTransition(callbackOptions);
      // React는 새 화면을 그린 뒤(updateCallbackDone) 들어오는 요소에 이름과 클래스를 붙이고, 준비가 끝나면 지운다.
      // 그리다 실패하면 앱 오류로 따로 드러나므로 여기서는 기록만 건너뛴다
      transition.updateCallbackDone.then(
        () => {
          const classes = [...document.querySelectorAll<HTMLElement>("[style*='view-transition-class']")]
            .filter((element) => element.checkVisibility())
            .map((element) => `${element.tagName.toLowerCase()}:${element.style.getPropertyValue("view-transition-class")}`);
          root.dataset.viewTransitionClasses += `${classes.join(" ")} `;
        },
        () => undefined,
      );
      return transition;
    };
    document.startViewTransition = recordingStart;
  });

/**
 * `recordViewTransitionClasses` 뒤로 시작한 화면 전환에서 보이는 요소에 붙은 움직임 클래스를 `태그:클래스`로 돌려준다.
 *
 * @example await expect.poll(() => readViewTransitionClasses(page)).toContain("main:nav-back");
 */
export const readViewTransitionClasses = async (page: Page): Promise<string[]> => {
  const classes = await page.locator("html").getAttribute("data-view-transition-classes");
  return (classes ?? "").trim().split(/\s+/).filter(Boolean);
};

/**
 * 화면이 그려질 때까지 기다린다. "움직임이 없다"를 잴 때 움직임이 시작되기도 전에 읽지 않게 한다.
 *
 * @example await waitForPaint(page);
 */
export const waitForPaint = (page: Page): Promise<void> =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );

/**
 * 다음 뒤로 돌아가는 화면 전환(`nav-back`)을 화면을 바꾸기 직전(`startViewTransition`에 넘긴 update 앞)에서 붙든다. 돌려준 함수로 놓는다.
 * 느린 기기에서 한두 프레임 동안 생기는 틈을 테스트가 일부러 길게 만든다(#591). 다른 전환은 붙들지 않고 그대로 보낸다
 *
 * @example const back = await holdNextBackTransition(page); await page.getByRole("link", { name: "뒤로" }).click(); await back.waitUntilHeld(); await back.release();
 */
export const holdNextBackTransition = async (page: Page): Promise<{ waitUntilHeld: () => Promise<void>; release: () => Promise<void> }> => {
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

interface FinishRequestDuringBackParams {
  /** 붙들 저장 요청의 주소 */
  url: string;
  method: "PATCH" | "POST" | "PUT";
  /** 화면이 바뀌기 전에 요청을 끝내는 방법. 없으면 서버로 보낸다 */
  finish?: (route: Route) => Promise<void>;
}

/**
 * 저장 요청을 붙들었다가, 뒤로 버튼으로 주소는 바뀌었고 화면은 아직 폼일 때 끝나게 한다(#630). 돌려준 함수로 뒤로 간다.
 *
 * @example const goBack = await finishRequestDuringBack(page, { url: MEMBERS_URL, method: "PATCH" }); await getSaveButton(page).click(); await goBack();
 */
export const finishRequestDuringBack = async (
  page: Page,
  { url, method, finish = (route) => route.continue() }: FinishRequestDuringBackParams,
): Promise<() => Promise<void>> => {
  let release = (): void => undefined;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(url, async (route) => {
    if (route.request().method() !== method) return route.fallback();
    await released;
    return finish(route);
  });
  const back = await holdNextBackTransition(page);

  return async () => {
    const startPathname = new URL(page.url()).pathname;
    await page.getByRole("link", { name: "뒤로" }).click();
    await back.waitUntilHeld();
    expect(new URL(page.url()).pathname).not.toBe(startPathname);
    const finished = page.waitForResponse((response) => response.request().method() === method);
    release();
    await (await finished).finished();
    // 붙든 전환이 화면 그리기를 멈춰 그려지기를 기다릴 수 없다. 앱이 응답을 다룰 시간만 준다
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 100)));
    await back.release();
  };
};
