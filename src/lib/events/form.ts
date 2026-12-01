import type { AuthorRow } from "@/lib/author";
import { toNextDay } from "@/lib/calendar/month";
import { findTooLongMessage, isIsoDate } from "@/lib/form";
import { isRepeatRule, type LinkedRecordRow, type RepeatRule } from "./calendar";

// 글자 수 제한은 DB check 제약(마이그레이션)과 같아야 한다
export const EVENT_TITLE_MAX_LENGTH = 100;
export const EVENT_PLACE_MAX_LENGTH = 100;
export const EVENT_MEMO_MAX_LENGTH = 2000;

/** 고치는 범위. 반복 중 그날만이거나, 일정 전체다(한 번짜리 일정은 늘 전체) */
export type EventEditScope = "occurrence" | "all";

/** 일정에 이은 하고 싶은 것(#471·#472) */
export interface LinkedTodo {
  id: string;
  content: string;
}

/**
 * 이은 하고 싶은 것의 id 목록. 없으면 빈 배열이다.
 *
 * @example toTodoIds(draft.linkedTodos) // ["t1", "t2"]
 */
export const toTodoIds = (todos: readonly LinkedTodo[] | undefined): string[] => (todos ?? []).map(({ id }) => id);

/**
 * 폼에서 고친 하고 싶은 것 목록을 처음 순서에 맞춘다. 처음부터 이어져 있던 것은 처음 순서대로 앞에, 새로 고른 것은 고른 순서대로 뒤에 둔다.
 * 끊었다 다시 고르면 처음 목록과 같아져, 떠날 때 쓴 내용이 있다고 묻지 않는다.
 *
 * @example orderLinkedTodos([b, a], [a, b]) // [a, b]
 */
export const orderLinkedTodos = (todos: readonly LinkedTodo[], initialTodos: readonly LinkedTodo[] = []): LinkedTodo[] => {
  const initialOrder = new Map(initialTodos.map(({ id }, index) => [id, index]));
  const toOrder = ({ id }: LinkedTodo): number => initialOrder.get(id) ?? initialTodos.length;
  return todos.toSorted((left, right) => toOrder(left) - toOrder(right));
};

/**
 * 그사이 지워진 하고 싶은 것을 고른 목록에서 뺀다(#508). 남은 것이 없으면 처음(이어진 것 없음)과 같게 undefined로 둔다(빈 배열로 두지 않는다).
 *
 * @example removeGoneTodos(draft.linkedTodos, failure.goneTodoIds) // [{ id: "t2", content: "요트 타기" }]
 */
export const removeGoneTodos = (todos: readonly LinkedTodo[] | undefined, goneTodoIds: readonly string[]): LinkedTodo[] | undefined => {
  const remaining = (todos ?? []).filter(({ id }) => !goneTodoIds.includes(id));
  return remaining.length > 0 ? remaining : undefined;
};

/**
 * 두 id 목록이 순서와 상관없이 같은 하고 싶은 것들인지. 일정 폼은 이 결과로 저장할 때 연결을 바꿀지 정한다(#495).
 *
 * @example isSameTodoIds(["t1", "t2"], ["t2", "t1"]) // true
 */
export const isSameTodoIds = (left: readonly string[], right: readonly string[]): boolean => {
  const rightIds = new Set(right);
  return new Set(left).size === rightIds.size && left.every((id) => rightIds.has(id));
};

/** 일정 입력값. 날짜는 YYYY-MM-DD, 시간은 HH:MM(input 값) */
export interface EventDraft {
  date: string;
  isAllDay: boolean;
  startTime: string;
  title: string;
  place: string;
  memo: string;
  /** 둘이 함께 하는 일정이면 true, 한 사람 일정이면 false */
  isTogether: boolean;
  scope: EventEditScope;
  /** 반복 규칙. 없으면 한 번짜리다 */
  repeatRule: RepeatRule | undefined;
  /** 반복이 끝나는 날(그날 포함). 비어 있으면 계속 반복한다 */
  repeatUntil: string;
  /** 기간 일정의 끝 날짜. undefined면 하루 일정, 빈 문자열이면 기간을 켰지만 아직 고르지 않은 상태다 */
  endDate: string | undefined;
  /** 폼에서 고른 하고 싶은 것(#472·#495), 고른 순서. 저장할 때 잇는다. 고치기 화면은 열 때 이어져 있던 것으로 시작한다. 없으면 두지 않는다(빈 배열로 두지 않는다) */
  linkedTodos?: LinkedTodo[] | undefined;
  /** 새 일정을 저장하다 실패했을 때 쓴 id. 다시 저장할 때 같은 값을 써서 앞선 시도가 저장했어도 일정이 둘이 되지 않는다 */
  newEventId?: string;
  /** 저장해도 되는 판 번호: 불러온 판과, 저장됐을 수 있는 내 앞선 시도의 판. 이 밖이면 상대가 고친 것이라 거부된다(#161) */
  expectedRevisions?: string[];
  /**
   * 하고 싶은 것 잇기를 보냈는데 됐는지 모르는지(#472). 하고 싶은 것 없이 보낸 새 일정이 저장됐는지 모를 때도 켠다(#508).
   * 그때는 고른 것을 바꾸지 못하게 해, 다시 저장하면 같은 값을 보내 확실히 끝내게 한다
   */
  isTodoLinkUncertain?: boolean;
  /** 상대가 먼저 고쳐 저장이 거부됐는지. 다시 저장해도 거부되므로 최신 내용을 불러오게 한다 */
  hasConflict?: boolean;
}

/**
 * 쓴 내용만 남긴다. 저장을 다시 시도하려고 남긴 값(id·판 번호·거부 여부)은 쓴 내용이 아니라서, 떠날 때 경고할지 견줄 때 뺀다.
 *
 * @example const shouldConfirmLeave = !isSameFormValue(toWrittenFields(draft), toWrittenFields(baseDraft))
 */
export const toWrittenFields = (draft: EventDraft): EventDraft => ({
  ...draft,
  newEventId: undefined,
  expectedRevisions: undefined,
  isTodoLinkUncertain: undefined,
  hasConflict: undefined,
});

/** 칸 이름 → 화면에 보여 줄 에러 문구 */
export type EventDraftErrors = Partial<Record<"date" | "startTime" | "title" | "place" | "memo" | "repeatUntil" | "endDate", string>>;

/** `events` 행에 저장할 값 */
export interface EventValues {
  date: string;
  start_time: string | null;
  title: string;
  place: string | null;
  memo: string | null;
  is_together: boolean;
  repeat_rule: RepeatRule | null;
  repeat_until: string | null;
  end_date: string | null;
}

/** `events` 조회 결과 중 수정 화면에 쓰는 값 */
export interface EventRow extends Omit<EventValues, "repeat_rule"> {
  repeat_rule: string | null;
}

/** 수정 화면이 읽는 `events` 행(작성자 포함) */
export interface EditableEventRow extends EventRow {
  id: string;
  /** 하루만 고쳐 따로 나온 일정이면 원래 반복 일정 */
  repeat_parent_id: string | null;
  /** 판 번호. 고치기 화면을 연 뒤 다른 저장이 있었는지 알아본다(#161) */
  revision: string;
  author: AuthorRow;
  /** 반복 중 건너뛰는 날 */
  exceptions: { date: string }[];
  /** 이 일정에서 남긴 기록(#227) */
  records: LinkedRecordRow[];
  /** 이 일정에 이어진 하고 싶은 것(#471·#495), 하고 싶은 것 목록 순서. 있으면 반복으로 바꾸지 않는다 */
  todos: LinkedTodo[];
}

/** 수정 화면에 넘기는 일정. 작성자는 닉네임만 남긴다 */
export interface EditableEvent extends Omit<EditableEventRow, "author"> {
  authorNickname: string | undefined;
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * 새 일정 입력값. 달력에서 고른 날을 날짜로, 처음에는 함께 하는 종일 일정으로 둔다.
 *
 * @example createEmptyEventDraft("2026-11-14")
 */
export const createEmptyEventDraft = (date: string): EventDraft => ({
  date,
  isAllDay: true,
  startTime: "",
  title: "",
  place: "",
  memo: "",
  isTogether: true,
  scope: "all",
  repeatRule: undefined,
  repeatUntil: "",
  endDate: undefined,
});

/**
 * 끝나는 날·끝 날짜 달력에서 고를 수 있는 첫날(시작 다음 날). 시작이 비어 있으면 제한을 두지 않고 저장할 때 알린다.
 *
 * @example getMinDateAfterStart("2026-11-01") // "2026-11-02"
 */
export const getMinDateAfterStart = (date: string): string | undefined => (isIsoDate(date) ? toNextDay(date) : undefined);

const validateRepeatUntil = ({ date, scope, repeatRule, repeatUntil }: EventDraft): string | undefined => {
  if (scope === "occurrence" || !repeatRule || repeatUntil === "") return undefined;
  if (!isIsoDate(repeatUntil)) return "끝나는 날을 다시 골라 주세요.";
  return repeatUntil > date ? undefined : "끝나는 날은 시작하는 날 뒤로 골라 주세요.";
};

const validateEndDate = ({ date, scope, repeatRule, endDate }: EventDraft): string | undefined => {
  // 이 날만 고칠 때는 칸이 없고, 반복 일정에는 끝 날짜를 저장하지 않는다(toEventValues)
  if (scope === "occurrence" || endDate === undefined || repeatRule) return undefined;
  if (!isIsoDate(endDate)) return "끝 날짜를 골라 주세요.";
  return endDate > date ? undefined : "끝 날짜는 시작 날짜보다 뒤여야 해요.";
};

/**
 * 저장 전에 입력값을 확인한다. 일정은 지난 날·앞으로의 날 모두 적을 수 있다. 문제가 없으면 빈 객체다.
 *
 * @example validateEventDraft(draft) // { title: "제목을 적어 주세요." }
 */
export const validateEventDraft = (draft: EventDraft): EventDraftErrors => {
  const errors: EventDraftErrors = {};
  const repeatUntilError = validateRepeatUntil(draft);
  if (repeatUntilError) errors.repeatUntil = repeatUntilError;
  const endDateError = validateEndDate(draft);
  if (endDateError) errors.endDate = endDateError;
  if (!isIsoDate(draft.date)) errors.date = "날짜를 골라 주세요.";
  if (!draft.isAllDay && !TIME_PATTERN.test(draft.startTime)) errors.startTime = "시간을 골라 주세요.";

  const title = draft.title.trim();
  const titleError = title === "" ? "제목을 적어 주세요." : findTooLongMessage({ text: title, max: EVENT_TITLE_MAX_LENGTH, subject: "제목은" });
  if (titleError) errors.title = titleError;
  const placeError = findTooLongMessage({ text: draft.place.trim(), max: EVENT_PLACE_MAX_LENGTH, subject: "장소는" });
  if (placeError) errors.place = placeError;
  const memoError = findTooLongMessage({ text: draft.memo.trim(), max: EVENT_MEMO_MAX_LENGTH, subject: "메모는" });
  if (memoError) errors.memo = memoError;
  return errors;
};

/**
 * 입력값을 `events` 행 값으로 바꾼다. 빈 장소·메모와 종일 일정의 시간은 null(DB 경계).
 *
 * @example await supabase.from("events").insert(toEventValues(draft))
 */
export const toEventValues = (draft: EventDraft): EventValues => ({
  date: draft.date,
  start_time: draft.isAllDay ? null : draft.startTime,
  title: draft.title.trim(),
  place: draft.place.trim() || null,
  memo: draft.memo.trim() || null,
  is_together: draft.isTogether,
  repeat_rule: draft.repeatRule ?? null,
  repeat_until: draft.repeatRule && draft.repeatUntil !== "" ? draft.repeatUntil : null,
  // 기간과 반복은 함께 쓰지 못한다(DB 제약 events_end_date_without_repeat)
  end_date: draft.repeatRule ? null : (draft.endDate ?? null),
});

/**
 * 저장된 일정을 수정 화면 입력값으로 바꾼다. DB의 time(HH:MM:SS)은 input 값(HH:MM)으로 줄인다.
 * 반복 중 오는 날을 주면 그날만 고치는 값으로 시작한다. 이어진 하고 싶은 것이 있으면 그것들로 시작한다(#472·#495).
 *
 * @example toEventDraft(row, "2026-11-13")
 */
export const toEventDraft = (row: EventRow & { todos?: LinkedTodo[] }, occurrenceDate?: string): EventDraft => ({
  date: occurrenceDate ?? row.date,
  isAllDay: row.start_time === null,
  startTime: row.start_time?.slice(0, 5) ?? "",
  title: row.title,
  place: row.place ?? "",
  memo: row.memo ?? "",
  isTogether: row.is_together,
  scope: occurrenceDate ? "occurrence" : "all",
  repeatRule: isRepeatRule(row.repeat_rule) ? row.repeat_rule : undefined,
  repeatUntil: row.repeat_until ?? "",
  endDate: row.end_date ?? undefined,
  ...(row.todos?.length ? { linkedTodos: row.todos.map((todo) => ({ id: todo.id, content: todo.content })) } : {}),
});

/**
 * 수정 화면이 읽은 일정 행에서 작성자를 닉네임으로 바꾼다.
 *
 * @example const event = toEditableEvent(row); <EventForm authorNickname={event.authorNickname} />
 */
export const toEditableEvent = ({ author, ...row }: EditableEventRow): EditableEvent => ({
  ...row,
  authorNickname: author?.nickname,
});
