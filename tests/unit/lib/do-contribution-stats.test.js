import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/lib/octokit/app.js", () => ({
  default: {
    getUserOctokit: vi.fn(),
  },
}));

import app from "../../../src/lib/octokit/app.js";
import { LABELS } from "../../../constants.js";
import doContributionStats from "../../../src/lib/actions/do-contribution-stats.js";

describe("doContributionStats", () => {
  let userOctokit;

  beforeEach(() => {
    vi.clearAllMocks();
    userOctokit = {
      request: vi.fn().mockResolvedValue({ data: { login: "contributor" } }),
      graphql: vi.fn(async (_query, variables) => {
        if (variables.newMergedQuery.includes("repo:jargonsdev/content")) {
          return {
            newMerged: { issueCount: 2 },
            editMerged: { issueCount: 3 },
            totalMerged: { issueCount: 4 },
            pendingOpen: { issueCount: 4 },
          };
        }

        return {
          newMerged: { issueCount: 5 },
          editMerged: { issueCount: 6 },
          totalMerged: { issueCount: 10 },
          pendingOpen: { issueCount: 7 },
        };
      }),
    };
    app.getUserOctokit.mockReturnValue(userOctokit);
  });

  it("includes historical app-repository contributions in the totals", async () => {
    const stats = await doContributionStats({
      cookies: { get: () => ({ value: "oauth-token" }) },
    });

    expect(stats.newContributions.count).toBe(7);
    expect(stats.editedContributions.count).toBe(9);
    expect(stats.pendingContributions.count).toBe(11);
    expect(stats.totalContributions.count).toBe(14);
    expect(userOctokit.graphql).toHaveBeenCalledTimes(2);

    const repoQueries = userOctokit.graphql.mock.calls.map(
      ([, variables]) => variables.newMergedQuery,
    );
    expect(repoQueries).toEqual(
      expect.arrayContaining([
        expect.stringContaining("repo:jargonsdev/content"),
        expect.stringContaining("repo:jargonsdev/jargons.dev"),
      ]),
    );

    for (const [, variables] of userOctokit.graphql.mock.calls) {
      expect(variables.newMergedQuery).toContain(
        'label:"📖new-word","📃new-article"',
      );
      expect(variables.editMergedQuery).toContain(
        'label:"📖edit-word","📃edit-article"',
      );
      expect(variables.totalMergedQuery).toContain('"📃new-article"');
      expect(variables.pendingOpenQuery).toContain(
        'label:"💻via-jargons-editor"',
      );
      expect(variables.pendingOpenQuery).toContain('"📃edit-article"');
    }

    const expectedLabels = {
      newContributions: [LABELS.NEW_WORD, LABELS.NEW_ARTICLE],
      editedContributions: [LABELS.EDIT_WORD, LABELS.EDIT_ARTICLE],
      totalContributions: [
        LABELS.NEW_WORD,
        LABELS.NEW_ARTICLE,
        LABELS.EDIT_WORD,
        LABELS.EDIT_ARTICLE,
      ],
      pendingContributions: [
        LABELS.NEW_WORD,
        LABELS.NEW_ARTICLE,
        LABELS.EDIT_WORD,
        LABELS.EDIT_ARTICLE,
      ],
    };
    for (const [key, stat] of Object.entries(stats)) {
      const searchQuery = new URL(stat.url).searchParams.get("q");
      expect(searchQuery).toContain("org:jargonsdev");
      expect(searchQuery).toContain("author:@me");
      expect(searchQuery).toContain("base:main");
      expect(searchQuery).not.toContain("repo:");
      expect(stat).not.toHaveProperty("links");
      expect(searchQuery).toContain(
        `label:${expectedLabels[key].map((label) => `"${label}"`).join(",")}`,
      );
      if (key === "pendingContributions") {
        expect(searchQuery).toContain(`label:"${LABELS.VIA_EDITOR}"`);
        expect(searchQuery).toContain("is:open");
      } else {
        expect(searchQuery).toContain("is:merged is:closed");
      }
    }
  });
});
