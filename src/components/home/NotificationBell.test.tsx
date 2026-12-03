import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NotificationBell } from "@/components/home/NotificationBell";

// 분홍·회색은 캡처로 확인한다. 색만으로는 알 수 없는 새 소식 여부를 이름으로도 알리는지 고정한다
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
});
