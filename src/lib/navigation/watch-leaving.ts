import { isNavigatingElsewhere } from "./refresh-outside-form";
import { getLastRouterNavigation } from "./router-navigation";

/**
 * 지금부터 이 화면을 떠나기 시작하는지 지켜본다. 돌려준 함수는 다른 화면으로 옮기기 시작했으면 true를 돌려준다.
 * 뒤로 가면 주소가 먼저 바뀌고 화면은 새로 그린 뒤에 바뀐다. 그 사이에는 화면이 아직 보여, 보이는지만 보면 떠나는 사람을 놓친다(#630).
 *
 * @example const isLeaving = watchLeaving(); await save(); if (isLeaving()) notify();
 */
export const watchLeaving = (): (() => boolean) => {
  const { id } = getLastRouterNavigation();
  const { pathname } = window.location;
  return () => getLastRouterNavigation().id !== id && isNavigatingElsewhere(pathname);
};
