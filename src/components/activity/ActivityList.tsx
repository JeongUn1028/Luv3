import Link from "next/link";
import type { ReactElement } from "react";
import { BellIcon, CalendarIcon, CommentIcon, GridIcon, TodoIcon } from "@/components/icons";
import type { ActivityDay, ActivityItem, ActivityKind } from "@/lib/activity/activity";
import { FORWARD_TRANSITION } from "@/lib/navigation/transition";

const KIND_ICONS = {
  record: GridIcon,
  comment: CommentIcon,
  event: CalendarIcon,
  todo: TodoIcon,
} as const satisfies Record<ActivityKind, unknown>;

const KindIcon = ({ kind, className }: { kind: ActivityKind; className: string }): ReactElement => {
  const Icon = KIND_ICONS[kind];
  return <Icon className={className} />;
};

const ActivityRowLink = ({ item }: { item: ActivityItem }): ReactElement => (
  <Link
    href={item.href}
    transitionTypes={FORWARD_TRANSITION}
    className={`press-card relative grid grid-cols-[40px_1fr_auto] items-start gap-3 px-4 py-2.5 ${item.isNew ? "bg-accent/[0.07]" : ""}`}
  >
    {item.isNew && <span aria-hidden="true" className="absolute top-1/2 left-1.5 size-1.5 -translate-y-1/2 rounded-full bg-accent" />}
    <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-full bg-surface text-accent">
      <KindIcon kind={item.kind} className="size-5" />
    </span>
    <span className="flex min-w-0 flex-col gap-0.5">
      {item.isNew && <span className="sr-only">새 소식, </span>}
      <span className="text-[15px] leading-[1.4] text-ink">{item.title}</span>
      <span className="truncate text-[13px] leading-[1.4] text-ink-sub">{item.detail}</span>
    </span>
    <span className="pt-0.5 text-[12px] whitespace-nowrap text-ink-sub tabular-nums">{item.time}</span>
  </Link>
);

interface ActivityListProps {
  days: ActivityDay[];
}

/**
 * 알림 기록 목록(#522): 날짜마다 묶어 최근 것이 위, 새 소식은 옅은 분홍 바탕과 점. 줄을 누르면 알림을 눌렀을 때와 같은 곳으로 간다.
 *
 * @example <ActivityList days={days} />
 */
export const ActivityList = ({ days }: ActivityListProps): ReactElement => {
  if (days.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-10 pb-16 text-center">
        <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-full bg-surface text-accent">
          <BellIcon className="size-6" />
        </span>
        <p className="font-display text-[17px] text-ink">아직 소식이 없어요</p>
        <p className="text-[13px] leading-[1.6] break-keep text-ink-sub">상대가 기록·댓글·일정·하고 싶은 것을 남기면 여기에 보여요.</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col pb-2">
      {days.map((day) => (
        <section key={day.date} aria-labelledby={`activity-${day.date}`}>
          <h2 id={`activity-${day.date}`} className="px-4 pt-3 pb-1.5 text-[13px] text-label">
            {day.label}
          </h2>
          <ul>
            {day.items.map((item) => (
              <li key={item.key}>
                <ActivityRowLink item={item} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};
