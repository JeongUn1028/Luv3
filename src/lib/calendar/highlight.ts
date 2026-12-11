import { toOwnerLabel, type CalendarEvent } from "@/lib/events/calendar";
import { getWeekday } from "./month";

/** 일정·기록 있는 날에 칠하는 형광펜 종류. 함께 일정이나 기록이 있으면 분홍, 한 사람 일정만 있으면 크림색 */
export type DayHighlight = "together" | "personal";

type EventKind = Pick<CalendarEvent, "isTogether">;

/** 일정 종류 하나의 이름과 형광펜 */
export interface EventKindOption extends EventKind {
  highlight: DayHighlight;
  label: string;
}

/**
 * 일정 종류(함께 / 한 사람)와 형광펜의 짝. 일정 폼의 선택지와 캘린더 범례가 같은 색을 쓰도록 여기서만 정한다.
 *
 * @example getEventKinds("정운").map(({ label }) => label) // ["함께", "정운"]
 */
export const getEventKinds = (personalLabel: string): EventKindOption[] => [
  { isTogether: true, highlight: "together", label: "함께" },
  { isTogether: false, highlight: "personal", label: personalLabel },
];

/** 캘린더 범례 한 칸 */
export interface CalendarLegendItem {
  highlight: DayHighlight;
  label: string;
}

/**
 * 캘린더 범례의 형광펜. 분홍은 함께 일정과 일정 없이 남긴 기록에 함께 칠하므로 "함께 일정·기록"이다(#461).
 * 크림색은 두 사람 일정에 모두 칠해지므로 닉네임 대신 종류 이름을 쓰고, 누구 일정인지는 고른 날 목록의 작성자 이름으로 안다.
 *
 * @example CALENDAR_LEGEND[0].label // "함께 일정·기록"
 */
export const CALENDAR_LEGEND: readonly CalendarLegendItem[] = [
  { highlight: "together", label: "함께 일정·기록" },
  { highlight: "personal", label: "개인 일정" },
];

/**
 * 그날 일정과 기록으로 형광펜 종류를 정한다. 데이트 기록은 언제나 둘이 함께한 일이라, 함께 일정이나 기록이 하나라도 있으면 분홍이다(#461).
 * `hasRecord`는 일정에 이어진 기록도 센다. 이어진 일정을 나중에 한 사람 일정으로 바꿔도 기록이 있는 날은 분홍이다.
 *
 * @returns 일정도 기록도 없으면 undefined
 * @example getDayHighlight({ events: eventsByDate.get(date) ?? [], hasRecord: recordedDates.has(date) }) // "together"
 */
export const getDayHighlight = ({ events, hasRecord }: { events: EventKind[]; hasRecord: boolean }): DayHighlight | undefined => {
  if (hasRecord || events.some((event) => event.isTogether)) return "together";
  return events.length > 0 ? "personal" : undefined;
};

/**
 * 날짜 버튼 이름에 넣을 일정 수 설명. 형광펜 색은 화면 읽기 프로그램이 알 수 없어 글로 알려 준다.
 * 한 사람 일정은 작성자별로 센다.
 *
 * @example describeDayEvents(events) // ["함께 일정 1개", "정운 일정 2개"]
 */
export const describeDayEvents = (events: Pick<CalendarEvent, "isTogether" | "authorNickname">[]): string[] => {
  const togetherCount = events.filter((event) => event.isTogether).length;
  const countByOwner = new Map<string, number>();
  for (const { isTogether, authorNickname } of events) {
    if (isTogether) continue;
    const owner = toOwnerLabel(authorNickname);
    countByOwner.set(owner, (countByOwner.get(owner) ?? 0) + 1);
  }
  return [
    ...(togetherCount > 0 ? [`함께 일정 ${togetherCount}개`] : []),
    ...Array.from(countByOwner, ([owner, count]) => `${owner} 일정 ${count}개`),
  ];
};

/** 형광펜 띠와 그 위 날짜 숫자의 클래스 */
export interface HighlightClassNames {
  band: string;
  text: string;
}

// 글자 대비(WCAG AA 4.5:1)는 highlight.test.ts가 globals.css 색 값으로 확인한다.
// 지난달·다음달 날짜는 띠를 옅게(35%) 칠해 이번 달과 구별하고, 옅은 띠 위에서는 밝은 글자를 쓴다
const HIGHLIGHT_CLASS_NAMES = {
  together: {
    currentMonth: { band: "bg-highlight", text: "text-background" },
    otherMonth: { band: "bg-highlight/35", text: "text-ink" },
  },
  personal: {
    currentMonth: { band: "bg-cream", text: "text-background" },
    otherMonth: { band: "bg-cream/35", text: "text-ink" },
  },
} as const satisfies Record<DayHighlight, Record<"currentMonth" | "otherMonth", HighlightClassNames>>;

/**
 * 형광펜 종류와 보는 달에 속한 날인지로 띠·글자 클래스를 고른다.
 *
 * @example getHighlightClassNames({ highlight: "personal", isCurrentMonth: true }) // { band: "bg-cream", text: "text-background" }
 */
export const getHighlightClassNames = ({
  highlight,
  isCurrentMonth,
}: {
  highlight: DayHighlight;
  isCurrentMonth: boolean;
}): HighlightClassNames => HIGHLIGHT_CLASS_NAMES[highlight][isCurrentMonth ? "currentMonth" : "otherMonth"];

/** 날짜 숫자 색의 종류. 일요일·공휴일은 빨강, 토요일은 파랑이다(#200) */
export type DayTone = "holiday" | "saturday";

/**
 * 그날 숫자 색. 토요일이어도 공휴일이면 빨강이다.
 *
 * @example getDayTone("2026-05-05", "어린이날") // "holiday"
 */
export const getDayTone = (date: string, holidayName: string | undefined): DayTone | undefined => {
  const weekday = getWeekday(date);
  if (holidayName || weekday === 0) return "holiday";
  return weekday === 6 ? "saturday" : undefined;
};

/**
 * 색을 칠할 바탕.
 * - plain: 어두운 칸(검정·고른 날 바탕)
 * - dim: 지난달·다음달의 흐린 숫자(흐린 회색 글자만큼 흐리게)
 * - fill: 분홍·크림 형광펜, 날짜 창의 고른 날 원처럼 밝게 채운 바탕
 */
export type DayToneSurface = "plain" | "dim" | "fill";

// 글자 대비는 highlight.test.ts가 globals.css 색 값으로 확인한다(plain·fill은 4.5 이상, dim은 흐린 회색 글자 이상)
const DAY_TONE_CLASS_NAMES = {
  holiday: { plain: "text-holiday", dim: "text-holiday/70", fill: "text-holiday-deep" },
  saturday: { plain: "text-saturday", dim: "text-saturday/70", fill: "text-saturday-deep" },
} as const satisfies Record<DayTone, Record<DayToneSurface, string>>;

/**
 * 날짜 숫자 색 클래스.
 *
 * @example getDayToneClassName("saturday", "fill") // "text-saturday-deep"
 */
export const getDayToneClassName = (tone: DayTone, surface: DayToneSurface): string => DAY_TONE_CLASS_NAMES[tone][surface];

const DEFAULT_DAY_TEXT_CLASS_NAMES = { plain: "text-ink", dim: "text-ink-placeholder", fill: "text-background" } as const satisfies Record<DayToneSurface, string>;

/**
 * 날짜 창의 날짜 글자 색. 평일이면 바탕에 맞는 기본 글자색을 쓴다.
 *
 * @example getDayTextClassName(undefined, "fill") // "text-background"
 */
export const getDayTextClassName = (tone: DayTone | undefined, surface: DayToneSurface): string =>
  tone ? getDayToneClassName(tone, surface) : DEFAULT_DAY_TEXT_CLASS_NAMES[surface];

const WEEKDAY_TONES: readonly (DayTone | undefined)[] = ["holiday", undefined, undefined, undefined, undefined, undefined, "saturday"];

/**
 * 요일 머리글 글자 색. `WEEKDAYS` 순서(일요일부터)의 칸 번호로 고른다.
 *
 * @example getWeekdayClassName(6) // "text-saturday"
 */
export const getWeekdayClassName = (index: number): string => {
  const tone = WEEKDAY_TONES[index];
  return tone ? getDayToneClassName(tone, "plain") : "text-ink-sub";
};

/**
 * 캘린더에서 고른 날 칸. 바탕(surface)만으로는 배경과 대비가 1.1:1이라 어디를 골랐는지 보이지 않아 회색 테두리를 더한다(#349).
 * 테두리는 안쪽 그림자(ring-inset)라 칸 크기와 숫자 자리가 바뀌지 않는다.
 *
 * @example <button className={isSelected ? SELECTED_DAY_CELL_CLASS_NAME : ""}>
 */
export const SELECTED_DAY_CELL_CLASS_NAME = "bg-surface ring-1 ring-ink-sub ring-inset";

/**
 * 캘린더에서 오늘 숫자 아래에 찍는 분홍 점. 숫자 칸의 가상 요소(after)라 칸 안 요소와 숫자 자리가 바뀌지 않는다.
 * 기념일 테두리(숫자 바깥 3px)와 2px, 고른 날 칸 테두리와도 2px 떨어지게 숫자 아래 5px 띄운다(#609).
 *
 * @example getDayNumberClassName({ ...params, isToday: true }).includes(TODAY_DOT_CLASS_NAME) // true
 */
export const TODAY_DOT_CLASS_NAME =
  "after:absolute after:top-full after:left-1/2 after:mt-1.25 after:size-1.5 after:-translate-x-1/2 after:rounded-full after:bg-accent";

interface DayNumberClassNameParams {
  isToday: boolean;
  isAnniversary: boolean;
  /** 고른 날은 칸 바탕이 surface다 */
  isSelected: boolean;
  /** 그날 형광펜. 없으면 undefined */
  highlightClassNames: HighlightClassNames | undefined;
  /** 보고 있는 달의 날인지. 지난달·다음달 숫자는 흐리게 칠한다 */
  isCurrentMonth: boolean;
  /** 주말·공휴일 색. 평일이면 undefined */
  tone: DayTone | undefined;
}

// 지난달·다음달의 옅은 띠 위에서는 어떤 빨강·파랑도 대비가 모자라 띠의 밝은 글자를 그대로 쓴다(사용자 결정, #200)
const getToneSurface = ({ highlightClassNames, isCurrentMonth }: DayNumberClassNameParams): DayToneSurface | undefined => {
  if (highlightClassNames) return isCurrentMonth ? "fill" : undefined;
  return isCurrentMonth ? "plain" : "dim";
};

/**
 * 날짜 숫자의 클래스. 오늘(굵은 숫자와 아래 점)·기념일(테두리)·형광펜이 겹쳐도 서로 구별되게 한다.
 * 본문 글꼴은 굵기가 하나뿐이고 굵기 흉내(font-synthesis)도 꺼 두어, 굵은 숫자는 제목 글꼴(font-display)로 쓴다.
 * 오늘을 채운 원으로 그리면 형광펜 띠 위에서 띠 양끝이 괄호처럼 삐져나와, 원 없이 숫자 아래 점으로 표시한다(#609).
 * 기념일 테두리도 분홍이라, 형광펜 위에서는 칸 바탕색 간격으로 떼어 놓아야 보인다.
 * 주말·공휴일 숫자는 바탕에 맞는 빨강·파랑으로 칠한다.
 *
 * @example getDayNumberClassName({ isToday: true, isAnniversary: false, isSelected: false, highlightClassNames, isCurrentMonth: true, tone: undefined })
 */
export const getDayNumberClassName = (params: DayNumberClassNameParams): string => {
  const { isToday, isAnniversary, isSelected, highlightClassNames, tone } = params;
  const isOnBand = highlightClassNames !== undefined;
  const toneSurface = tone && getToneSurface(params);
  const toneText = tone && toneSurface && getDayToneClassName(tone, toneSurface);
  const text = toneText || (isOnBand && highlightClassNames.text);
  const today = isToday && `font-display ${TODAY_DOT_CLASS_NAME}`;
  const ring = isAnniversary && ["ring-1 ring-highlight", isOnBand && `ring-offset-2 ${isSelected ? "ring-offset-surface" : "ring-offset-background"}`];
  return [text, today, ...(ring || [])].filter(Boolean).join(" ");
};
