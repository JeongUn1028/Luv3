import { countDaysBetween, toKstDate } from "@/lib/anniversary";
import { getWeekday, WEEKDAYS } from "@/lib/calendar/month";
import type { PushMessage } from "@/lib/push/message";
import {
  type PartnerPushKind,
  toCommentPushMessage,
  toEventPushMessage,
  toRecordPushMessage,
  toTodoPushMessage,
} from "@/lib/push/partner-push";

/** 알림 기록 화면(#522). 홈 오른쪽 위 종 버튼으로 연다 */
export const NOTIFICATIONS_PATH = "/notifications";

/** 알림 기록에 남는 일. 알림을 보내는 네 가지와 같다 */
export type ActivityKind = PartnerPushKind;

/** `list_partner_activity`가 돌려주는 한 줄. 칸의 뜻은 마이그레이션 partner_activity를 본다 */
export interface ActivityRow {
  kind: string;
  target_id: string;
  record_id: string | null;
  content: string;
  record_title: string | null;
  on_date: string | null;
  author_nickname: string;
  created_at: string;
  is_new: boolean;
}

/** 화면의 한 줄. `title`·`href`는 받은 알림과 같은 문장·주소다 */
export interface ActivityItem {
  key: string;
  kind: ActivityKind;
  title: string;
  /** 제목·댓글 같은 내용 한 줄 */
  detail: string;
  href: string;
  /** 남긴 시각(한국 시간) "오후 3:12" */
  time: string;
  /** 지난번 알림 기록을 본 뒤 생긴 것 */
  isNew: boolean;
}

/** 한국 날짜 하루치 묶음 */
export interface ActivityDay {
  /** YYYY-MM-DD */
  date: string;
  /** "오늘", "어제", "11월 30일 월". 올해가 아니면 "2025년 12월 30일 화" */
  label: string;
  items: ActivityItem[];
}

const KST_TIME_FORMAT = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "numeric", minute: "2-digit" });

/** "11월 30일 월". 올해가 아니면 연도를 앞에 붙인다 */
const formatDay = (isoDate: string, today: string): string => {
  const [year, month, day] = isoDate.split("-");
  const monthDay = `${Number(month)}월 ${Number(day)}일 ${WEEKDAYS[getWeekday(isoDate)]}`;
  return year === today.slice(0, 4) ? monthDay : `${year}년 ${monthDay}`;
};

const formatDayLabel = (isoDate: string, today: string): string => {
  const daysAgo = countDaysBetween(isoDate, today);
  if (daysAgo === 0) return "오늘";
  if (daysAgo === 1) return "어제";
  return formatDay(isoDate, today);
};

/** 종류마다 알림 문장·주소와 내용 한 줄. 모르는 종류나 칸이 빠진 줄은 undefined */
const toMessageAndDetail = (row: ActivityRow, today: string): { kind: ActivityKind; message: PushMessage; detail: string } | undefined => {
  const nickname = row.author_nickname;
  switch (row.kind) {
    case "record":
      return {
        kind: "record",
        message: toRecordPushMessage({ nickname, recordId: row.target_id }),
        detail: row.on_date ? `${row.content} · ${formatDay(row.on_date, today)}` : row.content,
      };
    case "comment":
      if (!row.record_id) return undefined;
      return {
        kind: "comment",
        message: toCommentPushMessage({ nickname, recordId: row.record_id }),
        detail: row.record_title ? `“${row.content}” · ${row.record_title}` : `“${row.content}”`,
      };
    case "event":
      if (!row.on_date) return undefined;
      return { kind: "event", message: toEventPushMessage({ nickname, eventId: row.target_id, date: row.on_date }), detail: `${row.content} · ${formatDay(row.on_date, today)}` };
    case "todo":
      return { kind: "todo", message: toTodoPushMessage({ nickname, todoId: row.target_id }), detail: row.content };
    default:
      return undefined;
  }
};

/**
 * 알림 기록 줄을 한국 날짜마다 묶는다. 받은 순서(최근 것이 위)를 지키고, 모르는 종류는 뺀다.
 *
 * @example toActivityDays(rows, new Date()) // [{ date: "2026-12-03", label: "오늘", items: [...] }]
 */
export const toActivityDays = (rows: ActivityRow[], now: Date): ActivityDay[] => {
  const today = toKstDate(now);
  const days = new Map<string, ActivityDay>();
  for (const row of rows) {
    const content = toMessageAndDetail(row, today);
    if (!content) continue;
    const createdAt = new Date(row.created_at);
    const date = toKstDate(createdAt);
    const day = days.get(date) ?? { date, label: formatDayLabel(date, today), items: [] };
    day.items.push({
      key: `${row.kind}:${row.target_id}`,
      kind: content.kind,
      title: content.message.title,
      detail: content.detail,
      href: content.message.url,
      time: KST_TIME_FORMAT.format(createdAt),
      isNew: row.is_new,
    });
    days.set(date, day);
  }
  return [...days.values()];
};
