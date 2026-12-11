import type { ReactElement, ReactNode } from "react";
import { PageShell } from "@/components/PageShell";
import { ScreenHeader } from "@/components/ScreenHeader";
import { TabBar, type MainTab } from "@/components/tabs/TabBar";
import { TabRefreshIndicator } from "@/components/tabs/TabRefreshIndicator";

interface TabScreenProps {
  /** 하단 탭에서 켤 탭 */
  tab: MainTab;
  /** 화면 제목(h1) */
  title: string;
  /** true면 제목을 스크린 리더에만 읽힌다(홈) */
  isTitleHidden?: boolean;
  /** 머리글 오른쪽 버튼(설정, 추가) */
  actions?: ReactNode;
  /** 머리글 가운데에 놓을 것(홈 D-day) */
  headerCenter?: ReactNode;
  /** 내용 영역에 더할 클래스 */
  className?: string;
  children: ReactNode;
}

/**
 * 하단 탭 화면(홈·기록·캘린더·하고 싶은 것)의 공통 틀: 머리글 + 스크롤되는 내용 + 하단 탭.
 * 탭마다 스크롤 위치를 따로 기억해, 다른 곳에 다녀와도 보던 자리로 돌아온다.
 * 맨 위에서 지금 탭을 다시 누르면 새로 받고, 받는 동안 머리글 아래에 표시를 보여 준다(#351).
 *
 * @example
 * <TabScreen tab="records" title="기록" actions={<ScreenHeaderLink href="/dates/new" label="기록 남기기">…</ScreenHeaderLink>}>
 *   <AlbumGrid tiles={tiles} currentYear="2026" />
 * </TabScreen>
 */
export const TabScreen = ({ tab, title, isTitleHidden, actions, headerCenter, className, children }: TabScreenProps): ReactElement => (
  <PageShell
    header={
      <>
        <ScreenHeader title={title} isTitleHidden={isTitleHidden} actions={actions} center={headerCenter} />
        <TabRefreshIndicator tab={tab} />
      </>
    }
    footer={<TabBar current={tab} />}
    className={className}
    scrollKey={tab}
  >
    {children}
  </PageShell>
);
