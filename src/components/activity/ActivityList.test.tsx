import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ActivityList } from "@/components/activity/ActivityList";
import type { ActivityDay } from "@/lib/activity/activity";

// 화면 모양은 캡처로 확인한다. Vitest(node)는 HTML로 그려 문구와 링크만 고정한다

/** 그린 HTML에서 태그를 지운 글자 */
const toText = (html: string): string => html.replace(/<[^>]+>/g, "");

const DAYS: ActivityDay[] = [
  {
    date: "2026-12-03",
    label: "오늘",
    items: [
      {
        key: "comment:c1",
        kind: "comment",
        title: "진아님이 댓글을 남겼어요",
        detail: "“다음엔 겨울에 또 가자” · 성수 카페 투어",
        href: "/dates/d1#record-comments",
        time: "오후 3:12",
        isNew: true,
      },
    ],
  },
  {
    date: "2026-12-02",
    label: "어제",
    items: [{ key: "todo:t1", kind: "todo", title: "진아님이 하고 싶은 것을 추가했어요", detail: "한강에서 라면 먹기", href: "/todos", time: "오후 6:21", isNew: false }],
  },
];

describe("ActivityList", () => {
  it("날짜마다 제목을 달고, 줄마다 알림과 같은 곳으로 가는 링크에 문장·내용·시각을 담는다", () => {
    // Act
    const html = renderToStaticMarkup(<ActivityList days={DAYS} />);

    // Assert
    expect(html.match(/<h2\b[^>]*>[^<]*<\/h2>/g)?.map(toText)).toEqual(["오늘", "어제"]);
    expect(html).toContain('href="/dates/d1#record-comments"');
    expect(html).toContain('href="/todos"');
    expect(toText(html)).toContain("진아님이 댓글을 남겼어요“다음엔 겨울에 또 가자” · 성수 카페 투어오후 3:12");
  });

  it("새 소식 줄은 화면 읽기 프로그램에도 새 소식이라고 알린다", () => {
    // Act
    const text = toText(renderToStaticMarkup(<ActivityList days={DAYS} />));

    // Assert
    expect(text.match(/새 소식, /g)).toHaveLength(1);
    expect(text).toContain("새 소식, 진아님이 댓글을 남겼어요");
  });

  it("소식이 없으면 무엇이 여기에 보이는지 알려 준다", () => {
    // Act
    const text = toText(renderToStaticMarkup(<ActivityList days={[]} />));

    // Assert
    expect(text).toContain("아직 소식이 없어요");
    expect(text).toContain("기록·댓글·일정·하고 싶은 것을 남기면 여기에 보여요");
  });
});
