import matter from "gray-matter";
import app from "../../lib/octokit/app.js";
import { CONTENT_REPO_DETAILS } from "../../../constants.js";
import { createBranch } from "../../lib/branch.js";
import { forkRepository, getForkStatus } from "../../lib/fork.js";
import {
  getArticleDraftErrors,
  getArticleFilePath,
  slugifyArticleTitle,
} from "../../lib/utils/index.js";
import { submitArticle, writeArticle } from "../../lib/article-editor.js";
import { decrypt } from "../../lib/utils/crypto.js";

function jsonResponse(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function getArticleMetadata(formData) {
  const rawMetadata = formData.get("metadata");
  if (typeof rawMetadata !== "string") return {};

  try {
    return JSON.parse(rawMetadata);
  } catch {
    return null;
  }
}

async function getUpstreamArticle(userOctokit, path) {
  const { repoFullname, repoMainBranchRef } = CONTENT_REPO_DETAILS;
  const [owner, repo] = repoFullname.split("/");

  try {
    const response = await userOctokit.request(
      "GET /repos/{owner}/{repo}/contents/{path}",
      { owner, repo, path, ref: repoMainBranchRef },
    );
    return response.data;
  } catch (error) {
    if (error.status === 404) return null;
    throw error;
  }
}

export async function POST({ request, cookies }) {
  const origin = request.headers.get("origin");
  if (!origin) {
    return jsonResponse({ message: "Request origin is required." }, 403);
  }
  {
    try {
      if (new URL(origin).origin !== new URL(request.url).origin) {
        return jsonResponse(
          { message: "Cross-origin submissions are not allowed." },
          403,
        );
      }
    } catch {
      return jsonResponse({ message: "Invalid request origin." }, 403);
    }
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
    const action = formData.get("action") || "new";
    if (action !== "new" && action !== "edit") {
      return jsonResponse({ message: "Unsupported article action." }, 400);
    }

    const rawArticle = formData.get("article");
    if (typeof rawArticle !== "string" || rawArticle.length > 120_000) {
      return jsonResponse(
        { message: "Article submission is missing or too large." },
        400,
      );
    }

    let article;
    try {
      article = JSON.parse(rawArticle);
    } catch {
      return jsonResponse({ message: "Article metadata is invalid." }, 400);
    }

    let metadata = {};
    if (action === "edit") {
      metadata = getArticleMetadata(formData);
      const pathMatch =
        typeof metadata?.path === "string"
          ? /^articles\/([a-z0-9]+(?:-[a-z0-9]+)*)\.mdx$/.exec(metadata.path)
          : null;
      if (!pathMatch || typeof metadata.sha !== "string") {
        return jsonResponse(
          { message: "Article edit metadata is invalid." },
          400,
        );
      }
      if (article && typeof article === "object" && !Array.isArray(article)) {
        article.slug = pathMatch[1];
      }
    } else if (
      article &&
      typeof article === "object" &&
      !Array.isArray(article)
    ) {
      article.slug =
        typeof article.title === "string"
          ? slugifyArticleTitle(article.title)
          : "";
    }

    const validationErrors = getArticleDraftErrors(article);
    if (Object.keys(validationErrors).length > 0) {
      return jsonResponse(
        {
          message: "Review the article fields and try again.",
          errors: validationErrors,
        },
        400,
      );
    }

    const path = getArticleFilePath(article.slug);
    const userOctokit = app.getUserOctokit({ token: accessToken.value });
    const { data: submitter } = await userOctokit.request("GET /user");
    const currentArticle = await getUpstreamArticle(userOctokit, path);

    if (action === "new" && currentArticle) {
      return jsonResponse(
        { message: "An article already uses this slug." },
        409,
      );
    }

    if (action === "edit") {
      if (!currentArticle) {
        return jsonResponse({ message: "The article no longer exists." }, 404);
      }
      if (currentArticle.sha !== metadata.sha) {
        return jsonResponse(
          {
            message:
              "The article changed upstream. Reload it before submitting.",
          },
          409,
        );
      }

      const existingArticle = matter(
        Buffer.from(currentArticle.content, "base64").toString("utf8"),
      ).data;
      article.author = existingArticle.author;
    }

    let forkStatus = await getForkStatus(userOctokit, CONTENT_REPO_DETAILS);
    if (forkStatus.status === "out-of-date") {
      return jsonResponse(
        {
          status: "out-of-date",
          message: "Update your fork before submitting this contribution.",
        },
        409,
      );
    }

    let fork = forkStatus.fork;
    if (!fork) {
      fork = await forkRepository(userOctokit, CONTENT_REPO_DETAILS);
      forkStatus = await getForkStatus(userOctokit, CONTENT_REPO_DETAILS);
      if (forkStatus.status === "out-of-date") {
        return jsonResponse(
          {
            status: "out-of-date",
            message: "Update your fork before submitting this contribution.",
          },
          409,
        );
      }
      fork = forkStatus.fork ?? fork;
    }

    const branch = await createBranch(
      userOctokit,
      {
        repoFullname: fork,
        repoMainBranchRef: CONTENT_REPO_DETAILS.repoMainBranchRef,
      },
      `article/${action}/${article.slug}`,
    );
    const forkedRepoDetails = {
      repoFullname: fork,
      repoChangeBranchRef: branch.ref,
    };

    await writeArticle(userOctokit, forkedRepoDetails, article, {
      sha: action === "edit" ? currentArticle.sha : undefined,
    });
    const submission = await submitArticle(
      app.octokit,
      userOctokit,
      CONTENT_REPO_DETAILS,
      forkedRepoDetails,
      article,
      { action, submitter: submitter.login },
    );

    return jsonResponse(submission);
  } catch (error) {
    return jsonResponse(
      {
        message:
          error.cause?.message ?? error.message ?? "Could not submit article.",
      },
      error.cause?.status ?? error.status ?? 500,
    );
  }
}
