/** 홈에서 따로 불러오는 칸. 홈에 놓인 순서다 */
export const HOME_LOAD_PARTS = ["couple-photo", "latest-record", "events", "todos"] as const;

/** 홈에서 따로 불러오는 칸 하나 */
export type HomeLoadPart = (typeof HOME_LOAD_PARTS)[number];

const PART_NAMES: Record<HomeLoadPart, string> = {
  "couple-photo": "커플 사진",
  "latest-record": "최근 데이트",
  events: "일정",
  todos: "하고 싶은 것",
};

interface HomeLoadFailureMessageOptions {
  /** 다시 시도했는데 아직 못 불러온 칸이 있는지 */
  hasRetryFailed?: boolean;
}

/**
 * 홈 맨 위 한 줄 안내(#603). 칸마다 알리지 않고 실패한 칸 이름을 홈에 놓인 순서로 잇고, 모두 실패했으면 홈 전체로 알린다.
 * 다시 시도가 또 실패하면 앞에 그렇다고 붙인다. 일부만 되살아난 경우도 남은 칸 이름이 보이게 공통 문구(`RETRY_FAILED_MESSAGE`) 대신 쓴다.
 *
 * @example toHomeLoadFailureMessage(new Set(["events"])) // "일정 칸을 불러오지 못했어요"
 */
export const toHomeLoadFailureMessage = (failedParts: ReadonlySet<HomeLoadPart>, { hasRetryFailed = false }: HomeLoadFailureMessageOptions = {}): string => {
  const failed = HOME_LOAD_PARTS.filter((part) => failedParts.has(part));
  const target = failed.length === HOME_LOAD_PARTS.length ? "홈을" : `${failed.map((part) => PART_NAMES[part]).join("·")} 칸을`;
  return `${hasRetryFailed ? "다시 시도했지만 " : ""}${target} 불러오지 못했어요`;
};
