"use client";

import { useEffect, useState, type SubmitEvent } from "react";
import { useSearchParams } from "next/navigation";
import { TextField } from "@/components/FormField";
import { PasswordField } from "@/components/PasswordField";
import { forgetAllPhotoUrls } from "@/components/RememberedPhoto";
import { loadClient } from "@/lib/supabase/load-client";
import { getSafeNextPath } from "@/lib/auth/paths";
import { getLoginErrorMessage, getSignInErrorMessage, SIGN_IN_UNAVAILABLE_MESSAGE, validateSignIn, type SignInErrors } from "@/lib/auth/login-messages";
import { showInvalidFields } from "@/lib/focus-invalid-field";
import { clearError, isResolvedFieldNotice } from "@/lib/form";
import { adoptThisDevicePushSubscriptionLater } from "@/lib/push/adopt-later";

/**
 * 로그인 화면의 쿼리(next, error)가 바뀌면 폼을 새로 마운트해 입력값과 안내 문구를 초기화한다.
 * 허용목록 밖 계정이 /login?error=not_member로 돌아올 때 이전 입력이 남지 않게 하기 위해서다.
 */
export const LoginForm = () => {
  const searchParams = useSearchParams();

  // 로그아웃하거나 로그인이 풀리면 이 화면으로 온다. 기억한 사진 주소는 7일 동안 쓸 수 있어 기기에 남기지 않는다(#219)
  useEffect(() => {
    forgetAllPhotoUrls();
  }, []);

  return (
    <PasswordLoginForm
      key={searchParams.toString()}
      nextPath={getSafeNextPath(searchParams.get("next"))}
      initialMessage={getLoginErrorMessage(searchParams.get("error"))}
    />
  );
};

interface PasswordLoginFormProps {
  nextPath: string;
  initialMessage: string | undefined;
}

const PasswordLoginForm = ({ nextPath, initialMessage }: PasswordLoginFormProps) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isPending, setIsPending] = useState(false);
  const [message, setMessage] = useState(initialMessage);
  const [errors, setErrors] = useState<SignInErrors>({});
  // 빈칸을 모두 채우면 로그인을 다시 누르기 전이라도 안내를 지운다. 효과로 지우면 한 번 더 그려지므로 그리는 중에 맞춘다
  if (isResolvedFieldNotice(message, errors)) setMessage(undefined);

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    // 칸이 둘이라 칸 여러 개 폼처럼 칸 오류와 폼 안내를 함께 보여 주고 첫 빈칸으로 초점을 옮긴다(#559·#555)
    if (showInvalidFields({ form: event.currentTarget, errors: validateSignIn({ email, password }), setErrors, setNotice: setMessage })) return;
    setIsPending(true);
    setMessage(undefined);

    // 비밀번호는 앞뒤 공백도 그대로 보낸다(공백이 들어간 비밀번호를 바꾸지 않기 위해)
    const result = await loadClient()
      .then((supabase) => supabase.auth.signInWithPassword({ email: email.trim(), password }))
      .catch((error: unknown) => {
        // 라이브러리 파일을 받지 못하거나(끊김 등) 요청이 던지면 누른 채로 멈추지 않게 다시 시도하라고 알린다
        console.error(new Error("로그인 요청을 보내지 못했습니다.", { cause: error }));
        return undefined;
      });

    if (!result || result.error) {
      setIsPending(false);
      setPassword("");
      setMessage(result ? getSignInErrorMessage(result.error) : SIGN_IN_UNAVAILABLE_MESSAGE);
      return;
    }
    // 로그아웃 없이 사람이 바뀐 기기면 상대 알림이 앞 사람 기준으로 오므로, 옮기기 전에 이 기기 구독의 주인을 맞춘다(#409)
    await adoptThisDevicePushSubscriptionLater();
    // 전체 페이지 이동으로 브라우저 클라이언트의 메모리 세션을 버린다. SPA 이동으로 두면 허용목록 밖 계정을
    // 서버가 로그아웃시킨 뒤에도 브라우저 클라이언트가 쿠키를 다시 써 넣어 로그인 화면과 홈 사이를 오간다.
    window.location.assign(nextPath);
  };

  return (
    <div className="flex flex-col">
      {/* 브라우저 말풍선 대신 다른 폼처럼 칸 아래 앱 문구로 알린다(#555) */}
      <form onSubmit={handleSubmit} noValidate className="flex flex-col">
        <TextField
          id="email"
          label="이메일"
          type="email"
          autoComplete="username"
          placeholder="name@example.com"
          // noValidate라 말풍선은 뜨지 않고, 화면 읽기가 꼭 적을 칸이라고 읽게 남긴다
          required
          value={email}
          error={errors.email}
          onChange={(value) => {
            setEmail(value);
            setErrors((current) => clearError(current, "email"));
          }}
        />
        <PasswordField
          id="password"
          label="비밀번호"
          autoComplete="current-password"
          required
          value={password}
          error={errors.password}
          onChange={(value) => {
            setPassword(value);
            setErrors((current) => clearError(current, "password"));
          }}
          className="mt-4"
        />
        <button
          type="submit"
          disabled={isPending}
          className="press-wide mt-4 h-[52px] w-full rounded-[10px] bg-accent font-display text-[15px] text-background disabled:opacity-50"
        >
          {isPending ? "확인 중…" : "로그인"}
        </button>
      </form>
      {message && (
        <p role="alert" className="mt-3 text-[13px] text-accent">
          {message}
        </p>
      )}
      <p className="mt-[18px] text-center text-[12px] text-ink-sub">허용된 두 계정만 들어올 수 있어요</p>
    </div>
  );
};
