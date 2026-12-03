import "server-only";
import { createClient } from "@/lib/supabase/server";
import { type ActivityDay, toActivityDays } from "./activity";

/** 알림 기록이나 새 소식 여부를 불러오지 못했을 때 */
export class ActivityLoadError extends Error {
  constructor(options?: ErrorOptions) {
    super("알림 기록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.", options);
    this.name = "ActivityLoadError";
  }
}

/** 알림 기록 화면의 내용 */
export interface PartnerActivity {
  days: ActivityDay[];
  hasNew: boolean;
  /**
   * 화면에 보인 가장 최근 소식이 생긴 시각(DB 값 그대로, 마이크로초까지). 화면을 열면 여기까지 본 것으로 적는다.
   * 앱 서버 시계로 적으면 DB 시계보다 빠를 때 읽은 뒤 생긴 소식까지 본 것이 된다. 소식이 없으면 undefined
   */
  seenUntil: string | undefined;
}

/**
 * 상대가 남긴 소식을 최근 순서로 50개까지 읽어 한국 날짜마다 묶는다(#522). `now`는 오늘·어제를 나누는 데만 쓴다.
 *
 * @throws {ActivityLoadError} 조회가 실패했을 때
 * @example const { days, seenUntil } = await getPartnerActivity(new Date())
 */
export const getPartnerActivity = async (now: Date): Promise<PartnerActivity> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_partner_activity");
  if (error) throw new ActivityLoadError({ cause: error });
  const days = toActivityDays(data, now);
  // 최근 순서로 받으므로 첫 줄이 가장 최근이다. Date로 바꾸면 마이크로초가 잘려 그 줄이 계속 새 소식으로 남는다
  return { days, hasNew: days.some(({ items }) => items.some((item) => item.isNew)), seenUntil: data[0]?.created_at };
};

/**
 * 지난번 알림 기록을 본 뒤 상대가 남긴 것이 있는지. 홈 종 버튼 색에 쓴다.
 *
 * @throws {ActivityLoadError} 조회가 실패했을 때
 * @example const hasUnseen = await hasUnseenPartnerActivity()
 */
export const hasUnseenPartnerActivity = async (): Promise<boolean> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("has_unseen_partner_activity");
  if (error) throw new ActivityLoadError({ cause: error });
  return data;
};
