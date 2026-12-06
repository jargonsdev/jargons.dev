import { atom, map } from "nanostores";

export const $isSearchOpen = atom(false);

/**
 * @typedef {Object} SearchedItem
 * @property {string} word
 * @property {string} url
 */

/** @type {import('nanostores').MapStore<Record<string, SearchedItem>>} */
export const $recentSearches = map({});

/**
 * Add search term to recent search history
 * @param {SearchedItem} item
 */
export function $addToRecentSearchesFn({ word, url }) {
  // Re-initialise the state with the current localStorage value
  const storedSearches =
    JSON.parse(localStorage.getItem("jargons.dev:recent_searches")) || {};
  $recentSearches.set({ ...storedSearches });

  const searchEntries = Object.entries(storedSearches).filter(
    ([, item]) => item?.url !== url,
  );

  const updatedEntries = [[url, { word, url }], ...searchEntries].slice(0, 5);

  const updatedSearches = Object.fromEntries(updatedEntries);
  $recentSearches.set(updatedSearches);

  localStorage.setItem(
    "jargons.dev:recent_searches",
    JSON.stringify(updatedSearches),
  );
}
