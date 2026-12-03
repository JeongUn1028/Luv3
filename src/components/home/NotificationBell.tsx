import type { ReactElement } from "react";
import { BellIcon } from "@/components/icons";
import { ScreenHeaderLink } from "@/components/ScreenHeader";
import { NOTIFICATIONS_PATH } from "@/lib/activity/activity";

interface NotificationBellProps {
  /** 지난번 알림 기록을 본 뒤 상대가 남긴 것이 있는지 */
  hasNew: boolean;
}

/**
 * 홈 머리글 설정 왼쪽의 종 버튼(#522). 새 소식이 있으면 종이 분홍, 없으면 설정 버튼과 같은 회색이다(사용자 결정: 점·숫자 대신 색).
 * 색만으로는 알 수 없으니 스크린 리더에는 이름으로 알린다.
 *
 * @example <NotificationBell hasNew />
 */
export const NotificationBell = ({ hasNew }: NotificationBellProps): ReactElement => (
  <ScreenHeaderLink href={NOTIFICATIONS_PATH} label={hasNew ? "알림, 새 소식 있음" : "알림"}>
    <BellIcon className={`size-[22px] ${hasNew ? "text-accent" : ""}`} />
  </ScreenHeaderLink>
);
