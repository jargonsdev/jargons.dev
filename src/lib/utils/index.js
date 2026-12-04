/**
 * Resolve Datetime value for and from cookie expiry date value
 * @param {number} expireIn - Time in seconds until cookie expires
 * @returns {Date}
 */
export function resolveCookieExpiryDate(expireIn) {
  const now = new Date();
  return new Date(now.getTime() + expireIn * 1000);
}

/**
 * Get repository Owner and Name from fullname
 * @param {string} repoFullname - Full repository name in format "owner/repo"
 * @returns {{ repoOwner: string, repoName: string }} Object containing repository owner and name
 */
export function getRepoParts(repoFullname) {
  const parts = repoFullname.split("/");
  const [repoOwner, repoName] = [parts[0], parts[1]];

  return {
    repoOwner,
    repoName,
  };
}

/**
 * Normalize a string to something usable in url
 * @param {string} string - The string to normalize for URL usage
 * @returns {string}
 */
export function normalizeAsUrl(string) {
  return string.trim().toLowerCase().replace(/\s+/g, "-");
}

/**
 * Checks if a given object is empty
 * @param {object} object - The object to check for emptiness
 * @returns {boolean}
 */
export function isObjectEmpty(object) {
  return JSON.stringify(object) === "{}";
}

/**
 * Resolve action (`new` or `edit` word) being perfored in Word editor from pathanme
 * @param {string} pathname - The pathname to extract action from
 * @returns {"new" | "edit"}
 */
export function resolveEditorActionFromPathname(pathname) {
  const segments = pathname
    .split("/")
    .filter(Boolean)
    .map((segment) => segment.toLowerCase());

  if (segments.includes("edit")) return "edit";
  if (segments.includes("word") || segments.includes("new")) return "new";

  return segments[1];
}

/**
 * Capitalize the first letter of each word in a text string
 * @param {string} text - The text to capitalize
 * @returns {string} Text with each word's first letter capitalized
 */
export function capitalizeText(text) {
  return text
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * Generate branch name
 * @param {string} action - The action type (e.g., "new" or "edit")
 * @param {string} wordTitle - The title of the word
 * @returns {string}
 */
export function generateBranchName(action, wordTitle) {
  return `word/${action}/${normalizeAsUrl(wordTitle)}`;
}

/**
 * Build URL to the Pull Request list on the project's Repo
 * @param {string} repoFullname - Full repository name in format "owner/repo"
 * @param {string} queryString - Query string to filter pull requests
 * @returns {string}
 */
export function buildStatsUrl(repoFullname, queryString) {
  return `https://github.com/${repoFullname}/pulls?q=${encodeURIComponent(queryString)}`;
}

/**
 * Build Word Pathname From Slug
 * @param {string} slug - The word slug to build pathname from
 * @returns {string}
 */
export function buildWordPathname(slug) {
  return `/browse/${slug}`;
}

/**
 * Build Word Slug From ID
 * @param {string} id - The word ID to extract slug from
 * @returns {string}
 */
export function buildWordSlug(id) {
  return id.split(".")[0];
}

/**
 * Sort articles by publication date, newest first, with title as a tiebreaker
 * @template {{ data: { publishedAt: Date, title: string } }} T
 * @param {T[]} articles - Articles to sort
 * @returns {T[]} A sorted copy of the articles
 */
export function sortArticlesByDate(articles) {
  return [...articles].sort(
    (first, second) =>
      second.data.publishedAt.getTime() - first.data.publishedAt.getTime() ||
      first.data.title.localeCompare(second.data.title),
  );
}

/**
 * Format an article publication date in UTC
 * @param {Date} date - Publication date
 * @returns {string} Formatted publication date
 */
export function formatArticleDate(date) {
  return new Intl.DateTimeFormat("en", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

const ARTICLE_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Check whether a value is a valid HTTP or HTTPS URL
 * @param {unknown} value - URL to validate
 * @returns {boolean} Whether the value is an HTTP or HTTPS URL
 */
function isHttpUrl(value) {
  if (typeof value !== "string") return false;

  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Generate a filename-safe article slug from a title
 * @param {string} title - Article title
 * @returns {string} Lowercase, hyphen-separated slug
 */
export function slugifyArticleTitle(title) {
  return title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Validate article draft metadata and content
 * @param {any} article - Article draft to validate
 * @returns {Record<string, string>} Validation messages keyed by field
 */
export function getArticleDraftErrors(article) {
  if (!article || typeof article !== "object" || Array.isArray(article)) {
    return { article: "Article metadata must be an object." };
  }

  const errors = {};

  if (typeof article.title !== "string" || !article.title.trim()) {
    errors.title = "Enter an article title.";
  } else if (article.title.trim().length > 150) {
    errors.title = "Article titles must be 150 characters or fewer.";
  }

  if (
    typeof article.slug !== "string" ||
    !ARTICLE_SLUG_PATTERN.test(article.slug) ||
    article.slug.length > 100
  ) {
    errors.slug = "Use a lowercase, hyphen-separated URL slug.";
  }

  if (typeof article.description !== "string" || !article.description.trim()) {
    errors.description = "Enter an article description.";
  } else if (article.description.trim().length > 320) {
    errors.description = "Descriptions must be 320 characters or fewer.";
  }

  if (
    article.canonicalUrl != null &&
    article.canonicalUrl !== "" &&
    !isHttpUrl(article.canonicalUrl)
  ) {
    errors.canonicalUrl = "Canonical links must use http or https.";
  }

  if (
    typeof article.publishedAt !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(article.publishedAt) ||
    Number.isNaN(Date.parse(`${article.publishedAt}T00:00:00.000Z`)) ||
    new Date(`${article.publishedAt}T00:00:00.000Z`)
      .toISOString()
      .slice(0, 10) !== article.publishedAt
  ) {
    errors.publishedAt = "Choose a valid publication date.";
  }

  const author = article.author ?? {};
  if (
    !(typeof author.name === "string" && author.name.trim()) &&
    !(
      typeof author.github === "string" && /^[a-zA-Z0-9-]+$/.test(author.github)
    )
  ) {
    errors.author = "Provide an author name or GitHub username.";
  }
  if (
    (author.name != null && typeof author.name !== "string") ||
    (author.github != null &&
      (typeof author.github !== "string" ||
        (author.github !== "" && !/^[a-zA-Z0-9-]+$/.test(author.github))))
  ) {
    errors.author = "Enter a valid author name and GitHub username.";
  }
  if (author.url != null && author.url !== "" && !isHttpUrl(author.url)) {
    errors.authorUrl = "Author links must use http or https.";
  }

  const cover = article.cover ?? {};
  if (!isHttpUrl(cover.url)) {
    errors.coverUrl = "Provide an http or https cover image URL.";
  }
  if (typeof cover.alt !== "string" || !cover.alt.trim()) {
    errors.coverAlt =
      "Describe the cover image for readers using assistive technology.";
  } else if (cover.alt.trim().length > 300) {
    errors.coverAlt =
      "Cover image descriptions must be 300 characters or fewer.";
  }

  if (
    !Array.isArray(article.tags) ||
    article.tags.some((tag) => typeof tag !== "string" || !tag.trim())
  ) {
    errors.tags = "Tags must be a list of non-empty strings.";
  }
  if (
    !Array.isArray(article.relatedWords) ||
    article.relatedWords.some(
      (slug) => typeof slug !== "string" || !ARTICLE_SLUG_PATTERN.test(slug),
    )
  ) {
    errors.relatedWords = "Related words must use valid dictionary slugs.";
  }

  if (typeof article.content !== "string" || !article.content.trim()) {
    errors.content = "Write the article body before submitting.";
  } else if (article.content.length > 100_000) {
    errors.content = "Article content must be 100,000 characters or fewer.";
  }

  return errors;
}

/**
 * Build the content-repository path for an article slug
 * @param {string} slug - Filename-safe article slug
 * @returns {string} Article MDX path
 * @throws {TypeError} If the slug is invalid
 */
export function getArticleFilePath(slug) {
  if (typeof slug !== "string" || !ARTICLE_SLUG_PATTERN.test(slug)) {
    throw new TypeError("Article slug is invalid.");
  }

  return `articles/${slug}.mdx`;
}

/**
 * Get a plain-text excerpt from the first non-code paragraph of Markdown
 * @param {string} body
 * @returns {string}
 */
export function getExcerpt(body = "") {
  const firstParagraph = body
    .split(/\r?\n\s*\r?\n/)
    .find(
      (paragraph) => paragraph.trim() && !paragraph.trim().startsWith("```"),
    );
  const normalized = (firstParagraph ?? "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/[*_>#]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (normalized.length <= 320) return normalized;

  return `${normalized.slice(0, 317).trimEnd()}...`;
}

/**
 * Extract a short, deduplicated keyword list from a word title and definition
 * @todo Consider adding more sophisticated keyword extraction logic - this can help improve the relevance of extracted keywords
 * @param {string} title
 * @param {string} body
 * @returns {string[]}
 */
export function getKeywords(title = "", body = "") {
  const stopWords = new Set([
    "about",
    "after",
    "also",
    "and",
    "are",
    "as",
    "at",
    "be",
    "by",
    "for",
    "from",
    "has",
    "have",
    "into",
    "is",
    "it",
    "its",
    "of",
    "on",
    "or",
    "that",
    "the",
    "their",
    "this",
    "to",
    "using",
    "was",
    "were",
    "which",
    "with",
  ]);
  const normalizedTitle = title.trim().toLowerCase();
  const keywords = normalizedTitle ? [normalizedTitle] : [];
  const seen = new Set(keywords);
  const words =
    `${title} ${getExcerpt(body)}`.match(/[\p{L}\p{N}+#.-]+/gu) ?? [];

  for (const word of words) {
    const keyword = word.replace(/^[.-]+|[.-]+$/g, "").toLowerCase();
    if (keyword.length < 3 || stopWords.has(keyword) || seen.has(keyword)) {
      continue;
    }

    keywords.push(keyword);
    seen.add(keyword);

    if (keywords.length === 12) break;
  }

  return keywords;
}

/**
 * Get branch name from branch ref
 * @param {string} branchRef
 * @returns {string}
 */
export function getBranchNameFromRef(branchRef) {
  return branchRef.split("/").slice(2).join("/");
}

/**
 * Toggle or switch Markdown list prefixes on the current line or selected lines
 * @param {string} value
 * @param {number} start
 * @param {number} end
 * @param {"- " | "1. "} prefix
 * @returns {{ value: string, start: number, end: number }}
 */
export function toggleEditorListPrefix(value, start, end, prefix) {
  const firstLineStart = value.lastIndexOf("\n", start - 1) + 1;
  const lastLineStart =
    start === end ? firstLineStart : value.lastIndexOf("\n", end - 2) + 1;
  const lineStarts = [firstLineStart];
  let lineStart = firstLineStart;

  while (lineStart < lastLineStart) {
    const newlineIndex = value.indexOf("\n", lineStart);
    if (newlineIndex === -1) break;

    lineStart = newlineIndex + 1;
    lineStarts.push(lineStart);
  }

  const targetKind = prefix.startsWith("-") ? "unordered" : "ordered";
  let nextOrderedNumber = Number.parseInt(prefix, 10) || 1;
  const orderedDelimiter = prefix.match(/^\d+([.)])/)?.[1] ?? ".";
  const edits = lineStarts.map((startIndex) => {
    const lineEnd = value.indexOf("\n", startIndex);
    const line = value.slice(
      startIndex,
      lineEnd === -1 ? value.length : lineEnd,
    );
    const indentation = line.match(/^[ \t]*/)[0];
    const prefixStart = startIndex + indentation.length;
    const existingPrefix = line
      .slice(indentation.length)
      .match(/^([-*+]|\d+[.)])[ \t]+/);
    const existingKind = existingPrefix
      ? /^[-*+]$/.test(existingPrefix[1])
        ? "unordered"
        : "ordered"
      : null;

    return {
      start: prefixStart,
      removeLength: existingPrefix?.[0].length ?? 0,
      insertText:
        existingKind === targetKind
          ? ""
          : targetKind === "ordered"
            ? `${nextOrderedNumber++}${orderedDelimiter} `
            : prefix,
    };
  });

  let updatedValue = value;
  for (const edit of [...edits].reverse()) {
    updatedValue = `${updatedValue.slice(0, edit.start)}${edit.insertText}${updatedValue.slice(edit.start + edit.removeLength)}`;
  }

  return {
    value: updatedValue,
    start: mapListSelectionPosition(start, edits),
    end: mapListSelectionPosition(end, edits),
  };
}

/**
 * Cycle heading levels or toggle blockquote prefixes on selected Markdown lines
 * @param {string} value
 * @param {number} start
 * @param {number} end
 * @param {"## " | "> "} prefix
 * @returns {{ value: string, start: number, end: number }}
 */
export function toggleEditorBlockPrefix(value, start, end, prefix) {
  const firstLineStart = value.lastIndexOf("\n", start - 1) + 1;
  const lastLineStart =
    start === end ? firstLineStart : value.lastIndexOf("\n", end - 2) + 1;
  const lineStarts = [firstLineStart];
  let lineStart = firstLineStart;

  while (lineStart < lastLineStart) {
    const newlineIndex = value.indexOf("\n", lineStart);
    if (newlineIndex === -1) break;

    lineStart = newlineIndex + 1;
    lineStarts.push(lineStart);
  }

  const isHeading = prefix.startsWith("#");
  const prefixPattern = isHeading ? /^#{1,6}[ \t]+/ : /^>[ \t]?/;
  const edits = lineStarts.map((startIndex) => {
    const lineEnd = value.indexOf("\n", startIndex);
    const line = value.slice(
      startIndex,
      lineEnd === -1 ? value.length : lineEnd,
    );
    const indentation = line.match(/^[ \t]*/)[0];
    const prefixStart = startIndex + indentation.length;
    const existingPrefix = line
      .slice(indentation.length)
      .match(prefixPattern)?.[0];
    let insertText = prefix;
    if (existingPrefix) {
      if (!isHeading) {
        insertText = "";
      } else {
        const headingLevel = existingPrefix.match(/^#+/)[0].length;
        insertText =
          headingLevel >= 2 && headingLevel < 4
            ? `${"#".repeat(headingLevel + 1)} `
            : headingLevel === 4
              ? ""
              : prefix;
      }
    }

    return {
      start: prefixStart,
      removeLength: existingPrefix?.length ?? 0,
      insertText,
    };
  });

  let updatedValue = value;
  for (const edit of [...edits].reverse()) {
    updatedValue = `${updatedValue.slice(0, edit.start)}${edit.insertText}${updatedValue.slice(edit.start + edit.removeLength)}`;
  }

  return {
    value: updatedValue,
    start: mapListSelectionPosition(start, edits),
    end: mapListSelectionPosition(end, edits),
  };
}

/**
 * Insert a Markdown link, rejecting executable or unsupported URL schemes
 * @param {string} value
 * @param {number} start
 * @param {number} end
 * @param {string} url
 * @returns {{ value: string, start: number, end: number } | null}
 */
export function insertEditorLink(value, start, end, url) {
  const trimmedUrl = url.trim();
  const allowedUrl = /^(?:https?:\/\/|mailto:|tel:|\/|#|\.\/|\.\.\/)/i;
  if (!allowedUrl.test(trimmedUrl)) return null;

  const safeUrl = encodeURI(trimmedUrl)
    .replaceAll("(", "%28")
    .replaceAll(")", "%29");
  const selectedText = value.slice(start, end);
  const linkText = selectedText || "link text";
  const escapedLinkText = linkText
    .replaceAll("\\", "\\\\")
    .replaceAll("[", "\\[")
    .replaceAll("]", "\\]");
  const replacement = `[${escapedLinkText}](${safeUrl})`;
  const linkTextStart = start + 1;

  return {
    value: `${value.slice(0, start)}${replacement}${value.slice(end)}`,
    start: linkTextStart,
    end: linkTextStart + escapedLinkText.length,
  };
}

/**
 * Apply a Markdown toolbar action without depending on editor or contribution state
 * @param {string} action
 * @param {string} value
 * @param {number} start
 * @param {number} end
 * @param {{ linkUrl?: string }} options
 * @returns {{ value: string, start: number, end: number } | null}
 */
export function applyEditorAction(action, value, start, end, { linkUrl } = {}) {
  switch (action) {
    case "bold":
      return toggleEditorWrap(value, start, end, "**");
    case "italic":
      return toggleEditorWrap(value, start, end, "_");
    case "unordered-list":
      return toggleEditorListPrefix(value, start, end, "- ");
    case "ordered-list":
      return toggleEditorListPrefix(value, start, end, "1. ");
    case "inline-code":
      return toggleEditorWrap(value, start, end, "`");
    case "code-block":
      return toggleEditorCodeBlock(value, start, end);
    case "heading":
      return toggleEditorBlockPrefix(value, start, end, "## ");
    case "blockquote":
      return toggleEditorBlockPrefix(value, start, end, "> ");
    case "link":
      return linkUrl ? insertEditorLink(value, start, end, linkUrl) : null;
    default:
      return null;
  }
}

/**
 * Continue a Markdown list on Enter or exit an empty list item
 * @param {string} value
 * @param {number} start
 * @param {number} end
 * @returns {{ value: string, start: number, end: number } | null}
 */
export function continueEditorListOnEnter(value, start, end) {
  if (start !== end) return null;

  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  const newlineIndex = value.indexOf("\n", start);
  const lineEnd = newlineIndex === -1 ? value.length : newlineIndex;
  const line = value.slice(lineStart, lineEnd).replace(/\r$/, "");
  const listItem = line.match(/^([ \t]*)([-*+]|(\d+)([.)]))([ \t]+)/);

  if (!listItem) return null;

  const [listPrefix, indentation, marker, number, delimiter] = listItem;
  const contentStart = lineStart + listPrefix.length;
  const itemContent = value.slice(contentStart, lineEnd).trim();

  if (!itemContent) {
    return {
      value: `${value.slice(0, lineStart)}${value.slice(lineEnd)}`,
      start: lineStart,
      end: lineStart,
    };
  }

  const nextMarker = number
    ? `${String(Number(number) + 1).padStart(number.length, "0")}${delimiter}`
    : marker;
  const nextPrefix = `${indentation}${nextMarker}${listItem[5]}`;
  const insertion = `\n${nextPrefix}`;

  return {
    value: `${value.slice(0, start)}${insertion}${value.slice(end)}`,
    start: start + insertion.length,
    end: start + insertion.length,
  };
}

/**
 * Toggle a Markdown wrapper or switch between inline code and a code block
 * @param {string} value
 * @param {number} start
 * @param {number} end
 * @param {string} marker
 * @returns {{ value: string, start: number, end: number }}
 */
export function toggleEditorWrap(value, start, end, marker) {
  const codeBlock =
    marker === "`" ? findEditorCodeBlock(value, start, end) : null;
  if (codeBlock) {
    const code = value.slice(codeBlock.contentStart, codeBlock.contentEnd);
    const result = replaceCodeBlockContent(
      value,
      start,
      end,
      codeBlock,
      `\`${code}\``,
    );
    return { ...result, start: result.start + 1, end: result.end + 1 };
  }

  const activeWrapper = findEditorWrapper(value, start, end, marker);
  if (activeWrapper) {
    return removeEditorWrapper(value, start, end, activeWrapper);
  }

  const selectedText = value.slice(start, end);
  const wrappedText = `${marker}${selectedText}${marker}`;

  if (start === end) {
    const cursor = start + marker.length;
    return {
      value: `${value.slice(0, start)}${wrappedText}${value.slice(end)}`,
      start: cursor,
      end: cursor,
    };
  }

  const selectionStart = start + marker.length;
  return {
    value: `${value.slice(0, start)}${wrappedText}${value.slice(end)}`,
    start: selectionStart,
    end: selectionStart + selectedText.length,
  };
}

/**
 * Toggle a Markdown code fence or switch to/from inline code
 * @param {string} value
 * @param {number} start
 * @param {number} end
 * @returns {{ value: string, start: number, end: number }}
 */
export function toggleEditorCodeBlock(value, start, end) {
  const codeBlock = findEditorCodeBlock(value, start, end);
  if (codeBlock) {
    return {
      ...replaceCodeBlockContent(
        value,
        start,
        end,
        codeBlock,
        value.slice(codeBlock.contentStart, codeBlock.contentEnd),
      ),
    };
  }

  const inlineCode = findEditorWrapper(value, start, end, "`");
  if (inlineCode) {
    const inlineContent = value.slice(
      inlineCode.contentStart,
      inlineCode.contentEnd,
    );
    const unwrappedValue = `${value.slice(0, inlineCode.start)}${inlineContent}${value.slice(inlineCode.end)}`;
    const result = wrapEditorCodeBlock(
      unwrappedValue,
      inlineCode.start,
      inlineCode.start + inlineContent.length,
    );
    const relativeStart = Math.max(0, start - inlineCode.contentStart);
    const relativeEnd = Math.max(0, end - inlineCode.contentStart);

    return {
      ...result,
      start: result.start + relativeStart,
      end: result.start + relativeEnd,
    };
  }

  return wrapEditorCodeBlock(value, start, end);
}

function wrapEditorCodeBlock(value, start, end) {
  const selectedText = value.slice(start, end);
  const leadingNewline = start > 0 && value[start - 1] !== "\n" ? "\n" : "";
  const fence = String.fromCharCode(96).repeat(3);
  const openingFence = `${leadingNewline}${fence}\n`;
  const closingFence = `${selectedText.endsWith("\n") ? "" : "\n"}\`\`\`${
    end < value.length && value[end] !== "\n" ? "\n" : ""
  }`;
  const selectionStart = start + openingFence.length;

  return {
    value: `${value.slice(0, start)}${openingFence}${selectedText}${closingFence}${value.slice(end)}`,
    start: selectionStart,
    end: selectionStart + selectedText.length,
  };
}

function findEditorWrapper(value, start, end, marker) {
  const markerLength = marker.length;

  if (
    end - start >= markerLength * 2 &&
    value.slice(start, start + markerLength) === marker &&
    value.slice(end - markerLength, end) === marker
  ) {
    return {
      start,
      contentStart: start + markerLength,
      contentEnd: end - markerLength,
      end,
    };
  }

  const openingStart = value.lastIndexOf(marker, start - markerLength);
  const closingStart = value.indexOf(marker, end);

  if (
    openingStart === -1 ||
    closingStart === -1 ||
    value.indexOf(marker, openingStart + markerLength) !== closingStart ||
    value.slice(openingStart + markerLength, closingStart).includes("\n") ||
    start < openingStart + markerLength ||
    end > closingStart
  ) {
    return null;
  }

  return {
    start: openingStart,
    contentStart: openingStart + markerLength,
    contentEnd: closingStart,
    end: closingStart + markerLength,
  };
}

function removeEditorWrapper(value, start, end, wrapper) {
  const markerLength = wrapper.contentStart - wrapper.start;
  const mapPosition = (position) => {
    if (position < wrapper.contentStart) {
      return Math.max(wrapper.start, position);
    }
    if (position <= wrapper.contentEnd) return position - markerLength;
    if (position <= wrapper.end) return wrapper.contentEnd - markerLength;
    return position - markerLength * 2;
  };

  return {
    value: `${value.slice(0, wrapper.start)}${value.slice(wrapper.contentStart, wrapper.contentEnd)}${value.slice(wrapper.end)}`,
    start: mapPosition(start),
    end: mapPosition(end),
  };
}

function findEditorCodeBlock(value, start, end) {
  let openingStart = value.lastIndexOf("```\n", start);
  let openingLength = 4;

  if (openingStart === -1) {
    openingStart = value.lastIndexOf("```\r\n", start);
    openingLength = 5;
  }

  if (openingStart === -1) return null;

  const contentStart = openingStart + openingLength;
  let closingStart = value.indexOf("```", Math.max(end, contentStart));

  while (closingStart !== -1) {
    const isLineStart = closingStart === 0 || value[closingStart - 1] === "\n";
    const lineEnd = value.indexOf("\n", closingStart);
    const fenceLine = value.slice(
      closingStart,
      lineEnd === -1 ? value.length : lineEnd,
    );

    if (isLineStart && fenceLine.trim() === "```") break;
    closingStart = value.indexOf("```", closingStart + 3);
  }

  if (closingStart === -1 || start < contentStart) return null;

  const contentEnd =
    closingStart > end && value[closingStart - 1] === "\n"
      ? closingStart - 1
      : closingStart;

  return {
    start: openingStart,
    contentStart,
    contentEnd,
    end: closingStart + 3,
  };
}

function replaceCodeBlockContent(value, start, end, codeBlock, replacement) {
  return {
    value: `${value.slice(0, codeBlock.start)}${replacement}${value.slice(codeBlock.end)}`,
    start: mapCodeBlockPosition(start, codeBlock),
    end: mapCodeBlockPosition(end, codeBlock),
  };
}

function mapCodeBlockPosition(position, codeBlock) {
  if (position <= codeBlock.contentStart) {
    return codeBlock.start;
  }

  if (position <= codeBlock.contentEnd) {
    return codeBlock.start + position - codeBlock.contentStart;
  }

  return position - (codeBlock.contentStart - codeBlock.start) - 3;
}

function mapListSelectionPosition(position, edits) {
  let offset = 0;

  for (const edit of edits) {
    if (position < edit.start) break;

    if (position <= edit.start + edit.removeLength) {
      return edit.start + offset + edit.insertText.length;
    }

    offset += edit.insertText.length - edit.removeLength;
  }

  return position + offset;
}
