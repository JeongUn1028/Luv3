import type { ReactElement, ReactNode } from "react";

interface IconProps {
  className?: string;
}

/**
 * 24×24 선 아이콘. 색은 `currentColor`라 `text-*` 클래스로 바꾼다. 의미는 감싸는 버튼·링크의 이름으로 전한다.
 * `isFilled`면 안을 같은 색으로 채운다(겹친 안쪽 도형은 구멍으로 남는다).
 */
const LineIcon = ({ className, isFilled = false, children }: IconProps & { isFilled?: boolean; children: ReactNode }): ReactElement => (
  <svg
    viewBox="0 0 24 24"
    fill={isFilled ? "currentColor" : "none"}
    fillRule={isFilled ? "evenodd" : undefined}
    stroke="currentColor"
    strokeWidth={1.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
    focusable="false"
  >
    {children}
  </svg>
);

/** 돋보기(기록 찾기) */
export const SearchIcon = ({ className }: IconProps): ReactElement => (
  <LineIcon className={className}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4.4-4.4" />
  </LineIcon>
);

/** 닫기(찾기 닫기) */
export const CloseIcon = ({ className }: IconProps): ReactElement => (
  <LineIcon className={className}>
    <path d="M6 6l12 12" />
    <path d="M18 6 6 18" />
  </LineIcon>
);

/** 홈 탭 아이콘 */
export const HomeIcon = ({ className }: IconProps): ReactElement => (
  <LineIcon className={className}>
    <path d="M3.5 10.5 12 4l8.5 6.5" />
    <path d="M5.5 9v11.5h13V9" />
    <path d="M10 20.5V15h4v5.5" />
  </LineIcon>
);

/** 기록(사진 그리드) 탭 아이콘. home.svg의 앨범 아이콘과 같다. */
export const GridIcon = ({ className }: IconProps): ReactElement => (
  <LineIcon className={className}>
    <rect x="3.5" y="3.5" width="7" height="7" />
    <rect x="13.5" y="3.5" width="7" height="7" />
    <rect x="3.5" y="13.5" width="7" height="7" />
    <rect x="13.5" y="13.5" width="7" height="7" />
  </LineIcon>
);

/** 캘린더 탭 아이콘 */
export const CalendarIcon = ({ className }: IconProps): ReactElement => (
  <LineIcon className={className}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="1.5" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </LineIcon>
);

/** Todo-list 탭 아이콘(체크 표시가 붙은 목록) */
export const TodoIcon = ({ className }: IconProps): ReactElement => (
  <LineIcon className={className}>
    <path d="M3.5 6.5 5 8l2.5-3M3.5 12.5 5 14l2.5-3" />
    <path d="M11 6.5h9.5M11 12.5h9.5M11 18.5h9.5M4 18.5h3" />
  </LineIcon>
);

/** 설정(톱니바퀴) 아이콘. 홈 오른쪽 위에 둔다 */
export const SettingsIcon = ({ className }: IconProps): ReactElement => (
  <LineIcon className={className}>
    <circle cx="12" cy="12" r="3" />
    <path d="M10.3 3.5h3.4l.5 2.4 1.6.9 2.3-.8 1.7 2.9-1.8 1.6v1.9l1.8 1.6-1.7 2.9-2.3-.8-1.6.9-.5 2.4h-3.4l-.5-2.4-1.6-.9-2.3.8-1.7-2.9 1.8-1.6v-1.9L4.2 8.9l1.7-2.9 2.3.8 1.6-.9z" />
  </LineIcon>
);

interface BellIconProps extends IconProps {
  /** 몸통만 채운다(#556) */
  isBodyFilled?: boolean;
}

/**
 * 알림(종) 아이콘. 홈 오른쪽 위 설정 왼쪽에 두고, 새 소식이 있으면 분홍으로 칠한다(#522).
 * `isBodyFilled`면 몸통을 채운다(#556). `LineIcon`의 `isFilled`는 그림 전체를 채워 열린 추 곡선까지 반달로 칠하므로 쓰지 않고,
 * 몸통 path만 채워 추는 선으로 남긴다.
 *
 * @example <BellIcon className="size-[22px] text-accent" isBodyFilled />
 */
export const BellIcon = ({ className, isBodyFilled = false }: BellIconProps): ReactElement => (
  <LineIcon className={className}>
    <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z" fill={isBodyFilled ? "currentColor" : undefined} />
    <path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
  </LineIcon>
);

/** 말풍선 아이콘. 알림 기록의 댓글 줄에 쓴다 */
export const CommentIcon = ({ className }: IconProps): ReactElement => (
  <LineIcon className={className}>
    <path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5z" />
  </LineIcon>
);

/** 뒤로 가기 아이콘 */
export const BackIcon = ({ className }: IconProps): ReactElement => (
  <LineIcon className={className}>
    <path d="M15 5l-7 7 7 7" />
  </LineIcon>
);

/** 지도 핀 아이콘. 기록 탭의 지도 버튼에 쓴다 */
export const MapPinIcon = ({ className }: IconProps): ReactElement => (
  <LineIcon className={className}>
    <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
    <circle cx="12" cy="9.5" r="2.5" />
  </LineIcon>
);

/**
 * 안을 채운 지도 핀. 기록 탭 머리글의 "지도로 보기"를 강조색으로 눈에 띄게 할 때 쓴다(#300 시안 B).
 * 선 아이콘과 같은 크기로 보이게 테두리를 같은 굵기로 둔다. 가운데 구멍은 시안처럼 선 아이콘 동그라미의 바깥 테두리(반지름 3.25)만큼 보이도록,
 * 테두리가 안쪽을 덮는 0.75를 더해 반지름 4로 그린다.
 */
export const MapPinFilledIcon = ({ className }: IconProps): ReactElement => (
  <LineIcon className={className} isFilled>
    <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM16 9.5a4 4 0 1 0-8 0a4 4 0 1 0 8 0z" />
  </LineIcon>
);

/** 더하기 아이콘. 탭 오른쪽 위의 추가 버튼(기록 남기기·일정 추가)에 쓴다 */
export const PlusIcon = ({ className }: IconProps): ReactElement => (
  <LineIcon className={className}>
    <path d="M12 5v14M5 12h14" />
  </LineIcon>
);

/** 앞으로(왼쪽) 화살표. 사진 넘기기에 쓴다 */
export const ChevronLeftIcon = ({ className }: IconProps): ReactElement => (
  <LineIcon className={className}>
    <path d="M14.5 6l-6 6 6 6" />
  </LineIcon>
);

/** 뒤로(오른쪽) 화살표. 사진 넘기기에 쓴다 */
export const ChevronRightIcon = ({ className }: IconProps): ReactElement => (
  <LineIcon className={className}>
    <path d="M9.5 6l6 6-6 6" />
  </LineIcon>
);

/** 왼쪽 두 겹 꺾쇠. 날짜 선택 창에서 이전 해로 옮기는 버튼에 쓴다 */
export const ChevronsLeftIcon = ({ className }: IconProps): ReactElement => (
  <LineIcon className={className}>
    <path d="M11.5 6l-6 6 6 6M18 6l-6 6 6 6" />
  </LineIcon>
);

/** 오른쪽 두 겹 꺾쇠. 날짜 선택 창에서 다음 해로 옮기는 버튼에 쓴다 */
export const ChevronsRightIcon = ({ className }: IconProps): ReactElement => (
  <LineIcon className={className}>
    <path d="M6 6l6 6-6 6M12.5 6l6 6-6 6" />
  </LineIcon>
);

/** 위쪽 꺾쇠. Todo 순서를 한 칸 위로 옮기는 버튼에 쓴다 */
export const ChevronUpIcon = ({ className }: IconProps): ReactElement => (
  <LineIcon className={className}>
    <path d="M6 15l6-6 6 6" />
  </LineIcon>
);

/** 아래쪽 꺾쇠. Todo 순서를 한 칸 아래로 옮기는 버튼에 쓴다 */
export const ChevronDownIcon = ({ className }: IconProps): ReactElement => (
  <LineIcon className={className}>
    <path d="M6 9l6 6 6-6" />
  </LineIcon>
);

/** 내려받기(아래 화살표와 받침). 사진 크게 보기의 저장 버튼에 쓴다 */
export const DownloadIcon = ({ className }: IconProps): ReactElement => (
  <LineIcon className={className}>
    <path d="M12 4.5v10.5" />
    <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
    <path d="M5 16.5v2a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2" />
  </LineIcon>
);

/** 카메라 아이콘. 홈 커플 사진 모서리의 바꾸기 버튼에 쓴다 */
export const CameraIcon = ({ className }: IconProps): ReactElement => (
  <LineIcon className={className}>
    <path d="M4.5 7.5h3l1.5-2.5h6l1.5 2.5h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1z" />
    <circle cx="12" cy="13" r="3.5" />
  </LineIcon>
);

/** 눈(가린 비밀번호 보기). 비밀번호 칸의 보기 버튼에 쓴다 */
export const EyeIcon = ({ className }: IconProps): ReactElement => (
  <LineIcon className={className}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
    <circle cx="12" cy="12" r="3" />
  </LineIcon>
);

/** 빗금 친 눈(보이는 비밀번호 숨기기). 비밀번호 칸의 숨기기 버튼에 쓴다 */
export const EyeOffIcon = ({ className }: IconProps): ReactElement => (
  <LineIcon className={className}>
    <path d="M9.9 5.7A9.5 9.5 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.6 3.4" />
    <path d="M14.1 14.2a3 3 0 0 1-4.3-4.3" />
    <path d="M17.2 17.3A9.3 9.3 0 0 1 12 18.5C6 18.5 2.5 12 2.5 12a17 17 0 0 1 4.3-5.2" />
    <path d="m3.5 3.5 17 17" />
  </LineIcon>
);
