// 폼이 함께 쓰는 입력값 도우미

import { isObject, splitIsoDate } from "@/lib/guards";

/**
 * DB의 `char_length`처럼 글자 수를 센다(이모지 하나 = 한 글자). JS의 `length`는 이모지를 두 글자로 센다.
 *
 * @example countChars("😀") // 1
 */
export const countChars = (text: string): number => Array.from(text).length;

export interface FindTooLongMessageParams {
  /** 검사할 글. 앞뒤 공백을 빼고 세려면 다듬어서 넘긴다 */
  text: string;
  /** 받을 수 있는 가장 많은 글자 수(`countChars` 기준) */
  max: number;
  /** 문구 앞에 붙일 이름. 받침에 맞는 조사까지 적는다. 예: "제목은", "한마디는" */
  subject?: string;
}

/**
 * 글자 수가 제한을 넘으면 안내 문구를, 아니면 undefined를 돌려준다. 문구의 숫자는 제한 값에서 만든다.
 *
 * @example findTooLongMessage({ text: title.trim(), max: TITLE_MAX_LENGTH, subject: "제목은" }) // "제목은 100자까지 적을 수 있어요."
 */
export const findTooLongMessage = ({ text, max, subject }: FindTooLongMessageParams): string | undefined => {
  if (countChars(text) <= max) return undefined;
  const limit = `${max.toLocaleString("ko-KR")}자까지 적을 수 있어요.`;
  return subject ? `${subject} ${limit}` : limit;
};

/**
 * 화면에 보이는 글자 수를 센다. 여러 코드 포인트를 합쳐 그리는 이모지도 한 글자다.
 * 이 파일을 불러오는 모든 화면이 Intl.Segmenter에 의존하지 않도록, 부를 때 만든다.
 *
 * @example countGraphemes("👨‍👩‍👧‍👦") // 1
 */
export const countGraphemes = (text: string): number => Array.from(new Intl.Segmenter("ko", { granularity: "grapheme" }).segment(text)).length;

/**
 * YYYY-MM-DD 형식이면서 달력에 실제로 있는 날인지 확인한다. 주소 쿼리처럼 손으로 바꿀 수 있는 값은 형식만으로는 부족하다.
 *
 * @example isIsoDate("2026-02-31") // false
 */
export const isIsoDate = (value: string): boolean => {
  const parts = splitIsoDate(value);
  if (!parts) return false;
  const [year, month, day] = [Number(parts.year), Number(parts.month), Number(parts.day)];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

/**
 * 사용자가 고친 칸의 에러를 지운다. 다른 칸의 에러는 다시 저장할 때까지 그대로 둔다.
 *
 * @example clearError({ title: "제목을 적어 주세요." }, "title") // {}
 */
export const clearError = <Errors extends Partial<Record<string, string>>>(errors: Errors, key: keyof Errors): Errors => {
  if (!(key in errors)) return errors;
  const next = { ...errors };
  delete next[key];
  return next;
};

/**
 * 여러 칸의 에러를 한 번에 지운다. 지울 에러가 없으면 같은 객체를 돌려준다(`clearError`와 같다).
 *
 * @example setErrors((current) => clearErrors(current, [`group:${id}`, `caption:${id}`]))
 */
export const clearErrors = <Errors extends Partial<Record<string, string>>>(errors: Errors, keys: readonly (keyof Errors)[]): Errors =>
  keys.reduce((current, key) => clearError(current, key), errors);

/**
 * 고친 칸의 에러를 지운다. 끝 날짜 에러는 시작 날짜에 따라 달라지므로, 시작 날짜(`date`)를 고치면 함께 지우고 저장할 때 다시 확인한다.
 * 기록·일정 폼이 함께 쓴다.
 *
 * @example setErrors((current) => clearFieldError(current, "date")) // date·endDate 에러를 지운다
 */
export const clearFieldError = <Errors extends Partial<Record<string, string>> & { date?: string; endDate?: string }>(errors: Errors, field: keyof Errors): Errors => {
  const cleared = clearError(errors, field);
  return field === "date" ? clearError(cleared, "endDate") : cleared;
};

/**
 * 기간 칸을 켜고 끌 때의 끝 날짜. 켜면 아직 고르지 않은 빈 값, 끄면 하루 기록·일정(`undefined`)이다.
 *
 * @example setDraft((current) => ({ ...current, endDate: toPeriodEndDate(isChecked) }))
 */
export const toPeriodEndDate = (isChecked: boolean): string | undefined => (isChecked ? "" : undefined);

/**
 * 여러 줄 글을 한 줄로 만든다. 줄 바꿈과 그 앞뒤 공백을 띄어쓰기 하나로 바꾼다.
 * 일정 제목처럼 한 줄로 쓰는 글에 여러 줄 글(하고 싶은 것, 붙여 넣은 글)을 넣을 때 쓴다. 줄 바꿈을 보여 주지 못하는 곳에서 글이 붙어 보인다(#552, #602).
 *
 * @example toOneLineText("제주 여행\n우도") // "제주 여행 우도"
 */
export const toOneLineText = (text: string): string => text.replace(/\s*[\r\n\u2028\u2029]\s*/g, " ");

/** `preventEnterSubmit`이 읽는 키 누름. React의 키 이벤트가 그대로 맞는다 */
interface EnterKeyEvent {
  key: string;
  nativeEvent: { isComposing: boolean };
  preventDefault: () => void;
  currentTarget: { blur: () => void };
}

/**
 * 한 줄 칸에서 누른 Enter(키보드의 완료)가 폼을 저장하지 않게 막고, 칸에서 초점을 빼 키보드만 닫는다.
 * 기록·일정처럼 칸이 많은 폼은 쓰다 만 글이 저장되지 않게 저장 버튼으로만 저장한다(#552, #595).
 * 받침을 쓰는 중에 누른 Enter는 글자를 끝내는 키라 초점은 그대로 둔다. 칸이 적은 폼(로그인, 닉네임)에는 쓰지 않는다.
 *
 * @example <TextField id="title" label="제목" enterKeyHint="done" onKeyDown={preventEnterSubmit} value={title} onChange={setTitle} />
 */
export const preventEnterSubmit = (event: EnterKeyEvent): void => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  if (!event.nativeEvent.isComposing) event.currentTarget.blur();
};

/** 저장할 때 칸에 오류가 있으면 폼 아래에 보이는 안내 */
export const FIX_FIELDS_NOTICE = "입력한 내용을 확인해 주세요.";

/**
 * 칸 오류 안내가 떠 있는데 칸 오류를 모두 고쳤는지. 그러면 저장을 다시 누르기 전이라도 안내를 지운다.
 * 감추기만 하면 값이 남아, 다음에 생긴 칸 오류(같은 태그 등)에 저장을 누르지 않았는데도 다시 보인다.
 * 다른 안내(저장 실패, 뺀 사진)는 지우지 않는다.
 *
 * @example if (isResolvedFieldNotice(notice, errors)) setNotice(undefined);
 */
export const isResolvedFieldNotice = (notice: string | undefined, errors: Partial<Record<string, string>>): boolean =>
  notice === FIX_FIELDS_NOTICE && Object.keys(errors).length === 0;

/**
 * 폼 값이 같은지 안까지 비교한다. 글자·숫자·참거짓·배열·일반 객체만 다룬다.
 * 폼은 칸을 펼쳐 고치므로 칸 순서는 보지 않고, 값이 undefined인 칸은 없는 칸과 같게 본다.
 *
 * @example isSameFormValue({ title: "산책", tags: [] }, { tags: [], title: "산책" }) // true
 */
export const isSameFormValue = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, index) => isSameFormValue(item, b[index]));
  }
  if (!isObject(a) || !isObject(b)) return false;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) => isSameFormValue(a[key], b[key]));
};
