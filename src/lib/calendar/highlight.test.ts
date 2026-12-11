import { describe, expect, it } from "vitest";
import { blendColors, getContrastRatio, parseHexColor } from "@/test-utils/contrast";
import { readSource } from "@/test-utils/source";
import {
  CALENDAR_LEGEND,
  describeDayEvents,
  getDayHighlight,
  getDayNumberClassName,
  getDayTextClassName,
  getDayTone,
  getDayToneClassName,
  getEventKinds,
  getHighlightClassNames,
  getWeekdayClassName,
  SELECTED_DAY_CELL_CLASS_NAME,
  TODAY_DOT_CLASS_NAME,
  type DayHighlight,
  type DayTone,
} from "./highlight";

const together = { isTogether: true, authorNickname: "정운" };
const personal = { isTogether: false, authorNickname: "정운" };
const partnerPersonal = { isTogether: false, authorNickname: "진아" };

describe("getDayHighlight", () => {
  it("일정도 기록도 없으면 형광펜을 칠하지 않는다", () => {
    expect(getDayHighlight({ events: [], hasRecord: false })).toBeUndefined();
  });

  it("한 사람 일정만 있으면 크림색 형광펜을 칠한다", () => {
    expect(getDayHighlight({ events: [personal, personal], hasRecord: false })).toBe("personal");
  });

  it("함께 일정이 하나라도 있으면 한 사람 일정과 겹쳐도 함께 형광펜(분홍)을 칠한다", () => {
    expect(getDayHighlight({ events: [together], hasRecord: false })).toBe("together");
    expect(getDayHighlight({ events: [personal, together], hasRecord: false })).toBe("together");
  });

  it("일정 없이 남긴 기록만 있어도 함께한 날이라 분홍 형광펜을 칠한다(#461)", () => {
    expect(getDayHighlight({ events: [], hasRecord: true })).toBe("together");
  });

  it("기록이 있는 날은 한 사람 일정과 겹쳐도 분홍 형광펜을 칠한다(#461)", () => {
    expect(getDayHighlight({ events: [personal], hasRecord: true })).toBe("together");
  });
});

describe("describeDayEvents", () => {
  it("화면 읽기 프로그램용으로 함께 일정과 작성자별 일정 수를 알려 준다", () => {
    expect(describeDayEvents([])).toEqual([]);
    expect(describeDayEvents([together, together])).toEqual(["함께 일정 2개"]);
    expect(describeDayEvents([personal, together, partnerPersonal, personal])).toEqual([
      "함께 일정 1개",
      "정운 일정 2개",
      "진아 일정 1개",
    ]);
  });

  it("작성자를 모르는 일정은 한 사람 일정으로 센다", () => {
    expect(describeDayEvents([{ isTogether: false, authorNickname: undefined }])).toEqual(["한 사람 일정 1개"]);
  });
});

describe("getEventKinds", () => {
  it("함께와 닉네임 두 종류가 각자의 형광펜과 짝을 이룬다", () => {
    const kinds = getEventKinds("정운");

    expect(kinds).toEqual([
      { isTogether: true, highlight: "together", label: "함께" },
      { isTogether: false, highlight: "personal", label: "정운" },
    ]);
    for (const { isTogether, highlight } of kinds) expect(getDayHighlight({ events: [{ isTogether }], hasRecord: false })).toBe(highlight);
  });
});

describe("CALENDAR_LEGEND", () => {
  it("분홍 띠는 함께 일정과 기록을 함께 뜻하고, 크림색 띠는 닉네임이 아니라 개인 일정이라고 쓴다(#461)", () => {
    expect(CALENDAR_LEGEND).toEqual([
      { highlight: "together", label: "함께 일정·기록" },
      { highlight: "personal", label: "개인 일정" },
    ]);
  });
});

// 기념일 테두리도 분홍이라, 형광펜 위에서는 칸 바탕색 간격으로 떼어 놓아야 서로 구별된다(#61)
describe("getDayNumberClassName", () => {
  const band = getHighlightClassNames({ highlight: "together", isCurrentMonth: true });
  const base = { isToday: false, isAnniversary: false, isSelected: false, highlightClassNames: undefined, isCurrentMonth: true, tone: undefined };

  it("표시할 것이 없으면 클래스가 없다", () => {
    expect(getDayNumberClassName(base)).toBe("");
  });

  it("형광펜 위 숫자는 형광펜 글자색을 쓴다", () => {
    expect(getDayNumberClassName({ ...base, highlightClassNames: band })).toContain(band.text);
  });

  // 오늘 원이 형광펜 띠 위에 올라가면 띠 양끝이 괄호처럼 삐져나와, 원 없이 굵은 숫자와 아래 점으로 표시한다(#609)
  it("오늘은 채운 원 없이 굵은 숫자로 표시하고 형광펜 위에서도 테두리를 두르지 않는다", () => {
    expect(getDayNumberClassName({ ...base, isToday: true })).toBe(`font-display ${TODAY_DOT_CLASS_NAME}`);
    const onBand = getDayNumberClassName({ ...base, isToday: true, highlightClassNames: band }).split(" ");
    expect(onBand).toEqual(expect.arrayContaining([band.text, "font-display", ...TODAY_DOT_CLASS_NAME.split(" ")]));
    expect(onBand.filter((className) => className.startsWith("bg-") || className.startsWith("ring-"))).toEqual([]);
  });

  it("기념일 테두리가 형광펜 위에 있으면 바탕색 간격을 두고 바깥에 그린다", () => {
    expect(getDayNumberClassName({ ...base, isAnniversary: true })).not.toContain("ring-offset-2");
    expect(getDayNumberClassName({ ...base, isAnniversary: true, highlightClassNames: band })).toContain(
      "ring-1 ring-highlight ring-offset-2 ring-offset-background",
    );
    expect(getDayNumberClassName({ ...base, isAnniversary: true, isToday: true })).toBe(`font-display ${TODAY_DOT_CLASS_NAME} ring-1 ring-highlight`);
    expect(getDayNumberClassName({ ...base, isAnniversary: true, isToday: true, highlightClassNames: band })).toContain(
      "ring-1 ring-highlight ring-offset-2 ring-offset-background",
    );
  });

  // 점과 기념일 테두리가 둘 다 분홍이라 붙어 있으면 테두리에 달린 혹처럼 보인다(#609). Tailwind 간격 한 칸은 4px다
  it("오늘 점은 형광펜 위 기념일 테두리 바깥에서 2px 이상 떨어진다", () => {
    const classNames = getDayNumberClassName({ ...base, isToday: true, isAnniversary: true, highlightClassNames: band }).split(" ");
    const readNumber = (pattern: RegExp) => {
      const value = classNames.map((className) => pattern.exec(className)?.[1]).find((match) => match !== undefined);
      if (value === undefined) throw new Error(`클래스를 읽지 못했습니다: ${pattern}`);
      return Number(value);
    };
    const ringReach = readNumber(/^ring-offset-(\d+)$/) + readNumber(/^ring-(\d+)$/);
    const dotGap = readNumber(/^after:mt-(\d+(?:\.\d+)?)$/) * 4;
    expect(dotGap - ringReach).toBeGreaterThanOrEqual(2);
  });

  it("고른 날은 칸 바탕이 surface라서 떼어 놓는 색도 surface로 맞춘다", () => {
    const selected = { ...base, isSelected: true, highlightClassNames: band };
    expect(getDayNumberClassName({ ...selected, isAnniversary: true })).toContain("ring-offset-surface");
    expect(getDayNumberClassName({ ...selected, isToday: true, isAnniversary: true })).toContain("ring-offset-surface");
    expect(getDayNumberClassName({ ...selected, isToday: true, isAnniversary: true })).not.toContain("ring-offset-background");
  });
});

describe("getDayTone", () => {
  it("일요일은 빨강, 토요일은 파랑, 평일은 색이 없다", () => {
    // 2026-11-08은 일요일이다
    expect(getDayTone("2026-11-08", undefined)).toBe("holiday");
    expect(getDayTone("2026-11-14", undefined)).toBe("saturday");
    expect(getDayTone("2026-11-09", undefined)).toBeUndefined();
  });

  it("공휴일은 평일이어도, 토요일이어도 빨강이다", () => {
    expect(getDayTone("2026-05-05", "어린이날")).toBe("holiday");
    expect(getDayTone("2026-06-06", "현충일")).toBe("holiday");
  });
});

describe("getWeekdayClassName", () => {
  it("요일 머리글은 일요일만 빨강, 토요일만 파랑이다", () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(getWeekdayClassName)).toEqual([
      "text-holiday",
      "text-ink-sub",
      "text-ink-sub",
      "text-ink-sub",
      "text-ink-sub",
      "text-ink-sub",
      "text-saturday",
    ]);
  });
});

describe("getDayNumberClassName 주말·공휴일 색", () => {
  const base = { isToday: false, isAnniversary: false, isSelected: false, highlightClassNames: undefined, isCurrentMonth: true, tone: "holiday" as const };
  const togetherBand = getHighlightClassNames({ highlight: "together", isCurrentMonth: true });
  const fadedBand = getHighlightClassNames({ highlight: "together", isCurrentMonth: false });

  it("어두운 칸에서는 밝은 색, 지난달·다음달은 흐린 색을 쓴다", () => {
    expect(getDayNumberClassName(base)).toBe("text-holiday");
    expect(getDayNumberClassName({ ...base, isCurrentMonth: false })).toBe("text-holiday/70");
  });

  it("형광펜 위에서는 진한 색을 쓴다", () => {
    expect(getDayNumberClassName({ ...base, highlightClassNames: togetherBand })).toBe("text-holiday-deep");
    expect(getDayNumberClassName({ ...base, tone: "saturday", isToday: true, highlightClassNames: togetherBand })).toBe(`text-saturday-deep font-display ${TODAY_DOT_CLASS_NAME}`);
  });

  it("오늘이어도 어두운 칸에서는 밝은 색을 쓴다", () => {
    expect(getDayNumberClassName({ ...base, tone: "saturday", isToday: true })).toBe(`text-saturday font-display ${TODAY_DOT_CLASS_NAME}`);
  });

  // 옅은 띠 위에서는 어떤 빨강·파랑도 대비가 모자란다(사용자 결정, #200)
  it("지난달·다음달의 옅은 띠 위에서는 띠의 밝은 글자를 그대로 쓴다", () => {
    expect(getDayNumberClassName({ ...base, isCurrentMonth: false, highlightClassNames: fadedBand })).toBe(fadedBand.text);
  });
});

describe("getDayTextClassName", () => {
  it("평일은 바탕에 맞는 기본 글자색, 주말·공휴일은 그 색을 쓴다", () => {
    expect([getDayTextClassName(undefined, "plain"), getDayTextClassName(undefined, "dim"), getDayTextClassName(undefined, "fill")]).toEqual([
      "text-ink",
      "text-ink-placeholder",
      "text-background",
    ]);
    expect(getDayTextClassName("saturday", "fill")).toBe("text-saturday-deep");
  });
});

// 형광펜 위 날짜 숫자가 WCAG AA(4.5:1)를 넘는지, 실제로 쓰는 클래스와 globals.css 색 값으로 확인한다(#61).
// 고른 날은 칸 바탕이 surface라서 background·surface 두 바탕 위에서 모두 본다
describe("형광펜 위 글자 대비", () => {
  const css = readSource("app/globals.css");
  const readToken = (name: string) => {
    const value = new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6});`, "i").exec(css)?.[1];
    if (!value) throw new Error(`globals.css에 --color-${name} 색이 없습니다`);
    return parseHexColor(value);
  };
  const cases = (["together", "personal"] as const satisfies readonly DayHighlight[]).flatMap((highlight) =>
    [true, false].map((isCurrentMonth) => ({ highlight, isCurrentMonth })),
  );

  it.each(cases)("$highlight 형광펜(이번 달 $isCurrentMonth)의 글자는 대비 4.5:1 이상이다", ({ highlight, isCurrentMonth }) => {
    const { band, text } = getHighlightClassNames({ highlight, isCurrentMonth });
    const [, bandToken, opacity] = /^bg-([a-z-]+)(?:\/(\d+))?$/.exec(band) ?? [];
    const [, textToken] = /^text-([a-z-]+)$/.exec(text) ?? [];
    if (!bandToken || !textToken) throw new Error(`형광펜 클래스를 읽지 못했습니다: ${band} ${text}`);

    for (const cellBackground of ["background", "surface"]) {
      const bandColor = blendColors({
        foreground: readToken(bandToken),
        background: readToken(cellBackground),
        alpha: opacity ? Number(opacity) / 100 : 1,
      });
      expect(getContrastRatio(readToken(textToken), bandColor)).toBeGreaterThanOrEqual(4.5);
    }
  });

  // 주말·공휴일 색이 바탕마다 읽히는지 확인한다(#200). 고른 날 칸(surface)과 날짜 창(surface 바탕)도 함께 본다
  const readTone = (className: string) => {
    const [, token, opacity] = /^text-([a-z-]+)(?:\/(\d+))?$/.exec(className) ?? [];
    if (!token) throw new Error(`글자 클래스를 읽지 못했습니다: ${className}`);
    return { color: readToken(token), alpha: opacity ? Number(opacity) / 100 : 1 };
  };
  const tones = ["holiday", "saturday"] as const satisfies readonly DayTone[];

  it.each(tones)("%s 색은 어두운 바탕과 형광펜·날짜 창의 고른 날 원 위에서 대비 4.5:1 이상이다", (tone) => {
    for (const background of ["background", "surface"]) {
      expect(getContrastRatio(readTone(getDayToneClassName(tone, "plain")).color, readToken(background))).toBeGreaterThanOrEqual(4.5);
    }
    for (const fill of ["highlight", "cream", "accent"]) {
      expect(getContrastRatio(readTone(getDayToneClassName(tone, "fill")).color, readToken(fill))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(tones)("지난달·다음달의 흐린 %s 색은 흐린 회색 글자보다 덜 읽히지 않는다", (tone) => {
    const { color, alpha } = readTone(getDayToneClassName(tone, "dim"));
    for (const background of ["background", "surface"]) {
      const shown = blendColors({ foreground: color, background: readToken(background), alpha });
      expect(getContrastRatio(shown, readToken(background))).toBeGreaterThanOrEqual(getContrastRatio(readToken("ink-placeholder"), readToken(background)));
    }
  });

  // 고른 칸이 바탕만 살짝 밝으면(1.1:1) 어디를 골랐는지 보이지 않는다(#349). 테두리가 칸 밖(background)과 안(surface) 모두에 대해 3:1을 넘어야 한다
  it("고른 날 칸의 테두리는 바탕과 칸 안쪽 모두에 대해 대비 3:1 이상이다", () => {
    const ringToken = SELECTED_DAY_CELL_CLASS_NAME.split(" ")
      .map((className) => /^ring-([a-z-]+)$/.exec(className)?.[1])
      .find((token) => token !== undefined && token !== "inset");
    if (!ringToken) throw new Error(`고른 날 테두리 색을 읽지 못했습니다: ${SELECTED_DAY_CELL_CLASS_NAME}`);
    for (const background of ["background", "surface"]) {
      expect(getContrastRatio(readToken(ringToken), readToken(background))).toBeGreaterThanOrEqual(3);
    }
  });

  // 오늘 표시는 숫자 아래 점 하나뿐이라, 그림 요소 기준(3:1)으로 칸 바탕과 고른 날 바탕 모두에서 보여야 한다(#609)
  it("오늘 점은 바탕과 고른 날 칸 모두에 대해 대비 3:1 이상이다", () => {
    const dotToken = TODAY_DOT_CLASS_NAME.split(" ")
      .map((className) => /^after:bg-([a-z-]+)$/.exec(className)?.[1])
      .find((token) => token !== undefined);
    if (!dotToken) throw new Error(`오늘 점 색을 읽지 못했습니다: ${TODAY_DOT_CLASS_NAME}`);
    for (const background of ["background", "surface"]) {
      expect(getContrastRatio(readToken(dotToken), readToken(background))).toBeGreaterThanOrEqual(3);
    }
  });

  it("함께 일정과 한 사람 일정의 형광펜은 서로 다른 색이다", () => {
    const togetherBand = getHighlightClassNames({ highlight: "together", isCurrentMonth: true }).band;
    const personalBand = getHighlightClassNames({ highlight: "personal", isCurrentMonth: true }).band;
    expect(togetherBand).not.toBe(personalBand);
  });
});
