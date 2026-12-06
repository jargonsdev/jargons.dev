/**
 * Article Editor Component System - Article Creation & Editing
 * @exports ArticleEditor - Article editor with live preview and contribution handling
 * @exports EditorActions - Detached fork readiness and submit controls
 * @exports TogglePreview - Mobile preview toggle
 */

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useStore } from "@nanostores/react";
import useEditor from "../../lib/hooks/use-editor.js";
import {
  $isArticleSubmitLoading,
  $isArticleSubmitted,
  $togglePreview,
  $forkSyncStatus,
} from "../../lib/stores/editor.js";
import {
  getArticleDraftErrors,
  slugifyArticleTitle,
} from "../../lib/utils/index.js";
import EditorComposer from "./editor/editor-composer.jsx";
import EditorActionsBar from "./editor/editor-actions.jsx";
import EditorPreview, { PreviewToggle } from "./editor/editor-preview.jsx";

const ARTICLE_FORM_ID = "jargons.dev:article_editor";

/**
 * Fork readiness and detached submit controls
 */
export function EditorActions({ children = "Submit" }) {
  const isSubmitLoading = useStore($isArticleSubmitLoading);
  const isSubmitted = useStore($isArticleSubmitted);

  return (
    <EditorActionsBar
      form={ARTICLE_FORM_ID}
      isSubmissionValid
      isSubmitLoading={isSubmitLoading}
      isSubmitted={isSubmitted}
    >
      {children}
    </EditorActionsBar>
  );
}

/**
 * Editor Preview Toggle Component
 */
export function TogglePreview() {
  const isPreviewVisible = useStore($togglePreview);

  return (
    <PreviewToggle
      checked={isPreviewVisible}
      onChange={() => $togglePreview.set(!isPreviewVisible)}
    />
  );
}

function createArticleDraft(authorLogin, initialArticle = {}) {
  return {
    title: "",
    slug: "",
    description: "",
    canonicalUrl: "",
    publishedAt: new Date().toISOString().slice(0, 10),
    author: { github: authorLogin ?? "", name: "" },
    cover: { url: "", alt: "" },
    tags: [],
    relatedWords: [],
    tagsInput: "",
    relatedWordsInput: "",
    content: "",
    ...initialArticle,
    tagsInput: initialArticle.tags?.join(", ") ?? "",
    relatedWordsInput: initialArticle.relatedWords?.join(", ") ?? "",
  };
}

function parseCommaSeparatedList(value) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * @typedef {{ title: string, slug: string }} DictionaryWord
 */

/**
 * @typedef {{
 *   authorLogin?: string,
 *   action?: "new" | "edit",
 *   initialArticle?: object,
 *   metadata?: object,
 *   dictionary?: string | DictionaryWord[]
 * }} ArticleEditorProps
 */

/**
 * Main Article Editor Component - Island
 * @param {ArticleEditorProps} props
 */
export default function ArticleEditor(props) {
  const {
    authorLogin,
    action = "new",
    initialArticle = {},
    metadata = {},
  } = props;
  let dictionary = [];
  if (typeof props.dictionary === "string") {
    try {
      dictionary = JSON.parse(props.dictionary);
    } catch {
      dictionary = [];
    }
  } else if (Array.isArray(props.dictionary)) {
    dictionary = props.dictionary;
  }
  const [article, setArticle] = useState(() =>
    createArticleDraft(authorLogin, initialArticle),
  );
  const [coverUpload, setCoverUpload] = useState({
    status: article.cover.url ? "existing" : "idle",
    previewUrl: article.cover.url,
    error: "",
  });
  const coverUploadRef = useRef(0);
  const coverPreviewUrlRef = useRef("");
  const isPreviewVisible = useStore($togglePreview);
  const draftReady = useRef(false);
  const draftKey = `jargons.dev:article-editor:${action}:${
    action === "edit" ? encodeURIComponent(initialArticle.slug) : "new"
  }`;

  useEffect(() => {
    $isArticleSubmitLoading.set(false);
    $isArticleSubmitted.set(false);
  }, []);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(draftKey);
      if (saved) {
        const savedArticle = JSON.parse(saved);
        setArticle({
          ...createArticleDraft(authorLogin, initialArticle),
          ...savedArticle,
          ...(action === "edit" ? { author: initialArticle.author } : {}),
          tagsInput:
            savedArticle.tagsInput ?? savedArticle.tags?.join(", ") ?? "",
          relatedWordsInput:
            savedArticle.relatedWordsInput ??
            savedArticle.relatedWords?.join(", ") ??
            "",
        });
        const existingPreviewUrl =
          savedArticle.cover?.url ?? initialArticle.cover?.url ?? "";
        setCoverUpload({
          status: existingPreviewUrl ? "existing" : "idle",
          previewUrl: existingPreviewUrl,
          error: "",
        });
      }
    } catch {
      draftReady.current = false;
    }
    draftReady.current = true;
  }, [authorLogin, draftKey]);

  function updateArticle(updates) {
    setArticle((current) => {
      const next = { ...current, ...updates };
      if (draftReady.current) {
        try {
          window.localStorage.setItem(draftKey, JSON.stringify(next));
        } catch {
          // Draft recovery is best-effort when browser storage is unavailable.
        }
      }
      return next;
    });
  }

  return (
    <div className="w-full flex border rounded-xl">
      <Editor
        article={article}
        updateArticle={updateArticle}
        action={action}
        initialArticle={initialArticle}
        metadata={metadata}
        draftKey={draftKey}
        dictionary={dictionary}
        coverUpload={coverUpload}
        setCoverUpload={setCoverUpload}
        coverUploadRef={coverUploadRef}
        coverPreviewUrlRef={coverPreviewUrlRef}
        className={`${isPreviewVisible ? "hidden" : "flex"} min-h-0 w-full flex-1 flex-col py-5 lg:!flex lg:w-1/2 lg:border-r`}
      />
      <EditorPreview
        className={`${isPreviewVisible ? "flex" : "hidden"} min-h-0 w-full flex-1 flex-col p-5 lg:flex lg:w-1/2`}
        title={article.title}
        description={article.description}
        content={article.content}
        cover={
          coverUpload.previewUrl
            ? { url: coverUpload.previewUrl, alt: article.cover.alt }
            : article.cover
        }
      />
    </div>
  );
}

/**
 * Editor Markdown Input Component
 */
function Editor({
  article,
  updateArticle,
  action,
  initialArticle,
  metadata,
  draftKey,
  dictionary,
  coverUpload,
  setCoverUpload,
  coverUploadRef,
  coverPreviewUrlRef,
  className,
}) {
  const [isOptionsOpen, setIsOptionsOpen] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const isSubmitLoading = useStore($isArticleSubmitLoading);
  const isSubmitted = useStore($isArticleSubmitted);
  const isUploadingCover = coverUpload.status === "uploading";
  const isSubmitting = isSubmitLoading || isSubmitted || isUploadingCover;
  const optionsRef = useRef(null);
  const optionsButtonRef = useRef(null);
  const coverFileInputRef = useRef(null);
  const [isRelatedWordPickerOpen, setIsRelatedWordPickerOpen] = useState(false);
  const [relatedWordPickerPosition, setRelatedWordPickerPosition] = useState({
    top: 0,
    left: 0,
    width: 0,
  });
  const articleSlug =
    action === "edit"
      ? initialArticle.slug
      : slugifyArticleTitle(article.title);
  const validationErrors = getArticleDraftErrors({
    ...article,
    slug: articleSlug,
    tags: parseCommaSeparatedList(article.tagsInput),
    relatedWords: parseCommaSeparatedList(article.relatedWordsInput),
  });
  const optionFieldNames = [
    "description",
    "canonicalUrl",
    "publishedAt",
    "author",
    "authorUrl",
    "coverUrl",
    "coverAlt",
    "tags",
    "relatedWords",
  ];
  const missingOptionFields = optionFieldNames.filter(
    (field) => validationErrors[field],
  );

  useEffect(() => {
    if (!isOptionsOpen) return;

    optionsRef.current?.querySelector("textarea, input")?.focus();

    function handlePointerDown(event) {
      if (
        event.target instanceof Element &&
        event.target.closest("[data-related-word-picker]")
      ) {
        return;
      }

      if (
        !optionsRef.current?.contains(event.target) &&
        !optionsButtonRef.current?.contains(event.target)
      ) {
        setIsOptionsOpen(false);
        setIsRelatedWordPickerOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setIsOptionsOpen(false);
        setIsRelatedWordPickerOpen(false);
        optionsButtonRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    function handleDialogScroll() {
      setIsRelatedWordPickerOpen(false);
    }

    optionsRef.current?.addEventListener("scroll", handleDialogScroll);
    window.addEventListener("resize", handleDialogScroll);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      optionsRef.current?.removeEventListener("scroll", handleDialogScroll);
      window.removeEventListener("resize", handleDialogScroll);
    };
  }, [isOptionsOpen]);

  const editor = useEditor({
    value: article.content,
    onChange: (content) => updateArticle({ content }),
    disabled: isSubmitting,
  });

  async function handleEditorImageUpload(file, { folder } = {}) {
    const textarea = editor.textareaRef.current;
    if (!textarea) return;

    const placeholder = "![Uploading image](...)";
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const prefix = start > 0 && article.content[start - 1] !== "\n" ? "\n" : "";
    const suffix =
      end < article.content.length && article.content[end] !== "\n" ? "\n" : "";
    const placeholderMarkdown = `${prefix}${placeholder}${suffix}`;
    const placeholderContent = `${article.content.slice(0, start)}${placeholderMarkdown}${article.content.slice(end)}`;

    updateArticle({ content: placeholderContent });

    const formData = new FormData();
    formData.append("file", file);
    if (folder) formData.append("folder", folder);

    try {
      const response = await fetch("/api/uploads/images", {
        method: "POST",
        body: formData,
      });
      const result = await response.json();
      if (!response.ok || typeof result.image?.url !== "string") {
        throw new Error(result.message ?? "Could not upload the image.");
      }

      const altText = window.prompt("Image description", "")?.trim() ?? "";

      const markdown = `${prefix}![${altText}](${result.image.url})${suffix}`;
      const placeholderIndex = placeholderContent.indexOf(placeholder, start);
      const nextContent =
        placeholderIndex >= 0
          ? `${placeholderContent.slice(0, placeholderIndex)}${markdown}${placeholderContent.slice(placeholderIndex + placeholder.length)}`
          : placeholderContent;
      updateArticle({ content: nextContent });

      requestAnimationFrame(() => {
        const altStart = start + prefix.length + 2;
        textarea.focus();
        textarea.setSelectionRange(altStart, altStart + altText.length);
      });
    } catch (error) {
      const placeholderIndex = placeholderContent.indexOf(placeholder, start);
      if (placeholderIndex >= 0) {
        updateArticle({
          content: `${placeholderContent.slice(0, placeholderIndex)}${placeholderContent.slice(placeholderIndex + placeholder.length)}`,
        });
      }
      setSubmitError(error.message ?? "Could not upload the image.");
    }
  }

  function handleTitleChange(event) {
    const title = event.currentTarget.value;
    updateArticle({ title });
  }

  useEffect(() => {
    return () => {
      if (coverPreviewUrlRef.current) {
        URL.revokeObjectURL(coverPreviewUrlRef.current);
      }
      coverUploadRef.current += 1;
    };
  }, []);

  async function handleCoverUpload(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    const uploadId = ++coverUploadRef.current;
    if (coverPreviewUrlRef.current) {
      URL.revokeObjectURL(coverPreviewUrlRef.current);
      coverPreviewUrlRef.current = "";
    }

    const previewUrl = URL.createObjectURL(file);
    coverPreviewUrlRef.current = previewUrl;
    setCoverUpload({ status: "uploading", previewUrl, error: "" });

    const formData = new FormData();
    formData.append("file", file);
    formData.append("folder", "articles/covers");
    if (article.cover.alt) formData.append("altText", article.cover.alt);

    try {
      const response = await fetch("/api/uploads/images", {
        method: "POST",
        body: formData,
      });
      const result = await response.json();

      if (coverUploadRef.current !== uploadId) return;

      if (!response.ok) {
        setCoverUpload({
          status: "error",
          previewUrl,
          error: result.message ?? "Could not upload the image.",
        });
        return;
      }

      const uploadedUrl = result.image?.url;
      if (typeof uploadedUrl !== "string") {
        setCoverUpload({
          status: "error",
          previewUrl,
          error: "The upload response did not include a public image URL.",
        });
        return;
      }

      updateArticle({ cover: { ...article.cover, url: uploadedUrl } });
      setCoverUpload({ status: "uploaded", previewUrl: "", error: "" });
      URL.revokeObjectURL(previewUrl);
      coverPreviewUrlRef.current = "";
    } catch (error) {
      if (coverUploadRef.current !== uploadId) return;
      setCoverUpload({
        status: "error",
        previewUrl,
        error: error.message ?? "Could not upload the image.",
      });
    } finally {
      input.value = "";
    }
  }

  function handleRemoveCover() {
    coverUploadRef.current += 1;
    if (coverPreviewUrlRef.current) {
      URL.revokeObjectURL(coverPreviewUrlRef.current);
      coverPreviewUrlRef.current = "";
    }
    if (coverFileInputRef.current) coverFileInputRef.current.value = "";
    setCoverUpload({ status: "idle", previewUrl: "", error: "" });
    updateArticle({ cover: { ...article.cover, url: "" } });
  }

  /**
   * Submit an article contribution for review
   * @param {import("react").FormEvent} event
   */
  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError("");

    if (isUploadingCover) {
      setSubmitError("Wait for the image upload to finish.");
      return;
    }

    if (Object.keys(validationErrors).length > 0) {
      $togglePreview.set(false);
      const firstInvalidField = Object.keys(validationErrors)[0];
      if (!["title", "slug", "content"].includes(firstInvalidField)) {
        setIsOptionsOpen(true);
      }
      setSubmitError(
        validationErrors.title ||
          (validationErrors.slug
            ? "The title must produce a URL of 100 characters or fewer using letters or numbers."
            : Object.values(validationErrors)[0]),
      );
      return;
    }

    $isArticleSubmitLoading.set(true);
    const { slugEdited, tagsInput, relatedWordsInput, ...articleDraft } =
      article;
    articleDraft.slug = articleSlug;
    articleDraft.tags = parseCommaSeparatedList(tagsInput);
    articleDraft.relatedWords = parseCommaSeparatedList(relatedWordsInput);
    const formData = new FormData();
    formData.set("article", JSON.stringify(articleDraft));
    formData.set("action", action);
    if (action === "edit") formData.set("metadata", JSON.stringify(metadata));

    try {
      const response = await fetch("/api/articles", {
        method: "POST",
        body: formData,
      });
      const result = await response.json();

      if (!response.ok) {
        if (response.status === 409 && result.status === "out-of-date") {
          $forkSyncStatus.set("out-of-date");
        }
        setSubmitError(result.message ?? "Could not submit this article.");
        $isArticleSubmitLoading.set(false);
        return;
      }

      try {
        window.localStorage.removeItem(draftKey);
      } catch {
        // The contribution succeeded even if local draft cleanup is unavailable.
      }
      $isArticleSubmitted.set(true);
      $isArticleSubmitLoading.set(false);
      window.location.assign("/editor");
    } catch (error) {
      setSubmitError(error.message ?? "Could not submit this article.");
      $isArticleSubmitLoading.set(false);
    }
  }

  return (
    <form
      id={ARTICLE_FORM_ID}
      onSubmit={handleSubmit}
      noValidate
      className={`${className} relative`}
    >
      <div className="relative">
        <input
          required
          type="text"
          id="title"
          name="title"
          aria-label="Article title"
          value={article.title}
          placeholder="New article title here..."
          onChange={handleTitleChange}
          readOnly={isSubmitting}
          className={`${isSubmitting ? "cursor-not-allowed" : ""} block w-full border-b px-5 pb-2 pr-16 text-lg font-bold text-gray-900 focus:outline-none`}
        />
        <button
          ref={optionsButtonRef}
          type="button"
          aria-label="Article options"
          aria-expanded={isOptionsOpen}
          aria-controls="article-options"
          data-alert-count={missingOptionFields.length || undefined}
          title={
            missingOptionFields.length > 0
              ? `${missingOptionFields.length} article option field${missingOptionFields.length === 1 ? "" : "s"} need attention`
              : "Article options"
          }
          onClick={() => {
            setIsOptionsOpen((open) => {
              if (open) setIsRelatedWordPickerOpen(false);
              return !open;
            });
          }}
          className="absolute right-5 top-0 flex size-8 items-center justify-center rounded text-gray-700 bg-gray-100 hover:bg-black hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-500"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-5"
          >
            <path d="M14 17H5" />
            <path d="M19 7h-9" />
            <circle cx="17" cy="17" r="3" />
            <circle cx="7" cy="7" r="3" />
          </svg>
          {missingOptionFields.length > 0 && (
            <div className="absolute -right-1 -top-1 flex items-center justify-center">
              <div className="absolute rounded-full size-5 bg-red-700 animate-ping" />
              <svg
                data-testid="article-options-alert"
                viewBox="0 0 24 24"
                fill="currentColor"
                className="flex size-4 text-red-600"
              >
                <path
                  fillRule="evenodd"
                  d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12ZM12 8.25a.75.75 0 0 1 .75.75v3.75a.75.75 0 0 1-1.5 0V9a.75.75 0 0 1 .75-.75Zm0 8.25a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Z"
                  clipRule="evenodd"
                />
              </svg>
            </div>
          )}
        </button>
        {isOptionsOpen && (
          <div
            ref={optionsRef}
            id="article-options"
            role="dialog"
            aria-labelledby="article-options-title"
            className="absolute right-0 top-full z-30 mt-2 mr-2 max-h-[70vh] w-[min(90vw,40rem)] overflow-y-auto rounded-lg border border-gray-200 bg-white p-5 shadow-xl scrollbar"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2
                id="article-options-title"
                className="text-base font-semibold"
              >
                Options
              </h2>
              <button
                type="button"
                aria-label="Close article options"
                title="Close article options"
                onClick={() => {
                  setIsOptionsOpen(false);
                  setIsRelatedWordPickerOpen(false);
                  optionsButtonRef.current?.focus();
                }}
                className="flex size-8 items-center justify-center rounded hover:bg-gray-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-black"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  className="size-5"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 6l12 12M18 6 6 18"
                  />
                </svg>
              </button>
            </div>
            {submitError && (
              <p role="alert" className="mb-4 text-sm text-red-700">
                {submitError}
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1 text-sm font-medium md:col-span-2">
                <span>Description</span>
                <textarea
                  required
                  rows={2}
                  value={article.description}
                  onChange={(event) =>
                    updateArticle({ description: event.currentTarget.value })
                  }
                  className="w-full resize-y rounded-lg border border-gray-300 px-3 py-2 font-normal"
                />
              </label>
              <div className="space-y-2 text-sm font-medium md:col-span-2">
                <input
                  ref={coverFileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  disabled={isUploadingCover}
                  onChange={handleCoverUpload}
                  className="hidden"
                />

                {!coverUpload.previewUrl && !article.cover.url && (
                  <label className="block space-y-1">
                    <span>Cover image</span>
                    <button
                      type="button"
                      onClick={() => coverFileInputRef.current?.click()}
                      className="flex w-full items-center justify-center rounded-lg border border-dashed border-gray-300 px-3 py-6 text-sm font-semibold text-gray-700 hover:border-black hover:text-black"
                    >
                      Upload image
                    </button>
                  </label>
                )}

                {(coverUpload.previewUrl || article.cover.url) && (
                  <div className="space-y-2">
                    <p className="text-sm font-semibold">Cover image</p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isUploadingCover}
                        onClick={() => coverFileInputRef.current?.click()}
                        className="rounded-xl border border-black px-3 py-2 text-sm font-semibold hover:text-white hover:bg-black disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Change image
                      </button>
                      <button
                        type="button"
                        disabled={isUploadingCover}
                        onClick={handleRemoveCover}
                        className="rounded-xl border border-red-700 px-3 py-2 text-sm font-semibold text-red-700 hover:text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Remove image
                      </button>
                      <div className="ml-auto">
                        {coverUpload.status === "uploading" && (
                          <p className="text-xs text-gray-500" role="status">
                            Uploading image...
                          </p>
                        )}
                        {coverUpload.status === "uploaded" && (
                          <p className="text-xs text-green-700" role="status">
                            Image uploaded.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {(coverUpload.previewUrl || article.cover.url) && (
                  <img
                    src={coverUpload.previewUrl || article.cover.url}
                    alt=""
                    className="aspect-[2/1] w-full rounded-xl bg-gray-100 object-cover"
                  />
                )}
                {coverUpload.status === "error" && (
                  <p className="text-xs text-red-700" role="alert">
                    {coverUpload.error}
                  </p>
                )}
              </div>
              {(coverUpload.previewUrl || article.cover.url) && (
                <label className="space-y-1 text-sm font-medium md:col-span-2">
                  <span>Cover image description</span>
                  <input
                    required
                    value={article.cover.alt}
                    onChange={(event) =>
                      updateArticle({
                        cover: {
                          ...article.cover,
                          alt: event.currentTarget.value,
                        },
                      })
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 font-normal"
                  />
                </label>
              )}
              <label className="space-y-1 text-sm font-medium md:col-span-2">
                <span>Canonical URL (optional)</span>
                <input
                  type="url"
                  value={article.canonicalUrl ?? ""}
                  onChange={(event) =>
                    updateArticle({ canonicalUrl: event.currentTarget.value })
                  }
                  placeholder="https://example.com/original-article"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 font-normal"
                />
              </label>
              <label className="space-y-1 text-sm font-medium">
                <span>Credited author name</span>
                <input
                  value={article.author.name ?? ""}
                  readOnly={action === "edit"}
                  onChange={(event) =>
                    updateArticle({
                      author: {
                        ...article.author,
                        name: event.currentTarget.value,
                      },
                    })
                  }
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 font-normal"
                />
              </label>
              <label className="space-y-1 text-sm font-medium">
                <span>Credited author GitHub username</span>
                <input
                  value={article.author.github ?? ""}
                  readOnly={action === "edit"}
                  onChange={(event) =>
                    updateArticle({
                      author: {
                        ...article.author,
                        github: event.currentTarget.value,
                      },
                    })
                  }
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 font-normal"
                />
              </label>
              <label className="space-y-1 text-sm font-medium">
                <span>Author link</span>
                <input
                  type="url"
                  value={article.author.url ?? ""}
                  readOnly={action === "edit"}
                  onChange={(event) =>
                    updateArticle({
                      author: {
                        ...article.author,
                        url: event.currentTarget.value,
                      },
                    })
                  }
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 font-normal"
                />
              </label>
              <label className="space-y-1 text-sm font-medium">
                <span>Publication date</span>
                <input
                  required
                  type="date"
                  value={article.publishedAt}
                  onChange={(event) =>
                    updateArticle({ publishedAt: event.currentTarget.value })
                  }
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 font-normal"
                />
              </label>
              <label className="space-y-1 text-sm font-medium">
                <span>Tags</span>
                <input
                  value={article.tagsInput}
                  onChange={(event) =>
                    updateArticle({
                      tagsInput: event.currentTarget.value,
                    })
                  }
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 font-normal"
                />
              </label>
              <div className="relative space-y-1 text-sm font-medium">
                <label htmlFor="related-dictionary-slugs">Related word</label>
                <input
                  id="related-dictionary-slugs"
                  value={article.relatedWordsInput}
                  onChange={(event) => {
                    const nextValue = event.currentTarget.value;
                    const query = nextValue.split(",").at(-1).trim();
                    updateArticle({
                      relatedWordsInput: nextValue,
                    });
                    if (query.length > 0) {
                      const rect = event.currentTarget.getBoundingClientRect();
                      setRelatedWordPickerPosition({
                        top: rect.bottom + 4,
                        left: rect.left,
                        width: rect.width,
                      });
                    }
                    setIsRelatedWordPickerOpen(query.length > 0);
                  }}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 font-mono text-sm font-normal"
                />
                {isRelatedWordPickerOpen &&
                  (() => {
                    const selectedSlugs = parseCommaSeparatedList(
                      article.relatedWordsInput,
                    );
                    const currentQuery = article.relatedWordsInput
                      .split(",")
                      .at(-1)
                      .trim()
                      .toLowerCase();
                    const suggestions = dictionary
                      .filter((word) => {
                        if (selectedSlugs.includes(word.slug)) return false;
                        if (!currentQuery) return true;
                        return (
                          word.title.toLowerCase().includes(currentQuery) ||
                          word.slug.toLowerCase().includes(currentQuery)
                        );
                      })
                      .slice(0, 6);

                    return currentQuery && suggestions.length > 0
                      ? createPortal(
                          <div
                            data-related-word-picker
                            role="listbox"
                            aria-label="Dictionary word suggestions"
                            className="fixed z-[100] max-h-48 overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg"
                            style={{
                              top: relatedWordPickerPosition.top,
                              left: relatedWordPickerPosition.left,
                              width: relatedWordPickerPosition.width,
                            }}
                          >
                            {suggestions.map((word) => (
                              <button
                                key={word.slug}
                                type="button"
                                role="option"
                                aria-selected="false"
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => {
                                  const lastComma =
                                    article.relatedWordsInput.lastIndexOf(",");
                                  const prefix =
                                    lastComma >= 0
                                      ? article.relatedWordsInput
                                          .slice(0, lastComma + 1)
                                          .trimEnd()
                                      : "";
                                  updateArticle({
                                    relatedWordsInput: prefix
                                      ? `${prefix} ${word.slug}, `
                                      : `${word.slug}, `,
                                  });
                                  setIsRelatedWordPickerOpen(false);
                                }}
                                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left font-normal hover:bg-gray-100"
                              >
                                <span className="truncate">{word.title}</span>
                                <span className="truncate font-mono text-xs text-gray-500">
                                  {word.slug}
                                </span>
                              </button>
                            ))}
                          </div>,
                          document.body,
                        )
                      : null;
                  })()}
              </div>
            </div>
          </div>
        )}
      </div>

      {submitError && !isOptionsOpen && (
        <p role="alert" className="px-5 pb-3 text-sm text-red-700">
          {submitError}
        </p>
      )}
      <EditorComposer
        variant="article"
        content={article.content}
        disabled={isSubmitting}
        onAction={editor.applyAction}
        onBeforeInput={editor.handleBeforeInput}
        onChange={editor.handleChange}
        onKeyDown={editor.handleKeyDown}
        textareaRef={editor.textareaRef}
        onImageUpload={handleEditorImageUpload}
        imageUploadFolder="articles/images"
        placeholder="Write your article content here..."
      />
    </form>
  );
}
