import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import RecentSearches from "../../../src/components/islands/recent-searches.jsx";
import {
  $addToRecentSearchesFn,
  $recentSearches,
} from "../../../src/lib/stores/search.js";

describe("recent searches", () => {
  let storage;

  beforeEach(() => {
    storage = new Map();
    vi.stubGlobal("localStorage", {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    });
    $recentSearches.set({});
  });

  afterEach(() => {
    $recentSearches.set({});
    vi.unstubAllGlobals();
  });

  it("keeps article and word entries with the same title", () => {
    storage.set(
      "jargons.dev:recent_searches",
      JSON.stringify({
        singleton: { word: "Singleton", url: "/browse/singleton" },
      }),
    );

    $addToRecentSearchesFn({ title: "Singleton", url: "/articles/singleton" });

    expect(Object.values($recentSearches.get())).toEqual([
      { title: "Singleton", url: "/articles/singleton" },
      { title: "Singleton", url: "/browse/singleton" },
    ]);
    expect(JSON.parse(storage.get("jargons.dev:recent_searches"))).toEqual(
      $recentSearches.get(),
    );
  });

  it("moves a previously saved entry to the front without duplicating it", () => {
    storage.set(
      "jargons.dev:recent_searches",
      JSON.stringify({
        legacy: { word: "Old title", url: "/articles/example" },
        other: { word: "Another", url: "/browse/another" },
      }),
    );

    $addToRecentSearchesFn({
      title: "Updated title",
      url: "/articles/example",
    });

    expect(Object.values($recentSearches.get())).toEqual([
      { title: "Updated title", url: "/articles/example" },
      { title: "Another", url: "/browse/another" },
    ]);
  });

  it("displays an article title and its article link", async () => {
    $addToRecentSearchesFn({
      title: "Understanding Singleton",
      url: "/articles/understanding-singleton",
    });
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    try {
      await act(async () => root.render(createElement(RecentSearches)));
      const link = container.querySelector("a");
      expect(link).toHaveTextContent("Understanding Singleton");
      expect(link).toHaveAttribute("href", "/articles/understanding-singleton");
    } finally {
      await act(async () => root.unmount());
      container.remove();
    }
  });

  it("displays legacy word entries when loading stored history", async () => {
    storage.set(
      "jargons.dev:recent_searches",
      JSON.stringify({
        legacy: { word: "Existing word", url: "/browse/existing-word" },
      }),
    );
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    try {
      await act(async () => root.render(createElement(RecentSearches)));
      const link = container.querySelector("a");
      expect(link).toHaveTextContent("Existing word");
      expect(link).toHaveAttribute("href", "/browse/existing-word");
      expect(Object.values($recentSearches.get())).toEqual([
        { title: "Existing word", url: "/browse/existing-word" },
      ]);
    } finally {
      await act(async () => root.unmount());
      container.remove();
    }
  });

  it("retains only the five most recent entries", () => {
    for (let index = 0; index < 6; index += 1) {
      $addToRecentSearchesFn({
        title: `Article ${index}`,
        url: `/articles/${index}`,
      });
    }

    expect(
      Object.values($recentSearches.get()).map((item) => item.url),
    ).toEqual([
      "/articles/5",
      "/articles/4",
      "/articles/3",
      "/articles/2",
      "/articles/1",
    ]);
  });
});
