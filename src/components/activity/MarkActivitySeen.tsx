"use client";

import { useEffect, type ReactElement } from "react";
import { markAllScreensStale } from "@/lib/navigation/screen-freshness";
import { withLoadedClient } from "@/lib/supabase/load-client";

interface MarkActivitySeenProps {
  /** 화면에 보인 가장 최근 소식이 생긴 시각(DB 값 그대로). 그 뒤에 생긴 소식은 다음에도 새 소식으로 남는다 */
  seenUntil: string;
}

const saveSeenAt = async (seenUntil: string): Promise<void> => {
  const error = await withLoadedClient<unknown>({
    request: async (supabase) => (await supabase.rpc("mark_partner_activity_seen", { p_seen_at: seenUntil })).error ?? undefined,
    onLoadFailed: () => new Error("Supabase 라이브러리를 받지 못했습니다."),
  }).catch((thrown: unknown) => thrown ?? new Error("알림 기록 본 시각 저장이 멈췄습니다."));
  // 적지 못해도 다음에 열 때 다시 적으므로 원인만 남긴다. 그동안 홈 종은 분홍으로 남는다
  if (error) {
    console.error(new Error("알림 기록을 본 시각을 적지 못했습니다.", { cause: error }));
    return;
  }
  // 돌아간 홈이 받아 둔 분홍 종을 그대로 보여 주지 않게 한다
  markAllScreensStale();
};

/**
 * 알림 기록 화면이 실제로 보였을 때 본 시각을 적는다(#522). 서버에서 그릴 때 적지 않는 이유: 링크를 미리 받을 때도 그려져,
 * 열지 않았는데 새 소식 표시가 사라질 수 있다. 새 소식이 있을 때만 그린다.
 *
 * @example {hasNew && seenUntil && <MarkActivitySeen seenUntil={seenUntil} />}
 */
export const MarkActivitySeen = ({ seenUntil }: MarkActivitySeenProps): ReactElement | null => {
  useEffect(() => {
    void saveSeenAt(seenUntil);
  }, [seenUntil]);
  return null;
};
