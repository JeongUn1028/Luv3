"use client";

import { useEffect, useId, useRef, useState, type ReactElement, type SubmitEvent } from "react";
import { TextField } from "@/components/FormField";
import { ModalActions, ModalMessage } from "@/components/ModalActions";
import { ModalDialog, type ModalDialogHandle } from "@/components/ModalDialog";
import { PasswordField } from "@/components/PasswordField";
import { SIGN_IN_UNAVAILABLE_MESSAGE, validateSignIn, type SignInErrors } from "@/lib/auth/login-messages";
import { isSessionLostError, SESSION_LOST_EVENT } from "@/lib/auth/session-lost";
import { signInAgain } from "@/lib/auth/sign-in-again";
import { showInvalidFields } from "@/lib/focus-invalid-field";
import { clearError, isResolvedFieldNotice } from "@/lib/form";
import { adoptThisDevicePushSubscriptionLater } from "@/lib/push/adopt-later";
import { loadClient, preloadClient } from "@/lib/supabase/load-client";

/** 로그인에 실패하면 화면에 보여 줄 문구를, 성공하면 undefined를 돌려준다 */
// async: 클라이언트를 만들다 던져도 거절된 약속이 되어 부르는 쪽의 catch가 받는다
const signInHere = async (email: string, password: string): Promise<string | undefined> => {
  const supabase = await loadClient();
  const failure = await signInAgain({ email, password, auth: supabase.auth, members: supabase.from("members") });
  // 다른 사람이 이 자리에서 로그인했을 수 있어 이 기기 구독의 주인을 맞춘다(#409)
  if (!failure) await adoptThisDevicePushSubscriptionLater();
  return failure;
};

interface SessionLostFormProps {
  isPending: boolean;
  onPendingChange: (isPending: boolean) => void;
  onClose: () => void;
}

const SessionLostForm = ({ isPending, onPendingChange, onClose }: SessionLostFormProps): ReactElement => {
  const emailId = useId();
  const passwordId = useId();
  // 칸 값은 상태에 담지 않고 로그인을 누를 때 칸에서 읽는다. 창은 저장 실패로 뜨고 그 뒤 돌아가는 화면 전환이 오는데,
  // 전환이 화면을 바꾸기 전에 적은 글자는 상태에 들어가지 못해, 칸을 상태에 묶으면 다음에 다시 그릴 때 지워진다(#591)
  const passwordRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string>();
  const [errors, setErrors] = useState<SignInErrors>({});
  // 빈칸을 모두 채우면 로그인을 다시 누르기 전이라도 안내를 지운다(로그인 화면과 같다)
  if (isResolvedFieldNotice(message, errors)) setMessage(undefined);

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email") ?? "");
    const password = String(fields.get("password") ?? "");
    // 로그인 화면(#555)처럼 칸 오류와 창 안내를 함께 보여 주고 첫 빈칸으로 초점을 옮긴다(#576)
    if (showInvalidFields({ form: event.currentTarget, errors: validateSignIn({ email, password }), setErrors, setNotice: setMessage })) return;
    onPendingChange(true);
    setMessage(undefined);
    const failure = await signInHere(email, password).catch(() => SIGN_IN_UNAVAILABLE_MESSAGE);
    onPendingChange(false);
    // router.refresh()를 부르지 않는다. 고치기 화면은 다시 그릴 때마다 폼을 새로 만들어 적어 둔 내용이 사라진다
    if (!failure) {
      onClose();
      return;
    }
    if (passwordRef.current) passwordRef.current.value = "";
    setMessage(failure);
  };

  return (
    // 브라우저 말풍선 대신 칸 아래 앱 문구로 알린다. required는 화면 읽기가 꼭 적을 칸이라고 읽게 남긴다
    <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col">
      <TextField
        id={emailId}
        label="이메일"
        type="email"
        autoComplete="username"
        required
        name="email"
        error={errors.email}
        onChange={() => setErrors((current) => clearError(current, "email"))}
        isInDialog
      />
      <PasswordField
        id={passwordId}
        label="비밀번호"
        autoComplete="current-password"
        required
        name="password"
        ref={passwordRef}
        error={errors.password}
        onChange={() => setErrors((current) => clearError(current, "password"))}
        isInDialog
        className="mt-4"
      />
      {message && <ModalMessage>{message}</ModalMessage>}
      <ModalActions cancelLabel="닫기" onCancel={onClose} confirmLabel={isPending ? "확인 중…" : "로그인"} isSubmit isDisabled={isPending} />
    </form>
  );
};

/**
 * 쓰는 중에 로그인이 풀리면 그 자리에서 다시 로그인하는 창.
 * 로그인 화면으로 옮기면 적어 둔 글과 고른 사진을 잃으므로 화면을 그대로 두고, 로그인한 뒤 저장을 다시 누르게 한다.
 *
 * @example <SessionLostDialog />
 */
export const SessionLostDialog = (): ReactElement => {
  const modalRef = useRef<ModalDialogHandle>(null);
  // 닫혀 있을 때 입력 칸을 그리지 않는다. 로그인 화면에서 비밀번호 자동 채우기가 숨은 칸을 고르지 않게 하고, 입력값도 남기지 않는다
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);

  useEffect(() => {
    // 끊긴 순간 라이브러리를 받느라 창이 늦게 뜨지 않게 그린 뒤 미리 받는다
    preloadClient();
    const handleSessionLost = async () => {
      // 거절 응답만으로 단정하지 않고 세션이 정말 사라졌는지 확인해, 다시 로그인해도 풀리지 않는 문제에는 창을 띄우지 않는다
      const { data, error } = await (await loadClient()).auth.getUser();
      const modal = modalRef.current;
      if (data.user || !isSessionLostError(error) || !modal || modal.isOpen()) return;
      setIsOpen(true);
      modal.open();
    };
    // 라이브러리 파일을 받지 못하면 확인할 수 없어 창을 띄우지 않는다. 다시 로그인할 수도 없어서다
    const handleEvent = () => {
      handleSessionLost().catch((error: unknown) => console.error(new Error("로그인 끊김을 확인하지 못했습니다.", { cause: error })));
    };
    window.addEventListener(SESSION_LOST_EVENT, handleEvent);
    return () => window.removeEventListener(SESSION_LOST_EVENT, handleEvent);
  }, []);

  return (
    <ModalDialog
      ref={modalRef}
      title="다시 로그인해 주세요"
      description="로그인이 풀렸어요. 적어 둔 내용은 그대로 있으니, 로그인한 뒤 다시 저장해 주세요."
      isBusy={isPending}
      onClose={() => setIsOpen(false)}
    >
      {isOpen && <SessionLostForm isPending={isPending} onPendingChange={setIsPending} onClose={() => modalRef.current?.close()} />}
    </ModalDialog>
  );
};
