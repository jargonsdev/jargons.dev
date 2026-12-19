/**
 * Maximum accepted image upload size in bytes.
 * @type {number}
 */
export const MAX_IMAGE_UPLOAD_SIZE = 10 * 1024 * 1024;

/**
 * MIME types accepted by the generic upload validation.
 * @type {Set<string>}
 */

export const ACCEPTED_IMAGE_UPLOAD_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

/**
 * @typedef {Object} UploadedImage
 * @property {string} url - Public URL returned by the provider
 * @property {string} provider - Registered provider name
 * @property {string} [providerId] - Provider-specific asset identifier
 * @property {string} [contentType] - Uploaded image MIME type
 * @property {number} [size] - Uploaded image size in bytes
 * @property {number} [width] - Uploaded image width when reported
 * @property {number} [height] - Uploaded image height when reported
 */

/**
 * Error raised when an upload provider is missing or misconfigured.
 */
export class ImageUploadConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ImageUploadConfigurationError";
  }
}

/**
 * Error raised when a file fails generic image upload validation.
 */
export class ImageUploadValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ImageUploadValidationError";
  }
}

/**
 * Error raised when an upload provider cannot complete or normalize an upload.
 */
export class ImageUploadProviderError extends Error {
  constructor(message, { cause, status } = {}) {
    super(message, { cause });
    this.name = "ImageUploadProviderError";
    this.status = status;
  }
}

/**
 * Validate one image file before it reaches a provider adapter.
 * @param {{ name: string, type: string, size: number }} file
 * @returns {void}
 * @throws {ImageUploadValidationError} When the file is missing or invalid
 */
export function validateImageUpload(file) {
  if (!file) throw new ImageUploadValidationError("Choose an image to upload.");
  if (!ACCEPTED_IMAGE_UPLOAD_TYPES.has(file.type)) {
    throw new ImageUploadValidationError(
      "Images must be JPEG, PNG, WebP, or GIF files.",
    );
  }
  if (file.size <= 0) {
    throw new ImageUploadValidationError("The selected image is empty.");
  }
  if (file.size > MAX_IMAGE_UPLOAD_SIZE) {
    throw new ImageUploadValidationError("Images must be 10 MB or smaller.");
  }
}

/**
 * Create a collision-safe provider file name.
 * @param {string} originalName
 * @returns {string} Collision-safe provider file name
 */
export function buildImageUploadFileName(originalName = "image") {
  const extension = originalName.includes(".")
    ? originalName
        .trim()
        .toLowerCase()
        .split(".")
        .pop()
        .replace(/[^a-z0-9]/g, "")
    : "";
  const baseName = originalName
    .replace(/\.[^.]+$/, "")
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 80);
  const uniqueName = `${baseName || "image"}-${crypto.randomUUID()}`;
  return extension ? `${uniqueName}.${extension}` : uniqueName;
}

/**
 * Normalize provider-specific upload data into the app contract.
 * @param {Object} result
 * @param {string} provider
 * @param {{ contentType?: string, size?: number }} file
 * @returns {UploadedImage}
 * @throws {ImageUploadProviderError} When the provider URL or result is invalid
 */
export function normalizeUploadedImage(result, provider, file = {}) {
  if (!result?.url || typeof result.url !== "string") {
    throw new ImageUploadProviderError(
      "The image provider did not return a public URL.",
    );
  }

  let url;
  try {
    url = new URL(result.url);
  } catch {
    throw new ImageUploadProviderError(
      "The image provider returned an invalid public URL.",
    );
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new ImageUploadProviderError(
      "The image provider returned an unsupported public URL.",
    );
  }

  return {
    url: url.href,
    provider,
    ...(result.fileId || result.providerId
      ? { providerId: result.fileId || result.providerId }
      : {}),
    contentType: result.mime || result.contentType || file.contentType,
    size: Number.isFinite(result.size) ? result.size : file.size,
    ...(Number.isFinite(result.width) ? { width: result.width } : {}),
    ...(Number.isFinite(result.height) ? { height: result.height } : {}),
  };
}

/**
 * Merge explicit environment values with process environment values.
 * @param {Record<string, string | undefined>} [env]
 * @returns {Record<string, string | undefined>} Environment values for adapter selection
 */
function getImageUploadEnvironment(env) {
  const fallback =
    typeof process !== "undefined" && process?.env ? process.env : {};
  return { ...fallback, ...(env ?? {}) };
}

const imageUploadAdapterRegistry = new Map();

/**
 * Register an image upload adapter factory.
 * @param {string} name - Provider name used by `IMAGE_UPLOAD_PROVIDER`
 * @param {(env: Record<string, string | undefined>) => Object} createAdapter
 * @returns {void}
 */
export function registerImageUploadAdapter(name, createAdapter) {
  imageUploadAdapterRegistry.set(name.toLowerCase(), createAdapter);
}

/**
 * Select the configured image upload adapter.
 * @param {Record<string, string | undefined>} [env]
 * @returns {{ providerName: string, validateConfig: () => void, upload: (options: Object) => Promise<UploadedImage> }}
 * @throws {ImageUploadConfigurationError} When the provider is unsupported or unregistered
 */
export function createImageUploadAdapter(env) {
  const environment = getImageUploadEnvironment(env);
  const provider = (
    environment.IMAGE_UPLOAD_PROVIDER ?? "imagekit"
  ).toLowerCase();
  const createAdapter = imageUploadAdapterRegistry.get(provider);

  if (!createAdapter) {
    throw new ImageUploadConfigurationError(
      `Unsupported image upload provider: ${provider}.`,
    );
  }

  return createAdapter(environment);
}
