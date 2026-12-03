import "server-only";
import { findCurrentMember, MemberLoadError } from "@/lib/auth/member";
import { catchLoadError } from "@/lib/load";
import { getReleases } from "./releases-server";
import { findUpdateNotice, hasUnseenVersion } from "./update-notice";
import type { AppRelease } from "./releases";
import { APP_VERSION } from "./version";

/**
 * 지금 로그인한 멤버에게 보여 줄 업데이트 소식(#539). 보여 줄 것이 없으면 `undefined`.
 * 로그인하지 않았거나 허용목록 밖이면 띄우지 않고, 이미 본 사람에게는 업데이트 기록(GitHub)을 받지 않는다.
 * 소식 창은 없어도 되는 것이라 허용목록 조회가 실패해도 루트 레이아웃 오류로 번지지 않게 원인만 남기고 띄우지 않는다.
 * 같은 조회를 쓰는 화면이 오류를 알린다.
 *
 * @example const release = await loadUpdateNotice()
 */
export const loadUpdateNotice = async (): Promise<AppRelease | undefined> => {
  const member = await catchLoadError(findCurrentMember, MemberLoadError);
  if (!member || member instanceof MemberLoadError) return undefined;

  const seen = { currentVersion: APP_VERSION, seenVersion: member.seenReleaseVersion };
  if (!hasUnseenVersion(seen)) return undefined;
  return findUpdateNotice({ ...seen, releases: await getReleases() });
};
