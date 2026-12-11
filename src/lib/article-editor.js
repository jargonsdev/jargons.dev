import { LABELS } from "../../constants.js";
import articleFileTemplate from "./templates/article.md.js";
import articlePRTemplate from "./templates/article-pr.md.js";
import {
  getArticleDraftErrors,
  getArticleFilePath,
  getBranchNameFromRef,
  getRepoParts,
} from "./utils/index.js";

/**
 * @typedef {Object} ArticleDraft
 * @property {string} title
 * @property {string} slug
 * @property {string} description
 * @property {string} [canonicalUrl]
 * @property {string} publishedAt
 * @property {{ name?: string, github?: string, url?: string }} author
 * @property {{ url: string, alt: string }} cover
 * @property {string[]} tags
 * @property {string[]} relatedWords
 * @property {string} content
 */

/**
 * Serialize a valid article draft using the article file template
 * @param {ArticleDraft} article
 * @returns {string}
 */
export function buildArticleFileContent(article) {
  const errors = getArticleDraftErrors(article);
  if (Object.keys(errors).length > 0) {
    throw new TypeError("Cannot serialize an invalid article draft.", {
      cause: errors,
    });
  }

  return articleFileTemplate(article);
}

/**
 * Write an article file to the user's forked content repository
 * @param {import("octokit").Octokit} userOctokit
 * @param {{ repoFullname: string, repoChangeBranchRef: string }} forkedRepoDetails
 * @param {ArticleDraft} article
 * @param {{ sha?: string }} [options]
 * @returns {Promise<object>} The GitHub contents API response data
 */
export async function writeArticle(
  userOctokit,
  forkedRepoDetails,
  article,
  { sha } = {},
) {
  const { repoOwner, repoName } = getRepoParts(forkedRepoDetails.repoFullname);
  const branch = getBranchNameFromRef(forkedRepoDetails.repoChangeBranchRef);
  const path = getArticleFilePath(article.slug);

  try {
    const response = await userOctokit.request(
      "PUT /repos/{owner}/{repo}/contents/{path}",
      {
        owner: repoOwner,
        repo: repoName,
        branch,
        path,
        content: Buffer.from(buildArticleFileContent(article)).toString(
          "base64",
        ),
        message: `article: ${sha ? "edit" : "add"} "${article.title}"`,
        ...(sha ? { sha } : {}),
      },
    );

    return response.data;
  } catch (error) {
    throw new Error(`Could not write article "${article.title}"`, {
      cause: error,
    });
  }
}

/**
 * Open a pull request for an article in the content repository
 * @param {import("octokit").Octokit} jargonsdevOctokit
 * @param {import("octokit").Octokit} userOctokit
 * @param {{ repoFullname: string, repoMainBranchRef: string }} contentRepoDetails
 * @param {{ repoFullname: string, repoChangeBranchRef: string }} forkedRepoDetails
 * @param {ArticleDraft} article
 * @param {{ action?: "new" | "edit", submitter: string }} options
 * @returns {Promise<object>} The created pull request API response data
 */
export async function submitArticle(
  jargonsdevOctokit,
  userOctokit,
  contentRepoDetails,
  forkedRepoDetails,
  article,
  { action = "new", submitter },
) {
  const { repoFullname, repoMainBranchRef } = contentRepoDetails;
  const { repoOwner, repoName } = getRepoParts(repoFullname);
  const { repoOwner: forkedRepoOwner } = getRepoParts(
    forkedRepoDetails.repoFullname,
  );
  const baseBranch = getBranchNameFromRef(repoMainBranchRef);
  const headBranch = getBranchNameFromRef(
    forkedRepoDetails.repoChangeBranchRef,
  );
  const templateValues = {
    article_action: action === "new" ? "New" : "Edit",
    article_title: article.title,
    article_slug: article.slug,
    article_author: article.author.name || article.author.github,
    article_submitter: submitter,
    article_published_at: article.publishedAt,
    article_description: article.description,
    article_related_words: article.relatedWords.length
      ? article.relatedWords.map((word) => `- ${word}`).join("\n")
      : "None",
  };
  const renderTemplate = (template) =>
    template.replace(/\$(article_[a-z_]+)/g, (_, key) => templateValues[key]);
  const title = renderTemplate(articlePRTemplate.title);
  const body = renderTemplate(articlePRTemplate.content);

  try {
    const response = await userOctokit.request(
      "POST /repos/{owner}/{repo}/pulls",
      {
        owner: repoOwner,
        repo: repoName,
        head: `${forkedRepoOwner}:${headBranch}`,
        base: baseBranch,
        title,
        body,
        maintainers_can_modify: true,
      },
    );

    try {
      await jargonsdevOctokit.request(
        "POST /repos/{owner}/{repo}/issues/{issue_number}/labels",
        {
          owner: repoOwner,
          repo: repoName,
          issue_number: response.data.number,
          labels: [
            action === "new" ? LABELS.NEW_ARTICLE : LABELS.EDIT_ARTICLE,
            LABELS.VIA_EDITOR,
          ],
        },
      );
    } catch (labelError) {
      console.warn(
        "Could not apply the editor label to article PR",
        labelError,
      );
    }

    return response.data;
  } catch (error) {
    throw new Error(`Could not submit article "${article.title}"`, {
      cause: error,
    });
  }
}
