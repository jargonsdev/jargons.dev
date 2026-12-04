import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildImageUploadFileName,
  createImageUploadAdapter,
  ImageUploadConfigurationError,
  ImageUploadValidationError,
  MAX_IMAGE_UPLOAD_SIZE,
  normalizeUploadedImage,
  validateImageUpload,
} from "../../../src/lib/uploads/image-upload-adapter.js";
import "../../../src/lib/uploads/imagekit-adapter.js";
import {
  createImageKitAdapter,
  ImageKitUploadAdapter,
} from "../../../src/lib/uploads/imagekit-adapter.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("general image upload validation", () => {
  it("accepts supported image files below the size limit", () => {
    expect(() =>
      validateImageUpload({
        name: "cover.webp",
        type: "image/webp",
        size: 1024,
      }),
    ).not.toThrow();
  });

  it("rejects unsupported MIME types", () => {
    expect(() =>
      validateImageUpload({
        name: "cover.pdf",
        type: "application/pdf",
        size: 1024,
      }),
    ).toThrow(ImageUploadValidationError);
  });

  it("rejects empty and oversized files", () => {
    expect(() =>
      validateImageUpload({
        name: "empty.png",
        type: "image/png",
        size: 0,
      }),
    ).toThrow(ImageUploadValidationError);
    expect(() =>
      validateImageUpload({
        name: "large.jpg",
        type: "image/jpeg",
        size: MAX_IMAGE_UPLOAD_SIZE + 1,
      }),
    ).toThrow(ImageUploadValidationError);
  });

  it("creates collision-safe sanitized file names", () => {
    const first = buildImageUploadFileName("My Image.PNG");
    const second = buildImageUploadFileName("My Image.PNG");

    expect(first).toMatch(/^my-image-[a-z0-9-]+\.png$/);
    expect(second).not.toBe(first);
  });
});

describe("normalized upload results", () => {
  it("normalizes ImageKit URL and metadata", () => {
    expect(
      normalizeUploadedImage(
        {
          fileId: "file-123",
          url: "https://ik.imagekit.io/demo/article.webp",
          mime: "image/webp",
          size: 2048,
          width: 1600,
          height: 900,
        },
        "imagekit",
        { contentType: "image/webp", size: 2048 },
      ),
    ).toEqual({
      url: "https://ik.imagekit.io/demo/article.webp",
      provider: "imagekit",
      providerId: "file-123",
      contentType: "image/webp",
      size: 2048,
      width: 1600,
      height: 900,
    });
  });

  it("rejects missing or invalid public URLs", () => {
    expect(() => normalizeUploadedImage({}, "imagekit")).toThrow();
    expect(() =>
      normalizeUploadedImage({ url: "javascript:alert(1)" }, "imagekit"),
    ).toThrow();
  });
});

describe("ImageKit upload adapter", () => {
  it("reports missing configuration", () => {
    const adapter = createImageKitAdapter({
      IMAGEKIT_PUBLIC_KEY: "",
      IMAGEKIT_PRIVATE_KEY: "",
      IMAGEKIT_URL_ENDPOINT: "",
      IMAGEKIT_UPLOAD_FOLDER: "images/uploads",
    });

    expect(() => adapter.validateConfig()).toThrow(
      ImageUploadConfigurationError,
    );
  });

  it("uploads multipart data and normalizes the provider response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          fileId: "file-123",
          url: "https://ik.imagekit.io/demo/article.webp",
          mime: "image/webp",
          size: 2048,
          width: 1600,
          height: 900,
        }),
      }),
    );

    const adapter = new ImageKitUploadAdapter({
      publicKey: "public-key",
      privateKey: "private-key",
      urlEndpoint: "https://ik.imagekit.io/demo",
      folder: "images/uploads",
    });
    const file = new File([new Uint8Array([1, 2, 3])], "image.webp", {
      type: "image/webp",
    });

    const uploaded = await adapter.upload({ file, altText: "Uploaded image" });

    expect(uploaded.provider).toBe("imagekit");
    expect(uploaded.url).toBe("https://ik.imagekit.io/demo/article.webp");

    const [url, options] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe("https://upload.imagekit.io/api/v1/files/upload");
    expect(options.method).toBe("POST");
    expect(options.headers.Authorization).toMatch(/^Basic /);
    expect(options.body).toBeInstanceOf(FormData);
  });

  it("rejects unsupported providers", () => {
    expect(() =>
      createImageUploadAdapter({
        IMAGE_UPLOAD_PROVIDER: "imgbb",
      }),
    ).toThrow(ImageUploadConfigurationError);
  });
});
