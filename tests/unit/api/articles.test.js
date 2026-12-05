import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/lib/octokit/app.js", () => ({
  default: {
    oauth: { octokit: { request: vi.fn() } },
    getUserOctokit: vi.fn(),
    octokit: { request: vi.fn() },
  },
}));

vi.mock("../../../src/lib/fork.js", () => ({
  forkRepository: vi.fn(),
  getForkStatus: vi.fn(),
}));

vi.mock("../../../src/lib/branch.js", () => ({ createBranch: vi.fn() }));

vi.mock("../../../src/lib/article-editor.js", () => ({
  writeArticle: vi.fn(),
  submitArticle: vi.fn(),
}));

vi.mock("../../../src/lib/utils/crypto.js", () => ({
  decrypt: (value) => value,
}));

import app from "../../../src/lib/octokit/app.js";
import { createBranch } from "../../../src/lib/branch.js";
import { forkRepository, getForkStatus } from "../../../src/lib/fork.js";
import {
  submitArticle,
  writeArticle,
} from "../../../src/lib/article-editor.js";
import { POST } from "../../../src/pages/api/articles.js";

const article = {
  title: "Understanding the Singleton Pattern",
  slug: "understanding-the-singleton-pattern",
  description: "A guide to singleton tradeoffs.",
  publishedAt: "2026-11-25",
  author: { github: "writer" },
  cover: {
    url: "https://images.example.org/cover.webp",
    alt: "A shared object",
  },
  tags: ["design-patterns"],
  relatedWords: ["singleton"],
  content: "A singleton has one instance within a scope.",
};

function createContext({
  token = "token",
  requestOrigin = "https://site.test",
  formData,
} = {}) {
  const data = formData ?? new FormData();
  if (!formData) data.set("article", JSON.stringify(article));

  return {
    request: {
      url: "https://site.test/api/articles",
      headers: new Headers(requestOrigin ? { origin: requestOrigin } : {}),
      formData: async () => data,
    },
    cookies: { get: () => (token ? { value: token } : undefined) },
  };
}

describe("article contribution endpoint", () => {
  let userOctokit;

  beforeEach(() => {
    vi.clearAllMocks();
    userOctokit = {
      request: vi.fn(async (route) => {
        if (route === "GET /user") return { data: { login: "writer" } };
        throw { status: 404 };
      }),
    };
    app.oauth.octokit.request.mockResolvedValue({ status: 200 });
    app.getUserOctokit.mockReturnValue(userOctokit);
    getForkStatus.mockResolvedValue({
      status: "current",
      fork: "writer/content",
    });
    createBranch.mockResolvedValue({
      ref: "refs/heads/article/new/understanding-the-singleton-pattern",
    });
    writeArticle.mockResolvedValue({ content: { sha: "article-sha" } });
    submitArticle.mockResolvedValue({ number: 42 });
  });

  it("rejects unauthenticated submissions before calling GitHub", async () => {
    const response = await POST(createContext({ token: null }));

    expect(response.status).toBe(401);
    expect(app.oauth.octokit.request).not.toHaveBeenCalled();
  });

  it("rejects cross-origin article submissions", async () => {
    const response = await POST(
      createContext({ requestOrigin: "https://attacker.example" }),
    );

    expect(response.status).toBe(403);
    expect(app.oauth.octokit.request).not.toHaveBeenCalled();
  });

  it("rejects submissions without an origin", async () => {
    const response = await POST(createContext({ requestOrigin: null }));
    expect(response.status).toBe(403);
    expect(app.oauth.octokit.request).not.toHaveBeenCalled();
  });

  it("preserves upstream authorship for edits with a matching SHA", async () => {
    const formData = new FormData();
    formData.set("action", "edit");
    formData.set("article", JSON.stringify(article));
    formData.set(
      "metadata",
      JSON.stringify({
        path: "articles/understanding-the-singleton-pattern.mdx",
        sha: "original-sha",
      }),
    );
    userOctokit.request.mockImplementation(async (route) => {
      if (route === "GET /user") return { data: { login: "writer" } };
      return {
        data: {
          sha: "original-sha",
          content: Buffer.from(
            "---\nauthor:\n  name: Original Author\n---\nOriginal text",
          ).toString("base64"),
        },
      };
    });

    const response = await POST(createContext({ formData }));
    expect(response.status).toBe(200);
    expect(writeArticle).toHaveBeenCalledWith(
      userOctokit,
      expect.any(Object),
      expect.objectContaining({ author: { name: "Original Author" } }),
      { sha: "original-sha" },
    );
  });

  it("rejects an edit with a stale upstream SHA", async () => {
    const formData = new FormData();
    formData.set("action", "edit");
    formData.set("article", JSON.stringify(article));
    formData.set(
      "metadata",
      JSON.stringify({
        path: "articles/understanding-the-singleton-pattern.mdx",
        sha: "old-sha",
      }),
    );
    userOctokit.request.mockImplementation(async (route) => {
      if (route === "GET /user") return { data: { login: "writer" } };
      return { data: { sha: "new-sha" } };
    });

    const response = await POST(createContext({ formData }));
    expect(response.status).toBe(409);
    expect(createBranch).not.toHaveBeenCalled();
  });

  it("rejects an article slug already in the content repository", async () => {
    userOctokit.request.mockImplementation(async (route) => {
      if (route === "GET /user") return { data: { login: "writer" } };
      return { data: { sha: "existing-sha" } };
    });

    const response = await POST(createContext());

    expect(response.status).toBe(409);
    expect(createBranch).not.toHaveBeenCalled();
  });

  it("writes a valid new article and submits its review PR", async () => {
    const response = await POST(createContext());

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ number: 42 });
    expect(forkRepository).not.toHaveBeenCalled();
    expect(createBranch).toHaveBeenCalledWith(
      userOctokit,
      expect.any(Object),
      "article/new/understanding-the-singleton-pattern",
    );
    expect(writeArticle).toHaveBeenCalledOnce();
    expect(submitArticle).toHaveBeenCalledWith(
      app.octokit,
      userOctokit,
      expect.any(Object),
      expect.any(Object),
      article,
      { action: "new", submitter: "writer" },
    );
  });

  it("derives new article slugs from the title instead of trusting the submitted slug", async () => {
    const formData = new FormData();
    formData.set(
      "article",
      JSON.stringify({ ...article, slug: "custom-slug" }),
    );

    const response = await POST(createContext({ formData }));

    expect(response.status).toBe(200);
    expect(writeArticle).toHaveBeenCalledWith(
      userOctokit,
      expect.any(Object),
      expect.objectContaining({ slug: "understanding-the-singleton-pattern" }),
      expect.any(Object),
    );
  });

  it("keeps the existing filename when an article title changes", async () => {
    const formData = new FormData();
    formData.set("action", "edit");
    formData.set(
      "article",
      JSON.stringify({ ...article, title: "A New Title", slug: "new-title" }),
    );
    formData.set(
      "metadata",
      JSON.stringify({
        path: "articles/understanding-the-singleton-pattern.mdx",
        sha: "original-sha",
      }),
    );
    userOctokit.request.mockImplementation(async (route) => {
      if (route === "GET /user") return { data: { login: "writer" } };
      return {
        data: {
          sha: "original-sha",
          content: Buffer.from(
            "---\nauthor:\n  name: Original Author\n---\nOriginal text",
          ).toString("base64"),
        },
      };
    });

    const response = await POST(createContext({ formData }));

    expect(response.status).toBe(200);
    expect(writeArticle).toHaveBeenCalledWith(
      userOctokit,
      expect.any(Object),
      expect.objectContaining({
        title: "A New Title",
        slug: "understanding-the-singleton-pattern",
      }),
      { sha: "original-sha" },
    );
  });

  it("rejects malformed article JSON", async () => {
    const formData = new FormData();
    formData.set("article", "not json");
    const response = await POST(createContext({ formData }));

    expect(response.status).toBe(400);
  });
});
