/**
 * Search Component - Dictionary Search Interface with Keyboard Navigation
 *
 * @exports Search - Main search component with FlexSearch integration, modal state, and dictionary indexing
 * @exports SearchTrigger - Trigger button/input with responsive variants and keyboard shortcut hints
 * @exports SearchDialog - Modal search interface with input field, keyboard navigation, and live results
 * @exports SearchInfo - Default placeholder component when no input is provided
 * @exports SearchResult - Search results list with cursor navigation and jAI fallback
 */

import { buildWordPathname, buildWordSlug } from "../../lib/utils/index.js";
import Flexsearch from "flexsearch";
import { useEffect, useState } from "react";
import { useStore } from "@nanostores/react";
import useRouter from "../../lib/hooks/use-router.js";
import useIsMacOS from "../../lib/hooks/use-is-mac-os.js";
import useLockBody from "../../lib/hooks/use-lock-body.js";
import { $isSearchOpen } from "../../lib/stores/search.js";
import { JAIWordSearchTrigger as SearchWithJAI } from "../../../apps/jai/components/word-search.jsx";

// Create Search Index
const [dictionarySearchIndex, articleSearchIndex] = [
  new Flexsearch.Document({
    cache: 100,
    document: {
      index: "title",
      store: ["title", "slug"],
    },
    tokenize: "full",
  }),
  new Flexsearch.Document({
    cache: 100,
    document: {
      index: ["title", "description", "tags", "relatedWords"],
      store: ["title", "slug", "description"],
    },
    tokenize: "full",
  }),
];

/**
 * Main Search Component Island
 * Integrates FlexSearch indexing with dictionary entries,
 * controls modal state, and renders trigger + dialog.
 *
 * @component
 * @param {Object} props
 * @param {"sm" | "md"} props.triggerSize - Size of the search trigger
 * @param {{
 *   dictionary: MarkdownInstance<Record<string, any>>[],
 *   articles?: MarkdownInstance<Record<string, any>>[]
 * }} props.content - Dictionary and article collections to index and search
 * @returns {JSX.Element}
 */
export default function Search({ triggerSize, content }) {
  const isSearchOpen = useStore($isSearchOpen);
  const dictionary = content?.dictionary ?? [];
  const articles = content?.articles ?? [];

  for (const word of dictionary) {
    dictionarySearchIndex.add({
      /**
       * `word.id` could be a `slug` or a `slug` with the `mdx` extension i.e. `word-id.mdx`
       * @see https://github.com/withastro/astro/issues/14073
       */
      id: word.id,
      title: word.data.title,
      slug: buildWordPathname(buildWordSlug(word.id)),
    });
  }

  for (const article of articles) {
    const relatedWords = (article.data.relatedWords ?? []).map((slug) => {
      const word = dictionary.find((entry) => buildWordSlug(entry.id) === slug);
      return [slug, word?.data.title].filter(Boolean).join(" ");
    });

    articleSearchIndex.add({
      id: article.id,
      title: article.data.title,
      description: article.data.description,
      tags: (article.data.tags ?? []).join(" "),
      relatedWords: relatedWords.join(" "),
      slug: `/articles/${encodeURIComponent(article.id)}`,
    });
  }

  return (
    <>
      <SearchTrigger size={triggerSize} />
      {isSearchOpen && <SearchDialog />}
    </>
  );
}

/**
 * Search Trigger Component
 *
 * Responsive trigger button/input that opens the search dialog.
 * Displays keyboard shortcut hint (Ctrl+K or ⌘K).
 *
 * @component
 * @param {Object} props
 * @param {"sm" | "md"} [props.size="md"] - Trigger size variant
 * @returns {JSX.Element}
 */
function SearchTrigger({ size = "md" }) {
  const isSearchOpen = useStore($isSearchOpen);
  const isMacOS = useIsMacOS();

  // Ctrl+K - keybind
  useEffect(() => {
    document.addEventListener("keydown", handleOpenSearch);
    function handleOpenSearch(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        $isSearchOpen.set(!isSearchOpen);
      }
    }
    return () => document.removeEventListener("keydown", handleOpenSearch);
  }, []);

  if (size === "sm")
    return (
      <div onClick={() => $isSearchOpen.set(!isSearchOpen)}>
        <div className="relative w-56 text-sm hidden @2xl:flex items-center justify-between border pl-2.5 p-1 space-x-2 border-gray-400 rounded-xl cursor-text">
          <div className="flex items-center text-gray-400 space-x-2 overflow-hidden">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="1.5"
              stroke="currentColor"
              className="flex-none w-5 h-5"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
              />
            </svg>
            <span className="focus:outline-none truncate">
              Search words, concepts, articles...
            </span>
          </div>
          <kbd className="text-gray-600 py-1 px-2 rounded-lg border border-gray-400 ml-auto bg-gray-100">
            {isMacOS ? (
              <>
                <span className="text-sm mr-0.5">⌘</span>K
              </>
            ) : (
              <>CTRL+K</>
            )}
          </kbd>
        </div>
        <button className="flex @2xl:hidden font-bold">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth="1.8"
            stroke="currentColor"
            className="w-5 h-5"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
            />
          </svg>
        </button>
      </div>
    );

  return (
    <div
      onClick={() => $isSearchOpen.set(!isSearchOpen)}
      className="relative flex items-center justify-between mt-2 border pl-3 p-1 md:pl-5 md:pr-2 md:py-2 border-gray-400 rounded-xl hover:shadow cursor-text"
    >
      <div className="flex items-center text-gray-400 space-x-3 overflow-hidden">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth="1.5"
          stroke="currentColor"
          className="h-4 w-4 md:w-6 md:h-6"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
          />
        </svg>
        <span className="focus:outline-none text-sm sm:text-base md:text-lg truncate">
          Search words, concepts, articles...
        </span>
      </div>
      <kbd className="text-gray-600 rounded-lg p-1 md:px-4 md:py-2 text-sm sm:text-base border border-gray-400 bg-gray-100">
        {isMacOS ? (
          <>
            <span className="text-sm mr-0.5">⌘</span>K
          </>
        ) : (
          <>CTRL+K</>
        )}
      </kbd>
    </div>
  );
}

/**
 * Search Dialog Component
 *
 * Full-screen modal interface with search input,
 * FlexSearch results, AI fallback, and keyboard navigation.
 *
 * @component
 * @returns {JSX.Element}
 *
 * @todo Implement search term debouncing
 * @todo Implement visual que buttons (↑ ↓ ↵) for keyboard navigation on search dialog component
 */
function SearchDialog() {
  useLockBody();
  const router = useRouter();
  const isSearchOpen = useStore($isSearchOpen);
  const [cursor, setCursor] = useState(-1);
  const [searchTerm, setSearchTerm] = useState("");
  const [dictionarySearchResult, setDictionarySearchResult] = useState([]);
  const [articleSearchResult, setArticleSearchResult] = useState([]);

  useEffect(() => {
    if (!searchTerm) {
      setDictionarySearchResult([]);
      setArticleSearchResult([]);
      return;
    }

    const [dictionarySearch] = dictionarySearchIndex.search(searchTerm, {
      enrich: true,
    });
    const [articleSearch] = articleSearchIndex.search(searchTerm, {
      enrich: true,
    });
    setDictionarySearchResult(dictionarySearch?.result ?? []);
    setArticleSearchResult(articleSearch?.result ?? []);
  }, [searchTerm]);

  // Escape - keybind
  useEffect(() => {
    document.addEventListener("keydown", handleCloseSearch);
    function handleCloseSearch(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        $isSearchOpen.set(!isSearchOpen);
      }
    }
    return () => document.removeEventListener("keydown", handleCloseSearch);
  }, []);

  // Arrow Up/Down & Enter - keybind
  function handleKeyboardCtrl(e) {
    // Results count - if no results, but search term exists, allow AskJAI search option cursor navigation
    const resultsCount =
      (dictionarySearchResult?.length ?? 0) +
      (articleSearchResult?.length ?? 0) +
      (searchTerm.length >= 1 && dictionarySearchResult?.length === 0 ? 1 : 0);
    if (resultsCount && e.key === "ArrowUp") {
      e.preventDefault();
      setCursor(cursor <= 0 ? resultsCount - 1 : cursor - 1);
    }
    if (resultsCount && e.key === "ArrowDown") {
      e.preventDefault();
      setCursor(cursor >= resultsCount - 1 ? 0 : cursor + 1);
    }
    if (resultsCount && e.key === "Enter") {
      e.preventDefault();
      if (document.querySelector("._cursor")) {
        const word = document.querySelector("._cursor");
        router.push(word.href);
      }
    }
  }

  // Update search term state on input change and reset cursor
  function handleSearchTermChange(e) {
    setSearchTerm(e.target.value);
    setCursor(-1);
  }

  return (
    <div className="fixed left-0 top-0 z-50 p-5 w-full h-screen flex justify-center bg-gray-100/30">
      {/* Blur */}
      <div
        onClick={() => $isSearchOpen.set(!isSearchOpen)}
        className="absolute w-full h-full left-0 top-0 z-50 backdrop-blur-sm"
      />

      <div
        className="flex flex-col bg-white h-fit max-w-5xl max-h-full w-full shadow-xl z-50 border rounded-xl overflow-hidden"
        onMouseMove={() => cursor !== -1 && setCursor(-1)}
      >
        {/* Form Field */}
        <div className="relative z-50 flex items-center space-x-3 border-b pl-2 p-1 md:pl-4 md:pr-2 md:py-2 ">
          <div className="text-gray-400">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="1.5"
              stroke="currentColor"
              className="h-4 w-4 md:w-6 md:h-6"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
              />
            </svg>
            {/* <div className="flex-none h-4 w-4 md:w-6 md:h-6 rounded-full border-2 border-gray-400 border-b-gray-200 border-r-gray-200 animate-spin" /> */}
          </div>
          <input
            autoFocus
            type="text"
            value={searchTerm}
            onKeyDown={handleKeyboardCtrl}
            onChange={handleSearchTermChange}
            className="block w-full bg-transparent text-gray-600 focus:outline-none text-base md:text-lg"
          />
          <kbd
            onClick={() => $isSearchOpen.set(!isSearchOpen)}
            className="text-gray-600 rounded-lg px-2 py-1 md:px-4 md:py-2 text-sm sm:text-base border bg-gray-100 cursor-pointer"
          >
            ESC
          </kbd>
        </div>

        {/* Suggestions/Results/Recent etc. */}
        <>
          {searchTerm.length < 1 ? (
            <SearchInfo />
          ) : (
            <SearchResult
              result={{
                dictionary: dictionarySearchResult,
                articles: articleSearchResult,
              }}
              cursor={cursor}
              searchTerm={searchTerm}
            />
          )}
        </>
      </div>
    </div>
  );
}

/**
 * Search Info Component
 *
 * Placeholder text shown when no search term is entered.
 *
 * @component
 * @returns {JSX.Element}
 *
 * @todo Implement recent search term list
 */
const SearchInfo = () => (
  <p className="block w-full text-sm md:text-base px-2 py-1 md:px-4 md:py-2 text-slate-500 font-normal leading-6">
    Type a term to start searching
  </p>
);

/**
 * Search Result Component
 *
 * Displays FlexSearch results or jAI fallback when no matches are found.
 * Supports cursor-based keyboard navigation.
 *
 * @component
 * @param {Object} props
 * @param {Array<{ id: number, doc: { title: string, slug: string } }>} props.result - Search results
 * @param {number} props.cursor - Current cursor index for keyboard navigation
 * @param {string} props.searchTerm - Current search input
 * @returns {JSX.Element}
 */
function SearchResult({
  result = { dictionary: [], articles: [] },
  cursor,
  searchTerm,
}) {
  const router = useRouter();
  const dictionaryResult = result.dictionary ?? [];
  const articleResult = result.articles ?? [];

  const renderDictionaryResult = dictionaryResult.map(({ doc }, i) => (
    <a
      key={i}
      href={doc.slug}
      onClick={(e) => {
        e.preventDefault();
        router.push(e.currentTarget.href);
      }}
      className={`${cursor === i && "bg-gray-100 _cursor"} flex items-center justify-between no-underline w-full p-2 md:p-4 hover:bg-gray-100`}
    >
      <span>{doc.title}</span>
      <span>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth={1.5}
          stroke="currentColor"
          className="w-2.5 h-2.5 md:w-4 md:h-4"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="m8.25 4.5 7.5 7.5-7.5 7.5"
          />
        </svg>
      </span>
    </a>
  ));

  const hasDictionaryFallback =
    dictionaryResult.length < 1 && searchTerm.length >= 1;
  const articleOffset =
    dictionaryResult.length + (hasDictionaryFallback ? 1 : 0);

  const renderArticleResult = articleResult.map(({ doc }, i) => (
    <a
      key={`article-${i}`}
      href={doc.slug}
      onClick={(event) => {
        event.preventDefault();
        router.push(event.currentTarget.href);
      }}
      className={`${cursor === articleOffset + i && "bg-gray-100 _cursor"} flex flex-col no-underline w-full p-2 md:p-4 hover:bg-gray-100`}
    >
      <span className="flex items-center justify-between">
        <span className="font-medium truncate">{doc.title}</span>
        <span>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
            className="w-2.5 h-2.5 md:w-4 md:h-4"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="m8.25 4.5 7.5 7.5-7.5 7.5"
            />
          </svg>
        </span>
      </span>
      <span>
        {doc.description && (
          <span className="line-clamp-1 text-sm text-gray-500">
            {doc.description}
          </span>
        )}
      </span>
    </a>
  ));

  return (
    <div className="block w-full text-sm md:text-base overflow-y-auto scrollbar">
      {dictionaryResult.length > 0 && (
        <section>
          <div className="relative border-t border-gray-200 mt-5 mx-2 md:mx-4">
            <h2 className="absolute -top-3 left-0 inline-flex items-center gap-1.5 bg-white pr-3 text-xs font-semibold uppercase text-gray-500">
              <img
                src="/dictionary.svg"
                alt=""
                aria-hidden="true"
                className="size-5"
              />
              Dictionary
            </h2>
          </div>
          <div className="pt-3">{renderDictionaryResult}</div>
        </section>
      )}

      {hasDictionaryFallback && (
        <SearchWithJAI word={searchTerm} cursor={cursor === 0 ? 0 : -1} />
      )}

      {articleResult.length > 0 && (
        <section>
          <div className="relative border-t border-gray-200 mt-5 mx-2 md:mx-4">
            <h2 className="absolute -top-3 left-0 inline-flex items-center gap-1.5 bg-white pr-3 text-xs font-semibold uppercase text-gray-500">
              <img
                src="/articles.svg"
                alt=""
                aria-hidden="true"
                className="size-5"
              />
              Articles
            </h2>
          </div>
          <div className="pt-3">{renderArticleResult}</div>
        </section>
      )}
    </div>
  );
}
