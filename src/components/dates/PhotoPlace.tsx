import type { ReactElement } from "react";
import { MapPinIcon } from "@/components/icons";
import { toShortRegionName } from "@/lib/places/region-name";

interface PhotoPlaceProps {
  /** 모음의 행정동 이름. 다듬어(성수동) 보여 준다 */
  place: string;
  /** 사용자가 붙인 장소 이름. 없으면 동 이름만 보인다 */
  placeName: string | undefined;
}

const graphemeSegmenter = new Intl.Segmenter("ko", { granularity: "grapheme" });

/**
 * 핀과 글의 첫 글자를 줄바꿈 없이 묶는다. 띄어쓰기 없는 긴 이름은 한 낱말이라 핀 뒤에서 줄이 바뀌어 핀만 남는데,
 * 아이콘 뒤의 줄바꿈은 줄바꿈 막는 글자(WORD JOINER)로도 막히지 않아 첫 글자와 함께 묶는다
 */
const PinnedText = ({ text }: { text: string }): ReactElement => {
  const [first = "", ...rest] = Array.from(graphemeSegmenter.segment(text), ({ segment }) => segment);
  return (
    <>
      <span className="whitespace-nowrap">
        <MapPinIcon className="mr-1 inline-block size-3.5 align-text-bottom text-accent" />
        {first}
      </span>
      {rest.join("")}
    </>
  );
};

/**
 * 사진이 속한 모음의 장소 줄(#249, #317). 직접 붙인 장소 이름은 분홍으로, 다듬은 동 이름은 회색으로 둔다.
 * 기록 상세와 사진 크게 보기(#350)가 같이 쓴다.
 * 핀·장소 이름·동 이름을 한 문장처럼 이어 흘려, 이름이 길어도 핀이 혼자 한 줄을 차지하거나 동 이름이 따로 떨어지지 않는다(#551).
 * 한국어는 글자마다 줄을 바꿀 수 있어 낱말 단위로 바꾼다("종로 / 동"처럼 끊기지 않게). 너무 긴 낱말만 글자에서 자른다.
 *
 * @example <PhotoPlace place="서울특별시 성동구 성수1가1동" placeName="골목 끝 카페" />
 */
export const PhotoPlace = ({ place, placeName }: PhotoPlaceProps): ReactElement => {
  const region = toShortRegionName(place);
  return (
    <p className="text-[13px] break-words break-keep text-ink-sub">
      <span className="sr-only">찍은 곳: </span>
      {placeName ? (
        <>
          <span className="text-[14px] text-accent">
            <PinnedText text={placeName} />
          </span>
          {/* 사이의 빈칸은 두 이름을 띄우고, 화면 읽기 프로그램이 두 이름을 붙여 읽지 않게 한다 */}{" "}
          {/* 가운뎃점만 줄 끝에 남지 않게 동 이름과 줄바꿈 없는 빈칸으로 붙인다 */}
          <span aria-hidden="true">{"·\u00a0"}</span>
          {region}
        </>
      ) : (
        <PinnedText text={region} />
      )}
    </p>
  );
};
