import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PasswordField } from "@/components/PasswordField";

// 보기를 눌러 바뀌는 동작과 초점·누름 영역은 E2E가 확인한다. Vitest(node)는 처음 그린 HTML로 칸과 버튼의 연결만 고정한다

const noop = (): void => undefined;

/** 그린 HTML에서 한 요소의 속성 값. React는 `autoCapitalize`처럼 대문자를 섞어 적으므로 속성 이름의 대소문자는 가리지 않는다 */
const readAttribute = (html: string, tag: string, name: string): string | undefined =>
  new RegExp(`<${tag}\\b[^>]*\\s${name}="([^"]*)"`, "i").exec(html)?.[1];

describe("PasswordField", () => {
  it("처음에는 가린 칸이고, 칸 이름을 붙인 보기 버튼이 그 칸을 가리킨다", () => {
    // Arrange
    const field = <PasswordField id="current-password" label="현재 비밀번호" value="" onChange={noop} />;

    // Act
    const html = renderToStaticMarkup(field);

    // Assert
    expect(readAttribute(html, "input", "type")).toBe("password");
    expect(readAttribute(html, "button", "type")).toBe("button");
    expect(readAttribute(html, "button", "aria-label")).toBe("현재 비밀번호 보기");
    expect(readAttribute(html, "button", "aria-controls")).toBe("current-password");
  });

  // 보기를 켜면 글자 칸이 되어 휴대폰이 첫 글자를 대문자로 바꾸거나 고쳐 쓸 수 있다. 적은 비밀번호가 바뀌면 로그인이 막힌다
  it("휴대폰이 글자를 대문자로 바꾸거나 고쳐 쓰지 않게 한다", () => {
    // Arrange
    const field = <PasswordField id="password" label="비밀번호" value="" onChange={noop} />;

    // Act
    const html = renderToStaticMarkup(field);

    // Assert
    expect(readAttribute(html, "input", "autocapitalize")).toBe("none");
    expect(readAttribute(html, "input", "autocorrect")).toBe("off");
    expect(readAttribute(html, "input", "spellcheck")).toBe("false");
  });

  it("칸 이름 옆 안내는 이름에 붙고 보기 버튼 이름에는 넣지 않는다", () => {
    // Arrange
    const field = <PasswordField id="new-password" label="새 비밀번호" hint="12자 이상" value="" onChange={noop} />;

    // Act
    const html = renderToStaticMarkup(field);

    // Assert
    expect(/<label\b[^>]*>(.*?)<\/label>/.exec(html)?.[1]?.replace(/<[^>]+>/g, "")).toBe("새 비밀번호 (12자 이상)");
    expect(readAttribute(html, "button", "aria-label")).toBe("새 비밀번호 보기");
  });
});
