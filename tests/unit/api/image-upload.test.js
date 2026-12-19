import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/lib/octokit/app.js", () => ({
  default: {
    oauth: { octokit: { request: vi.fn() } },
  },
}));

const uploadMock = vi.fn();

import app from "../../../src/lib/octokit/app.js";
import {
  ImageUploadConfigurationError,
  ImageUploadProviderError,
  ImageUploadValidationError,
  registerImageUploadAdapter,
} from "../../../src/lib/uploads/image-upload-adapter.js";
import { POST } from "../../../src/pages/api/uploads/images.js";

function createContext({
  token = "token",
  origin = "https://site.test",
  formData,
} = {}) {
  return {
    request: {
      url: "https://site.test/api/uploads/images",
      headers: new Headers(origin ? { origin } : {}),
      formData: async () => formData ?? new FormData(),
    },
    cookies: { get: () => (token ? { value: token } : undefined) },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  registerImageUploadAdapter("imagekit", () => ({ upload: uploadMock }));
  app.oauth.octokit.request.mockResolvedValue({ status: 200 });
  uploadMock.mockResolvedValue({
    url: "https://ik.imagekit.io/demo/image.webp",
    provider: "imagekit",
    providerId: "file-123",
    contentType: "image/webp",
    size: 2048,
  });
});

describe("image upload endpoint", () => {
  it("rejects missing origin and unauthenticated requests", async () => {
    const missingOrigin = await POST(createContext({ origin: null }));
    expect(missingOrigin.status).toBe(403);

    const unauthenticated = await POST(createContext({ token: null }));
    expect(unauthenticated.status).toBe(401);
  });

  it("rejects cross-origin uploads", async () => {
    const response = await POST(
      createContext({ origin: "https://malicious.example" }),
    );

    expect(response.status).toBe(403);
  });

  it("rejects requests without exactly one file", async () => {
    const missing = await POST(createContext());
    expect(missing.status).toBe(400);

    const formData = new FormData();
    formData.append(
      "file",
      new File(["one"], "one.png", { type: "image/png" }),
    );
    formData.append(
      "file",
      new File(["two"], "two.png", { type: "image/png" }),
    );

    const multiple = await POST(createContext({ formData }));
    expect(multiple.status).toBe(400);
  });

  it("uploads one file with generic folder and alt metadata", async () => {
    const formData = new FormData();
    formData.append(
      "file",
      new File([new Uint8Array([1, 2, 3])], "image.webp", {
        type: "image/webp",
      }),
    );
    formData.set("folder", "articles/covers");
    formData.set("altText", "Article cover");

    const response = await POST(createContext({ formData }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      image: {
        url: "https://ik.imagekit.io/demo/image.webp",
        provider: "imagekit",
        providerId: "file-123",
        contentType: "image/webp",
        size: 2048,
      },
    });
    expect(uploadMock).toHaveBeenCalledWith(
      expect.objectContaining({
        folder: "articles/covers",
        altText: "Article cover",
      }),
    );
  });

  it("maps validation errors to 400 responses", async () => {
    uploadMock.mockRejectedValueOnce(
      new ImageUploadValidationError("Images must be 10 MB or smaller."),
    );

    const formData = new FormData();
    formData.append(
      "file",
      new File(["image"], "image.png", { type: "image/png" }),
    );

    const response = await POST(createContext({ formData }));
    expect(response.status).toBe(400);
  });

  it("maps missing provider configuration to 503", async () => {
    uploadMock.mockRejectedValueOnce(
      new ImageUploadConfigurationError("Missing ImageKit configuration."),
    );

    const formData = new FormData();
    formData.append(
      "file",
      new File(["image"], "image.png", { type: "image/png" }),
    );

    const response = await POST(createContext({ formData }));
    expect(response.status).toBe(503);
  });

  it("maps provider failures to 502", async () => {
    uploadMock.mockRejectedValueOnce(
      new ImageUploadProviderError("ImageKit could not upload the image."),
    );

    const formData = new FormData();
    formData.append(
      "file",
      new File(["image"], "image.png", { type: "image/png" }),
    );

    const response = await POST(createContext({ formData }));
    expect(response.status).toBe(502);
  });
});
