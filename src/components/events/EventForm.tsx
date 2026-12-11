"use client";

import { useState, type ClipboardEvent, type ReactElement, type SubmitEvent } from "react";
import { AuthorTag } from "@/components/AuthorTag";
import { FormFooter } from "@/components/FormFooter";
import { TodoIcon } from "@/components/icons";
import { DateField, TextAreaField, TextField } from "@/components/FormField";
import { PageShell } from "@/components/PageShell";
import { ReloadLatestButton } from "@/components/ReloadLatestButton";
import { SaveButton } from "@/components/SaveButton";
import { ScreenHeader } from "@/components/ScreenHeader";
import { toCalendarHref } from "@/lib/calendar/month";
import { changeDraftScope, type ScopeValues } from "@/lib/events/edit-scope";
import {
  orderLinkedTodos,
  EVENT_MEMO_MAX_LENGTH,
  EVENT_PLACE_MAX_LENGTH,
  EVENT_TITLE_MAX_LENGTH,
  validateEventDraft,
  type EventDraft,
  type EventDraftErrors,
  type EventEditScope,
  type LinkedTodo,
  toTodoIds,
  toWrittenFields,
} from "@/lib/events/form";
import type { EventRecordLink } from "@/lib/events/record-link";
import { showInvalidFields } from "@/lib/focus-invalid-field";
import { clearErrors, clearFieldError, countChars, isResolvedFieldNotice, isSameFormValue, preventEnterSubmit, toOneLineText } from "@/lib/form";
import { useLeavableSave, type FailedSave } from "@/lib/navigation/use-leavable-save";
import { TODOS_PATH } from "@/lib/todos/list";
import { toTodoEditHref } from "@/lib/todos/schedule";
import { EventKindField, EventScopeField } from "./event-form/EventChoiceFields";
import { EventFormActions } from "./event-form/EventFormActions";
import { EventSpanFields, type EventTextField } from "./event-form/EventSpanFields";
import { EventTodoField } from "./event-form/EventTodoField";
import { useEventSave } from "./event-form/use-event-save";

const failedSaves = new Map<string, FailedSave<EventDraft>>();

interface EventFormProps {
  initialDraft: EventDraft;
  /** 고칠 일정의 id. 없으면 새 일정을 만든다 */
  eventId?: string;
  /** 고칠 일정의 작성자 닉네임. 있으면 제목 옆에 작성자 이름표를 그린다 */
  authorNickname?: string;
  /** 함께 일정이 아닐 때 선택지에 쓰는 닉네임. 새 일정은 현재 사용자, 고칠 일정은 그 작성자다 */
  ownerNickname: string;
  /** 반복 일정의 어느 날을 눌렀는지. 있으면 "이 날만 / 전체"를 고른다 */
  occurrence?: { date: string; startDate: string };
  /** 기간 일정의 어느 날을 눌렀는지. 돌아갈 때 그날을 고른다 */
  viewedDate?: string | undefined;
  /** 반복 중 하루만 고쳐 따로 나온 일정인지. 다시 반복으로 바꾸지 않는다 */
  isDetached?: boolean;
  /** 고치는 날에 남긴 기록으로 가거나 그날로 기록을 남기는 버튼(#227). 없으면 버튼을 그리지 않는다 */
  recordLink?: EventRecordLink | undefined;
  /** 새 일정을 이 하고 싶은 것에 이어 만든다(#471). 반복 칸을 숨기고, 저장하면 하고 싶은 것 목록으로 돌아간다 */
  todo?: { id: string; content: string } | undefined;
  /** 폼에서 고를 수 있는 하고 싶은 것(#472). 아직 일정이 없고 완료하지 않은 것, 목록 순서 */
  linkableTodos?: LinkedTodo[];
  /** 하고 싶은 것 목록에서 골라 연 새 일정인지(#495). 고른 것은 `initialDraft.linkedTodos`로 미리 잇고, 뒤로 가거나 저장하면 목록으로 돌아간다 */
  returnsToTodos?: boolean;
  /** 폼을 열 때부터 저장 버튼 위에 보일 안내(고른 것 중 그사이 뺀 것이 있을 때 등) */
  initialNotice?: string | undefined;
}

/** 고르는 창에 보일 하고 싶은 것. 고치기 화면에서 끊은 것은 다시 고를 수 있게 맨 앞에 두고, 지금 이어 둔 것은 뺀다 */
const toTodoOptions = ({ linkableTodos, initialTodos = [], linkedTodos = [] }: { linkableTodos: LinkedTodo[]; initialTodos: LinkedTodo[] | undefined; linkedTodos: LinkedTodo[] | undefined }): LinkedTodo[] => {
  const linkableIds = new Set(linkableTodos.map(({ id }) => id));
  const linkedIds = new Set(linkedTodos.map(({ id }) => id));
  return [...initialTodos.filter(({ id }) => !linkableIds.has(id)), ...linkableTodos].filter(({ id }) => !linkedIds.has(id));
};

/** 공유 캘린더 일정 추가·수정 폼 */
export const EventForm = ({
  initialDraft,
  eventId,
  authorNickname,
  ownerNickname,
  occurrence,
  viewedDate,
  isDetached = false,
  recordLink,
  todo,
  linkableTodos = [],
  returnsToTodos = false,
  initialNotice,
}: EventFormProps): ReactElement => {
  // 캘린더에서 고른 날마다 다른 폼이다. 다른 날의 실패한 내용이 채워지지 않게 날짜까지 구분한다. 하고 싶은 것에서 연 폼은 그 하고 싶은 것(고른 것 전부)으로 구분한다
  const newFormKey = returnsToTodos ? `pick:${toTodoIds(initialDraft.linkedTodos).join(",")}` : `new:${initialDraft.date}`;
  const formKey = `event:${eventId ? `${eventId}:${occurrence?.date ?? ""}` : todo ? `todo:${todo.id}` : newFormKey}`;
  const { failedSave, ...leavableSave } = useLeavableSave({ formKey, subject: "일정을", failedSaves });
  const [draft, setDraft] = useState(failedSave?.draft ?? initialDraft);
  // 쓴 내용이 있는지 견줄 처음 내용. 상대가 고쳐 화면을 새로 받아도 폼은 처음 내용 그대로라 이 값과 견준다
  const [baseDraft, setBaseDraft] = useState(initialDraft);
  const [errors, setErrors] = useState<EventDraftErrors>({});
  // 범위를 바꿨다 돌아와도 고쳐 둔 날짜·함께 여부를 잃지 않게 범위마다 남긴다(#533)
  const [scopeValues, setScopeValues] = useState<ScopeValues>({});
  const [notice, setNotice] = useState(failedSave?.message ?? initialNotice);
  // 칸 오류를 모두 고치면 저장을 다시 누르기 전이라도 안내를 지운다. 효과로 지우면 한 번 더 그려지므로 그리는 중에 맞춘다
  if (isResolvedFieldNotice(notice, errors)) setNotice(undefined);
  // 캘린더로 돌아가면 일정 날짜가 속한 달을 열고 그날을 고른다
  const backDate = viewedDate ?? initialDraft.date;
  const backHref = todo ? toTodoEditHref(todo.id) : returnsToTodos ? TODOS_PATH : toCalendarHref({ date: backDate });
  const { isSaving, save } = useEventSave({
    initialDraft,
    eventId,
    pendingAuthorNickname: eventId ? authorNickname : ownerNickname,
    occurrence,
    viewedDate,
    backDate,
    todoId: todo?.id,
    returnsToTodos,
    setDraft,
    setNotice,
    leavableSave,
  });
  // 저장하는 동안은 나가도 저장을 이어 가고 결과를 알리므로 묻지 않는다(#104)
  const shouldConfirmLeave = !isSameFormValue(toWrittenFields(draft), toWrittenFields(baseDraft)) && !isSaving;
  const isOccurrenceScope = draft.scope === "occurrence";
  const dateLabel = draft.endDate === undefined ? "날짜" : "시작 날짜";
  const deleteOccurrenceDate = isOccurrenceScope ? occurrence?.date : undefined;
  const todoOptions = toTodoOptions({ linkableTodos, initialTodos: initialDraft.linkedTodos, linkedTodos: draft.linkedTodos });
  // 하고 싶은 것에서 연 폼은 이미 그 하고 싶은 것에 잇는다. 반복 일정은 잇지 않는다(#471). 고를 것도 이어진 것도 없으면 칸을 두지 않는다
  const canPickTodo = !todo && !isOccurrenceScope && !draft.repeatRule && (draft.linkedTodos !== undefined || todoOptions.length > 0);

  const updateField = (field: EventTextField, value: string) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => clearFieldError(current, field));
  };

  // 줄 바꿈이 든 글을 붙여 넣으면 한 줄로 바꿔 커서 자리에 넣는다. 값만 바꿔 다시 그리면 커서가 글 끝으로 간다(#602)
  const handleTitlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = event.clipboardData.getData("text/plain");
    const oneLine = toOneLineText(pasted);
    if (oneLine === pasted) return;
    event.preventDefault();
    const field = event.currentTarget;
    field.setRangeText(oneLine, field.selectionStart, field.selectionEnd, "end");
    updateField("title", field.value);
  };

  const changeScope = (scope: EventEditScope) => {
    if (!occurrence) return;
    const changed = changeDraftScope({ draft, scope, occurrence, isTogether: initialDraft.isTogether, scopeValues });
    setDraft(changed.draft);
    setScopeValues(changed.scopeValues);
    setErrors((current) => clearErrors(current, ["date", "repeatUntil", "endDate"]));
  };

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) return;
    if (showInvalidFields({ form: event.currentTarget, errors: validateEventDraft(draft), setErrors, setNotice })) return;
    await save({
      draft,
      reset: () => {
        setDraft(initialDraft);
        setBaseDraft(initialDraft);
        setScopeValues({});
      },
    });
  };

  return (
    <PageShell
      bottomSpace="sm"
      className="px-4"
      header={
        <ScreenHeader
          back={{ href: backHref, shouldConfirmLeave }}
          title={eventId ? "일정 고치기" : "일정 추가"}
          titleAddon={authorNickname && <AuthorTag nickname={authorNickname} className="ml-2" />}
          actions={
            eventId && (
              <EventFormActions
                eventId={eventId}
                formKey={formKey}
                initialDraft={initialDraft}
                deleteOccurrenceDate={deleteOccurrenceDate}
                backDate={backDate}
                recordLink={recordLink}
              />
            )
          }
        />
      }
    >
      {/* 칸이 많아 간격을 좁혀야 메모 4줄이 15 Pro 화면에 들어온다. 남은 높이는 메모 칸이 채워 기기마다 저장 버튼이 같은 자리에 온다(#57) */}
      <form onSubmit={handleSubmit} noValidate className="mt-3 flex flex-1 flex-col gap-4">
        {todo && (
          <p className="flex items-center gap-2.5 rounded-[10px] border border-line bg-surface px-3 py-2.5 text-[13px] text-ink-sub">
            <TodoIcon className="size-5 shrink-0" />
            <span className="min-w-0 break-words">
              하고 싶은 것 <strong className="font-normal text-ink">{todo.content}</strong>에 이어요
            </span>
          </p>
        )}

        {occurrence && <EventScopeField scope={draft.scope} isDisabled={isSaving} onChange={changeScope} />}

        {/* 긴 제목도 잘리지 않게 글만큼 늘어나는 칸이다. 일정 제목은 한 줄 글이라 Enter는 키보드만 닫고(#595), 붙여 넣은 줄 바꿈은 띄어쓰기로 바꾼다(#602) */}
        <TextAreaField
          id="event-title"
          label="제목"
          aside={
            <span id="event-title-count" className="font-display text-[12px] tracking-[1px] text-ink-sub">
              {countChars(draft.title.trim())}/{EVENT_TITLE_MAX_LENGTH}
            </span>
          }
          describedBy="event-title-count"
          shouldFitContent
          // 글에 맞추는 CSS(field-sizing)를 모르는 브라우저에서도 한 줄 높이로 시작한다
          rows={1}
          value={draft.title}
          placeholder="무엇을 하나요?"
          maxLength={EVENT_TITLE_MAX_LENGTH * 2}
          enterKeyHint="done"
          onKeyDown={preventEnterSubmit}
          onPaste={handleTitlePaste}
          disabled={isSaving}
          error={errors.title}
          onChange={(value) => updateField("title", toOneLineText(value))}
        />

        <EventKindField
          ownerNickname={ownerNickname}
          isTogether={draft.isTogether}
          // 함께 여부는 반복 전체에 하나다
          isDisabled={isSaving || isOccurrenceScope}
          onChange={(isTogether) => setDraft((current) => ({ ...current, isTogether }))}
        />

        <DateField
          id="event-date"
          label={dateLabel}
          value={draft.date}
          isDisabled={isSaving}
          error={errors.date}
          onChange={(date) => updateField("date", date)}
        />

        <EventSpanFields
          draft={draft}
          errors={errors}
          isDisabled={isSaving}
          // 이 날만 고칠 때와 따로 나온 일정은 반복과 기간을 바꾸지 않는다
          canEditSpan={!isOccurrenceScope && !isDetached}
          // 하고 싶은 것과 이어진 일정은 반복하지 않는다(#471). 폼에서 끊어도 저장 전에는 이어진 채라 열 때 이어져 있었으면 그대로 숨긴다
          canRepeat={!todo && !draft.linkedTodos && !initialDraft.linkedTodos}
          setDraft={setDraft}
          setErrors={setErrors}
          onFieldChange={updateField}
        />

        <TextField
          id="event-place"
          label="장소"
          hint="선택"
          value={draft.place}
          maxLength={EVENT_PLACE_MAX_LENGTH * 2}
          enterKeyHint="done"
          onKeyDown={preventEnterSubmit}
          disabled={isSaving}
          error={errors.place}
          onChange={(value) => updateField("place", value)}
        />

        {canPickTodo && (
          <EventTodoField
            linkedTodos={draft.linkedTodos ?? []}
            options={todoOptions}
            isDisabled={isSaving}
            isLocked={draft.isTodoLinkUncertain === true}
            // 모두 끊으면 처음(이어진 것 없음)과 같게 칸을 비운다. 빈 배열로 두면 쓴 내용이 있다고 보고 떠날 때 묻는다
            onChange={(linkedTodos) =>
              setDraft((current) => ({ ...current, linkedTodos: linkedTodos.length > 0 ? orderLinkedTodos(linkedTodos, initialDraft.linkedTodos) : undefined }))
            }
          />
        )}

        <TextAreaField
          id="event-memo"
          label="메모"
          hint="선택"
          aside={
            <span id="event-memo-count" className="font-display text-[12px] tracking-[1px] text-ink-sub">
              {countChars(draft.memo.trim()).toLocaleString("ko-KR")}/{EVENT_MEMO_MAX_LENGTH.toLocaleString("ko-KR")}
            </span>
          }
          describedBy="event-memo-count"
          value={draft.memo}
          rows={4}
          maxLength={EVENT_MEMO_MAX_LENGTH * 2}
          disabled={isSaving}
          error={errors.memo}
          onChange={(value) => updateField("memo", value)}
          className="grow"
        />

        <FormFooter notice={notice}>
          {draft.hasConflict ? <ReloadLatestButton /> : <SaveButton isDisabled={isSaving}>{isSaving ? "저장 중…" : "저장"}</SaveButton>}
        </FormFooter>
      </form>
    </PageShell>
  );
};
