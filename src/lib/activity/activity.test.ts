import { describe, expect, it } from "vitest";
import { type ActivityRow, toActivityDays } from "./activity";

// 한국 시간 2026-12-03(목) 오후 3시
const NOW = new Date("2026-12-03T06:00:00Z");

const row = (overrides: Partial<ActivityRow>): ActivityRow => ({
  kind: "todo",
  target_id: "00000000-0000-4000-8000-000000000001",
  record_id: null,
  content: "한강에서 라면 먹기",
  record_title: null,
  on_date: null,
  author_nickname: "진아",
  created_at: "2026-12-03T05:12:00Z",
  is_new: false,
  ...overrides,
});

const RECORD_ID = "00000000-0000-4000-8000-0000000000d1";

describe("toActivityDays", () => {
  it("종류마다 알림과 같은 문장·주소에 내용 한 줄을 붙인다", () => {
    // Arrange
    const rows = [
      row({ kind: "comment", target_id: "c1", record_id: RECORD_ID, content: "다음엔 겨울에 또 가자", record_title: "성수 카페 투어" }),
      row({ kind: "event", target_id: "e1", content: "크리스마스 마켓", on_date: "2026-12-20" }),
      row({ kind: "record", target_id: RECORD_ID, record_id: RECORD_ID, content: "성수 카페 투어", on_date: "2026-11-29" }),
      row({ kind: "todo", target_id: "t1" }),
    ];

    // Act
    const [today] = toActivityDays(rows, NOW);

    // Assert
    expect(today?.items.map(({ kind, title, detail, href }) => ({ kind, title, detail, href }))).toEqual([
      { kind: "comment", title: "진아님이 댓글을 남겼어요", detail: "“다음엔 겨울에 또 가자” · 성수 카페 투어", href: `/dates/${RECORD_ID}#record-comments` },
      { kind: "event", title: "진아님이 일정을 추가했어요", detail: "크리스마스 마켓 · 12월 20일 일", href: "/calendar?month=2026-12&date=2026-12-20#event-e1" },
      { kind: "record", title: "진아님이 기록을 남겼어요", detail: "성수 카페 투어 · 11월 29일 일", href: `/dates/${RECORD_ID}` },
      { kind: "todo", title: "진아님이 하고 싶은 것을 추가했어요", detail: "한강에서 라면 먹기", href: "/todos#todo-t1" },
    ]);
  });

  it("한국 날짜로 오늘·어제·그 전 날로 묶고, 받은 순서(최근 것이 위)를 지킨다", () => {
    // Arrange: 한국 시간으로 12월 3일 0시 5분, 12월 2일 23시 50분, 11월 30일 오전
    const rows = [
      row({ target_id: "a", created_at: "2026-12-02T15:05:00Z" }),
      row({ target_id: "b", created_at: "2026-12-02T14:50:00Z" }),
      row({ target_id: "c", created_at: "2026-11-30T01:00:00Z" }),
    ];

    // Act
    const days = toActivityDays(rows, NOW);

    // Assert
    expect(days.map(({ label, items }) => ({ label, keys: items.map((item) => item.key) }))).toEqual([
      { label: "오늘", keys: ["todo:a"] },
      { label: "어제", keys: ["todo:b"] },
      { label: "11월 30일 월", keys: ["todo:c"] },
    ]);
  });

  it("올해가 아닌 날은 연도를 붙인다", () => {
    // Act
    const [day] = toActivityDays([row({ created_at: "2025-12-30T03:00:00Z" })], NOW);

    // Assert
    expect(day?.label).toBe("2025년 12월 30일 화");
  });

  it("남긴 시각을 한국 시간 오전·오후로 보여 주고, 새 소식 표시를 그대로 옮긴다", () => {
    // Act
    const [day] = toActivityDays([row({ created_at: "2026-12-03T06:12:00Z", is_new: true }), row({ target_id: "b", created_at: "2026-12-02T16:07:00Z" })], NOW);

    // Assert
    expect(day?.items.map(({ time, isNew }) => ({ time, isNew }))).toEqual([
      { time: "오후 3:12", isNew: true },
      { time: "오전 1:07", isNew: false },
    ]);
  });

  // DB가 새 종류를 먼저 돌려줘도(앱 배포 전) 화면이 깨지지 않게 한다
  it("모르는 종류와 기록이 없는 댓글은 빼고, 빈 날은 만들지 않는다", () => {
    // Act
    const days = toActivityDays([row({ kind: "photo" }), row({ kind: "comment", record_id: null, created_at: "2026-12-01T01:00:00Z" })], NOW);

    // Assert
    expect(days).toEqual([]);
  });
});
