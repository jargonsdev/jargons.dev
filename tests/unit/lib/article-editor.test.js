import matter from "gray-matter";
import { LABELS } from "../../../constants.js";
import { describe, expect, it, vi } from "vitest";
import {
  buildArticleFileContent,
  submitArticle,
  writeArticle,
} from "../../../src/lib/article-editor.js";
import {
  getArticleDraftErrors,
  getArticleFilePath,
  slugifyArticleTitle,
} from "../../../src/lib/utils/index.js";

const validArticle = {
  title: "Understanding the Singleton Pattern",
  slug: "understanding-the-singleton-pattern",
  description: "A guide to singleton tradeoffs.",
  publishedAt: "2026-11-25",
  author: { github: "babblebey" },
  cover: {
    url: "https://images.example.org/singleton.webp",
    alt: "One shared object connected to several modules",
  },
  tags: ["design-patterns"],
  relatedWords: ["singleton"],
  content: "## Overview\n\nA singleton has one instance within a scope.",
};

describe("article draft validation", () => {
  it("accepts the proposed article fields", () => {
    expect(getArticleDraftErrors(validArticle)).toEqual({});
  });

  it("requires safe filenames, attribution, image alt text, and body content", () => {
    expect(
      getArticleDraftErrors({
        ...validArticle,
        slug: "../article",
        author: {},
        cover: { url: "javascript:alert(1)", alt: " " },
        content: " ",
      }),
    ).toMatchObject({
      slug: expect.any(String),
      author: expect.any(String),
      coverUrl: expect.any(String),
      coverAlt: expect.any(String),
      content: expect.any(String),
    });
  });

  it("rejects invalid canonical URLs", () => {
    expect(
      getArticleDraftErrors({
        ...validArticle,
        canonicalUrl: "javascript:alert(1)",
      }).canonicalUrl,
    ).toEqual(expect.any(String));
  });

  it("rejects malformed dates and URLs without a valid HTTP host", () => {
    expect(
      getArticleDraftErrors({
        ...validArticle,
        publishedAt: "2026-02-31",
        cover: { url: "https://", alt: "Cover" },
        author: { github: "writer", url: "javascript:alert(1)" },
      }),
    ).toMatchObject({
      publishedAt: expect.any(String),
      coverUrl: expect.any(String),
      authorUrl: expect.any(String),
    });
  });

  it("rejects invalid optional author fields even when a name is present", () => {
    expect(
      getArticleDraftErrors({
        ...validArticle,
        author: { name: "Writer", github: "invalid user" },
      }).author,
    ).toEqual(expect.any(String));
  });
});

describe("article serialization", () => {
  it("derives slugs from titles", () => {
    expect(slugifyArticleTitle("  Résilient Systems: A Guide! ")).toBe(
      "resilient-systems-a-guide",
    );
  });

  it("serializes validated metadata as frontmatter without a slug field", () => {
    const file = buildArticleFileContent(validArticle);
    const parsed = matter(file);

    expect(parsed.data.title).toBe(validArticle.title);
    expect(parsed.data.relatedWords).toEqual(["singleton"]);
    expect(parsed.data.slug).toBeUndefined();
    expect(parsed.content.trim()).toBe(validArticle.content);
  });

  it("round-trips the demo article fields and escaped text", () => {
    const article = {
      ...validArticle,
      title: 'A "singleton": one instance',
      description: "A guide: what to share\nand when.",
      canonicalUrl: "https://example.com/articles/singleton",
      author: {
        name: "Demo Author",
        github: "",
        url: "https://example.com/author",
      },
    };
    const { data, content } = matter(buildArticleFileContent(article));

    expect(data).toEqual({
      title: article.title,
      description: article.description,
      canonicalUrl: article.canonicalUrl,
      publishedAt: article.publishedAt,
      author: { name: "Demo Author", url: "https://example.com/author" },
      cover: article.cover,
      tags: article.tags,
      relatedWords: article.relatedWords,
    });
    expect(content.trim()).toBe(article.content);
    expect(article.author.github).toBe("");
  });

  it("does not serialize unexpected submitted fields", () => {
    const parsed = matter(
      buildArticleFileContent({ ...validArticle, layout: "other" }),
    );
    expect(parsed.data.layout).toBeUndefined();
  });

  it("builds an articles path from the filename slug", () => {
    expect(getArticleFilePath(validArticle.slug)).toBe(
      "articles/understanding-the-singleton-pattern.mdx",
    );
    expect(() => getArticleFilePath("../oops")).toThrow(
      "Article slug is invalid",
    );
  });
});

describe("writeArticle", () => {
  it("writes an MDX article to the articles folder", async () => {
    const userOctokit = {
      request: vi.fn().mockResolvedValue({ data: "saved" }),
    };

    await writeArticle(
      userOctokit,
      {
        repoFullname: "writer/content",
        repoChangeBranchRef: "refs/heads/article/new/singleton",
      },
      validArticle,
    );

    const [route, payload] = userOctokit.request.mock.calls[0];
    expect(route).toBe("PUT /repos/{owner}/{repo}/contents/{path}");
    expect(payload.path).toBe(
      "articles/understanding-the-singleton-pattern.mdx",
    );
    expect(payload.message).toContain("add");
    const file = Buffer.from(payload.content, "base64").toString("utf8");
    expect(matter(file).data.title).toBe(validArticle.title);
  });

  it("includes the existing blob SHA when updating an article", async () => {
    const userOctokit = {
      request: vi.fn().mockResolvedValue({ data: "saved" }),
    };

    await writeArticle(
      userOctokit,
      {
        repoFullname: "writer/content",
        repoChangeBranchRef: "refs/heads/article/edit/singleton",
      },
      validArticle,
      { sha: "existing-sha" },
    );

    expect(userOctokit.request.mock.calls[0][1].sha).toBe("existing-sha");
  });
});

describe("submitArticle", () => {
  it("opens a review PR with article attribution and editor label", async () => {
    const userOctokit = {
      request: vi.fn().mockResolvedValue({ data: { number: 42 } }),
    };
    const appOctokit = { request: vi.fn().mockResolvedValue({}) };

    const result = await submitArticle(
      appOctokit,
      userOctokit,
      {
        repoFullname: "jargonsdev/content",
        repoMainBranchRef: "refs/heads/main",
      },
      {
        repoFullname: "writer/content",
        repoChangeBranchRef: "refs/heads/article/new/singleton",
      },
      validArticle,
      { action: "new", submitter: "writer" },
    );

    expect(result.number).toBe(42);
    const pullRequest = userOctokit.request.mock.calls[0][1];
    expect(pullRequest.title).toContain("Article (New)");
    expect(pullRequest.body).toContain("Credited author:** babblebey");
    expect(pullRequest.body).toContain("Submitted by:** writer");
    expect(appOctokit.request.mock.calls[0][1].labels).toEqual([
      LABELS.NEW_ARTICLE,
      LABELS.VIA_EDITOR,
    ]);
  });

  it("renders edit PRs without interpreting placeholders in submitted text", async () => {
    const userOctokit = {
      request: vi.fn().mockResolvedValue({ data: { number: 43 } }),
    };
    const appOctokit = { request: vi.fn().mockResolvedValue({}) };

    await submitArticle(
      appOctokit,
      userOctokit,
      {
        repoFullname: "jargonsdev/content",
        repoMainBranchRef: "refs/heads/main",
      },
      {
        repoFullname: "writer/content",
        repoChangeBranchRef: "refs/heads/article/edit/singleton",
      },
      {
        ...validArticle,
        title: "Understanding $article_slug and $&",
        description: "See $article_author for context.",
        author: { name: "Original Author" },
        relatedWords: [],
      },
      { action: "edit", submitter: "writer" },
    );

    const pullRequest = userOctokit.request.mock.calls[0][1];
    expect(pullRequest.title).toBe(
      "Article (Edit): Understanding $article_slug and $&",
    );
    expect(pullRequest.body).toContain(
      "**Title:** Understanding $article_slug and $&",
    );
    expect(pullRequest.body).toContain("See $article_author for context.");
    expect(pullRequest.body).toContain("**Credited author:** Original Author");
    expect(pullRequest.body).toContain("## Related dictionary words\n\nNone");
    expect(pullRequest.body).toContain(
      "- [ ] Confirm author attribution and permission",
    );
    expect(appOctokit.request.mock.calls[0][1].labels).toEqual([
      LABELS.EDIT_ARTICLE,
      LABELS.VIA_EDITOR,
    ]);
  });
});
