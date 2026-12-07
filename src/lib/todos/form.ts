import { findTooLongMessage } from "@/lib/form";

// 글자 수 제한은 DB check 제약(마이그레이션)과 같아야 한다
export const TODO_CONTENT_MAX_LENGTH = 100;

/**
 * 저장 전에 하고 싶은 것 내용을 확인한다. 앞뒤 공백은 빼고 센다. 문제가 없으면 undefined다.
 *
 * @example validateTodoContent("") // "하고 싶은 것을 적어 주세요."
 */
export const validateTodoContent = (content: string): string | undefined => {
  const trimmed = content.trim();
  if (trimmed === "") return "하고 싶은 것을 적어 주세요.";
  return findTooLongMessage({ text: trimmed, max: TODO_CONTENT_MAX_LENGTH });
};

/**
 * 여러 줄로 적은 하고 싶은 것을 한 줄로 만든다. 줄 바꿈과 그 앞뒤 공백을 띄어쓰기 하나로 바꾼다.
 * 일정 제목처럼 한 줄 칸에 채울 때 쓴다. 한 줄 칸은 줄 바꿈을 보여 주지 못해 글이 붙어 보인다(#552).
 *
 * @example toOneLineTodoContent("제주 여행\n우도") // "제주 여행 우도"
 */
export const toOneLineTodoContent = (content: string): string => content.replace(/[^\S\n]*\n\s*/g, " ");
