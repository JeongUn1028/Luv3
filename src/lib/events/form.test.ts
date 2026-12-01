import { describe, expect, it } from "vitest";
import {
  getMinDateAfterStart,
  isSameTodoIds,
  orderLinkedTodos,
  removeGoneTodos,
  createEmptyEventDraft,
  toEditableEvent,
  toEventDraft,
  toEventValues,
  toTodoIds,
  validateEventDraft,
  type EventDraft,
} from "./form";

const draft = (overrides: Partial<EventDraft> = {}): EventDraft => ({
  ...createEmptyEventDraft("2026-11-14"),
  title: "전시 보기",
  ...overrides,
});

describe("getMinDateAfterStart", () => {
  it("시작하는 날의 다음 날이다", () => {
    expect(getMinDateAfterStart("2026-11-30")).toBe("2026-12-01");
  });

  it("시작하는 날이 비었거나 틀리면 제한을 두지 않는다", () => {
    expect(getMinDateAfterStart("")).toBeUndefined();
    expect(getMinDateAfterStart("2026-02-31")).toBeUndefined();
  });
});

describe("validateEventDraft", () => {
  it("필수 값이 맞으면 에러가 없다(지난 날·앞으로의 날 모두 된다)", () => {
    expect(validateEventDraft(draft())).toEqual({});
    expect(validateEventDraft(draft({ date: "2020-01-01" }))).toEqual({});
  });

  it("제목이 비었거나 글자 수를 넘으면 알려 준다", () => {
    expect(validateEventDraft(draft({ title: "  " })).title).toBe("제목을 적어 주세요.");
    const errors = validateEventDraft(
      draft({ title: "가".repeat(101), place: "가".repeat(101), memo: "가".repeat(2001) }),
    );
    expect(errors).toEqual({
      title: "제목은 100자까지 적을 수 있어요.",
      place: "장소는 100자까지 적을 수 있어요.",
      memo: "메모는 2,000자까지 적을 수 있어요.",
    });
  });

  it("종일이 아니면 시간을 골라야 한다", () => {
    expect(validateEventDraft(draft({ isAllDay: false, startTime: "" })).startTime).toBe("시간을 골라 주세요.");
    expect(validateEventDraft(draft({ isAllDay: false, startTime: "19:30" }))).toEqual({});
  });

  it("날짜가 없으면 알려 준다", () => {
    expect(validateEventDraft(draft({ date: "" })).date).toBe("날짜를 골라 주세요.");
    expect(validateEventDraft(draft({ date: "2026-02-31" })).date).toBe("날짜를 골라 주세요.");
  });

  it("끝나는 날은 비워 둘 수 있고, 적으면 시작하는 날 뒤여야 한다", () => {
    const message = "끝나는 날은 시작하는 날 뒤로 골라 주세요.";
    expect(validateEventDraft(draft({ repeatRule: "weekly" }))).toEqual({});
    expect(validateEventDraft(draft({ repeatRule: "weekly", repeatUntil: "2026-11-15" }))).toEqual({});
    expect(validateEventDraft(draft({ repeatRule: "weekly", repeatUntil: "2026-11-14" })).repeatUntil).toBe(message);
    expect(validateEventDraft(draft({ repeatRule: "weekly", repeatUntil: "2026-11-13" })).repeatUntil).toBe(message);
  });

  it("끝나는 날이 틀린 날짜면 다시 고르게 한다", () => {
    expect(validateEventDraft(draft({ repeatRule: "weekly", repeatUntil: "2026-02-31" })).repeatUntil).toBe("끝나는 날을 다시 골라 주세요.");
  });

  it("이 날만 고치거나 반복하지 않으면 끝나는 날을 보지 않는다", () => {
    expect(validateEventDraft(draft({ scope: "occurrence", repeatRule: "weekly", repeatUntil: "2026-11-01" }))).toEqual({});
    expect(validateEventDraft(draft({ repeatUntil: "2026-11-01" }))).toEqual({});
  });

  it("끝 날짜는 시작 날짜보다 뒤여야 한다", () => {
    const message = "끝 날짜는 시작 날짜보다 뒤여야 해요.";
    expect(validateEventDraft(draft({ endDate: "2026-11-15" }))).toEqual({});
    expect(validateEventDraft(draft({ endDate: "2026-11-14" })).endDate).toBe(message);
    expect(validateEventDraft(draft({ endDate: "2026-11-13" })).endDate).toBe(message);
  });

  it("이 날만 고칠 때는 끝 날짜 칸이 없으므로 끝 날짜를 보지 않는다", () => {
    expect(validateEventDraft(draft({ scope: "occurrence", endDate: "" }))).toEqual({});
  });

  it("기간을 켜고 끝 날짜를 고르지 않으면 알려 준다", () => {
    expect(validateEventDraft(draft({ endDate: "" })).endDate).toBe("끝 날짜를 골라 주세요.");
    expect(validateEventDraft(draft({ endDate: "2026-02-31" })).endDate).toBe("끝 날짜를 골라 주세요.");
  });
});

describe("toEventValues", () => {
  it("저장할 값으로 바꾼다: 앞뒤 공백을 지우고, 빈 장소·메모와 종일의 시간은 null", () => {
    expect(toEventValues(draft({ title: " 전시 ", place: " ", memo: " 표 예매함 " }))).toEqual({
      date: "2026-11-14",
      start_time: null,
      title: "전시",
      place: null,
      memo: "표 예매함",
      is_together: true,
      repeat_rule: null,
      repeat_until: null,
      end_date: null,
    });
    expect(toEventValues(draft({ isAllDay: false, startTime: "19:30" })).start_time).toBe("19:30");
  });

  it("한 사람 일정을 고르면 함께 일정이 아니라고 저장한다", () => {
    expect(toEventValues(draft({ isTogether: false })).is_together).toBe(false);
  });

  it("반복 규칙과 끝나는 날을 저장하고, 끝나는 날이 비면 null로 둔다", () => {
    const repeating = toEventValues(draft({ repeatRule: "monthly", repeatUntil: "2027-01-01" }));
    expect([repeating.repeat_rule, repeating.repeat_until]).toEqual(["monthly", "2027-01-01"]);
    expect(toEventValues(draft({ repeatRule: "weekly" })).repeat_until).toBeNull();
  });

  it("반복을 끄면 입력해 둔 끝나는 날을 저장하지 않는다", () => {
    expect(toEventValues(draft({ repeatUntil: "2027-01-01" })).repeat_until).toBeNull();
  });

  it("끝 날짜를 저장하고, 기간이 아니면 null로 둔다", () => {
    expect(toEventValues(draft({ endDate: "2026-11-16" })).end_date).toBe("2026-11-16");
    expect(toEventValues(draft()).end_date).toBeNull();
  });

  it("반복 일정에는 끝 날짜를 저장하지 않는다", () => {
    expect(toEventValues(draft({ repeatRule: "weekly", endDate: "2026-11-16" })).end_date).toBeNull();
  });
});

describe("createEmptyEventDraft", () => {
  it("새 일정은 함께 일정으로 시작한다", () => {
    expect(createEmptyEventDraft("2026-11-14").isTogether).toBe(true);
  });

  it("새 일정은 반복하지 않는다", () => {
    expect(createEmptyEventDraft("2026-11-14")).toMatchObject({ scope: "all", repeatRule: undefined, repeatUntil: "" });
  });

  it("새 일정은 하루 일정으로 시작한다", () => {
    expect(createEmptyEventDraft("2026-11-14").endDate).toBeUndefined();
  });
});

describe("toEventDraft", () => {
  const noRepeat = { repeat_rule: null, repeat_until: null, end_date: null };
  const emptyRepeatDraft = { scope: "all", repeatRule: undefined, repeatUntil: "" };

  it("저장된 일정을 수정 화면 값으로 바꾼다", () => {
    expect(
      toEventDraft({ date: "2026-11-14", start_time: "19:30:00", title: "저녁", place: null, memo: null, is_together: true, ...noRepeat }),
    ).toEqual({ date: "2026-11-14", isAllDay: false, startTime: "19:30", title: "저녁", place: "", memo: "", isTogether: true, ...emptyRepeatDraft });
    expect(
      toEventDraft({ date: "2026-11-14", start_time: null, title: "전시", place: "미술관", memo: "메모", is_together: false, ...noRepeat }),
    ).toEqual({ date: "2026-11-14", isAllDay: true, startTime: "", title: "전시", place: "미술관", memo: "메모", isTogether: false, ...emptyRepeatDraft });
  });

  const repeatingRow = {
    date: "2026-11-14",
    start_time: null,
    title: "수영",
    place: null,
    memo: null,
    is_together: true,
    repeat_rule: "weekly",
    repeat_until: "2027-01-02",
    end_date: null,
  };

  it("기간 일정의 끝 날짜를 수정 화면 값으로 바꾼다", () => {
    expect(toEventDraft({ ...repeatingRow, repeat_rule: null, repeat_until: null, end_date: "2026-11-16" }).endDate).toBe("2026-11-16");
  });

  it("오는 날을 모르면 반복 전체를 고치는 값으로 바꾼다", () => {
    expect(toEventDraft(repeatingRow)).toMatchObject({
      date: "2026-11-14",
      scope: "all",
      repeatRule: "weekly",
      repeatUntil: "2027-01-02",
    });
  });

  it("오는 날을 받으면 그날만 고치는 값으로 바꾼다", () => {
    expect(toEventDraft(repeatingRow, "2026-11-28")).toMatchObject({ date: "2026-11-28", scope: "occurrence", repeatRule: "weekly" });
  });

  it("이어진 하고 싶은 것이 있으면 모두 그 순서로 시작하고, 없으면 두지 않는다(#472·#495)", () => {
    const row = { ...repeatingRow, repeat_rule: null, repeat_until: null };
    const todos = [{ id: "t1", content: "회 먹기" }, { id: "t2", content: "요트 타기" }];

    expect(toEventDraft({ ...row, todos }).linkedTodos).toEqual(todos);
    expect(toEventDraft({ ...row, todos: [] })).not.toHaveProperty("linkedTodos");
  });
});

describe("toTodoIds", () => {
  it("이은 하고 싶은 것의 id를 순서대로 돌려주고, 없으면 빈 배열이다", () => {
    expect(toTodoIds([{ id: "t1", content: "회 먹기" }, { id: "t2", content: "요트 타기" }])).toEqual(["t1", "t2"]);
    expect(toTodoIds(undefined)).toEqual([]);
  });
});

describe("orderLinkedTodos", () => {
  const [a, b, c] = [{ id: "a", content: "회 먹기" }, { id: "b", content: "요트 타기" }, { id: "c", content: "야경" }];

  it("끊었다 다시 고른 것은 처음 자리로 돌아가고, 새로 고른 것은 고른 순서대로 뒤에 둔다", () => {
    expect(orderLinkedTodos([b, c, a], [a, b])).toEqual([a, b, c]);
    expect(orderLinkedTodos([c, b], undefined)).toEqual([c, b]);
  });
});

describe("isSameTodoIds", () => {
  it("순서가 달라도 같은 하고 싶은 것들이면 같다고 본다", () => {
    expect(isSameTodoIds(["t1", "t2"], ["t2", "t1"])).toBe(true);
    expect(isSameTodoIds([], [])).toBe(true);
  });

  it("하나라도 다르거나 수가 다르면 다르다고 본다", () => {
    expect(isSameTodoIds(["t1"], ["t1", "t2"])).toBe(false);
    expect(isSameTodoIds(["t1", "t2"], ["t1", "t3"])).toBe(false);
    expect(isSameTodoIds(["t1", "t1"], ["t1", "t2"])).toBe(false);
  });
});

describe("toEditableEvent", () => {
  it("일정 행에서 작성자를 닉네임으로 바꾸고 나머지 값은 그대로 둔다", () => {
    const row = {
      id: "e1",
      date: "2026-11-14",
      start_time: null,
      title: "저녁",
      place: null,
      memo: null,
      is_together: true,
      repeat_rule: null,
      repeat_until: null,
      end_date: null,
      repeat_parent_id: null,
      revision: "r1",
      exceptions: [],
      records: [],
      todos: [],
    };
    expect(toEditableEvent({ ...row, author: { nickname: "정운" } })).toEqual({ ...row, authorNickname: "정운" });
  });

  it("작성자를 읽지 못하면 undefined로 둔다", () => {
    const row = {
      id: "e1",
      date: "2026-11-14",
      start_time: null,
      title: "저녁",
      place: null,
      memo: null,
      is_together: true,
      repeat_rule: null,
      repeat_until: null,
      end_date: null,
      repeat_parent_id: null,
      revision: "r1",
      exceptions: [],
      records: [],
      todos: [],
      author: null,
    };
    expect(toEditableEvent(row).authorNickname).toBeUndefined();
  });
});

describe("removeGoneTodos", () => {
  const first = { id: "t1", content: "회 먹기" };
  const second = { id: "t2", content: "요트 타기" };

  it("지워진 하고 싶은 것만 빼고 고른 순서는 그대로 둔다(#508)", () => {
    expect(removeGoneTodos([first, second], ["t1"])).toEqual([second]);
  });

  it("모두 지워졌으면 처음(이어진 것 없음)과 같게 비운다", () => {
    expect(removeGoneTodos([first], ["t1"])).toBeUndefined();
    expect(removeGoneTodos(undefined, ["t1"])).toBeUndefined();
  });
});
