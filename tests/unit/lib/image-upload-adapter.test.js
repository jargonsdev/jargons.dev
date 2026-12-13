import { afterEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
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
import "../../../src/lib/uploads/imgbb-adapter.js";
import {
  createImgBBAdapter,
  ImgBBUploadAdapter,
} from "../../../src/lib/uploads/imgbb-adapter.js";
import "../../../src/lib/uploads/cloudflare-r2-adapter.js";
import {
  CloudflareR2UploadAdapter,
  createCloudflareR2Adapter,
} from "../../../src/lib/uploads/cloudflare-r2-adapter.js";
import { PutObjectCommand } from "@aws-sdk/client-s3";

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
    const png = await sharp({
      create: { width: 3, height: 2, channels: 3, background: "red" },
    })
      .png()
      .toBuffer();
    const file = new File([png], "image.png", { type: "image/png" });

    const uploaded = await adapter.upload({ file, altText: "Uploaded image" });

    expect(uploaded.provider).toBe("imagekit");
    expect(uploaded.url).toBe("https://ik.imagekit.io/demo/article.webp");

    const [url, options] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe("https://upload.imagekit.io/api/v1/files/upload");
    expect(options.method).toBe("POST");
    expect(options.headers.Authorization).toMatch(/^Basic /);
    expect(options.body).toBeInstanceOf(FormData);
    const uploadedFile = options.body.get("file");
    expect(uploadedFile.type).toBe("image/webp");
    expect(uploadedFile.name).toMatch(/\.webp$/);
    expect(
      (await sharp(Buffer.from(await uploadedFile.arrayBuffer())).metadata())
        .format,
    ).toBe("webp");
  });

  it("selects the registered ImgBB provider", () => {
    const adapter = createImageUploadAdapter({
      IMAGE_UPLOAD_PROVIDER: "imgbb",
      IMGBB_API_KEY: "test-key",
    });

    expect(adapter).toBeInstanceOf(ImgBBUploadAdapter);
  });

  it("selects the registered Cloudflare R2 provider", () => {
    const adapter = createImageUploadAdapter({
      IMAGE_UPLOAD_PROVIDER: "cloudflare-r2",
      CLOUDFLARE_R2_ACCOUNT_ID: "account-id",
      CLOUDFLARE_R2_ACCESS_KEY_ID: "access-key",
      CLOUDFLARE_R2_SECRET_ACCESS_KEY: "secret-key",
      CLOUDFLARE_R2_BUCKET_NAME: "images",
      CLOUDFLARE_R2_PUBLIC_URL: "https://images.example.com",
    });

    expect(adapter).toBeInstanceOf(CloudflareR2UploadAdapter);
  });

  it("reports missing Cloudflare R2 configuration", () => {
    const adapter = createCloudflareR2Adapter({
      CLOUDFLARE_R2_ACCOUNT_ID: "",
      CLOUDFLARE_R2_ACCESS_KEY_ID: "",
      CLOUDFLARE_R2_SECRET_ACCESS_KEY: "",
      CLOUDFLARE_R2_BUCKET_NAME: "",
      CLOUDFLARE_R2_PUBLIC_URL: "",
    });

    expect(() => adapter.validateConfig()).toThrow(
      ImageUploadConfigurationError,
    );
  });

  it("uploads to R2 and returns a public image URL", async () => {
    const client = { send: vi.fn().mockResolvedValue({}) };
    const adapter = new CloudflareR2UploadAdapter({
      accountId: "account-id",
      accessKeyId: "access-key",
      secretAccessKey: "secret-key",
      bucketName: "images",
      publicUrl: "https://images.example.com/",
      folder: "uploads",
      client,
    });
    const png = await sharp({
      create: { width: 3, height: 2, channels: 3, background: "red" },
    })
      .png()
      .toBuffer();
    const file = new File([png], "my image.png", {
      type: "image/png",
    });

    const uploaded = await adapter.upload({ file, altText: "A sample image" });

    expect(uploaded).toMatchObject({
      url: expect.stringMatching(
        /^https:\/\/images\.example\.com\/uploads\/my-image-[^/]+\.webp$/,
      ),
      provider: "cloudflare-r2",
      contentType: "image/webp",
      width: 3,
      height: 2,
    });
    expect(client.send).toHaveBeenCalledOnce();
    const [command] = client.send.mock.calls[0];
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command.input).toMatchObject({
      Bucket: "images",
      Key: expect.stringMatching(/^uploads\/my-image-[^/]+\.webp$/),
      ContentType: "image/webp",
      Metadata: { "alt-text": "A sample image" },
    });
    expect(command.input.ContentLength).toBe(command.input.Body.length);
    expect(uploaded.size).toBe(command.input.Body.length);
    expect((await sharp(command.input.Body).metadata()).format).toBe("webp");
  });

  it("preserves animation when converting a GIF for R2", async () => {
    const pixels = Buffer.from([
      255, 0, 0, 255, 0, 0, 255, 0, 0, 255, 0, 0, 0, 0, 255, 0, 0, 255, 0, 0,
      255, 0, 0, 255,
    ]);
    const gif = await sharp(pixels, {
      raw: { width: 2, height: 4, channels: 3, pageHeight: 2 },
    })
      .gif({ delay: [100, 100], loop: 0 })
      .toBuffer();
    const client = { send: vi.fn().mockResolvedValue({}) };
    const adapter = new CloudflareR2UploadAdapter({
      accountId: "account-id",
      accessKeyId: "access-key",
      secretAccessKey: "secret-key",
      bucketName: "images",
      publicUrl: "https://images.example.com",
      client,
    });

    const uploaded = await adapter.upload({
      file: new File([gif], "animation.gif", { type: "image/gif" }),
    });

    const command = client.send.mock.calls[0][0];
    const metadata = await sharp(command.input.Body, {
      animated: true,
    }).metadata();
    expect(uploaded.url).toMatch(/\.webp$/);
    expect(command.input.ContentType).toBe("image/webp");
    expect(metadata.format).toBe("webp");
    expect(metadata.pages).toBe(2);
    expect(uploaded.height).toBe(2);
  });

  it("reports missing ImgBB configuration", () => {
    const adapter = createImgBBAdapter({ IMGBB_API_KEY: "" });

    expect(() => adapter.validateConfig()).toThrow(
      ImageUploadConfigurationError,
    );
  });

  it("uploads and normalizes an ImgBB response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            id: "imgbb-123",
            url: "https://i.ibb.co/example/image.webp",
            display_url: "https://i.ibb.co/example/display.webp",
            width: 1600,
            height: 900,
          },
        }),
      }),
    );

    const adapter = new ImgBBUploadAdapter({ apiKey: "test-key" });
    const input = await sharp({
      create: { width: 2, height: 2, channels: 3, background: "red" },
    })
      .png()
      .toBuffer();
    const file = new File([input], "image.png", { type: "image/png" });

    const uploaded = await adapter.upload({ file });

    expect(uploaded).toMatchObject({
      url: "https://i.ibb.co/example/image.webp",
      provider: "imgbb",
      providerId: "imgbb-123",
      contentType: "image/webp",
      width: 1600,
      height: 900,
    });

    const [url, options] = vi.mocked(fetch).mock.calls[0];
    expect(url.toString()).toContain(
      "https://api.imgbb.com/1/upload?key=test-key",
    );
    expect(options.method).toBe("POST");
    expect(options.body).toBeInstanceOf(FormData);
    const uploadedFile = options.body.get("image");
    expect(uploadedFile.type).toBe("image/webp");
    expect(uploadedFile.name).toMatch(/\.webp$/);
    expect(uploaded.size).toBe(uploadedFile.size);
    expect(
      (await sharp(Buffer.from(await uploadedFile.arrayBuffer())).metadata())
        .format,
    ).toBe("webp");
  });

  it("preserves animation when converting a GIF to WebP", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            id: "animation",
            url: "https://i.ibb.co/example/animation.webp",
          },
        }),
      }),
    );
    const pixels = Buffer.from([
      255, 0, 0, 255, 0, 0, 255, 0, 0, 255, 0, 0, 0, 0, 255, 0, 0, 255, 0, 0,
      255, 0, 0, 255,
    ]);
    const gif = await sharp(pixels, {
      raw: { width: 2, height: 4, channels: 3, pageHeight: 2 },
    })
      .gif({ delay: [100, 100], loop: 0 })
      .toBuffer();
    const adapter = new ImgBBUploadAdapter({ apiKey: "test-key" });

    const uploaded = await adapter.upload({
      file: new File([gif], "animation.gif", { type: "image/gif" }),
    });

    const uploadedFile = vi.mocked(fetch).mock.calls[0][1].body.get("image");
    const metadata = await sharp(
      Buffer.from(await uploadedFile.arrayBuffer()),
      {
        animated: true,
      },
    ).metadata();
    expect(metadata.format).toBe("webp");
    expect(metadata.pages).toBe(2);
    expect(uploaded.height).toBe(2);
  });

  it("rejects invalid image data before contacting ImgBB", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const adapter = new ImgBBUploadAdapter({ apiKey: "test-key" });

    await expect(
      adapter.upload({
        file: new File(["invalid"], "image.png", { type: "image/png" }),
      }),
    ).rejects.toBeInstanceOf(ImageUploadValidationError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects unsupported providers", () => {
    expect(() =>
      createImageUploadAdapter({
        IMAGE_UPLOAD_PROVIDER: "unknown-provider",
      }),
    ).toThrow(ImageUploadConfigurationError);
  });
});
