/**
 * Recent Searches Component - User Search History Display
 * @exports RecentSearches - Displays user's recent search history from localStorage with links to previously searched terms
 */
import { useEffect } from "react";
import { useStore } from "@nanostores/react";
import { $recentSearches, getRecentSearches } from "../../lib/stores/search.js";

/**
 * Recent Searches Component - An Island that displays a user's last 5 searches
 *
 * @todo implement a default list instead of `null` when no `$recentSearch` is found
 * @todo implement loading component to avoid flickering UI
 */
export default function RecentSearches() {
  const recentSearches = useStore($recentSearches);

  useEffect(() => {
    $recentSearches.set(getRecentSearches());
  }, []);

  return Object.values(recentSearches).length ? (
    <div className="space-y-3 ml-2 mt-4 md:mt-6">
      <h2 className="text-2xl md:text-4xl font-black">Recent</h2>
      <ol className="space-y-1.5 underline">
        {Object.values(recentSearches)
          .slice(0, 5)
          .map((item, i) => (
            <li key={i}>
              <a href={item.url}>{item.title}</a>
            </li>
          ))}
      </ol>
    </div>
  ) : (
    <></>
  );
}
