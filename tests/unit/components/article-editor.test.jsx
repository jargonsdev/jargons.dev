import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import ArticleEditor, {
  EditorActions,
  TogglePreview,
} from "../../../src/components/islands/article-editor.jsx";
import {
  $isArticleSubmitLoading,
  $isArticleSubmitted,
  $togglePreview,
  $forkSyncStatus,
} from "../../../src/lib/stores/editor.js";

describe("ArticleEditor", () => {
  let container;
  let root;

  afterEach(async () => {
    if (root) await act(async () => root.unmount());
    container?.remove();
    try {
      window.localStorage?.clear();
    } catch {
      // Storage is optional in the test DOM.
    }
    root = undefined;
    container = undefined;
    $isArticleSubmitLoading.set(false);
    $isArticleSubmitted.set(false);
    $togglePreview.set(false);
    $forkSyncStatus.set("checking");
    vi.unstubAllGlobals();
  });

  it("renders article metadata fields and the extended formatting toolbar", async () => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);

    await act(async () => {
      root.render(<ArticleEditor authorLogin="writer" />);
    });

    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(
      container.querySelector('[data-testid="article-options-alert"]'),
    ).toBeInTheDocument();
    const optionsButton = container.querySelector(
      '[aria-label="Article options"]',
    );
    expect(optionsButton).toHaveAttribute("data-alert-count");
    expect(
      Number(optionsButton.getAttribute("data-alert-count")),
    ).toBeGreaterThan(0);
    await act(async () => {
      container.querySelector('[aria-label="Article options"]').click();
    });
    expect(container.querySelector('[role="dialog"]')).toBeInTheDocument();

    expect(
      container.querySelector('[aria-label="Article formatting"]'),
    ).toBeInTheDocument();
    expect(
      container.querySelector('[aria-label="Heading"]'),
    ).toBeInTheDocument();
    expect(
      container.querySelector('[aria-label="Insert link"]'),
    ).toBeInTheDocument();
    expect(
      container.querySelector('[aria-label="Blockquote"]'),
    ).toBeInTheDocument();
    expect(
      container.querySelector('[aria-label="Article title"]'),
    ).toHaveAttribute("placeholder", "New article title here...");
    expect(container.querySelector('input[type="date"]')).toBeInTheDocument();
    expect(container.querySelector('textarea[name="content"]')).toHaveAttribute(
      "placeholder",
      "Write your article content here...",
    );
    expect(container.querySelector('button[type="submit"]')).toBeNull();
    await act(async () => {
      container
        .querySelector("form")
        .dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        );
    });
    expect(container.querySelector('[role="alert"]')).toHaveTextContent(
      "Enter an article title.",
    );
  });

  it("removes the options alert when required option fields are complete", async () => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);

    await act(async () =>
      root.render(
        <ArticleEditor
          authorLogin="writer"
          initialArticle={{
            title: "Complete article",
            description: "A complete description.",
            publishedAt: "2026-12-04",
            author: { name: "Demo Author", github: "writer" },
            cover: {
              url: "https://example.com/cover.jpg",
              alt: "Example cover",
            },
            tags: ["testing"],
            relatedWords: ["singleton"],
            content: "Article content",
          }}
        />,
      ),
    );

    expect(
      container.querySelector('[data-testid="article-options-alert"]'),
    ).toBeNull();
    expect(
      container.querySelector('[aria-label="Article options"]'),
    ).toBeInTheDocument();
  });

  it("uploads a cover image and stores the public result", async () => {
    const createObjectUrl = vi.fn(() => "blob:cover-preview");
    const revokeObjectUrl = vi.fn();
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: createObjectUrl,
      revokeObjectURL: revokeObjectUrl,
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) => {
        if (url === "/api/uploads/images") {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              image: {
                url: "https://ik.imagekit.io/demo/article-cover.webp",
              },
            }),
          };
        }
        return {
          ok: false,
          status: 400,
          json: async () => ({ message: "Unexpected submission" }),
        };
      }),
    );

    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await act(async () =>
      root.render(
        <ArticleEditor
          authorLogin="writer"
          initialArticle={{
            title: "Uploaded cover",
            description: "A complete description.",
            publishedAt: "2026-12-04",
            author: { name: "Demo Author", github: "writer" },
            cover: { url: "", alt: "Uploaded cover" },
            tags: ["testing"],
            relatedWords: ["singleton"],
            content: "Article content",
          }}
        />,
      ),
    );

    await act(async () => {
      container.querySelector('[aria-label="Article options"]').click();
    });

    const uploadButton = [...container.querySelectorAll("button")].find(
      (button) => button.textContent.includes("Upload image"),
    );
    expect(uploadButton).toBeInTheDocument();

    const fileInput = container.querySelector('input[type="file"]');
    const file = new File([new Uint8Array([1, 2, 3])], "cover.webp", {
      type: "image/webp",
    });

    await act(async () => {
      Object.defineProperty(fileInput, "files", {
        configurable: true,
        value: [file],
      });
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });

    expect(createObjectUrl).toHaveBeenCalledWith(file);
    expect(container.querySelector('[role="status"]')).toHaveTextContent(
      "Image uploaded.",
    );

    expect(container.querySelector("#cover-image-url")).toBeNull();
    expect(container.querySelector('[role="dialog"] img')).toHaveAttribute(
      "src",
      "https://ik.imagekit.io/demo/article-cover.webp",
    );

    const changeButton = [...container.querySelectorAll("button")].find(
      (button) => button.textContent.includes("Change image"),
    );
    const removeButton = [...container.querySelectorAll("button")].find(
      (button) => button.textContent.includes("Remove image"),
    );
    expect(changeButton).toBeInTheDocument();
    expect(removeButton).toBeInTheDocument();

    await act(async () => removeButton.click());
    expect(container.querySelector('[role="status"]')).toBeNull();
    expect(
      [...container.querySelectorAll("button")].find((button) =>
        button.textContent.includes("Upload image"),
      ),
    ).toBeInTheDocument();
  });

  it("retains separators and adds related words from dictionary suggestions", async () => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await act(async () =>
      root.render(
        <ArticleEditor
          authorLogin="writer"
          dictionary={[
            { title: "Singleton", slug: "singleton" },
            { title: "Tuple", slug: "tuple" },
          ]}
        />,
      ),
    );

    await act(async () => {
      container.querySelector('[aria-label="Article options"]').click();
    });

    const labels = [...container.querySelectorAll("label")];
    const tags = labels
      .find((label) => label.textContent.includes("Tags"))
      .querySelector("input");
    const words = container.querySelector("#related-dictionary-slugs");
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    ).set;

    for (const [input, value] of [
      [tags, "javascript, "],
      [words, "singleton, "],
    ]) {
      await act(async () => {
        setValue.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      expect(input.value).toBe(value);
    }

    await act(async () => {
      setValue.call(words, "");
      words.dispatchEvent(new Event("input", { bubbles: true }));
      setValue.call(words, "sin");
      words.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const suggestion = document.querySelector('[role="option"]');
    expect(suggestion).toHaveTextContent("Singleton");
    expect(suggestion).toHaveTextContent("singleton");

    await act(async () => suggestion.click());
    expect(words.value).toBe("singleton, ");
  });

  it("keeps metadata available in the options popup and restores focus on Escape", async () => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await act(async () => root.render(<ArticleEditor authorLogin="writer" />));

    const optionsButton = container.querySelector(
      '[aria-label="Article options"]',
    );
    await act(async () => optionsButton.click());
    expect(optionsButton).toHaveAttribute("aria-expanded", "true");
    expect(container.querySelector('[role="dialog"]')).toHaveTextContent(
      "Description",
    );

    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(optionsButton);
  });

  it("keeps metadata edits after closing and reopening the popup", async () => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await act(async () => root.render(<ArticleEditor authorLogin="writer" />));

    const optionsButton = container.querySelector(
      '[aria-label="Article options"]',
    );
    await act(async () => optionsButton.click());
    const description = [...container.querySelectorAll("label")]
      .find((label) => label.textContent.includes("Description"))
      .querySelector("textarea");
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    ).set;
    await act(async () => {
      setValue.call(description, "A useful description");
      description.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () =>
      container.querySelector('[aria-label="Close article options"]').click(),
    );
    await act(async () => optionsButton.click());
    const restored = [...container.querySelectorAll("label")]
      .find((label) => label.textContent.includes("Description"))
      .querySelector("textarea");
    expect(restored).toHaveValue("A useful description");
  });

  it("opens options and displays metadata validation when submitting", async () => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await act(async () =>
      root.render(
        <ArticleEditor
          authorLogin="writer"
          initialArticle={{ title: "Example" }}
        />,
      ),
    );

    await act(async () => {
      container
        .querySelector("form")
        .dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        );
    });
    expect(container.querySelector('[role="dialog"]')).toBeInTheDocument();
    expect(
      container.querySelector('[role="dialog"] [role="alert"]'),
    ).toHaveTextContent("Enter an article description.");
  });

  it("returns to writing and shows metadata errors from mobile preview", async () => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await act(async () =>
      root.render(
        <ArticleEditor
          authorLogin="writer"
          initialArticle={{ title: "Example" }}
        />,
      ),
    );
    await act(async () => $togglePreview.set(true));

    await act(async () => {
      container
        .querySelector("form")
        .dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        );
    });
    expect($togglePreview.get()).toBe(false);
    expect(
      container.querySelector('[role="dialog"] [role="alert"]'),
    ).toHaveTextContent("Enter an article description.");
  });

  it("uses the word-style preview header and displays the actual article title", async () => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await act(async () =>
      root.render(
        <ArticleEditor
          authorLogin="writer"
          initialArticle={{
            title: "Example title",
            description: "A short introduction to the article.",
            content: "**Example body**",
            cover: {
              url: "https://example.com/cover.jpg",
              alt: "Example cover",
            },
          }}
        />,
      ),
    );

    expect(
      container.querySelector('nav[aria-hidden="true"]') ??
        container.querySelector('[aria-hidden="true"] nav'),
    ).toBeInTheDocument();
    expect(container.querySelector("article")).toHaveTextContent(
      "Example body",
    );
    expect(container.querySelector("h1")).toHaveTextContent("Example title");
    expect(container.querySelector(".max-w-4xl > p")).toHaveTextContent(
      "A short introduction to the article.",
    );
    expect(container.querySelector("img")).toHaveAttribute(
      "src",
      "https://example.com/cover.jpg",
    );
    expect(container.querySelector("img")).toHaveAttribute(
      "alt",
      "Example cover",
    );
    expect(container.querySelector("form")).not.toContainElement(
      container.querySelector("article"),
    );
    expect(container.textContent).not.toContain("Article preview");
  });

  it("switches between writing and preview on small screens", async () => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await act(async () =>
      root.render(
        <>
          <TogglePreview />
          <ArticleEditor authorLogin="writer" />
        </>,
      ),
    );

    const previewToggle = container.querySelector('input[type="checkbox"]');
    expect(previewToggle).not.toBeChecked();
    await act(async () => previewToggle.click());
    expect(previewToggle).toBeChecked();
    expect($togglePreview.get()).toBe(true);
    await act(async () => previewToggle.click());
    expect(previewToggle).not.toBeChecked();
  });

  it("does not expose a slug field and locks the original author when editing", async () => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await act(async () =>
      root.render(
        <ArticleEditor
          action="edit"
          authorLogin="writer"
          metadata={{ path: "articles/example.mdx", sha: "sha" }}
          initialArticle={{
            title: "Example",
            slug: "example",
            description: "An example",
            publishedAt: "2026-11-25",
            author: { name: "Original Author" },
            cover: { url: "https://example.com/image.png", alt: "Example" },
            tags: [],
            relatedWords: [],
            content: "Example content",
          }}
        />,
      ),
    );

    await act(async () => {
      container.querySelector('[aria-label="Article options"]').click();
    });

    const labels = [...container.querySelectorAll("label")];
    expect(labels.some((label) => label.textContent.includes("URL slug"))).toBe(
      false,
    );
    const author = labels
      .find((label) => label.textContent.includes("Credited author name"))
      .querySelector("input");
    expect(author).toHaveValue("Original Author");
    expect(author).toHaveAttribute("readonly");

    const coverPreview = container.querySelector(
      'img[src="https://example.com/image.png"]',
    );
    expect(coverPreview).toBeInTheDocument();

    const buttons = [...container.querySelectorAll("button")];
    expect(
      buttons.find((button) => button.textContent.includes("Change image")),
    ).toBeInTheDocument();
    expect(
      buttons.find((button) => button.textContent.includes("Remove image")),
    ).toBeInTheDocument();
  });

  it("derives new article slugs from the current title instead of an old custom slug", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: false,
      status: 400,
      json: async () => ({ message: "Test submission" }),
    }));
    vi.stubGlobal("fetch", fetchMock);
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await act(async () =>
      root.render(
        <ArticleEditor
          authorLogin="writer"
          initialArticle={{
            title: "A New Article!",
            slug: "old-custom-slug",
            slugEdited: true,
            description: "An example",
            publishedAt: "2026-11-25",
            author: { github: "writer" },
            cover: { url: "https://example.com/image.png", alt: "Example" },
            tags: [],
            relatedWords: [],
            content: "Example content",
          }}
        />,
      ),
    );
    const titleInput = container.querySelector('[aria-label="Article title"]');
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    ).set;
    await act(async () => {
      setValue.call(titleInput, "An Updated Title!");
      titleInput.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(container.querySelector("h1")).toHaveTextContent(
      "An Updated Title!",
    );
    await act(async () => {
      container
        .querySelector("form")
        .dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        );
    });
    const submitted = JSON.parse(
      fetchMock.mock.calls[0][1].body.get("article"),
    );
    expect(submitted.slug).toBe("an-updated-title");
    expect(submitted.slugEdited).toBeUndefined();
    expect(container.textContent).not.toContain("URL slug");
  });

  it("flags the fork as out of date after an out-of-date submission", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: false,
      status: 409,
      json: async () => ({
        status: "out-of-date",
        message: "Update your fork.",
      }),
    }));
    vi.stubGlobal("fetch", fetchMock);
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await act(async () =>
      root.render(
        <ArticleEditor
          authorLogin="writer"
          initialArticle={{
            title: "Example",
            slug: "example",
            description: "An example",
            publishedAt: "2026-11-25",
            author: { github: "writer" },
            cover: { url: "https://example.com/image.png", alt: "Example" },
            tags: [],
            relatedWords: [],
            content: "Example content",
          }}
        />,
      ),
    );

    await act(async () => {
      container
        .querySelector("form")
        .dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        );
    });
    expect(container.querySelector('[role="alert"]')).toHaveTextContent(
      "Update your fork.",
    );
    expect($forkSyncStatus.get()).toBe("out-of-date");
    expect($isArticleSubmitLoading.get()).toBe(false);
    expect(container.querySelector('textarea[name="content"]')).toHaveValue(
      "Example content",
    );
  });
});

describe("Article EditorActions", () => {
  let container;
  let root;

  async function renderActions(status = "current") {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, json: async () => ({ status }) })),
    );
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await act(async () => {
      root.render(<EditorActions />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }

  afterEach(async () => {
    if (root) await act(async () => root.unmount());
    container?.remove();
    root = undefined;
    container = undefined;
    $isArticleSubmitLoading.set(false);
    $isArticleSubmitted.set(false);
    $forkSyncStatus.set("checking");
    vi.unstubAllGlobals();
  });

  it("submits the article form from outside it once the fork is ready", async () => {
    await renderActions();

    const submit = container.querySelector('button[type="submit"]');
    expect(submit).toHaveAttribute("form", "jargons.dev:article_editor");
    expect(submit.disabled).toBe(false);
    expect(container.textContent).toContain("All set!");
  });

  it("blocks submission while the fork is out of date", async () => {
    await renderActions("out-of-date");

    expect(container.querySelector('button[type="submit"]').disabled).toBe(
      true,
    );
    expect(container.textContent).toContain("Click to ready the fork");
  });

  it("disables submission while submitting", async () => {
    await renderActions();
    await act(async () => $isArticleSubmitLoading.set(true));

    expect(container.querySelector('button[type="submit"]').disabled).toBe(
      true,
    );
  });
});
