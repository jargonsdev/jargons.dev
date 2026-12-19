import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  getExistingWord,
  submitWord,
  updateExistingWord,
  writeNewWord,
} from "../../../src/lib/word-editor.js";
import { LABELS } from "../../../constants.js";
import {
  sampleWords,
  sampleRepoDetails,
  sampleBase64Content,
} from "../../fixtures/test-data/index.js";

// Mock Octokit instance
const createMockOctokit = () => ({
  request: vi.fn(),
});

describe("word-editor.js", () => {
  let userOctokit;
  let forkedRepoDetails;

  beforeEach(() => {
    userOctokit = createMockOctokit();
    forkedRepoDetails = { ...sampleRepoDetails.forked };
  });

  describe("writeNewWord", () => {
    it("should create new word file with correct path", async () => {
      const word = sampleWords.api;

      userOctokit.request.mockResolvedValueOnce({
        data: { content: { sha: "abc123" } },
      });

      await writeNewWord(userOctokit, forkedRepoDetails, word);

      expect(userOctokit.request).toHaveBeenCalledWith(
        "PUT /repos/{owner}/{repo}/contents/{path}",
        expect.objectContaining({
          path: "dictionary/api.mdx",
        }),
      );
    });

    it("should generate correct file path for special characters", async () => {
      const word = sampleWords.specialChars;

      userOctokit.request.mockResolvedValueOnce({
        data: { content: { sha: "abc123" } },
      });

      await writeNewWord(userOctokit, forkedRepoDetails, word);

      expect(userOctokit.request).toHaveBeenCalledWith(
        "PUT /repos/{owner}/{repo}/contents/{path}",
        expect.objectContaining({
          path: "dictionary/c++.mdx",
        }),
      );
    });

    it("should encode content as base64", async () => {
      const word = sampleWords.api;

      userOctokit.request.mockResolvedValueOnce({
        data: { content: { sha: "abc123" } },
      });

      await writeNewWord(userOctokit, forkedRepoDetails, word);

      const callArgs = userOctokit.request.mock.calls[0][1];
      expect(callArgs.content).toBeDefined();

      // Verify it's valid base64
      expect(() => {
        Buffer.from(callArgs.content, "base64").toString("utf-8");
      }).not.toThrow();
    });

    it("should generate correct commit message", async () => {
      const word = sampleWords.api;

      userOctokit.request.mockResolvedValueOnce({
        data: { content: { sha: "abc123" } },
      });

      await writeNewWord(userOctokit, forkedRepoDetails, word);

      expect(userOctokit.request).toHaveBeenCalledWith(
        "PUT /repos/{owner}/{repo}/contents/{path}",
        expect.objectContaining({
          message: 'word: commit to "API"',
        }),
      );
    });

    it("should use correct branch from repo details", async () => {
      const word = sampleWords.api;

      userOctokit.request.mockResolvedValueOnce({
        data: { content: { sha: "abc123" } },
      });

      await writeNewWord(userOctokit, forkedRepoDetails, word);

      expect(userOctokit.request).toHaveBeenCalledWith(
        "PUT /repos/{owner}/{repo}/contents/{path}",
        expect.objectContaining({
          branch: "add-word-api",
        }),
      );
    });

    it("should parse repository details correctly", async () => {
      const word = sampleWords.api;

      userOctokit.request.mockResolvedValueOnce({
        data: { content: { sha: "abc123" } },
      });

      await writeNewWord(userOctokit, forkedRepoDetails, word);

      expect(userOctokit.request).toHaveBeenCalledWith(
        "PUT /repos/{owner}/{repo}/contents/{path}",
        expect.objectContaining({
          owner: "testuser",
          repo: "jargons.dev",
        }),
      );
    });

    it("should handle multiline content correctly", async () => {
      const word = sampleWords.multilineContent;

      userOctokit.request.mockResolvedValueOnce({
        data: { content: { sha: "abc123" } },
      });

      await writeNewWord(userOctokit, forkedRepoDetails, word);

      const callArgs = userOctokit.request.mock.calls[0][1];
      const decodedContent = Buffer.from(callArgs.content, "base64").toString(
        "utf-8",
      );

      expect(decodedContent).toContain("Multiline");
      expect(decodedContent).toContain("multiline content");
      expect(decodedContent).toContain("special characters");
    });

    it("should throw custom error on API failure", async () => {
      const word = sampleWords.api;

      const apiError = new Error("API Error");
      userOctokit.request.mockRejectedValueOnce(apiError);

      await expect(
        writeNewWord(userOctokit, forkedRepoDetails, word),
      ).rejects.toThrow("Error committing new word API to dictionary");
    });

    it("should return response data on success", async () => {
      const word = sampleWords.api;
      const responseData = {
        content: { sha: "abc123" },
        commit: { sha: "def456" },
      };

      userOctokit.request.mockResolvedValueOnce({
        data: responseData,
      });

      const result = await writeNewWord(userOctokit, forkedRepoDetails, word);

      expect(result).toEqual(responseData);
    });
  });

  describe("updateExistingWord", () => {
    const existingWordData = {
      path: "dictionary/api.mdx",
      sha: "existing-sha-123",
      title: "API",
      content: "Updated content for API",
    };

    it("should update existing word with SHA", async () => {
      userOctokit.request.mockResolvedValueOnce({
        data: { content: { sha: "new-sha-456" } },
      });

      await updateExistingWord(
        userOctokit,
        forkedRepoDetails,
        existingWordData,
      );

      expect(userOctokit.request).toHaveBeenCalledWith(
        "PUT /repos/{owner}/{repo}/contents/{path}",
        expect.objectContaining({
          sha: "existing-sha-123",
        }),
      );
    });

    it("should use provided path for update", async () => {
      userOctokit.request.mockResolvedValueOnce({
        data: { content: { sha: "new-sha-456" } },
      });

      await updateExistingWord(
        userOctokit,
        forkedRepoDetails,
        existingWordData,
      );

      expect(userOctokit.request).toHaveBeenCalledWith(
        "PUT /repos/{owner}/{repo}/contents/{path}",
        expect.objectContaining({
          path: "dictionary/api.mdx",
        }),
      );
    });

    it("should generate correct edit commit message", async () => {
      userOctokit.request.mockResolvedValueOnce({
        data: { content: { sha: "new-sha-456" } },
      });

      await updateExistingWord(
        userOctokit,
        forkedRepoDetails,
        existingWordData,
      );

      expect(userOctokit.request).toHaveBeenCalledWith(
        "PUT /repos/{owner}/{repo}/contents/{path}",
        expect.objectContaining({
          message: 'word: edit commit to "API"',
        }),
      );
    });

    it("should encode updated content as base64", async () => {
      userOctokit.request.mockResolvedValueOnce({
        data: { content: { sha: "new-sha-456" } },
      });

      await updateExistingWord(
        userOctokit,
        forkedRepoDetails,
        existingWordData,
      );

      const callArgs = userOctokit.request.mock.calls[0][1];
      expect(callArgs.content).toBeDefined();

      const decodedContent = Buffer.from(callArgs.content, "base64").toString(
        "utf-8",
      );
      expect(decodedContent).toContain("Updated content for API");
    });

    it("should handle options parameter", async () => {
      const options = { force: true };

      userOctokit.request.mockResolvedValueOnce({
        data: { content: { sha: "new-sha-456" } },
      });

      await updateExistingWord(
        userOctokit,
        forkedRepoDetails,
        existingWordData,
        options,
      );

      // Should not throw and should still make the API call
      expect(userOctokit.request).toHaveBeenCalled();
    });

    it("should throw custom error on API failure", async () => {
      const apiError = new Error("API Error");
      userOctokit.request.mockRejectedValueOnce(apiError);

      await expect(
        updateExistingWord(userOctokit, forkedRepoDetails, existingWordData),
      ).rejects.toThrow('Error committing edit to "API"');
    });

    it("should return response data on success", async () => {
      const responseData = {
        content: { sha: "new-sha-456" },
        commit: { sha: "ghi789" },
      };

      userOctokit.request.mockResolvedValueOnce({
        data: responseData,
      });

      const result = await updateExistingWord(
        userOctokit,
        forkedRepoDetails,
        existingWordData,
      );

      expect(result).toEqual(responseData);
    });
  });

  describe("getExistingWord", () => {
    const repoDetails = {
      repoFullname: "testuser/jargons.dev",
      repoBranchRef: "refs/heads/main",
    };

    it("should fetch existing word content", async () => {
      const mockResponse = {
        data: {
          content: sampleBase64Content,
          sha: "file-sha-123",
          path: "dictionary/api.mdx",
          name: "api.mdx",
        },
      };

      userOctokit.request.mockResolvedValueOnce(mockResponse);

      const result = await getExistingWord(userOctokit, repoDetails, "api");

      expect(userOctokit.request).toHaveBeenCalledWith(
        "GET /repos/{owner}/{repo}/contents/{path}",
        expect.objectContaining({
          owner: "testuser",
          repo: "jargons.dev",
          ref: "refs/heads/main",
          path: "dictionary/api.mdx",
        }),
      );
    });

    it("should return decoded content", async () => {
      const mockResponse = {
        data: {
          content: sampleBase64Content,
          sha: "file-sha-123",
          path: "dictionary/api.mdx",
          name: "api.mdx",
        },
      };

      userOctokit.request.mockResolvedValueOnce(mockResponse);

      const result = await getExistingWord(userOctokit, repoDetails, "api");

      expect(result.slug).toBe("api");
      expect(result.content).toBe(sampleBase64Content);
      expect(result.content_decoded).toContain(
        "Application Programming Interface",
      );
      expect(result.sha).toBe("file-sha-123");
    });

    it("should handle special characters in word title", async () => {
      const mockResponse = {
        data: {
          content: sampleBase64Content,
          sha: "file-sha-123",
          path: "dictionary/c++.mdx",
          name: "c++.mdx",
        },
      };

      userOctokit.request.mockResolvedValueOnce(mockResponse);

      await getExistingWord(userOctokit, repoDetails, "c");

      expect(userOctokit.request).toHaveBeenCalledWith(
        "GET /repos/{owner}/{repo}/contents/{path}",
        expect.objectContaining({
          path: "dictionary/c.mdx",
        }),
      );
    });

    it("should throw custom error on API failure", async () => {
      const apiError = new Error("Not Found");
      apiError.status = 404;
      userOctokit.request.mockRejectedValueOnce(apiError);

      await expect(
        getExistingWord(userOctokit, repoDetails, "api"),
      ).rejects.toThrow('Error getting "api" from dictionary');
    });

    it("should include all response data", async () => {
      const mockResponse = {
        data: {
          content: sampleBase64Content,
          sha: "file-sha-123",
          path: "dictionary/api.mdx",
          name: "api.mdx",
          size: 1234,
          url: "https://api.github.com/repos/testuser/jargons.dev/contents/dictionary/api.mdx",
        },
      };

      userOctokit.request.mockResolvedValueOnce(mockResponse);

      const result = await getExistingWord(userOctokit, repoDetails, "api");

      expect(result.sha).toBe("file-sha-123");
      expect(result.path).toBe("dictionary/api.mdx");
      expect(result.name).toBe("api.mdx");
      expect(result.size).toBe(1234);
      expect(result.url).toContain("api.github.com");
    });
  });

  describe("writeWordFileContent (internal function)", () => {
    // This function is not exported, but we can test it indirectly through the public functions
    it("should properly format word file content through writeNewWord", async () => {
      const word = sampleWords.api;

      userOctokit.request.mockResolvedValueOnce({
        data: { content: { sha: "abc123" } },
      });

      await writeNewWord(userOctokit, forkedRepoDetails, word);

      const callArgs = userOctokit.request.mock.calls[0][1];
      const decodedContent = Buffer.from(callArgs.content, "base64").toString(
        "utf-8",
      );

      // Should contain the title and content in the template format
      expect(decodedContent).toContain("API");
      expect(decodedContent).toContain('title: "API"');
      expect(decodedContent).not.toContain("layout:");
      expect(decodedContent).toContain("Application Programming Interface");
    });

    it("should handle empty content through writeNewWord", async () => {
      const word = sampleWords.emptyContent;

      userOctokit.request.mockResolvedValueOnce({
        data: { content: { sha: "abc123" } },
      });

      await writeNewWord(userOctokit, forkedRepoDetails, word);

      const callArgs = userOctokit.request.mock.calls[0][1];
      const decodedContent = Buffer.from(callArgs.content, "base64").toString(
        "utf-8",
      );

      expect(decodedContent).toContain("Empty");
    });
  });

  describe("Error Scenarios", () => {
    it("should handle network errors in writeNewWord", async () => {
      const word = sampleWords.api;

      userOctokit.request.mockRejectedValueOnce(new Error("Network Error"));

      await expect(
        writeNewWord(userOctokit, forkedRepoDetails, word),
      ).rejects.toThrow("Error committing new word API to dictionary");
    });

    it("should handle permission errors in updateExistingWord", async () => {
      const existingWordData = {
        path: "dictionary/api.mdx",
        sha: "existing-sha-123",
        title: "API",
        content: "Updated content",
      };

      const permissionError = new Error("Forbidden");
      permissionError.status = 403;
      userOctokit.request.mockRejectedValueOnce(permissionError);

      await expect(
        updateExistingWord(userOctokit, forkedRepoDetails, existingWordData),
      ).rejects.toThrow('Error committing edit to "API"');
    });

    it("should handle not found errors in getExistingWord", async () => {
      const repoDetails = {
        repoFullname: "testuser/jargons.dev",
        repoBranchRef: "refs/heads/main",
      };

      const notFoundError = new Error("Not Found");
      notFoundError.status = 404;
      userOctokit.request.mockRejectedValueOnce(notFoundError);

      await expect(
        getExistingWord(userOctokit, repoDetails, "NonExistentWord"),
      ).rejects.toThrow('Error getting "NonExistentWord" from dictionary');
    });
  });

  describe("submitWord", () => {
    let jargonsdevOctokit;
    let submitUserOctokit;
    let projectRepoDetails;

    beforeEach(() => {
      jargonsdevOctokit = createMockOctokit();
      submitUserOctokit = createMockOctokit();
      projectRepoDetails = { ...sampleRepoDetails.project };
    });

    async function mockSuccessfulSubmission() {
      submitUserOctokit.request.mockResolvedValueOnce({
        data: { id: 123, number: 456, title: "Add new word: API" },
      });
      jargonsdevOctokit.request.mockResolvedValueOnce({ data: [] });
    }

    it("should generate the new-word PR title", async () => {
      await mockSuccessfulSubmission();

      await submitWord(
        jargonsdevOctokit,
        submitUserOctokit,
        "new",
        projectRepoDetails,
        forkedRepoDetails,
        sampleWords.api,
      );

      expect(submitUserOctokit.request).toHaveBeenCalledWith(
        "POST /repos/{owner}/{repo}/pulls",
        expect.objectContaining({ title: "Dictionary (New Word): API" }),
      );
    });

    it("should generate the edit-word PR title", async () => {
      await mockSuccessfulSubmission();

      await submitWord(
        jargonsdevOctokit,
        submitUserOctokit,
        "edit",
        projectRepoDetails,
        forkedRepoDetails,
        sampleWords.api,
      );

      expect(submitUserOctokit.request).toHaveBeenCalledWith(
        "POST /repos/{owner}/{repo}/pulls",
        expect.objectContaining({ title: "Dictionary (Edit Word): API" }),
      );
    });

    it("should render word content in the PR body", async () => {
      await mockSuccessfulSubmission();

      await submitWord(
        jargonsdevOctokit,
        submitUserOctokit,
        "new",
        projectRepoDetails,
        forkedRepoDetails,
        sampleWords.api,
      );

      const callArgs = submitUserOctokit.request.mock.calls[0][1];
      expect(callArgs.body).toContain("API");
      expect(callArgs.body).toContain("Application Programming Interface");
    });

    it("should assign new-word and editor labels", async () => {
      await mockSuccessfulSubmission();

      await submitWord(
        jargonsdevOctokit,
        submitUserOctokit,
        "new",
        projectRepoDetails,
        forkedRepoDetails,
        sampleWords.api,
      );

      expect(jargonsdevOctokit.request).toHaveBeenCalledWith(
        "POST /repos/{owner}/{repo}/issues/{issue_number}/labels",
        expect.objectContaining({
          labels: [LABELS.NEW_WORD, LABELS.VIA_EDITOR],
        }),
      );
    });

    it("should assign edit-word and editor labels", async () => {
      await mockSuccessfulSubmission();

      await submitWord(
        jargonsdevOctokit,
        submitUserOctokit,
        "edit",
        projectRepoDetails,
        forkedRepoDetails,
        sampleWords.api,
      );

      expect(jargonsdevOctokit.request).toHaveBeenCalledWith(
        "POST /repos/{owner}/{repo}/issues/{issue_number}/labels",
        expect.objectContaining({
          labels: [LABELS.EDIT_WORD, LABELS.VIA_EDITOR],
        }),
      );
    });

    it("should parse repository and branch details", async () => {
      await mockSuccessfulSubmission();

      await submitWord(
        jargonsdevOctokit,
        submitUserOctokit,
        "new",
        projectRepoDetails,
        forkedRepoDetails,
        sampleWords.api,
      );

      expect(submitUserOctokit.request).toHaveBeenCalledWith(
        "POST /repos/{owner}/{repo}/pulls",
        expect.objectContaining({
          owner: "jargonsdev",
          repo: "jargons.dev",
          base: "main",
          head: "testuser:add-word-api",
          maintainers_can_modify: true,
        }),
      );
    });

    it("should preserve complex branch references", async () => {
      await mockSuccessfulSubmission();
      const complexForkedRepoDetails = {
        ...forkedRepoDetails,
        repoChangeBranchRef: "refs/heads/feature/add-word-api",
      };

      await submitWord(
        jargonsdevOctokit,
        submitUserOctokit,
        "new",
        projectRepoDetails,
        complexForkedRepoDetails,
        sampleWords.api,
      );

      expect(submitUserOctokit.request).toHaveBeenCalledWith(
        "POST /repos/{owner}/{repo}/pulls",
        expect.objectContaining({ head: "testuser:feature/add-word-api" }),
      );
    });

    it("should propagate PR creation errors", async () => {
      submitUserOctokit.request.mockRejectedValueOnce(new Error("API Error"));

      await expect(
        submitWord(
          jargonsdevOctokit,
          submitUserOctokit,
          "new",
          projectRepoDetails,
          forkedRepoDetails,
          sampleWords.api,
        ),
      ).rejects.toThrow('Error occurred while submitting word "API"');
      expect(jargonsdevOctokit.request).not.toHaveBeenCalled();
    });

    it("should propagate label assignment errors", async () => {
      submitUserOctokit.request.mockResolvedValueOnce({
        data: { id: 123, number: 456 },
      });
      jargonsdevOctokit.request.mockRejectedValueOnce(new Error("Label Error"));

      await expect(
        submitWord(
          jargonsdevOctokit,
          submitUserOctokit,
          "new",
          projectRepoDetails,
          forkedRepoDetails,
          sampleWords.api,
        ),
      ).rejects.toThrow('Error occurred while submitting word "API"');
    });

    it("should return PR data on successful submission", async () => {
      await mockSuccessfulSubmission();

      const result = await submitWord(
        jargonsdevOctokit,
        submitUserOctokit,
        "new",
        projectRepoDetails,
        forkedRepoDetails,
        sampleWords.api,
      );

      expect(result).toEqual({
        id: 123,
        number: 456,
        title: "Add new word: API",
      });
    });
  });
});
