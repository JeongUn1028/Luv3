"use client";

import { createContext, use, useEffect, useState, type Dispatch, type ReactElement, type ReactNode, type SetStateAction } from "react";
import { OfflineHint } from "@/components/OfflineHint";
import { toHomeLoadFailureMessage, type HomeLoadPart } from "@/lib/home/load-failure";
import { shouldFlashRetryMessage } from "@/lib/load-retry";
import { useRefreshRetry } from "@/lib/navigation/use-retry";
import { useOfflineBlock } from "@/lib/use-offline-block";

type FailedParts = ReadonlySet<HomeLoadPart>;

// 칸마다 표시가 효과에서 알리므로, 다시 그릴 때마다 바뀌지 않는 상태 바꾸기 함수를 나눠 준다(바뀌면 표시가 알림을 거뒀다 다시 하며 끝없이 돈다).
// 틀 밖의 표시는 실패를 알리지 못하므로 조용히 넘기지 않고 오류를 낸다
const HomeLoadFailureContext = createContext<Dispatch<SetStateAction<FailedParts>> | undefined>(undefined);

const addPart = (parts: FailedParts, part: HomeLoadPart): FailedParts => (parts.has(part) ? parts : new Set(parts).add(part));

const removePart = (parts: FailedParts, part: HomeLoadPart): FailedParts => {
  if (!parts.has(part)) return parts;
  const next = new Set(parts);
  next.delete(part);
  return next;
};

const HomeLoadFailureBanner = ({ failedParts }: { failedParts: FailedParts }): ReactElement => {
  const { isPending, failedCount, retry } = useRefreshRetry();
  // 끊긴 채로 누르면 연결될 때까지 기다리므로 막고 까닭을 알린다(RetryButton과 같다, #139)
  const { isBlocked, hintId } = useOfflineBlock(isPending);
  const isDisabled = isPending || isBlocked;

  return (
    <div className="mb-3 shrink-0">
      <div className="flex items-center justify-between gap-2.5 rounded-[12px] bg-surface py-1.5 pr-1.5 pl-3.5">
        {/* role="alert"는 내용이 바뀌어야 다시 읽으므로, 다시 시도가 실패할 때마다 새로 그린다 */}
        <p
          key={failedCount}
          role="alert"
          className={`text-[13px] leading-[18px] break-keep text-accent ${shouldFlashRetryMessage(failedCount) ? "retry-failed-flash" : ""}`}
        >
          {toHomeLoadFailureMessage(failedParts, { hasRetryFailed: failedCount > 0 })}
        </p>
        <button
          type="button"
          aria-disabled={isDisabled}
          aria-describedby={isBlocked ? hintId : undefined}
          onClick={() => {
            if (!isDisabled) retry();
          }}
          // 보이는 버튼은 36px이고 위아래로 넓힌 영역까지 44px로 누른다
          className="press-icon relative h-9 shrink-0 rounded-full border border-accent/50 px-3.5 text-[14px] text-accent after:absolute after:inset-x-0 after:-inset-y-1 aria-disabled:opacity-50"
        >
          {isPending ? "다시 시도하는 중…" : "다시 시도"}
        </button>
      </div>
      <OfflineHint id={hintId} isShown={isBlocked} align="right" className="mt-1">
        연결되면 다시 시도할 수 있어요
      </OfflineHint>
    </div>
  );
};

/**
 * 홈 칸의 불러오기 실패를 맨 위 한 줄로 모아 알리고 다시 시도 하나를 두는 틀(#603, 시안 A).
 * 칸은 따로 불러오므로 실패한 칸이 `HomeLoadFailureMark`로 알리고, 칸에는 짧은 문구만 둔다. 화면 읽기 프로그램은 맨 위 한 줄만 읽는다.
 * 다시 시도하면 홈 전체를 다시 받고, 모두 불러오면 표시가 모두 사라져 안내도 사라진다.
 *
 * @example <HomeLoadFailures><HomeCouplePhoto />…</HomeLoadFailures>
 */
export const HomeLoadFailures = ({ children }: { children: ReactNode }): ReactElement => {
  const [failedParts, setFailedParts] = useState<FailedParts>(() => new Set());

  return (
    <HomeLoadFailureContext value={setFailedParts}>
      {/* 실패가 없어지면 함께 사라져, 다음 실패는 다시 시도 횟수를 처음부터 센다 */}
      {failedParts.size > 0 && <HomeLoadFailureBanner failedParts={failedParts} />}
      {children}
    </HomeLoadFailureContext>
  );
};

/**
 * 불러오지 못한 홈 칸이 맨 위 안내(`HomeLoadFailures`)에 알리는 표시. 그리는 것은 없다.
 *
 * @example if (events instanceof EventLoadError) return <><HomeLoadFailureMark part="events" />…</>
 */
export const HomeLoadFailureMark = ({ part }: { part: HomeLoadPart }): null => {
  const setFailedParts = use(HomeLoadFailureContext);
  if (!setFailedParts) throw new Error("HomeLoadFailureMark는 HomeLoadFailures 안에서만 쓴다");
  // 서버가 그린 칸의 실패를 바깥 안내에 맞춘다. 다시 받은 칸이 성공하면 표시가 빠지며 알림을 거둔다
  useEffect(() => {
    setFailedParts((parts) => addPart(parts, part));
    return () => setFailedParts((parts) => removePart(parts, part));
  }, [setFailedParts, part]);
  return null;
};
