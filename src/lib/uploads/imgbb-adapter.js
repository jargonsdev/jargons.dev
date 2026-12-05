import sharp from "sharp";
import {
  buildImageUploadFileName,
  ImageUploadConfigurationError,
  ImageUploadProviderError,
  ImageUploadValidationError,
  normalizeUploadedImage,
  registerImageUploadAdapter,
  validateImageUpload,
} from "./image-upload-adapter.js";

/**
 * Merge explicit environment values with process environment values.
 * @param {Record<string, string | undefined>} [env]
 * @returns {Record<string, string | undefined>} ImgBB environment values
 */
export function getUploadEnvironment(env) {
  const fallback =
    typeof process !== "undefined" && process?.env ? process.env : {};
  return { ...fallback, ...(env ?? {}) };
}

/**
 * Server-side ImgBB image upload adapter.
 */
export class ImgBBUploadAdapter {
  providerName = "imgbb";

  /**
   * @param {{ apiKey?: string, expiration?: number }} [config]
   */
  constructor({ apiKey, expiration } = {}) {
    this.apiKey = apiKey;
    this.expiration = expiration;
  }

  /**
   * Validate ImgBB credentials and optional expiration configuration.
   * @returns {void}
   * @throws {ImageUploadConfigurationError} When required settings are missing or invalid
   */
  validateConfig() {
    if (!this.apiKey) {
      throw new ImageUploadConfigurationError(
        "Missing ImgBB configuration: IMGBB_API_KEY.",
      );
    }

    if (
      this.expiration != null &&
      (!Number.isInteger(this.expiration) || this.expiration <= 0)
    ) {
      throw new ImageUploadConfigurationError(
        "IMGBB_EXPIRATION must be a positive integer number of seconds.",
      );
    }
  }

  /**
   * Upload one image through ImgBB's API.
   * @param {{ file: File|Blob, fileName?: string, folder?: string, altText?: string }} options
   * @returns {Promise<import("./image-upload-adapter.js").UploadedImage>}
   * @throws {ImageUploadValidationError} When the file is missing or invalid
   * @throws {ImageUploadConfigurationError} When ImgBB configuration is invalid
   * @throws {ImageUploadProviderError} When the provider request or response fails
   */
  async upload({ file, fileName, altText }) {
    validateImageUpload(file);
    this.validateConfig();

    const uploadFileName = `${(fileName || buildImageUploadFileName(file.name || "image")).replace(/\.[^./\\]+$/, "")}.webp`;
    let optimized;
    try {
      optimized = await sharp(Buffer.from(await file.arrayBuffer()), {
        animated: true,
      })
        .rotate()
        .webp()
        .toBuffer({ resolveWithObject: true });
    } catch (error) {
      throw new ImageUploadValidationError("Could not process the image.");
    }

    const formData = new FormData();
    formData.append(
      "image",
      new File([optimized.data], uploadFileName, { type: "image/webp" }),
    );
    if (this.expiration) {
      formData.append("expiration", String(this.expiration));
    }

    const endpoint = new URL("https://api.imgbb.com/1/upload");
    endpoint.searchParams.set("key", this.apiKey);

    let response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        body: formData,
      });
    } catch (error) {
      throw new ImageUploadProviderError("Could not reach ImgBB.", {
        cause: error,
      });
    }

    let data;
    try {
      data = await response.json();
    } catch (error) {
      throw new ImageUploadProviderError(
        "ImgBB returned an unreadable upload response.",
        { cause: error, status: response.status },
      );
    }

    if (!response.ok || data?.success !== true) {
      const message =
        data?.error?.message ||
        (response.status === 400
          ? "ImgBB rejected the image upload."
          : "ImgBB could not upload the image.");
      throw new ImageUploadProviderError(message, { status: response.status });
    }

    const result = data.data;
    const normalized = normalizeUploadedImage(
      {
        fileId: result.id,
        url: result.url || result.display_url,
        mime: "image/webp",
        size: optimized.info.size,
        width: Number(result.width) || optimized.info.width,
        height:
          Number(result.height) ||
          optimized.info.pageHeight ||
          optimized.info.height,
      },
      this.providerName,
      { contentType: "image/webp", size: optimized.info.size },
    );

    void altText;
    return normalized;
  }
}

/**
 * Create an ImgBB adapter from server environment values.
 * @param {Record<string, string | undefined>} [env]
 * @returns {ImgBBUploadAdapter}
 */
export function createImgBBAdapter(env) {
  const environment = getUploadEnvironment(env);
  const expiration = environment.IMGBB_EXPIRATION
    ? Number.parseInt(environment.IMGBB_EXPIRATION, 10)
    : undefined;

  return new ImgBBUploadAdapter({
    apiKey: environment.IMGBB_API_KEY ?? import.meta.env?.IMGBB_API_KEY,
    expiration,
  });
}

registerImageUploadAdapter("imgbb", createImgBBAdapter);
