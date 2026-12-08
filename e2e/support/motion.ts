import type { Page } from "@playwright/test";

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
