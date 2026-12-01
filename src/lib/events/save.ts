import { saveRowAtRevision, type RevisionedTable } from "@/lib/revision";
import { callWithRetry, toNotSentFailure, toRejectedOutcome, toSaveFailure, type SaveErrorCode, type SaveFailure, type SaveOutcome } from "@/lib/save-outcome";
import type { Database } from "@/lib/supabase/database.types";
import { DB_ERROR_CODE } from "@/lib/supabase/error-codes";
import { isSameTodoIds, toEventValues, toTodoIds, type EventDraft, type EventValues, type LinkedTodo } from "./form";

const MESSAGES = {
  failedMessage: "일정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.",
  goneMessage: "이 일정은 이미 지워졌어요. 캘린더에서 다시 확인해 주세요.",
  // 일정 폼은 높이 여유가 없어 한 줄로 둔다(#57). 저장 버튼 자리의 "최신 내용 불러오기"가 할 일을 알려 준다
  conflictMessage: "그사이 바뀌어 저장 못 했어요. 불러오면 쓴 내용은 사라져요.",
};
/** 저장 요청을 보내지 못했을 때(라이브러리 파일을 받지 못함 등) 폼이 보여 줄 실패 */
export const EVENT_NOT_SENT_FAILURE: SaveFailure = toNotSentFailure(MESSAGES.failedMessage);

const OCCURRENCE_GONE_MESSAGE = "이 날 일정은 이미 고쳤거나 지웠어요. 캘린더에서 다시 확인해 주세요.";

const TODO_SCHEDULE_MESSAGES = {
  failedMessage: MESSAGES.failedMessage,
  goneMessage: "이 하고 싶은 것은 이미 지워졌어요. 목록에서 다시 확인해 주세요.",
  conflictMessage: "그사이 일정이 바뀌어 저장 못 했어요. 불러와 확인해 주세요.",
};

/** `detach_event_occurrence` 함수에 넘기는 값 */
type DetachOccurrenceArgs = Database["public"]["Functions"]["detach_event_occurrence"]["Args"];

/** `schedule_todos` 함수에 넘기는 값 */
type ScheduleTodosArgs = Database["public"]["Functions"]["schedule_todos"]["Args"];

/** `set_event_todos` 함수에 넘기는 값 */
type SetEventTodosArgs = Database["public"]["Functions"]["set_event_todos"]["Args"];

/** 잇기 함수의 오류. 이미 일정이 있거나(P0412, #495) 완료한(P0413, #508) 하고 싶은 것이면 `hint`에 그 하고 싶은 것의 id가 온다 */
interface TodoLinkError extends SaveErrorCode {
  hint?: string;
}

/** 새 일정을 하고 싶은 것에 이어 만들 때(#471·#495) */
interface TodoSchedule {
  /** 이을 하고 싶은 것. 하나 이상이다 */
  todoIds: string[];
  /** 일정 폼에서 고른 하고 싶은 것인지(#472). 그사이 다른 일정이 잡혔으면 불러오기 대신 다시 고르게 한다 */
  isPicked?: boolean;
  /** `(args) => supabase.rpc("schedule_todos", args)` */
  scheduleTodos: (args: ScheduleTodosArgs) => PromiseLike<{ error: TodoLinkError | null }>;
}

interface SaveEventParams {
  /** `supabase.from("events")` */
  events: RevisionedTable<EventValues>;
  /** `(args) => supabase.rpc("detach_event_occurrence", args)` */
  detachOccurrence: (args: DetachOccurrenceArgs) => PromiseLike<{ error: SaveErrorCode | null }>;
  draft: EventDraft;
  /** 고칠 일정의 id. 없으면 새 일정을 만든다 */
  eventId: string | undefined;
  /** 반복 중 고를 수 있는 날. 범위가 `occurrence`일 때 이 날만 고친다 */
  occurrenceDate: string | undefined;
  /** 새 일정(이 날만 고치면 따로 나올 일정)에 쓸 id. 다시 저장할 때 앞선 시도와 같은 값을 넘겨 일정이 둘이 되지 않게 한다 */
  newEventId: string;
  /** 이번 저장으로 바뀔 판 번호. 시도마다 새로 만든다 */
  revision: string;
  /** 새 일정을 하고 싶은 것에 이어 만든다. 고칠 때는 쓰지 않는다 */
  todoSchedule?: TodoSchedule | undefined;
  /** 고칠 일정의 하고 싶은 것 연결을 바꾼다(#472). 새 일정에는 쓰지 않는다 */
  todoLink?: TodoLink | undefined;
}

/** 일정 폼에서 하고 싶은 것 연결을 바꿀 때(#472·#495) */
interface TodoLink {
  /** 폼을 열 때 이어져 있던 하고 싶은 것 전부. 그사이 상대가 바꿨으면 함수가 거부한다 */
  expectedTodoIds: string[];
  /** `(args) => supabase.rpc("set_event_todos", args)` */
  setEventTodos: (args: SetEventTodosArgs) => PromiseLike<{ error: TodoLinkError | null }>;
}

/** 일정 저장 실패(#472) */
export interface EventSaveFailure extends SaveFailure {
  /** 하고 싶은 것 잇기를 보냈으면 됐는지 모르는지. 새 일정이 저장됐는지 모를 때도 true다(#508). 보내지 않았으면(일정 고치기에서 먼저 실패) 없다 */
  isTodoLinkUncertain?: boolean;
  /** 고른 것 중 그사이 지워진 하고 싶은 것(#508). 폼은 고른 목록에서 이것만 빼고 쓴 내용은 그대로 둔다 */
  goneTodoIds?: string[];
}

/** 고른 하고 싶은 것에 그사이 다른 일정이 이어졌을 때 */
const TODO_TAKEN_MESSAGE = "고른 하고 싶은 것에 그사이 다른 일정이 이어졌어요. 다시 골라 주세요.";

/** 고른 하고 싶은 것이 그사이 지워졌는데 어느 것인지 모를 때(함수가 알려 준 id가 고른 것 중에 없음) */
const PICKED_TODO_GONE_MESSAGE = "고른 하고 싶은 것이 그사이 지워졌어요. 다시 골라 주세요.";

/** 함수가 `hint`로 알려 준, 막힌 하고 싶은 것의 이름. 고른 것 중에 없으면 undefined */
const findBlockedTodoContent = (draft: EventDraft, error: TodoLinkError): string | undefined => draft.linkedTodos?.find(({ id }) => id === error.hint)?.content;

/** 여러 개를 골랐을 때 어느 것이 막혔는지 알린다(#495). 함수가 알려 준 id가 고른 것 중에 없으면 어느 것인지 말하지 않는다 */
const toTodoTakenMessage = (draft: EventDraft, error: TodoLinkError): string => {
  const content = findBlockedTodoContent(draft, error);
  return content ? `‘${content}’에 그사이 다른 일정이 이어졌어요. 연결을 끊고 다시 저장해 주세요.` : TODO_TAKEN_MESSAGE;
};

/** 고른 것 중 하나를 폼을 연 사이 상대가 완료했을 때(#508). 고르는 창은 완료한 것을 빼므로 그것만 끊고 다시 저장하게 한다 */
const toTodoCompletedMessage = (draft: EventDraft, error: TodoLinkError): string => {
  const content = findBlockedTodoContent(draft, error);
  // 이름은 영문·숫자·이모지로도 끝나 받침에 맞는 조사를 고를 수 없어, 받침과 상관없는 "에"를 쓴다(이어졌어요 문구와 같다)
  return content ? `‘${content}’에 그사이 완료 표시가 됐어요. 연결을 끊고 다시 저장해 주세요.` : "고른 하고 싶은 것에 그사이 완료 표시가 됐어요. 연결을 끊고 다시 저장해 주세요.";
};

/** 함수가 `hint`에 쉼표로 이어 알려 준, 고른 것 중 그사이 지워진 하고 싶은 것(#508) */
const findGoneTodos = (draft: EventDraft, error: TodoLinkError): LinkedTodo[] => {
  const goneIds = new Set(error.hint?.split(",") ?? []);
  return (draft.linkedTodos ?? []).filter(({ id }) => goneIds.has(id));
};

/** 지워진 것을 고른 목록에서 뺐다고 알린다. 이름 끝 글자로 조사를 고르지 않게 괄호로 넣는다 */
const toGoneTodosMessage = (gone: readonly LinkedTodo[]): string =>
  `그사이 지워진 하고 싶은 것(${gone.map(({ content }) => `‘${content}’`).join(", ")})은 뺐어요. 이대로 다시 저장해 주세요.`;

/** 하고 싶은 것에서 연 폼의 그 하나를 그사이 완료했을 때. 폼에서 뺄 수 없어 지워졌을 때처럼 쓴 내용을 두지 않는다 */
const SCHEDULED_TODO_COMPLETED_FAILURE: SaveFailure = { ...toNotSentFailure("이 하고 싶은 것은 그사이 완료했어요. 목록에서 다시 확인해 주세요."), isGone: true };

const saveOccurrence = async ({
  detachOccurrence,
  draft,
  eventId,
  occurrenceDate,
  newEventId,
}: SaveEventParams & { eventId: string; occurrenceDate: string }): Promise<SaveOutcome> => {
  const { date, start_time, title, place, memo } = toEventValues(draft);
  // 같은 id로 다시 보내면 함수가 앞서 만든 일정을 돌려주므로 응답만 끊겼을 때 다시 보내도 된다
  const { error, mayHaveApplied } = await callWithRetry(() =>
    detachOccurrence({
      p_event_id: eventId,
      p_occurrence_date: occurrenceDate,
      p_date: date,
      p_title: title,
      p_start_time: start_time ?? undefined,
      p_place: place ?? undefined,
      p_memo: memo ?? undefined,
      p_expected_revisions: draft.expectedRevisions,
      p_new_event_id: newEventId,
    }),
  );
  if (!error) return "saved";
  if (error.code === DB_ERROR_CODE.conflict) return "conflict";
  if (error.code === DB_ERROR_CODE.notFound) return "gone";
  return toRejectedOutcome(error, mayHaveApplied);
};

const saveTodoSchedule = async (
  { draft, newEventId, revision }: SaveEventParams,
  { todoIds, isPicked = false, scheduleTodos }: TodoSchedule,
): Promise<SaveOutcome | EventSaveFailure> => {
  // 폼이 반복 칸을 숨겨 반복은 보내지 않는다(반복 일정은 하고 싶은 것과 잇지 않는다)
  const { date, start_time, end_date, title, place, memo, is_together } = toEventValues({ ...draft, repeatRule: undefined });
  // 같은 일정 id로 다시 보내면 함수가 이미 이어진 일정을 이번 값으로 고치므로 응답만 끊겼을 때 다시 보내도 된다
  const { error, mayHaveApplied } = await callWithRetry(() =>
    scheduleTodos({
      p_todo_ids: todoIds,
      p_event_id: newEventId,
      p_revision: revision,
      p_date: date,
      p_title: title,
      p_is_together: is_together,
      p_start_time: start_time ?? undefined,
      p_end_date: end_date ?? undefined,
      p_place: place ?? undefined,
      p_memo: memo ?? undefined,
      // 저장됐을 수 있는 앞선 시도의 판. 그사이 상대가 그 일정을 고쳤으면 함수가 덮어쓰지 않고 거부한다
      p_expected_revisions: draft.expectedRevisions ?? [],
    }),
  );
  if (!error) return "saved";
  // 폼에서 고른 것이면 불러와도 쓴 새 일정이 사라질 뿐이라, 다른 하고 싶은 것을 고르게 한다
  if (isPicked && error.code === DB_ERROR_CODE.todoScheduled) return toNotSentFailure(toTodoTakenMessage(draft, error));
  // 고른 것 중 하나가 지워졌어도 쓴 내용은 남기고 그것만 빼고 다시 저장하게 한다(#508). 하고 싶은 것에서 연 폼은 그 하나가 없어 그대로 지워졌다고 알린다
  if (isPicked && error.code === DB_ERROR_CODE.notFound) {
    const gone = findGoneTodos(draft, error);
    // 어느 것인지 모르면 다시 고르게 칸을 푼다
    if (gone.length === 0) return toNotSentFailure(PICKED_TODO_GONE_MESSAGE);
    // 앞선 시도가 저장됐는지 몰라 잠갔으면 그대로 둔다. 그 시도가 만든 일정에는 지워진 것을 뺀 나머지가 이어져 있어, 남은 것만 다시 보내면 그 일정을 고친다
    return { ...toNotSentFailure(toGoneTodosMessage(gone)), goneTodoIds: gone.map(({ id }) => id), isTodoLinkUncertain: draft.isTodoLinkUncertain === true };
  }
  if (error.code === DB_ERROR_CODE.todoCompleted) return isPicked ? toNotSentFailure(toTodoCompletedMessage(draft, error)) : SCHEDULED_TODO_COMPLETED_FAILURE;
  // 그사이 다른 일정이 잡혔거나, 저장됐던 내 일정을 상대가 고쳤다. 어느 쪽이든 불러오면 이미 잡힌 일정이 보인다
  if (error.code === DB_ERROR_CODE.todoScheduled || error.code === DB_ERROR_CODE.conflict) return "conflict";
  if (error.code === DB_ERROR_CODE.notFound) return "gone";
  return toRejectedOutcome(error, mayHaveApplied);
};

// 일정은 이미 저장했으므로 저장됐다고 함께 알리고, 다시 저장할 때 내 판을 허용하게 `mayHaveSaved`로 둔다
const SAVED_PREFIX = "일정은 저장했지만";
// 잇기를 보냈으므로 됐는지 모르는지를 늘 적는다(되지 않은 것이 분명하면 false라 폼이 다시 고르게 둔다)
const toLinkFailure = (message: string, flags: Partial<Omit<EventSaveFailure, "message">> = {}): EventSaveFailure => ({
  ...toNotSentFailure(`${SAVED_PREFIX} ${message}`),
  mayHaveSaved: true,
  isTodoLinkUncertain: false,
  ...flags,
});

const saveTodoLink = async ({ eventId, draft, todoIds }: { eventId: string; draft: EventDraft; todoIds: string[] }, { expectedTodoIds, setEventTodos }: TodoLink): Promise<EventSaveFailure | undefined> => {
  // 바라는 연결이 이미 되어 있으면 함수가 성공으로 끝나므로 응답만 끊겼을 때 다시 보내도 된다
  const { error, mayHaveApplied } = await callWithRetry(() =>
    setEventTodos({ p_event_id: eventId, p_todo_ids: todoIds, p_expected_todo_ids: expectedTodoIds }),
  );
  if (!error) return undefined;
  if (error.code === DB_ERROR_CODE.conflict) return toLinkFailure("그사이 하고 싶은 것 연결이 바뀌었어요. 불러와 확인해 주세요.", { hasConflict: true });
  if (error.code === DB_ERROR_CODE.todoScheduled) return toLinkFailure(toTodoTakenMessage(draft, error));
  if (error.code === DB_ERROR_CODE.notFound) {
    const gone = findGoneTodos(draft, error);
    if (gone.length > 0) return toLinkFailure(toGoneTodosMessage(gone), { goneTodoIds: gone.map(({ id }) => id) });
    if (error.hint) return toLinkFailure(PICKED_TODO_GONE_MESSAGE);
    // hint가 없으면 하고 싶은 것이 아니라 일정이 그사이 지워졌다(#508). 돌아가도 고칠 일정이 없다
    return { ...toNotSentFailure(MESSAGES.goneMessage), isGone: true, isTodoLinkUncertain: false };
  }
  if (error.code === DB_ERROR_CODE.todoCompleted) return toLinkFailure(toTodoCompletedMessage(draft, error));
  if (toRejectedOutcome(error, mayHaveApplied) === "uncertain") return toLinkFailure("하고 싶은 것과 이었는지 확인하지 못했어요. 다시 저장해도 돼요.", { isTodoLinkUncertain: true });
  return toLinkFailure("하고 싶은 것과 잇지 못했어요. 다시 저장해 주세요.");
};

const saveRow = ({ events, draft, eventId, newEventId, revision }: SaveEventParams): Promise<SaveOutcome> =>
  saveRowAtRevision({
    table: events,
    rowId: eventId,
    newRowId: newEventId,
    values: toEventValues(draft),
    expectedRevisions: draft.expectedRevisions,
    revision,
  });

/**
 * 일정을 저장한다. 새 일정을 만들거나(하고 싶은 것에 이어 만들 수도 있다), 일정 전체를 고치거나, 반복 중 하루만 고친다.
 * 응답만 끊기면 한 번 더 보낸다. 새 일정은 `newEventId`로 만들어 다시 보내도 하나만 생긴다.
 * 화면을 연 뒤 상대가 고쳤으면(판 번호가 `draft.expectedRevisions`에 없으면) 저장하지 않고 `hasConflict`로 알린다.
 *
 * @returns 실패하면 화면에 보여 줄 내용, 성공하면 undefined
 * @example
 * const failure = await saveEvent({
 *   events: supabase.from("events"), detachOccurrence: (args) => supabase.rpc("detach_event_occurrence", args),
 *   draft, eventId, occurrenceDate, newEventId: draft.newEventId ?? crypto.randomUUID(), revision: crypto.randomUUID(),
 * })
 */
export const saveEvent = async (params: SaveEventParams): Promise<EventSaveFailure | undefined> => {
  const { draft, eventId, occurrenceDate, todoSchedule, todoLink } = params;
  if (!eventId && todoSchedule) {
    const result = await saveTodoSchedule(params, todoSchedule);
    // 다시 고르게 하는 실패는 잠금을 스스로 정한다(정하지 않았으면 푼다)
    if (typeof result !== "string") return { isTodoLinkUncertain: false, ...result };
    const failure = toSaveFailure(result, TODO_SCHEDULE_MESSAGES);
    // 만들며 이었는지 모르면 같은 하고 싶은 것으로만 다시 보내야 같은 일정 id로 확실히 끝난다
    return failure && { ...failure, isTodoLinkUncertain: result === "uncertain" };
  }
  if (eventId && occurrenceDate && draft.scope === "occurrence") {
    const outcome = await saveOccurrence({ ...params, eventId, occurrenceDate });
    return toSaveFailure(outcome, { ...MESSAGES, goneMessage: OCCURRENCE_GONE_MESSAGE });
  }
  const outcome = await saveRow(params);
  const failure = toSaveFailure(outcome, MESSAGES);
  // 새 일정이 저장됐는지 모르면 고르기 칸을 잠근다(#508). 하고 싶은 것 없이 생겼을 수 있는 일정에 골라 다시 보내면
  // schedule_todos가 이어진 것이 달라 거부하므로, 같은 값으로 다시 저장해 끝낸 뒤 고치기에서 잇게 한다
  if (!eventId && outcome === "uncertain") return failure && { ...failure, isTodoLinkUncertain: true };
  // 일정을 고친 뒤에 연결을 바꾼다. 일정을 고치지 못했으면(상대가 고침 등) 연결도 그대로 둔다
  const todoIds = toTodoIds(draft.linkedTodos);
  if (failure || !eventId || !todoLink || isSameTodoIds(todoIds, todoLink.expectedTodoIds)) return failure;
  return saveTodoLink({ eventId, draft, todoIds }, todoLink);
};

/** 지우지 못한 이유. 오류 문구에 넣는다 */
interface DeleteError {
  message: string;
}

/**
 * 일정을 지우고, 지웠는지 다시 읽을 수 있는 표. Supabase의 `createClient().from("events")`가 이 모양이다. 테스트는 같은 모양의 가짜를 넘긴다.
 *
 * @example const events: DeletableEvents = supabase.from("events");
 */
export interface DeletableEvents {
  delete: () => { eq: (column: "id", value: string) => PromiseLike<{ error: DeleteError | null }> };
  select: (columns: "id") => {
    eq: (column: "id", value: string) => { maybeSingle: () => PromiseLike<{ data: unknown; error: SaveErrorCode | null }> };
  };
}

/**
 * 반복 중 건너뛸 날을 적는 표. Supabase의 `createClient().from("event_exceptions")`가 이 모양이다.
 *
 * @example const exceptions: EventExceptions = supabase.from("event_exceptions");
 */
export interface EventExceptions {
  upsert: (row: { event_id: string; date: string }, options: { ignoreDuplicates: true }) => PromiseLike<{ error: DeleteError | null }>;
}

interface DeleteEventParams {
  /** `supabase.from("events")` */
  events: DeletableEvents;
  /** `supabase.from("event_exceptions")` */
  exceptions: EventExceptions;
  eventId: string;
  /** 반복 중 그날만 건너뛸 날. 없으면 일정을 지운다 */
  occurrenceDate?: string;
}

/**
 * 일정을 지운다. `occurrenceDate`를 주면 반복 중 그날만 건너뛰고, 없으면 일정을 지운다(반복이면 따로 고친 날까지 함께).
 * 이미 지워졌으면 지운 것으로 본다.
 *
 * @throws {Error} 지우지 못했을 때
 * @example await deleteEvent({ events: supabase.from("events"), exceptions: supabase.from("event_exceptions"), eventId, occurrenceDate: "2026-11-13" })
 */
export const deleteEvent = async ({ events, exceptions, eventId, occurrenceDate }: DeleteEventParams): Promise<void> => {
  if (!occurrenceDate) {
    const { error } = await events.delete().eq("id", eventId);
    if (error) throw new Error(`일정을 지우지 못했습니다: ${error.message}`, { cause: error });
    return;
  }
  const { error } = await exceptions.upsert({ event_id: eventId, date: occurrenceDate }, { ignoreDuplicates: true });
  if (!error) return;

  // 반복 일정이 지워졌어도 정책이나 외래 키에 걸린다. 권한 실패와 구분하려고 일정이 정말 없는지 다시 읽는다
  const { data, error: readError } = await events.select("id").eq("id", eventId).maybeSingle();
  if (!readError && !data) return;
  throw new Error(`그날 일정을 지우지 못했습니다: ${error.message}`, { cause: error });
};
