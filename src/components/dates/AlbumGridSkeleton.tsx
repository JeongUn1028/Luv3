import type { ReactElement } from "react";
import { SkeletonArea, SkeletonBlock } from "@/components/Skeleton";

/** 화면을 넘칠 만큼의 칸 수. 넘친 칸은 SkeletonArea가 자른다 */
const TILE_KEYS = ["a", "b", "c", "d", "e", "f"] as const;

/** 기록 탭을 불러오는 동안의 뼈대: 2열 칸(AlbumGrid와 같은 간격). 맨 앞 올해 묶음에는 연도 줄이 없어 칸만 그린다(#611) */
export const AlbumGridSkeleton = (): ReactElement => (
  <SkeletonArea className="mt-[11px]">
    <div className="grid grid-cols-2 gap-1.5">
      {TILE_KEYS.map((key) => (
        <SkeletonBlock key={key} className="aspect-[4/5] rounded-[8px]" />
      ))}
    </div>
  </SkeletonArea>
);
