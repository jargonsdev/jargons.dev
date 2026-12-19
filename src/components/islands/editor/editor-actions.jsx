/**
 * Shared Detached Editor Actions - Fork readiness and submit controls
 * @exports EditorActionsBar - Fork status indicator and submit button for a form rendered elsewhere on the page
 */

import { useEffect, useState } from "react";
import { useStore } from "@nanostores/react";
import { $forkSyncStatus } from "../../../lib/stores/editor.js";

/**
 * Fork readiness and detached submit controls
 * @param {{ form: string, isSubmissionValid: boolean, isSubmitLoading: boolean, isSubmitted: boolean, children?: import("react").ReactNode }} props
 */
export default function EditorActionsBar({
  form,
  isSubmissionValid,
  isSubmitLoading,
  isSubmitted,
  children = "Submit",
}) {
  const forkStatus = useStore($forkSyncStatus);
  const [forkError, setForkError] = useState("");
  const isForkNotReady = ["checking", "out-of-date", "syncing"].includes(
    forkStatus,
  );

  async function loadForkStatus() {
    $forkSyncStatus.set("checking");
    setForkError("");

    try {
      const response = await fetch("/api/fork");
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.message ?? "Could not check fork status.");

      $forkSyncStatus.set(data.status);
    } catch (error) {
      $forkSyncStatus.set("error");
      setForkError(error.message ?? "Could not check fork status.");
    }
  }

  useEffect(() => {
    loadForkStatus();
  }, []);

  async function updateFork() {
    $forkSyncStatus.set("syncing");
    setForkError("");

    try {
      const response = await fetch("/api/fork", { method: "POST" });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.message ?? "Could not update fork.");

      $forkSyncStatus.set(data.status);
      if (data.status === "out-of-date") {
        setForkError("Fork is still out of date. Try updating again.");
      }
    } catch (error) {
      $forkSyncStatus.set("out-of-date");
      setForkError(error.message ?? "Could not update fork.");
    }
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 flex min-w-0 items-center justify-between gap-2 border-t border-gray-200 bg-white px-4 py-3 shadow-[0_-6px_18px_rgba(0,0,0,0.08)] lg:static lg:justify-end lg:gap-x-2 lg:gap-y-1 lg:border-0 lg:bg-transparent lg:px-0 lg:py-0 lg:shadow-none">
      <div
        className="min-w-0 max-w-[38vw] whitespace-nowrap text-xs md:max-w-none"
        aria-live="polite"
      >
        {(forkStatus === "checking" || forkStatus === "syncing") && (
          <span
            className="inline-flex items-center flex-row-reverse lg:flex-row text-gray-600"
            role="status"
            aria-label={
              forkStatus === "checking"
                ? "Checking fork status"
                : "Updating fork"
            }
            title={
              forkStatus === "checking"
                ? "Checking fork status"
                : "Updating fork"
            }
          >
            <span className="relative inline-flex size-6 items-center justify-center">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                className="absolute inset-0 size-6 animate-spin"
                aria-hidden="true"
              >
                <circle
                  cx="12"
                  cy="12"
                  r="9"
                  stroke="currentColor"
                  strokeWidth="2"
                  opacity="0.2"
                />
                <path
                  d="M12 3a9 9 0 0 1 9 9"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                className="size-3.5"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 7v5l3 2"
                />
              </svg>
            </span>
            <span className="sr-only">
              {forkStatus === "checking"
                ? "Checking fork status"
                : "Updating fork"}
            </span>
          </span>
        )}
        {(forkStatus === "current" || forkStatus === "missing") && (
          <span
            className="flex items-center flex-row-reverse lg:flex-row gap-1 text-green-400"
            role="status"
            aria-label={
              forkStatus === "current"
                ? "Fork is up to date"
                : "Fork created on first submission"
            }
            title={
              forkStatus === "current"
                ? "Fork is up to date"
                : "Fork will be created on first submission"
            }
          >
            <span>All set!</span>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="currentColor"
              className="size-6"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12Zm13.36-1.814a.75.75 0 1 0-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 0 0-1.06 1.06l2.25 2.25a.75.75 0 0 0 1.14-.094l3.75-5.25Z"
                clipRule="evenodd"
              />
            </svg>
          </span>
        )}
        {forkStatus === "out-of-date" && (
          <span className="flex items-center flex-row-reverse lg:flex-row gap-1 text-amber-700">
            <button
              type="button"
              onClick={updateFork}
              className="font-medium underline underline-offset-2"
            >
              Click to ready the fork
            </button>
            <span
              className="inline-flex items-center"
              role="status"
              aria-label="Fork is out of date"
              title={forkError || "Out of date"}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="currentColor"
                className="size-6"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12ZM12 8.25a.75.75 0 0 1 .75.75v3.75a.75.75 0 0 1-1.5 0V9a.75.75 0 0 1 .75-.75Zm0 8.25a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Z"
                  clipRule="evenodd"
                />
              </svg>
              <span className="sr-only">Out of date</span>
            </span>
            {forkError && (
              <span className="max-w-[24vw] truncate" title={forkError}>
                {forkError}
              </span>
            )}
          </span>
        )}
        {forkStatus === "error" && (
          <span className="flex items-center flex-row-reverse lg:flex-row gap-1 text-red-700">
            <button
              type="button"
              onClick={loadForkStatus}
              className="font-medium underline underline-offset-2"
            >
              Retry
            </button>
            <span
              className="max-w-[24vw] truncate"
              title={forkError || "Could not check fork status"}
            >
              {forkError || "Check failed"}
            </span>
          </span>
        )}
      </div>
      <button
        className={`flex items-center justify-center no-underline text-white ${isSubmitted ? "bg-green-700" : "bg-gray-900 hover:bg-gray-700"} focus:ring-0 font-medium rounded-xl text-sm md:text-base px-3 md:px-4 py-2 text-center disabled:cursor-not-allowed disabled:opacity-50`}
        type="submit"
        form={form}
        disabled={
          isSubmitLoading || isSubmitted || isForkNotReady || !isSubmissionValid
        }
      >
        {isSubmitLoading ? (
          <div className="flex-none h-4 w-4 md:w-6 md:h-6 rounded-full border-2 border-gray-400 border-b-gray-200 border-r-gray-200 animate-spin" />
        ) : isSubmitted ? (
          <svg
            className="h-4 w-4 md:w-6 md:h-6 text-white"
            aria-hidden="true"
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            fill="none"
            viewBox="0 0 24 24"
          >
            <path
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M5 11.917 9.724 16.5 19 7.5"
            />
          </svg>
        ) : (
          children
        )}
      </button>
    </div>
  );
}
