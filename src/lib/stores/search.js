import { atom, map } from "nanostores";

export const $isSearchOpen = atom(false);

/**
 * @typedef {Object} SearchedItem
 * @property {string} title
 * @property {string} url
 */

/** @type {import('nanostores').MapStore<Record<string, SearchedItem>>} */
export const $recentSearches = map({});

/**
 * Read recent search history, including entries saved with the previous field name
 * @returns {Record<string, SearchedItem>}
 */
export function getRecentSearches() {
  const storedSearches =
    JSON.parse(localStorage.getItem("jargons.dev:recent_searches")) || {};

  return Object.fromEntries(
    Object.entries(storedSearches).map(([key, item]) => [
      key,
      { title: item.title ?? item.word, url: item.url },
    ]),
  );
}

/**
 * Add search term to recent search history
 * @param {SearchedItem} item
 */
export function $addToRecentSearchesFn({ title, url }) {
  // Re-initialise the state with the current localStorage value
  const storedSearches = getRecentSearches();
  $recentSearches.set({ ...storedSearches });

  const searchEntries = Object.entries(storedSearches).filter(
    ([, item]) => item?.url !== url,
  );

  const updatedEntries = [[url, { title, url }], ...searchEntries].slice(0, 5);

  const updatedSearches = Object.fromEntries(updatedEntries);
  $recentSearches.set(updatedSearches);

  localStorage.setItem(
    "jargons.dev:recent_searches",
    JSON.stringify(updatedSearches),
  );
}
