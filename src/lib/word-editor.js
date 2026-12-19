import { LABELS } from "../../constants.js";
import wordFileTemplate from "./templates/word.md.js";
import editWordPRTemp from "./templates/edit-word-pr.md.js";
import newWordPRTemp from "./templates/new-word-pr.md.js";
import {
  getBranchNameFromRef,
  getRepoParts,
  normalizeAsUrl,
} from "./utils/index.js";

/**
 * Write and add a new word to user's forked dictionary
 * @param {import("octokit").Octokit} userOctokit
 * @param {{ repoFullname: string, repoChangeBranchRef: string }} forkedRepoDetails
 * @param {{ title: string, content: string }} word
 */
export async function writeNewWord(
  userOctokit,
  forkedRepoDetails,
  { title, content },
) {
  const { repoFullname, repoChangeBranchRef } = forkedRepoDetails;
  const { repoOwner, repoName } = getRepoParts(repoFullname);
  const branch = getBranchNameFromRef(repoChangeBranchRef);
  const wordFileContent = writeWordFileContent(title, content);

  try {
    const response = await userOctokit.request(
      "PUT /repos/{owner}/{repo}/contents/{path}",
      {
        owner: repoOwner,
        repo: repoName,
        branch,
        path: `dictionary/${normalizeAsUrl(title)}.mdx`,
        content: Buffer.from(wordFileContent).toString("base64"),
        message: `word: commit to "${title}"`,
      },
    );

    return response.data;
  } catch (error) {
    throw new Error(`Error committing new word ${title} to dictionary`, {
      cause: error,
    });
  }
}

/**
 * Update an existing word in user's forked dictionary
 * @param {import("octokit").Octokit} userOctokit
 * @param {{ repoFullname: string, repoChangeBranchRef: string }} forkedRepoDetails
 * @param {{ path: string, sha: string, title: string, content: string }} word  enter new content as value to `content` property
 */
export async function updateExistingWord(
  userOctokit,
  forkedRepoDetails,
  { path, sha, title, content },
  options,
) {
  const { repoFullname, repoChangeBranchRef } = forkedRepoDetails;
  const { repoOwner, repoName } = getRepoParts(repoFullname);
  const branch = getBranchNameFromRef(repoChangeBranchRef);
  const wordFileContent = writeWordFileContent(title, content);

  try {
    const response = await userOctokit.request(
      "PUT /repos/{owner}/{repo}/contents/{path}",
      {
        owner: repoOwner,
        repo: repoName,
        branch,
        path,
        content: Buffer.from(wordFileContent).toString("base64"),
        message: `word: edit commit to "${title}"`,
        sha,
      },
    );

    return response.data;
  } catch (error) {
    throw new Error(`Error committing edit to "${title}"`, {
      cause: error,
    });
  }
}

/**
 * Retrieve data for already existing word
 * @param {import("octokit").Octokit} userOctokit
 * @param {{ repoFullname: string, repoBranchRef: string }} repoDetails
 * @param {string} wordSlug
 */
export async function getExistingWord(userOctokit, repoDetails, wordSlug) {
  const { repoFullname, repoBranchRef } = repoDetails;
  const { repoOwner, repoName } = getRepoParts(repoFullname);

  try {
    const response = await userOctokit.request(
      "GET /repos/{owner}/{repo}/contents/{path}",
      {
        owner: repoOwner,
        repo: repoName,
        ref: repoBranchRef,
        path: `dictionary/${wordSlug}.mdx`,
      },
    );

    const { content, ...responseData } = response.data;

    return {
      slug: wordSlug,
      content,
      content_decoded: Buffer.from(content, "base64").toString("utf-8"),
      ...responseData,
    };
  } catch (error) {
    throw new Error(`Error getting "${wordSlug}" from dictionary`, {
      cause: error,
    });
  }
}

/**
 * Write word file content using pre-defined template
 * @param {string} title
 * @param {string} content
 * @returns {string}
 */
function writeWordFileContent(title, content) {
  const file = wordFileTemplate;
  return file.replace("$title", title).replace("$content", content);
}

/**
 * Submit a word change by creating a pull request in the content repository
 * @param {import("octokit").Octokit} jargonsdevOctokit
 * @param {import("octokit").Octokit} userOctokit
 * @param {"new" | "edit"} action
 * @param {{ repoFullname: string, repoMainBranchRef: string }} contentRepoDetails
 * @param {{ repoFullname: string, repoChangeBranchRef: string }} forkedRepoDetails
 * @param {{ title: string, content: string }} word
 * @returns {Promise<object>} The created pull request API response data
 * @todo implement (submit as) `draft` feature
 */
export async function submitWord(
  jargonsdevOctokit,
  userOctokit,
  action,
  contentRepoDetails,
  forkedRepoDetails,
  word,
) {
  const { repoFullname, repoMainBranchRef } = contentRepoDetails;
  const { repoName, repoOwner } = getRepoParts(repoFullname);
  const { repoOwner: forkedRepoOwner } = getRepoParts(
    forkedRepoDetails.repoFullname,
  );
  const baseBranch = getBranchNameFromRef(repoMainBranchRef);
  const headBranch = getBranchNameFromRef(
    forkedRepoDetails.repoChangeBranchRef,
  );

  const title =
    action === "new"
      ? newWordPRTemp.title.replace("$word_title", word.title)
      : editWordPRTemp.title.replace("$word_title", word.title);

  const body =
    action === "new"
      ? newWordPRTemp.content
          .replace("$word_title", word.title)
          .replace("$word_content", word.content)
      : editWordPRTemp.content
          .replace("$word_title", word.title)
          .replace("$word_content", word.content);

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

    await jargonsdevOctokit.request(
      "POST /repos/{owner}/{repo}/issues/{issue_number}/labels",
      {
        owner: repoOwner,
        repo: repoName,
        issue_number: response.data.number,
        labels: [
          action === "new" ? LABELS.NEW_WORD : LABELS.EDIT_WORD,
          LABELS.VIA_EDITOR,
        ],
      },
    );

    return response.data;
  } catch (error) {
    throw new Error(`Error occurred while submitting word "${word.title}"`, {
      cause: error,
    });
  }
}
