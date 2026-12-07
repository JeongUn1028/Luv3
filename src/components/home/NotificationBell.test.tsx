import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NotificationBell } from "@/components/home/NotificationBell";

// 분홍·회색은 캡처로 확인한다. 색만으로는 알 수 없는 새 소식 여부를 이름과 모양(선 → 면, #556)으로도 알리는지 고정한다
describe("NotificationBell", () => {
  it("새 소식이 있으면 이름에 새 소식이 있다고 덧붙여 알림 기록으로 간다", () => {
    // Act
    const html = renderToStaticMarkup(<NotificationBell hasNew />);

    // Assert
    expect(html).toContain('href="/notifications"');
    expect(html).toContain('aria-label="알림, 새 소식 있음"');
  });

  it("새 소식이 없으면 이름은 알림이다", () => {
    // Act
    const html = renderToStaticMarkup(<NotificationBell hasNew={false} />);

    // Assert
    expect(html).toContain('aria-label="알림"');
  });

  // 연분홍 선 종은 휴대폰에서 흰색처럼 보여 회색 톱니바퀴와 구분되지 않았다(#556). 색을 못 구분해도 모양으로 알 수 있게 몸통을 채운다
  it("새 소식이 있으면 종 몸통을 채우고, 없으면 선으로만 그린다", () => {
    // Act
    const newHtml = renderToStaticMarkup(<NotificationBell hasNew />);
    const emptyHtml = renderToStaticMarkup(<NotificationBell hasNew={false} />);

    // Assert: 추(열린 곡선)는 채우면 반달이 생겨 선으로 둔다
    expect(newHtml).toMatch(/<path d="M6 16\.5[^>]*fill="currentColor"/);
    expect(newHtml).not.toMatch(/<path d="M10 20\.5[^>]*fill=/);
    expect(emptyHtml).not.toMatch(/fill="currentColor"|fill-current/);
  });
});
