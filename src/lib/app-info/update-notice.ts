// 업데이트 소식 창(#539). 앱이 새 버전이 된 뒤 처음 열 때 지금 버전에서 바뀐 것을 한 번 보여 줄지 정한다
import type { AppRelease } from "./releases";

const toVersionParts = (version: string): number[] => version.split(".").map(Number);

/** 버전 모양. release-please가 붙이는 숫자 세 자리만 쓴다(DB 칸 검사와 같다) */
const VERSION_PATTERN = /^\d{1,9}\.\d{1,9}\.\d{1,9}$/;

/**
 * 두 버전(`1.6.1` 모양)을 숫자 자리마다 비교한다. 앞이 높으면 양수, 낮으면 음수, 같으면 0. 글자 순서가 아니라 숫자로 본다(1.10.0 > 1.9.0).
 *
 * @example compareVersions("1.10.0", "1.9.0") // 1
 */
export const compareVersions = (left: string, right: string): number => {
  const leftParts = toVersionParts(left);
  const rightParts = toVersionParts(right);
  const length = Math.max(leftParts.length, rightParts.length);
  for (let index = 0; index < length; index += 1) {
    const difference = (leftParts[index] ?? 0) - (rightParts[index] ?? 0);
    if (difference !== 0) return Math.sign(difference);
  }
  return 0;
};

/**
 * 지금 버전과 이 사람이 마지막으로 본 버전.
 *
 * @example const seen: UnseenVersionParams = { currentVersion: APP_VERSION, seenVersion: member.seenReleaseVersion };
 */
export interface UnseenVersionParams {
  currentVersion: string;
  /** 이 사람이 마지막으로 본 버전. 본 적이 없으면 `undefined` */
  seenVersion: string | undefined;
}

/**
 * 지금 버전 소식을 아직 안 봤는지. 본 버전이 지금과 같거나 높으면(되돌린 배포) 거짓이다.
 * 숫자 세 자리 모양이 아닌 버전(미리 보기 `1.8.0-beta.0` 등)은 비교할 수 없어 띄우지 않는다.
 * 업데이트 기록(GitHub)을 받기 전에 먼저 걸러, 이미 본 사람에게는 기록을 받지 않는다.
 *
 * @example hasUnseenVersion({ currentVersion: APP_VERSION, seenVersion: member.seenReleaseVersion })
 */
export const hasUnseenVersion = ({ currentVersion, seenVersion }: UnseenVersionParams): boolean => {
  if (!VERSION_PATTERN.test(currentVersion)) return false;
  return seenVersion === undefined || !VERSION_PATTERN.test(seenVersion) || compareVersions(seenVersion, currentVersion) < 0;
};

/**
 * 업데이트 소식을 고를 때 필요한 것.
 *
 * @example findUpdateNotice({ releases: await getReleases(), currentVersion: APP_VERSION, seenVersion: undefined })
 */
export interface FindUpdateNoticeParams extends UnseenVersionParams {
  /** 업데이트 기록. 받지 못했으면 `undefined` */
  releases: AppRelease[] | undefined;
}

/**
 * 업데이트 소식 창에 보여 줄 릴리스. 여러 버전을 건너뛰었어도 지금 버전 하나만 보여 준다(사용자 결정).
 * 지금 버전의 요약을 아직 적지 않았거나 기록을 받지 못했으면 `undefined`라, 띄우지 않고 '봤음'도 적지 않아 다음에 열 때 다시 본다.
 *
 * @example const notice = findUpdateNotice({ releases, currentVersion: APP_VERSION, seenVersion: member.seenReleaseVersion })
 */
export const findUpdateNotice = ({ releases, currentVersion, seenVersion }: FindUpdateNoticeParams): AppRelease | undefined => {
  if (!hasUnseenVersion({ currentVersion, seenVersion })) return undefined;
  const current = releases?.find(({ version }) => version === currentVersion);
  return current && current.notes.length > 0 ? current : undefined;
};
