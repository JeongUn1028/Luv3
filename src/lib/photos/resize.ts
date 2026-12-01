import type { Options } from "browser-image-compression";
import { HEIC_EXTENSION, isAcceptedPhoto, isHeic } from "./accepted";
import { toImageCompressionLibUrl } from "./compression-lib";
import { PhotoError } from "./errors";
import { BUCKET_FILE_SIZE_LIMIT, DETAIL_MAX_EDGE, MEDIUM_MAX_EDGE, ORIGINAL_MAX_EDGE, THUMB_MAX_EDGE, UPLOAD_CONTENT_TYPE } from "./limits";

// 줄이기는 화면을 그리는 스레드를 막지 않도록 웹 워커에서 한다(#312). 워커는 라이브러리 스크립트를 다시 불러오는데,
// 기본값(jsdelivr CDN)은 CSP에 막히고 CDN이 느리면 저장도 느려져 우리 주소의 사본을 쓴다(compressWithOptions에서 넣음).
// 워커를 만들지 못하거나 워커에서 실패하면 라이브러리가 메인 스레드에서 다시 줄인다.
// 라이브러리는 결과가 원래 파일보다 크면 화질을 0.95배씩 최대 10번 낮춰, 이미 압축된 작은 사진이 뭉개진다.
// 다시 낮추는 횟수를 한 번으로 묶는다(최저 화질 = initialQuality × 0.95).
// preserveExif는 기본값(false)을 둬 위치 정보(GPS) 같은 EXIF를 지운다.
const BASE_OPTIONS = {
  fileType: UPLOAD_CONTENT_TYPE,
  useWebWorker: true,
  maxIteration: 1,
} as const satisfies Options;

const ORIGINAL_OPTIONS = {
  ...BASE_OPTIONS,
  maxWidthOrHeight: ORIGINAL_MAX_EDGE,
  initialQuality: 0.85,
} as const satisfies Options;

const THUMB_OPTIONS = {
  ...BASE_OPTIONS,
  maxWidthOrHeight: THUMB_MAX_EDGE,
  initialQuality: 0.8,
} as const satisfies Options;

const DETAIL_OPTIONS = {
  ...BASE_OPTIONS,
  maxWidthOrHeight: DETAIL_MAX_EDGE,
  initialQuality: 0.85,
} as const satisfies Options;

const MEDIUM_OPTIONS = {
  ...BASE_OPTIONS,
  maxWidthOrHeight: MEDIUM_MAX_EDGE,
  initialQuality: 0.85,
} as const satisfies Options;

export interface ResizedPhoto {
  /** 긴 변 2000px JPEG(크게 보기용) */
  original: Blob;
  /** 긴 변 1200px JPEG(기록 상세 사진 칸용, #411) */
  medium: Blob;
  /** 긴 변 600px JPEG(앨범 그리드용) */
  thumb: Blob;
}

export interface ResizedCouplePhoto {
  /** 긴 변 2000px JPEG(원본 보관용) */
  original: Blob;
  /** 긴 변 1100px JPEG(홈 커플 사진 카드용) */
  medium: Blob;
}

// heic2any는 libheif를 품고 있어 크고(약 2.7MB), 불러올 때 window가 필요하다. HEIC를 고른 경우에만 불러온다.
const convertHeicToJpeg = async (file: File): Promise<File> => {
  try {
    const { default: heic2any } = await import("heic2any");
    const converted = await heic2any({ blob: file, toType: UPLOAD_CONTENT_TYPE, quality: 0.92 });
    // 라이브 포토처럼 여러 장이 든 HEIC는 첫 장을 쓴다
    const first = Array.isArray(converted) ? converted[0] : converted;
    if (!first) throw new Error("변환한 사진이 비어 있습니다");
    return new File([first], file.name.replace(HEIC_EXTENSION, ".jpg"), { type: UPLOAD_CONTENT_TYPE });
  } catch (error) {
    throw new PhotoError("decode-failed", { cause: error });
  }
};

type ImageCompressionModule = typeof import("browser-image-compression");

// 줄이기 라이브러리는 바로 불러오면 기록 작성·고치기 화면의 첫 묶음에 실려, 사진을 고르거나 줄일 때 받는다(#511).
// 한 번 받은 모듈을 다시 쓰고, 받지 못했으면(끊김, 배포로 예전 파일이 사라짐) 비워 다음에 다시 받는다
let imageCompressionModule: Promise<ImageCompressionModule> | undefined;

const importImageCompression = (): Promise<ImageCompressionModule> => {
  imageCompressionModule ??= import("browser-image-compression").catch((error: unknown) => {
    imageCompressionModule = undefined;
    throw error;
  });
  return imageCompressionModule;
};

/**
 * 사진 줄이기 라이브러리를 미리 받아 둔다. 사진을 고를 때 불러 저장할 때 받느라 늦지 않고, 그사이 배포돼 예전 파일이 사라져도 받아 둔 것을 쓴다.
 * 받지 못하면 기록만 남긴다. 줄일 때 다시 받는다.
 *
 * @example preloadPhotoResize();
 */
export const preloadPhotoResize = (): void => {
  importImageCompression().catch((error: unknown) => console.error(new Error("사진 줄이기 라이브러리를 미리 받지 못했습니다.", { cause: error })));
};

// 라이브러리 타입은 File을 돌려준다고 하지만, Chrome(OffscreenCanvas)에서는 name만 붙인 Blob이 온다
const compress = async (file: File, options: Options): Promise<File> => {
  // 라이브러리 파일을 받지 못한 것은 사진 탓이 아니므로 "사진을 읽지 못했어요"(decode-failed)로 바꾸지 않고 그대로 던진다
  const { default: imageCompression } = await importImageCompression();
  try {
    return await imageCompression(file, { ...options, libURL: toImageCompressionLibUrl(location.origin) });
  } catch (error) {
    throw new PhotoError("decode-failed", { cause: error });
  }
};

// 작은 사본은 원본용보다 클 수 없어 버킷 제한은 원본용만 확인한다
const resizeOriginal = async (file: File): Promise<File> => {
  if (!isAcceptedPhoto(file)) throw new PhotoError("unsupported-type");

  const source = isHeic(file) ? await convertHeicToJpeg(file) : file;
  const original = await compress(source, ORIGINAL_OPTIONS);
  if (original.size > BUCKET_FILE_SIZE_LIMIT) throw new PhotoError("too-large");
  return original;
};

/**
 * 고른 사진을 원본용(긴 변 2000px)·상세용(긴 변 1200px)·썸네일(긴 변 600px) JPEG 세 벌로 줄인다. 브라우저에서만 쓴다.
 * JPEG·PNG·WebP·HEIC를 받고, HEIC는 먼저 JPEG로 바꾼다. 원래 사진이 기준보다 작으면 키우지 않는다.
 *
 * @throws {PhotoError} 받지 않는 형식이거나(`unsupported-type`) 읽지 못했거나(`decode-failed`) 버킷 제한을 넘으면(`too-large`)
 * @example
 * const { original, medium, thumb } = await resizePhoto(input.files[0])
 */
export const resizePhoto = async (file: File): Promise<ResizedPhoto> => {
  const original = await resizeOriginal(file);
  // 수천만 화소 원본을 다시 읽는 것보다 이미 줄인 원본용에서 만드는 편이 빠르다.
  // 썸네일을 상세용에서 만들면 조금 더 빠르지만, 두 번 압축해 화질이 떨어지지 않게 둘 다 원본용에서 만든다
  const medium = await compress(original, DETAIL_OPTIONS);
  const thumb = await compress(original, THUMB_OPTIONS);

  return { original, medium, thumb };
};

/**
 * 고른 커플 사진을 원본용(긴 변 2000px)·홈 카드용(긴 변 1100px) JPEG 두 벌로 줄인다. 브라우저에서만 쓴다.
 * 받는 형식과 HEIC 변환, 키우지 않는 것은 `resizePhoto`와 같다.
 *
 * @throws {PhotoError} 받지 않는 형식이거나(`unsupported-type`) 읽지 못했거나(`decode-failed`) 버킷 제한을 넘으면(`too-large`)
 * @example
 * const { original, medium } = await resizeCouplePhoto(input.files[0])
 */
export const resizeCouplePhoto = async (file: File): Promise<ResizedCouplePhoto> => {
  const original = await resizeOriginal(file);
  const medium = await compress(original, MEDIUM_OPTIONS);

  return { original, medium };
};
