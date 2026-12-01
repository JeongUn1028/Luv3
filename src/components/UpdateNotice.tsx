import { Suspense, type ReactElement } from "react";
import { loadUpdateNotice } from "@/lib/app-info/update-notice-server";
import { UpdateNoticeDialog } from "./UpdateNoticeDialog";

const UpdateNoticeLoader = async (): Promise<ReactElement | undefined> => {
  const release = await loadUpdateNotice();
  return release ? <UpdateNoticeDialog release={release} /> : undefined;
};

/**
 * 새 버전이 된 뒤 처음 열 때 바뀐 것을 한 번 보여 주는 창(#517). 띄울지는 서버에서 정한다.
 * 루트 레이아웃은 앱을 열 때(문서를 새로 받을 때)만 그려지므로 그때 한 번 확인한다.
 * 쿠키를 읽어 <Suspense> 안에서 불러오고, 화면이 아니라 뼈대 없이 기다려 화면 그리기를 막지 않는다.
 *
 * @example <UpdateNotice />
 */
export const UpdateNotice = (): ReactElement => (
  <Suspense fallback={null}>
    <UpdateNoticeLoader />
  </Suspense>
);
