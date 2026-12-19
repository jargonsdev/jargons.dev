import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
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
 * @returns {Record<string, string | undefined>} Cloudflare R2 environment values
 */
function getUploadEnvironment(env) {
  const fallback =
    typeof process !== "undefined" && process?.env ? process.env : {};
  return { ...fallback, ...(env ?? {}) };
}

/**
 * Server-side Cloudflare R2 image upload adapter.
 */
export class CloudflareR2UploadAdapter {
  providerName = "cloudflare-r2";

  /**
   * @param {{ accountId?: string, accessKeyId?: string, secretAccessKey?: string, bucketName?: string, publicUrl?: string, folder?: string, client?: { send: (command: PutObjectCommand) => Promise<object> } }} [config]
   */
  constructor({
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicUrl,
    folder,
    client,
  } = {}) {
    this.accountId = accountId;
    this.accessKeyId = accessKeyId;
    this.secretAccessKey = secretAccessKey;
    this.bucketName = bucketName;
    this.publicUrl = publicUrl;
    this.folder = folder;
    this.client =
      client ||
      (accountId && accessKeyId && secretAccessKey
        ? new S3Client({
            region: "auto",
            endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
            forcePathStyle: true,
            credentials: { accessKeyId, secretAccessKey },
          })
        : undefined);
  }

  /**
   * Validate R2 credentials, bucket, and public URL configuration.
   * @returns {void}
   * @throws {ImageUploadConfigurationError} When required settings are missing or invalid
   */
  validateConfig() {
    const missing = [];
    if (!this.accountId) missing.push("CLOUDFLARE_R2_ACCOUNT_ID");
    if (!this.accessKeyId) missing.push("CLOUDFLARE_R2_ACCESS_KEY_ID");
    if (!this.secretAccessKey) missing.push("CLOUDFLARE_R2_SECRET_ACCESS_KEY");
    if (!this.bucketName) missing.push("CLOUDFLARE_R2_BUCKET_NAME");
    if (!this.publicUrl) missing.push("CLOUDFLARE_R2_PUBLIC_URL");
    if (missing.length) {
      throw new ImageUploadConfigurationError(
        `Missing Cloudflare R2 configuration: ${missing.join(", ")}.`,
      );
    }

    let publicUrl;
    try {
      publicUrl = new URL(this.publicUrl);
    } catch {
      throw new ImageUploadConfigurationError(
        "CLOUDFLARE_R2_PUBLIC_URL must be a valid URL.",
      );
    }
    if (
      !["https:", "http:"].includes(publicUrl.protocol) ||
      publicUrl.search ||
      publicUrl.hash
    ) {
      throw new ImageUploadConfigurationError(
        "CLOUDFLARE_R2_PUBLIC_URL must be an HTTP(S) base URL without query or fragment.",
      );
    }
    if (!this.client) {
      throw new ImageUploadConfigurationError(
        "Cloudflare R2 client could not be configured.",
      );
    }
  }

  /**
   * Upload one image to Cloudflare R2.
   * @param {{ file: File|Blob, fileName?: string, folder?: string, altText?: string }} options
   * @returns {Promise<import("./image-upload-adapter.js").UploadedImage>}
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
      .split("/")
      .filter((segment) => segment && segment !== "." && segment !== "..")
      .map((segment) => segment.replace(/[^a-zA-Z0-9_-]/g, "-"))
      .join("/");
    const key = [uploadFolder, uploadFileName].filter(Boolean).join("/");

    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucketName,
          Key: key,
          Body: optimized.data,
          ContentType: "image/webp",
          ContentLength: optimized.info.size,
          ...(altText
            ? { Metadata: { "alt-text": altText.slice(0, 300) } }
            : {}),
        }),
      );
    } catch (error) {
      throw new ImageUploadProviderError(
        "Cloudflare R2 could not upload the image.",
        { cause: error, status: error?.$metadata?.httpStatusCode },
      );
    }

    const baseUrl = this.publicUrl.replace(/\/+$/, "");
    const publicImageUrl = `${baseUrl}/${key
      .split("/")
      .map(encodeURIComponent)
      .join("/")}`;

    return normalizeUploadedImage(
      {
        url: publicImageUrl,
        providerId: key,
        contentType: "image/webp",
        size: optimized.info.size,
        width: optimized.info.width,
        height: optimized.info.pageHeight || optimized.info.height,
      },
      this.providerName,
      { contentType: "image/webp", size: optimized.info.size },
    );
  }
}

/**
 * Create a Cloudflare R2 adapter from server environment values.
 * @param {Record<string, string | undefined>} [env]
 * @returns {CloudflareR2UploadAdapter}
 */
export function createCloudflareR2Adapter(env) {
  const environment = getUploadEnvironment(env);
  return new CloudflareR2UploadAdapter({
    accountId:
      environment.CLOUDFLARE_R2_ACCOUNT_ID ??
      import.meta.env?.CLOUDFLARE_R2_ACCOUNT_ID,
    accessKeyId:
      environment.CLOUDFLARE_R2_ACCESS_KEY_ID ??
      import.meta.env?.CLOUDFLARE_R2_ACCESS_KEY_ID,
    secretAccessKey:
      environment.CLOUDFLARE_R2_SECRET_ACCESS_KEY ??
      import.meta.env?.CLOUDFLARE_R2_SECRET_ACCESS_KEY,
    bucketName:
      environment.CLOUDFLARE_R2_BUCKET_NAME ??
      import.meta.env?.CLOUDFLARE_R2_BUCKET_NAME,
    publicUrl:
      environment.CLOUDFLARE_R2_PUBLIC_URL ??
      import.meta.env?.CLOUDFLARE_R2_PUBLIC_URL,
    folder:
      environment.CLOUDFLARE_R2_UPLOAD_FOLDER ??
      import.meta.env?.CLOUDFLARE_R2_UPLOAD_FOLDER,
  });
}

import { registerImageUploadAdapter } from "./image-upload-adapter.js";

registerImageUploadAdapter("cloudflare-r2", createCloudflareR2Adapter);
registerImageUploadAdapter("r2", createCloudflareR2Adapter);
