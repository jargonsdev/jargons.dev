import app from "../../../lib/octokit/app.js";
import { decrypt } from "../../../lib/utils/crypto.js";
import "../../../lib/uploads/imagekit-adapter.js";
import "../../../lib/uploads/imgbb-adapter.js";
import "../../../lib/uploads/cloudflare-r2-adapter.js";
import { createImageUploadAdapter } from "../../../lib/uploads/image-upload-adapter.js";
import {
  ImageUploadConfigurationError,
  ImageUploadProviderError,
  ImageUploadValidationError,
} from "../../../lib/uploads/image-upload-adapter.js";

function jsonResponse(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST({ request, cookies }) {
  const origin = request.headers.get("origin");
  if (!origin) {
    return jsonResponse({ message: "Request origin is required." }, 403);
  }

  try {
    if (new URL(origin).origin !== new URL(request.url).origin) {
      return jsonResponse(
        { message: "Cross-origin uploads are not allowed." },
        403,
      );
    }
  } catch {
    return jsonResponse({ message: "Invalid request origin." }, 403);
  }

  let accessToken;
  try {
    accessToken = cookies.get("jargonsdevToken", {
      decode: (value) => decrypt(value),
    });
  } catch {
    return jsonResponse({ message: "Not authorised." }, 401);
  }
  if (!accessToken?.value) {
    return jsonResponse({ message: "Not authorised." }, 401);
  }

  try {
    const verification = await app.oauth.octokit.request(
      "POST /applications/{client_id}/token",
      {
        client_id: import.meta.env.GITHUB_OAUTH_APP_CLIENT_ID,
        access_token: accessToken.value,
      },
    );
    if (verification.status !== 200) {
      return jsonResponse({ message: "Not authorised." }, 401);
    }

    const formData = await request.formData();
    const files = formData
      .getAll("file")
      .filter((entry) => entry instanceof File);

    if (files.length === 0) {
      return jsonResponse({ message: "Choose an image to upload." }, 400);
    }
    if (files.length !== 1) {
      return jsonResponse({ message: "Upload one image at a time." }, 400);
    }

    const folderEntry = formData.get("folder");
    const altTextEntry = formData.get("altText");
    const folder =
      typeof folderEntry === "string" && folderEntry.trim()
        ? folderEntry.trim()
        : undefined;
    const altText =
      typeof altTextEntry === "string" && altTextEntry.trim()
        ? altTextEntry.trim()
        : undefined;

    const adapter = createImageUploadAdapter(import.meta.env);

    const uploaded = await adapter.upload({
      file: files[0],
      folder,
      altText,
    });

    return jsonResponse({ image: uploaded });
  } catch (error) {
    if (error instanceof ImageUploadValidationError) {
      return jsonResponse({ message: error.message }, 400);
    }
    if (error instanceof ImageUploadConfigurationError) {
      return jsonResponse({ message: error.message }, 503);
    }
    if (error instanceof ImageUploadProviderError) {
      return jsonResponse(
        { message: error.message },
        error.status === 401 || error.status === 403 ? 502 : 502,
      );
    }

    console.error("Image upload failed", error);
    return jsonResponse({ message: "Could not upload the image." }, 500);
  }
}
