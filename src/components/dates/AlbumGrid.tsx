"use client";

import Link from "next/link";
import type { ReactElement } from "react";
import { RememberedPhoto } from "@/components/RememberedPhoto";
import { toRecordHref } from "@/lib/dates/record-href";
import { DELETING_KEYS, omitDeleting, useDeletingKeys } from "@/lib/deleting";
import { formatPeriodMonthDay, groupByMonth, type AlbumTile } from "@/lib/dates/album";
import { FORWARD_TRANSITION } from "@/lib/navigation/transition";

interface AlbumGridProps {
  tiles: AlbumTile[];
}

/** 달마다 묶은 2열 대표 사진 그리드(home.svg). 칸을 누르면 기록 상세로 간다 */
export const AlbumGrid = ({ tiles: allTiles }: AlbumGridProps): ReactElement => {
  // 지우기를 확인하고 돌아온 기록은 응답을 기다리지 않고 숨긴다(#346)
  const tiles = omitDeleting(allTiles, useDeletingKeys(), DELETING_KEYS.record);
  if (tiles.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 py-12 text-center">
        <p className="text-[15px] text-ink">아직 남긴 기록이 없어요</p>
        <p className="text-[13px] text-ink-sub">오른쪽 위 + 버튼으로 첫 데이트를 남겨 보세요</p>
      </div>
    );
  }

  return (
    <div className="mt-[11px] flex flex-col gap-6 pb-6">
      {groupByMonth(tiles).map(({ key, label, tiles: monthTiles }) => (
        <section key={key} aria-labelledby={`month-${key}`}>
          <h2 id={`month-${key}`} className="px-0.5 font-display text-[15px] tracking-[3px] text-label">
            {label}
          </h2>
          {/* 간격이 4px이면 둥근 모서리가 거의 보이지 않아 6px로 둔다(#321) */}
          <ul className="mt-2 grid grid-cols-2 gap-1.5">
            {monthTiles.map((tile) => (
              <li key={tile.id}>
                <Link
                  href={toRecordHref(tile.id)}
                  transitionTypes={FORWARD_TRANSITION}
                  // 화면 읽기가 제목과 날짜 사이에서 쉬게 이름을 따로 준다. 글자를 이어 읽으면 쉼표 앞에 띄어쓰기가 생긴다
                  aria-label={`${tile.title}, ${formatPeriodMonthDay(tile)}`}
                  className="press-card relative block aspect-[4/5] rounded-[8px] bg-surface"
                >
                  {/* 누르는 동안 넓히는 영역이 잘리지 않게 링크에 overflow-hidden을 쓰지 않고, 홈 최근 데이트 칸처럼 사진과 그림자에 직접 모서리를 준다 */}
                  {/* 제목은 칸 이름으로 읽으므로 사진 설명은 비워 둔다 */}
                  {tile.thumb && <RememberedPhoto photo={tile.thumb} alt="" loading="lazy" className="absolute inset-0 size-full rounded-[8px] object-cover" />}
                  {/* 날짜만 보이면 어떤 데이트인지 들어가 봐야 알아 제목을 얹는다(#553). 밝은 사진 위에서도 두 줄이 읽히도록
                      아래쪽을 날짜만 있을 때보다 조금 높고 진하게 깔되, 사진은 아래 3분의 1 정도만 가린다 */}
                  <span className="absolute inset-x-0 bottom-0 flex flex-col rounded-b-[8px] bg-gradient-to-t from-background/85 via-background/40 via-55% to-transparent px-2.5 pt-10 pb-2.5">
                    <span className="truncate text-[13px] leading-[1.4] text-ink">{tile.title}</span>
                    <span className="mt-0.5 truncate text-[11px] text-ink/85">{formatPeriodMonthDay(tile)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};
