import { describe, expect, it, vi } from "vitest";
import { FIX_FIELDS_NOTICE } from "@/lib/form";
import { focusFirstInvalidField, INVALID_FIELD_SELECTOR, showInvalidFields } from "./focus-invalid-field";

const createField = () => ({ focus: vi.fn(), scrollIntoView: vi.fn() });

describe("focusFirstInvalidField", () => {
  it("오류 칸이 있으면 화면이 튀지 않게 초점을 준 뒤 가운데로 스크롤한다", () => {
    // Arrange
    const field = createField();
    const querySelector = vi.fn(() => field);

    // Act
    focusFirstInvalidField({ querySelector } as unknown as HTMLFormElement);

    // Assert
    expect(querySelector).toHaveBeenCalledWith(INVALID_FIELD_SELECTOR);
    expect(field.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(field.scrollIntoView).toHaveBeenCalledWith({ block: "center" });
  });

  it("오류 칸이 없으면 아무것도 하지 않는다", () => {
    // Arrange
    const querySelector = vi.fn(() => null);

    // Act + Assert
    expect(() => focusFirstInvalidField({ querySelector } as unknown as HTMLFormElement)).not.toThrow();
  });
});

describe("showInvalidFields", () => {
  const ERRORS = { content: "하고 싶은 것을 적어 주세요." };
  const createForm = () => ({ querySelector: vi.fn(() => createField()) }) as unknown as HTMLFormElement;

  it("칸이 여럿인 폼에서 오류가 있으면 칸 오류와 어느 칸인지 찾게 돕는 폼 안내를 함께 그린다", () => {
    // Arrange
    const setErrors = vi.fn();
    const setNotice = vi.fn();

    // Act
    const hasErrors = showInvalidFields({ form: createForm(), errors: ERRORS, setErrors, setNotice });

    // Assert
    expect(hasErrors).toBe(true);
    expect(setErrors).toHaveBeenCalledWith(ERRORS);
    expect(setNotice).toHaveBeenCalledWith(FIX_FIELDS_NOTICE);
  });

  // 칸 아래 오류와 같은 뜻의 폼 안내가 두 번 보였다(#559)
  it("칸이 하나뿐인 폼에서 오류가 있으면 칸 오류만 그리고 폼 안내는 바꾸지 않는다", () => {
    // Arrange
    const setErrors = vi.fn();
    const setNotice = vi.fn();

    // Act
    const hasErrors = showInvalidFields({ form: createForm(), errors: ERRORS, setErrors, setNotice, isSingleField: true });

    // Assert
    expect(hasErrors).toBe(true);
    expect(setErrors).toHaveBeenCalledWith(ERRORS);
    expect(setNotice).not.toHaveBeenCalled();
  });

  it("오류가 없으면 칸 오류를 비우고 저장을 이어 가게 한다", () => {
    // Arrange
    const setErrors = vi.fn();
    const setNotice = vi.fn();

    // Act
    const hasErrors = showInvalidFields({ form: createForm(), errors: {}, setErrors, setNotice });

    // Assert
    expect(hasErrors).toBe(false);
    expect(setErrors).toHaveBeenCalledWith({});
    expect(setNotice).not.toHaveBeenCalled();
  });
});
