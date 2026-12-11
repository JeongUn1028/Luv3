import { describe, expect, it, vi } from "vitest";
import { clearError, clearErrors, clearFieldError, countChars, countGraphemes, findTooLongMessage, FIX_FIELDS_NOTICE, isIsoDate, isResolvedFieldNotice, isSameFormValue, preventEnterSubmit, toOneLineText, toPeriodEndDate } from "@/lib/form";

describe("countChars", () => {
  it("DB(char_length)처럼 이모지 하나를 한 글자로 센다", () => {
    expect(countChars("가나")).toBe(2);
    expect(countChars("😀")).toBe(1);
  });
});

describe("countGraphemes", () => {
  it("화면에 보이는 글자 단위로 센다", () => {
    expect(countGraphemes("")).toBe(0);
    expect(countGraphemes("가나")).toBe(2);
    expect(countGraphemes("😀")).toBe(1);
    expect(countGraphemes("👨‍👩‍👧‍👦")).toBe(1);
    expect(countGraphemes("🇰🇷")).toBe(1);
  });
});

describe("isIsoDate", () => {
  it("YYYY-MM-DD 형식의 실제 날짜면 참이다", () => {
    expect(isIsoDate("2026-11-02")).toBe(true);
    expect(isIsoDate("2028-02-29")).toBe(true);
  });

  it("형식이 틀리거나 달력에 없는 날이면 거짓이다", () => {
    expect(isIsoDate("")).toBe(false);
    expect(isIsoDate("2026-1-2")).toBe(false);
    expect(isIsoDate("2026-02-31")).toBe(false);
    expect(isIsoDate("2026-02-29")).toBe(false);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("2026-11-00")).toBe(false);
  });
});

describe("clearErrors", () => {
  it("여러 칸의 에러를 한 번에 지운다", () => {
    const errors: Partial<Record<string, string>> = { "group:g1": "위치를 골라야 저장할 수 있어요.", "caption:g1": "한마디는 100자까지 적을 수 있어요.", title: "제목을 적어 주세요." };
    expect(clearErrors(errors, ["group:g1", "caption:g1", "placeName:g1"])).toEqual({ title: "제목을 적어 주세요." });
  });

  it("지울 에러가 없으면 같은 객체를 돌려준다", () => {
    const errors: Partial<Record<string, string>> = { title: "제목을 적어 주세요." };
    expect(clearErrors(errors, ["memo"])).toBe(errors);
  });
});

describe("clearError", () => {
  it("고친 칸의 에러만 지우고 나머지 에러는 남긴다", () => {
    const errors = { title: "제목을 적어 주세요.", date: "날짜를 골라 주세요.", "caption:p1": "한마디는 100자까지 적을 수 있어요." };
    expect(clearError(errors, "title")).toEqual({ date: "날짜를 골라 주세요.", "caption:p1": "한마디는 100자까지 적을 수 있어요." });
    expect(clearError(errors, "caption:p1")).toEqual({ title: "제목을 적어 주세요.", date: "날짜를 골라 주세요." });
  });

  it("지울 에러가 없으면 같은 객체를 돌려준다(불필요한 다시 그리기 방지)", () => {
    const errors: Partial<Record<"title" | "memo", string>> = { title: "제목을 적어 주세요." };
    expect(clearError(errors, "memo")).toBe(errors);
  });
});

describe("clearFieldError", () => {
  it("시작 날짜를 고치면 끝 날짜 에러도 함께 지운다(시작 날짜에 따라 달라진다)", () => {
    const errors = { date: "날짜를 골라 주세요.", endDate: "끝 날짜는 시작 날짜보다 뒤여야 해요.", title: "제목을 적어 주세요." };

    expect(clearFieldError(errors, "date")).toEqual({ title: "제목을 적어 주세요." });
  });

  it("다른 칸을 고치면 그 칸의 에러만 지운다", () => {
    const errors = { endDate: "끝 날짜를 골라 주세요.", title: "제목을 적어 주세요." };

    expect(clearFieldError(errors, "title")).toEqual({ endDate: "끝 날짜를 골라 주세요." });
  });
});

describe("toPeriodEndDate", () => {
  it("기간을 켜면 아직 고르지 않은 빈 끝 날짜, 끄면 하루짜리다", () => {
    expect(toPeriodEndDate(true)).toBe("");
    expect(toPeriodEndDate(false)).toBeUndefined();
  });
});

describe("isResolvedFieldNotice", () => {
  it("칸 오류가 남아 있으면 칸 오류 안내를 지우지 않는다", () => {
    expect(isResolvedFieldNotice(FIX_FIELDS_NOTICE, { title: "제목을 적어 주세요." })).toBe(false);
  });

  it("칸 오류를 모두 고치면 칸 오류 안내를 지운다", () => {
    expect(isResolvedFieldNotice(FIX_FIELDS_NOTICE, {})).toBe(true);
  });

  it("저장 실패 같은 다른 안내는 칸 오류가 없어도 지우지 않는다", () => {
    expect(isResolvedFieldNotice("저장하지 못했어요.", {})).toBe(false);
    expect(isResolvedFieldNotice(undefined, {})).toBe(false);
  });
});

describe("isSameFormValue", () => {
  it("글자·참거짓·배열·객체를 안까지 견줘 모두 같으면 같다고 본다", () => {
    const value = { title: "산책", isAllDay: false, tags: ["카페"], repeatRule: { freq: "weekly", interval: 1 } };

    expect(isSameFormValue(value, { ...value, tags: ["카페"], repeatRule: { freq: "weekly", interval: 1 } })).toBe(true);
    expect(isSameFormValue(value, { ...value, tags: ["카페", "산책"] })).toBe(false);
    expect(isSameFormValue(value, { ...value, repeatRule: { freq: "weekly", interval: 2 } })).toBe(false);
  });

  // 폼은 칸을 펼쳐 고치므로 처음 객체와 칸 순서가 다를 수 있다
  it("칸 순서만 다르거나 값이 undefined인 칸이 없는 칸이면 같다고 본다", () => {
    expect(isSameFormValue({ a: "1", b: undefined }, { a: "1" })).toBe(true);
    expect(isSameFormValue({ b: "2", a: "1" }, { a: "1", b: "2" })).toBe(true);
    expect(isSameFormValue({ a: undefined }, { a: "" })).toBe(false);
  });

  it("배열과 객체를 견주거나 배열 순서가 다르면 다르다고 본다", () => {
    expect(isSameFormValue([], {})).toBe(false);
    expect(isSameFormValue(["a", "b"], ["b", "a"])).toBe(false);
  });
});

describe("findTooLongMessage", () => {
  it("제한 글자 수까지는 문구가 없다", () => {
    expect(findTooLongMessage({ text: "가".repeat(100), max: 100, subject: "제목은" })).toBeUndefined();
  });

  // 문구의 숫자를 제한 값에서 만들어, 제한을 바꾸면 안내도 함께 바뀐다(#357)
  it("넘으면 제한 값을 천 단위 쉼표와 함께 적은 문구를 돌려준다", () => {
    expect(findTooLongMessage({ text: "가".repeat(10_001), max: 10_000, subject: "정리 글은" })).toBe("정리 글은 10,000자까지 적을 수 있어요.");
  });

  it("이모지 하나를 한 글자로 센다", () => {
    expect(findTooLongMessage({ text: "😀".repeat(30), max: 30, subject: "장소 이름은" })).toBeUndefined();
  });

  it("주어가 없으면 숫자부터 알린다", () => {
    expect(findTooLongMessage({ text: "가".repeat(101), max: 100 })).toBe("100자까지 적을 수 있어요.");
  });
});

describe("preventEnterSubmit", () => {
  /** 칸에서 누른 키. 막았는지와 초점을 뺐는지를 센다 */
  const pressKey = (key: string, isComposing = false) => {
    const preventDefault = vi.fn();
    const blur = vi.fn();
    preventEnterSubmit({ key, nativeEvent: { isComposing }, preventDefault, currentTarget: { blur } });
    return { preventDefault, blur };
  };

  it("Enter를 누르면 폼 저장을 막고 칸에서 초점을 빼 키보드를 닫는다", () => {
    // Act
    const { preventDefault, blur } = pressKey("Enter");

    // Assert
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(blur).toHaveBeenCalledOnce();
  });

  it("받침을 쓰는 중에 Enter를 누르면 저장만 막고 초점은 그대로 둔다", () => {
    // Act
    const { preventDefault, blur } = pressKey("Enter", true);

    // Assert
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(blur).not.toHaveBeenCalled();
  });

  it("Enter가 아닌 키를 누르면 아무것도 막지 않는다", () => {
    // Act
    const { preventDefault, blur } = pressKey("a");

    // Assert
    expect(preventDefault).not.toHaveBeenCalled();
    expect(blur).not.toHaveBeenCalled();
  });
});

describe("toOneLineText", () => {
  it("줄 바꿈이 있으면 띄어쓰기 하나로 바꾸고 줄 앞뒤 공백도 함께 줄인다", () => {
    // Arrange
    const text = "제주 여행\n  해안도로 자전거  \n\n우도";

    // Act
    const oneLine = toOneLineText(text);

    // Assert
    expect(oneLine).toBe("제주 여행 해안도로 자전거 우도");
  });

  it("줄 바꿈이 없으면 그대로 돌려준다", () => {
    // Arrange
    const text = "벚꽃  보기";

    // Act
    const oneLine = toOneLineText(text);

    // Assert
    expect(oneLine).toBe("벚꽃  보기");
  });

  it("CR이나 줄·문단 구분 문자로 나뉜 줄도 한 줄로 만든다", () => {
    // Arrange: 클립보드에 따라 줄 바꿈이 이 문자들로 올 수 있다
    const text = "제주\r우도\u2028성산\u2029한라";

    // Act
    const oneLine = toOneLineText(text);

    // Assert
    expect(oneLine).toBe("제주 우도 성산 한라");
  });
});
