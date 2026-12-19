import sharp from "sharp";
import {
  buildImageUploadFileName,
  ImageUploadConfigurationError,
  ImageUploadProviderError,
  ImageUploadValidationError,
  normalizeUploadedImage,
  validateImageUpload,
} from "./image-upload-adapter.js";

/**
 * Merge explicit environment values with process environment values.
 * @param {Record<string, string | undefined>} [env]
 * @returns {Record<string, string | undefined>} ImageKit environment values
 */
export function getUploadEnvironment(env) {
  const fallback =
    typeof process !== "undefined" && process?.env ? process.env : {};
  return { ...fallback, ...(env ?? {}) };
}

/**
 * Server-side ImageKit image upload adapter.
 */
export class ImageKitUploadAdapter {
  providerName = "imagekit";

  /**
   * @param {{ publicKey?: string, privateKey?: string, urlEndpoint?: string, folder?: string }} [config]
   */
  constructor({ publicKey, privateKey, urlEndpoint, folder } = {}) {
    this.publicKey = publicKey;
    this.privateKey = privateKey;
    this.urlEndpoint = urlEndpoint;
    this.folder = folder;
  }

  /**
   * Validate the ImageKit credentials and endpoint configuration.
   * @returns {void}
   * @throws {ImageUploadConfigurationError} When required settings are missing or invalid
   */
  validateConfig() {
    const missing = [];
    if (!this.publicKey) missing.push("IMAGEKIT_PUBLIC_KEY");
    if (!this.privateKey) missing.push("IMAGEKIT_PRIVATE_KEY");
    if (!this.urlEndpoint) missing.push("IMAGEKIT_URL_ENDPOINT");

    if (missing.length > 0) {
      throw new ImageUploadConfigurationError(
        `Missing ImageKit configuration: ${missing.join(", ")}.`,
      );
    }

    let endpoint;
    try {
      endpoint = new URL(this.urlEndpoint);
    } catch {
      throw new ImageUploadConfigurationError(
        "IMAGEKIT_URL_ENDPOINT must be a valid URL.",
      );
    }
    if (endpoint.protocol !== "https:" && endpoint.protocol !== "http:") {
      throw new ImageUploadConfigurationError(
        "IMAGEKIT_URL_ENDPOINT must use HTTP or HTTPS.",
      );
    }
  }

  /**
   * Upload one image through ImageKit's server API.
   * @param {{ file: File|Blob, fileName?: string, folder?: string, altText?: string }} options
   * @returns {Promise<import("./image-upload-adapter.js").UploadedImage>}
   * @throws {ImageUploadValidationError} When the file is missing or invalid
   * @throws {ImageUploadConfigurationError} When ImageKit configuration is invalid
   * @throws {ImageUploadProviderError} When the provider request or response fails
   */
  async upload({ file, fileName, folder, altText }) {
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

    const uploadFolder = (folder || this.folder || "images/uploads")
      .replace(/^\/+|\/+$/g, "")
      .replace(/[^a-zA-Z0-9/_-]/g, "-");

    const formData = new FormData();
    formData.append(
      "file",
      new File([optimized.data], uploadFileName, { type: "image/webp" }),
      uploadFileName,
    );
    formData.append("fileName", uploadFileName);
    formData.append("publicKey", this.publicKey);
    formData.append("folder", uploadFolder);
    formData.append("useUniqueFileName", "false");
    if (altText) {
      formData.append(
        "customMetadata",
        JSON.stringify({ altText: altText.slice(0, 300) }),
      );
    }

    let response;
    try {
      response = await fetch("https://upload.imagekit.io/api/v1/files/upload", {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${this.privateKey}:`).toString("base64")}`,
        },
        body: formData,
      });
    } catch (error) {
      throw new ImageUploadProviderError("Could not reach ImageKit.", {
        cause: error,
      });
    }

    let data;
    try {
      data = await response.json();
    } catch (error) {
      throw new ImageUploadProviderError(
        "ImageKit returned an unreadable upload response.",
        { cause: error, status: response.status },
      );
    }

    if (!response.ok) {
      const message =
        data?.message ||
        (response.status === 401 || response.status === 403
          ? "ImageKit rejected the configured credentials."
          : "ImageKit could not upload the image.");
      throw new ImageUploadProviderError(message, { status: response.status });
    }

    return normalizeUploadedImage(data, this.providerName, {
      contentType: "image/webp",
      size: optimized.info.size,
    });
  }
}

/**
 * Create an ImageKit adapter from server environment values.
 * @param {Record<string, string | undefined>} [env]
 * @returns {ImageKitUploadAdapter}
 */
export function createImageKitAdapter(env) {
  const environment = getUploadEnvironment(env);
  return new ImageKitUploadAdapter({
    publicKey:
      environment.IMAGEKIT_PUBLIC_KEY ?? import.meta.env?.IMAGEKIT_PUBLIC_KEY,
    privateKey:
      environment.IMAGEKIT_PRIVATE_KEY ?? import.meta.env?.IMAGEKIT_PRIVATE_KEY,
    urlEndpoint:
      environment.IMAGEKIT_URL_ENDPOINT ??
      import.meta.env?.IMAGEKIT_URL_ENDPOINT,
    folder:
      environment.IMAGEKIT_UPLOAD_FOLDER ??
      import.meta.env?.IMAGEKIT_UPLOAD_FOLDER,
  });
}

import { registerImageUploadAdapter } from "./image-upload-adapter.js";

registerImageUploadAdapter("imagekit", createImageKitAdapter);
