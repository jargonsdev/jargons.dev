import {
  CONTENT_REPO_DETAILS,
  LABELS,
  LEGACY_CONTRIBUTION_REPO,
} from "../../../constants.js";
import app from "../octokit/app.js";
import { decrypt } from "../utils/crypto.js";
import { getBranchNameFromRef } from "../utils/index.js";

function buildContributionStatsUrl(query) {
  return `https://github.com/search?q=${encodeURIComponent(query)}&type=pullrequests`;
}

/**
 * Get some jargons contribution stats for current user on the Jargons Editor
 * @param {import("astro").AstroGlobal} astroGlobal
 */
export default async function doContributionStats(astroGlobal) {
  const { cookies } = astroGlobal;

  const accessToken = cookies.get("jargonsdevToken", {
    decode: (value) => decrypt(value),
  });
  const userOctokit = app.getUserOctokit({ token: accessToken.value });

  const { data: me } = await userOctokit.request("GET /user");
  const viewerLogin = me?.login;

  const repositories = new Map(
    [
      [LEGACY_CONTRIBUTION_REPO, "refs/heads/main"],
      [
        CONTENT_REPO_DETAILS.repoFullname,
        CONTENT_REPO_DETAILS.repoMainBranchRef,
      ],
    ].filter(([repoFullname]) => Boolean(repoFullname)),
  );
  const newLabels = [LABELS.NEW_WORD, LABELS.NEW_ARTICLE];
  const editLabels = [LABELS.EDIT_WORD, LABELS.EDIT_ARTICLE];
  const labelQuery = (labels) =>
    `label:${labels.map((label) => `"${label}"`).join(",")}`;
  const repositoryStats = await Promise.all(
    [...repositories].map(async ([repoFullname, repoBranchRef]) => {
      const branchInfo = getBranchNameFromRef(repoBranchRef);
      const baseQuery = `repo:${repoFullname} is:pull-request type:pr author:${viewerLogin} base:${branchInfo}`;
      const newMergedQuery = `${baseQuery} ${labelQuery(newLabels)} is:merged is:closed`;
      const editMergedQuery = `${baseQuery} ${labelQuery(editLabels)} is:merged is:closed`;
      const totalMergedQuery = `${baseQuery} ${labelQuery([...newLabels, ...editLabels])} is:merged is:closed`;
      const pendingOpenQuery = `${baseQuery} label:"${LABELS.VIA_EDITOR}" ${labelQuery([...newLabels, ...editLabels])} is:open`;

      const { newMerged, editMerged, totalMerged, pendingOpen } =
        await userOctokit.graphql(
          `
        #graphql
          query ContributionStats($newMergedQuery: String!, $editMergedQuery: String!, $totalMergedQuery: String!, $pendingOpenQuery: String!) {
            newMerged: search(query: $newMergedQuery, type: ISSUE, first: 1) { issueCount }
            editMerged: search(query: $editMergedQuery, type: ISSUE, first: 1) { issueCount }
            totalMerged: search(query: $totalMergedQuery, type: ISSUE, first: 1) { issueCount }
            pendingOpen: search(query: $pendingOpenQuery, type: ISSUE, first: 1) { issueCount }
          }
      `,
          {
            newMergedQuery,
            editMergedQuery,
            totalMergedQuery,
            pendingOpenQuery,
          },
        );

      return {
        newContributions: newMerged?.issueCount ?? 0,
        editedContributions: editMerged?.issueCount ?? 0,
        totalContributions: totalMerged?.issueCount ?? 0,
        pendingContributions: pendingOpen?.issueCount ?? 0,
      };
    }),
  );

  const [organization] = CONTENT_REPO_DETAILS.repoFullname.split("/");
  const branch = getBranchNameFromRef(CONTENT_REPO_DETAILS.repoMainBranchRef);
  const baseSearchQuery = `org:${organization} is:pr author:@me base:${branch}`;
  const allLabels = [...newLabels, ...editLabels];
  const searches = {
    newContributions: `${baseSearchQuery} ${labelQuery(newLabels)} is:merged is:closed`,
    editedContributions: `${baseSearchQuery} ${labelQuery(editLabels)} is:merged is:closed`,
    totalContributions: `${baseSearchQuery} ${labelQuery(allLabels)} is:merged is:closed`,
    pendingContributions: `${baseSearchQuery} label:"${LABELS.VIA_EDITOR}" ${labelQuery(allLabels)} is:open`,
  };

  return Object.fromEntries(
    Object.entries(searches).map(([key, query]) => [
      key,
      {
        count: repositoryStats.reduce((sum, stats) => sum + stats[key], 0),
        url: buildContributionStatsUrl(query),
      },
    ]),
  );
}
