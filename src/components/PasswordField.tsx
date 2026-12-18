"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type ReactElement } from "react";
import { TextField } from "@/components/FormField";
import { EyeIcon, EyeOffIcon } from "@/components/icons";

type PasswordFieldProps = Omit<ComponentProps<typeof TextField>, "label" | "type" | "trailing"> & {
  /** 칸 이름. 보기 버튼 이름("<칸 이름> 보기")에도 쓴다 */
  label: string;
};

/**
 * 비밀번호 칸. 칸 안 오른쪽의 보기 버튼으로 적은 글자를 보였다가 다시 가린다(#600).
 * 휴대폰으로 긴 비밀번호를 칠 때 틀린 글자를 찾을 수 있게 한다. 값은 제어·비제어 모두 `TextField`처럼 넘긴다.
 *
 * @example <PasswordField id="password" label="비밀번호" autoComplete="current-password" value={password} onChange={setPassword} />
 */
export const PasswordField = ({ id, label, ...fieldProps }: PasswordFieldProps): ReactElement => {
  const [isShown, setIsShown] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  /** 버튼을 누르기 시작할 때 칸에 초점이 있었는지. 있었으면 누른 뒤 칸에 초점을 돌려준다 */
  const wasFieldFocusedRef = useRef(false);

  // 다녀온 화면은 숨겨져 상태가 남으므로(Activity), 떠나면 다시 가려 돌아왔을 때 비밀번호가 보인 채로 있지 않게 한다
  useLayoutEffect(() => () => setIsShown(false), []);

  // 보내면 다시 가린다. 보이는 채로 보내면 비밀번호 관리자가 비밀번호 칸으로 알아보지 못해 저장·갱신을 놓칠 수 있고,
  // 실패해 칸을 비운 뒤 다음 비밀번호가 보인 채로 적힌다. 폼마다 제출 처리가 달라 폼의 제출 이벤트(외부 DOM)를 직접 듣는다
  useEffect(() => {
    const form = buttonRef.current?.form;
    if (!form) return;
    const hide = () => setIsShown(false);
    form.addEventListener("submit", hide);
    return () => form.removeEventListener("submit", hide);
  }, []);

  return (
    <TextField
      {...fieldProps}
      id={id}
      label={label}
      type={isShown ? "text" : "password"}
      // 보이는 동안은 글자 칸이라 휴대폰이 첫 글자를 대문자로 바꾸거나 고쳐 쓸 수 있다. 적은 비밀번호가 바뀌면 로그인이 막힌다
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      trailing={
        <button
          ref={buttonRef}
          type="button"
          aria-label={`${label} ${isShown ? "숨기기" : "보기"}`}
          aria-controls={id}
          onPointerDown={() => {
            wasFieldFocusedRef.current = document.activeElement?.id === id;
          }}
          // 누를 때 초점을 칸에 남긴다. 버튼이 초점을 가져가면 휴대폰 키보드가 닫혀 이어 적지 못한다
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            setIsShown((current) => !current);
            // 아이폰은 손을 뗀 뒤에야 mousedown을 만들어, 그 전에 칸이 초점을 잃을 수 있다. 적던 중이었으면 칸에 초점을 돌려준다
            if (wasFieldFocusedRef.current) document.getElementById(id)?.focus();
            wasFieldFocusedRef.current = false;
          }}
          className="press-icon flex size-11 items-center justify-center rounded-[8px] text-ink-sub hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
        >
          {isShown ? <EyeOffIcon className="size-5" /> : <EyeIcon className="size-5" />}
        </button>
      }
    />
  );
};
