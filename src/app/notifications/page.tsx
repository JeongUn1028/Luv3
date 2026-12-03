import type { Metadata } from "next";
import { connection } from "next/server";
import { ActivityList } from "@/components/activity/ActivityList";
import { MarkActivitySeen } from "@/components/activity/MarkActivitySeen";
import { LoadErrorMessage } from "@/components/LoadErrorMessage";
import { LoadingSuspense } from "@/components/LoadingSuspense";
import { PageShell } from "@/components/PageShell";
import { ScreenHeader } from "@/components/ScreenHeader";
import { SkeletonArea, SkeletonBlock } from "@/components/Skeleton";
import { ActivityLoadError, getPartnerActivity } from "@/lib/activity/activity-queries";
import { withCurrentMember } from "@/lib/auth/with-member";
import { catchLoadError } from "@/lib/load";

export const metadata: Metadata = { title: "알림 · Luv3" };

const ActivityContent = async () => {
  // 오늘·어제를 지금 시각으로 나누므로, 시각을 읽기 전에 요청 때 그리는 칸임을 알린다(cacheComponents, #536)
  await connection();
  // 허용목록 확인과 함께 시작하고, 허용목록 밖 계정은 로그아웃 처리 경로로 보낸다
  const [, activity] = await withCurrentMember(() => catchLoadError(() => getPartnerActivity(new Date()), ActivityLoadError));
  if (activity instanceof ActivityLoadError) return <LoadErrorMessage message={activity.message} />;
  return (
    <>
      <ActivityList days={activity.days} />
      {activity.hasNew && activity.seenUntil && <MarkActivitySeen seenUntil={activity.seenUntil} />}
    </>
  );
};

const ActivityRowSkeleton = () => (
  <div className="flex items-start gap-3 px-4 py-2.5">
    <SkeletonBlock className="size-10 shrink-0 rounded-full" />
    <div className="flex flex-1 flex-col gap-1.5 pt-0.5">
      <SkeletonBlock className="h-4 w-44 rounded-[4px]" />
      <SkeletonBlock className="h-3.5 w-56 rounded-[4px]" />
    </div>
  </div>
);

const NotificationsPage = () => (
  <PageShell bottomSpace="sm" header={<ScreenHeader back={{ href: "/" }} title="알림" />}>
    {/* 세션을 읽는 부분만 요청 시점에 렌더링한다(cacheComponents) */}
    <LoadingSuspense
      fallback={
        <SkeletonArea>
          <SkeletonBlock className="mx-4 mt-3 mb-1.5 h-4 w-10 rounded-[4px]" />
          <ActivityRowSkeleton />
          <ActivityRowSkeleton />
          <ActivityRowSkeleton />
        </SkeletonArea>
      }
    >
      <ActivityContent />
    </LoadingSuspense>
  </PageShell>
);

export default NotificationsPage;
