import imageCompression from "browser-image-compression";
import heic2any from "heic2any";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PhotoError } from "./errors";
import { BUCKET_FILE_SIZE_LIMIT } from "./limits";
import { resizeCouplePhoto, resizePhoto } from "./resize";

// 실제 리사이즈는 브라우저 canvas가 필요해 단위 테스트에서는 라이브러리를 대신하고,
// 어떤 옵션으로 몇 번 부르는지와 결과 처리만 확인한다. 실제 크기는 브라우저 확인에서 본다.
vi.mock("browser-image-compression", () => ({ default: vi.fn() }));
vi.mock("heic2any", () => ({ default: vi.fn() }));

const compressMock = vi.mocked(imageCompression);
const heicMock = vi.mocked(heic2any);

const jpeg = (name: string, size = 10) => new File([new Uint8Array(size)], name, { type: "image/jpeg" });

beforeEach(() => {
  vi.stubGlobal("location", { origin: "http://localhost:3000" });
  compressMock.mockReset();
  heicMock.mockReset();
  compressMock.mockImplementation(async (file, options) =>
    jpeg(`${options.maxWidthOrHeight}-${file.name}`),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("resizeCouplePhoto", () => {
  // 홈 카드는 폭 약 360px × 화면 배율 3이라 2000px 원본은 필요보다 크다(#218)
  it("긴 변 2000px 원본용과, 그것에서 줄인 긴 변 1100px 홈 카드용을 JPEG로 만든다", async () => {
    const result = await resizeCouplePhoto(jpeg("a.jpg"));

    expect(compressMock).toHaveBeenCalledTimes(2);
    const [originalOptions, mediumOptions] = compressMock.mock.calls.map(([, options]) => options);
    expect(originalOptions).toMatchObject({ maxWidthOrHeight: 2000, fileType: "image/jpeg", maxIteration: 1, useWebWorker: true });
    expect(mediumOptions).toMatchObject({ maxWidthOrHeight: 1100, fileType: "image/jpeg", maxIteration: 1, useWebWorker: true });
    expect(result.original).toMatchObject({ name: "2000-a.jpg" });
    expect(result.medium).toMatchObject({ name: "1100-2000-a.jpg" });
  });

  it("원본용이 버킷 제한을 넘으면 홈 카드용을 만들지 않고 에러를 낸다", async () => {
    compressMock.mockImplementationOnce(async () => jpeg("big.jpg", BUCKET_FILE_SIZE_LIMIT + 1));

    await expect(resizeCouplePhoto(jpeg("a.jpg"))).rejects.toThrow(new PhotoError("too-large"));
    expect(compressMock).toHaveBeenCalledTimes(1);
  });
});

describe("resizePhoto", () => {
  // 상세 사진 칸은 폭 약 361px × 화면 배율 3이라 2000px 원본은 필요보다 크다. 원본은 크게 보기(#350)에 쓴다(#411)
  it("긴 변 2000px 원본용, 긴 변 1200px 상세용, 긴 변 600px 썸네일을 JPEG로 만든다", async () => {
    const result = await resizePhoto(jpeg("a.jpg"));

    expect(compressMock).toHaveBeenCalledTimes(3);
    const [originalOptions, mediumOptions, thumbOptions] = compressMock.mock.calls.map(([, options]) => options);
    expect(originalOptions).toMatchObject({ maxWidthOrHeight: 2000, fileType: "image/jpeg" });
    expect(mediumOptions).toMatchObject({ maxWidthOrHeight: 1200, fileType: "image/jpeg" });
    expect(thumbOptions).toMatchObject({ maxWidthOrHeight: 600, fileType: "image/jpeg" });
    expect(result.original).toMatchObject({ name: "2000-a.jpg" });
    expect(result.medium).toMatchObject({ name: "1200-2000-a.jpg" });
    expect(result.thumb).toMatchObject({ name: "600-2000-a.jpg" });
  });

  // 라이브러리는 결과가 원래 파일보다 크면 작아질 때까지 화질을 0.95배씩 최대 10번 낮춘다.
  // 이미 압축된 작은 사진이 뭉개지지 않도록 다시 낮추는 횟수를 한 번으로 묶는다.
  it("화질을 다시 낮추는 횟수를 한 번으로 제한한다", async () => {
    await resizePhoto(jpeg("a.jpg"));

    for (const [, options] of compressMock.mock.calls) {
      expect(options.maxIteration).toBe(1);
    }
  });

  // 줄이기가 화면을 그리는 스레드를 막지 않도록 웹 워커에서 하되, 라이브러리 기본값(jsdelivr CDN)은 CSP에 막혀
  // 메인 스레드로 돌아가므로 우리 주소의 사본을 넘긴다(#312)
  it("우리 주소의 라이브러리 사본을 쓰는 웹 워커에서 줄인다", async () => {
    // Arrange
    vi.stubGlobal("location", { origin: "https://luv3.test" });

    // Act
    await resizePhoto(jpeg("a.jpg"));

    // Assert
    expect(compressMock).toHaveBeenCalledTimes(3);
    for (const [, options] of compressMock.mock.calls) {
      expect(options).toMatchObject({ useWebWorker: true, libURL: "https://luv3.test/vendor/browser-image-compression-2.0.2.js" });
    }
  });

  // canvas로 다시 그려 저장하므로 위치 정보(GPS) 같은 EXIF가 빠진다
  it("EXIF를 남기지 않는다", async () => {
    await resizePhoto(jpeg("a.jpg"));

    for (const [, options] of compressMock.mock.calls) {
      expect(options.preserveExif).not.toBe(true);
    }
  });

  it("상세용과 썸네일은 원본 파일이 아니라 줄인 원본용 사진에서 만든다", async () => {
    await resizePhoto(jpeg("a.jpg"));

    expect(compressMock.mock.calls.slice(1).map(([file]) => file.name)).toEqual(["2000-a.jpg", "2000-a.jpg"]);
  });

  it("HEIC는 JPEG로 바꾼 뒤 줄인다", async () => {
    heicMock.mockResolvedValue(new Blob([new Uint8Array(5)], { type: "image/jpeg" }));

    await resizePhoto(new File([new Uint8Array(5)], "IMG_0001.HEIC", { type: "image/heic" }));

    expect(heicMock).toHaveBeenCalledWith(expect.objectContaining({ toType: "image/jpeg" }));
    const converted = compressMock.mock.calls[0]?.[0];
    expect(converted?.type).toBe("image/jpeg");
    expect(converted?.name).toBe("IMG_0001.jpg");
  });

  it("HEIC를 바꾼 결과가 비어 있으면 읽지 못한 사진으로 알린다", async () => {
    heicMock.mockResolvedValue([]);

    await expect(resizePhoto(new File([], "empty.heic", { type: "image/heic" }))).rejects.toMatchObject({ reason: "decode-failed" });
    expect(compressMock).not.toHaveBeenCalled();
  });

  it("HEIC 안에 사진이 여러 장이면 첫 장을 쓴다", async () => {
    const first = new Blob([new Uint8Array(3)], { type: "image/jpeg" });
    heicMock.mockResolvedValue([first, new Blob([new Uint8Array(4)], { type: "image/jpeg" })]);

    await resizePhoto(new File([], "live.heic", { type: "image/heic" }));

    expect(compressMock.mock.calls[0]?.[0].size).toBe(3);
  });

  it("HEIC 변환에 실패하면 사진을 열 수 없다는 에러를 낸다", async () => {
    heicMock.mockRejectedValue(new Error("ERR_LIBHEIF"));

    await expect(resizePhoto(new File([], "a.heic", { type: "image/heic" }))).rejects.toMatchObject({
      reason: "decode-failed",
    });
    expect(compressMock).not.toHaveBeenCalled();
  });

  it.each([
    ["image/png", "a.png"],
    ["image/webp", "a.webp"],
    ["", "IMG_0001.JPG"],
    ["application/octet-stream", "IMG_0001.jpeg"],
  ])("%j 형식의 %s는 줄여서 올린다", async (type, name) => {
    await expect(resizePhoto(new File([new Uint8Array(5)], name, { type }))).resolves.toBeDefined();
  });

  // SVG는 크기 정보가 없을 수 있고, GIF는 첫 장면만 남아 사진으로 다루지 않는다
  it.each([
    ["image/svg+xml", "a.svg"],
    ["image/gif", "a.gif"],
    ["application/octet-stream", "a.pdf"],
    ["", "note.txt"],
  ])("%j 형식의 %s는 거부한다", async (type, name) => {
    await expect(resizePhoto(new File([new Uint8Array(5)], name, { type }))).rejects.toMatchObject({
      reason: "unsupported-type",
    });
    expect(compressMock).not.toHaveBeenCalled();
  });

  it("사진이 아닌 파일은 줄이지 않고 거부한다", async () => {
    const promise = resizePhoto(new File(["%PDF"], "a.pdf", { type: "application/pdf" }));

    await expect(promise).rejects.toBeInstanceOf(PhotoError);
    await expect(promise).rejects.toMatchObject({ reason: "unsupported-type" });
    expect(compressMock).not.toHaveBeenCalled();
  });

  it("브라우저가 사진을 읽지 못하면 사진을 열 수 없다는 에러를 낸다", async () => {
    compressMock.mockRejectedValue(new Error("Error while loading image"));

    await expect(resizePhoto(jpeg("broken.jpg"))).rejects.toMatchObject({ reason: "decode-failed" });
  });

  // 버킷이 5MB를 넘는 파일을 거부하므로, 올리기 전에 알 수 있게 한다
  it("줄인 결과가 버킷 용량 제한을 넘으면 에러를 낸다", async () => {
    compressMock.mockResolvedValueOnce(jpeg("huge.jpg", BUCKET_FILE_SIZE_LIMIT + 1));

    await expect(resizePhoto(jpeg("a.jpg"))).rejects.toMatchObject({ reason: "too-large" });
    expect(compressMock).toHaveBeenCalledTimes(1); // 상세용·썸네일은 만들지 않는다
  });

  it("버킷 용량 제한과 같은 크기는 허용한다", async () => {
    compressMock.mockResolvedValueOnce(jpeg("limit.jpg", BUCKET_FILE_SIZE_LIMIT));

    await expect(resizePhoto(jpeg("a.jpg"))).resolves.toBeDefined();
  });
});

// 줄이기 라이브러리는 첫 묶음에 싣지 않고 사진을 고르거나 줄일 때 받는다(#511).
// 받지 못하는 경우(끊김, 배포로 예전 파일이 사라짐)를 만들려고, 테스트마다 모듈을 새로 불러와 받아 둔 라이브러리를 비운다
describe("사진 줄이기 라이브러리 늦게 받기", () => {
  /** 처음 `failCount`번은 라이브러리 파일을 받지 못하는 resize 모듈을 새로 불러온다 */
  const importResizeWithFailures = async (failCount: number): Promise<typeof import("./resize")> => {
    let attempts = 0;
    vi.resetModules();
    vi.doMock("browser-image-compression", () => {
      attempts += 1;
      if (attempts <= failCount) throw new Error("파일을 받지 못함");
      return { default: vi.fn(async (file: File) => file) };
    });
    return import("./resize");
  };

  afterEach(() => {
    vi.doUnmock("browser-image-compression");
    vi.restoreAllMocks();
  });

  it("미리 받지 못하면 던지지 않고 기록만 남긴다", async () => {
    // Arrange
    const { preloadPhotoResize } = await importResizeWithFailures(1);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    // Act
    preloadPhotoResize();

    // Assert
    await vi.waitFor(() => expect(consoleError).toHaveBeenCalledOnce());
  });

  it("줄일 때 받지 못하면 사진을 읽지 못했다는 오류로 바꾸지 않고, 다시 줄이면 라이브러리를 다시 받아 줄인다", async () => {
    // Arrange
    const { resizePhoto: resizeLazily } = await importResizeWithFailures(1);
    const { PhotoError: LazyPhotoError } = await import("./errors");

    // Act
    const failed = resizeLazily(jpeg("a.jpg"));

    // Assert: 사진 탓이 아니므로 "사진을 읽지 못했어요" 대신 저장 실패 안내가 나가게 한다
    await expect(failed).rejects.toThrow();
    await expect(failed).rejects.not.toBeInstanceOf(LazyPhotoError);

    // Act & Assert: 받지 못한 것을 기억하지 않고 다시 받는다
    await expect(resizeLazily(jpeg("a.jpg"))).resolves.toMatchObject({ original: { name: "a.jpg" } });
  });

  it("미리 받아 두면 줄일 때 다시 받지 않는다", async () => {
    // Arrange
    const { preloadPhotoResize, resizePhoto: resizeLazily } = await importResizeWithFailures(0);
    const library = await import("browser-image-compression");

    // Act
    preloadPhotoResize();
    await resizeLazily(jpeg("a.jpg"));

    // Assert: 원본용·상세용·썸네일 세 번 모두 미리 받은 라이브러리로 줄인다
    expect(vi.mocked(library.default)).toHaveBeenCalledTimes(3);
  });
});
