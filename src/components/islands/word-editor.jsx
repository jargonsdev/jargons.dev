/**
 * Word Editor Component System - Dictionary Content Creation & Editing
 * @exports WordEditor - Main editor with live preview, form validation, and GitHub integration for dictionary contributions
 * @exports SubmitButton - Detached submit button with loading states and success indicators
 * @exports TogglePreview - Mobile preview toggle for responsive editor experience
 */

import { useEffect, useRef } from "react";
import remarkBreaks from "remark-breaks";
import { useStore } from "@nanostores/react";
import useRouter from "../../lib/hooks/use-router.js";
import { capitalizeText } from "../../lib/utils/index.js";
import useWordEditor from "../../lib/hooks/use-word-editor.js";
import useEditor from "../../lib/hooks/use-editor.js";
import EditorComposer from "./editor/editor-composer.jsx";
import EditorActionsBar from "./editor/editor-actions.jsx";
import EditorPreview, { PreviewToggle } from "./editor/editor-preview.jsx";
import {
  $isWordSubmitLoading,
  $isWordSubmitted,
  $forkSyncStatus,
  $togglePreview,
} from "../../lib/stores/editor.js";

function hasValidSubmissionContent(title, content, initialContent) {
  return (
    title.trim().length > 0 &&
    content.trim().length > 0 &&
    content !== initialContent
  );
}

/**
 * Main Word Editor Component - Island
 */
export default function WordEditor({
  title = "",
  content = "",
  metadata = {},
  action,
}) {
  const togglePreview = useStore($togglePreview);

  return (
    <div className="w-full flex border rounded-xl">
      <Editor
        action={action}
        eTitle={title}
        eContent={content}
        eMetadata={metadata}
        className={` ${!togglePreview ? "flex" : "hidden"} w-full h-full lg:!flex flex-col py-5 lg:border-r`}
      />
      <Preview className="w-full h-full hidden lg:flex flex-col p-5" />
      <Preview
        className={`${togglePreview ? "flex" : "hidden"} w-full h-full lg:!hidden flex-col p-5`}
      />
    </div>
  );
}

/**
 * Fork readiness and detached submit controls
 */
export function EditorActions({ children = "Submit" }) {
  const isSubmitted = useStore($isWordSubmitted);
  const isSubmitLoading = useStore($isWordSubmitLoading);
  const { title, content, initialContent } = useWordEditor();
  const isSubmissionContentValid = hasValidSubmissionContent(
    title,
    content,
    initialContent,
  );

  return (
    <EditorActionsBar
      form="jargons.dev:word_editor"
      isSubmissionValid={isSubmissionContentValid}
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
  const togglePreview = useStore($togglePreview);

  return (
    <PreviewToggle
      checked={togglePreview}
      onChange={() => $togglePreview.set(!togglePreview)}
    />
  );
}

/**
 * Editor Markdown Input Component
 */
function Editor({ eTitle, eContent, eMetadata, className, action, ...props }) {
  const router = useRouter();
  const isSubmitted = useStore($isWordSubmitted);
  const isSubmitLoading = useStore($isWordSubmitLoading);
  const {
    title,
    setTitle,
    content,
    setContent,
    initialContent,
    setInitialContent,
  } = useWordEditor();

  const isDone = isSubmitLoading || isSubmitted;
  const draftReady = useRef(false);
  const draftKey = `jargons.dev:word-editor:${action}:${
    action === "edit" ? encodeURIComponent(eTitle.trim().toLowerCase()) : "new"
  }`;
  const {
    applyAction,
    handleBeforeInput,
    handleChange,
    handleKeyDown,
    resetHistory,
    textareaRef,
  } = useEditor({
    value: content,
    onChange(nextContent) {
      setContent(nextContent);
      persistDraft(title, nextContent);
    },
    disabled: isDone,
  });

  useEffect(() => {
    let draft;
    try {
      const savedDraft = window.localStorage.getItem(draftKey);
      draft = savedDraft ? JSON.parse(savedDraft) : null;
    } catch {
      draft = null;
    }

    setTitle(typeof draft?.title === "string" ? draft.title : eTitle);
    setContent(typeof draft?.content === "string" ? draft.content : eContent);
    setInitialContent(eContent);
    resetHistory();
    draftReady.current = true;
  }, [draftKey]);

  useEffect(() => {
    const backLink = document.querySelector("[data-word-editor-back]");
    if (!backLink) return;

    function handleBackClick(event) {
      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        (title === eTitle && content === eContent)
      ) {
        return;
      }

      event.preventDefault();
      if (
        !window.confirm(
          "You have unsaved changes. Going back will discard this draft. Continue?",
        )
      ) {
        return;
      }

      clearDraft();
      window.location.assign(backLink.href);
    }

    backLink.addEventListener("click", handleBackClick);
    return () => backLink.removeEventListener("click", handleBackClick);
  }, [content, title, eContent, eTitle, draftKey]);

  function persistDraft(draftTitle, draftContent) {
    if (!draftReady.current) return;

    try {
      if (draftTitle === eTitle && draftContent === eContent) {
        window.localStorage.removeItem(draftKey);
        return;
      }

      window.localStorage.setItem(
        draftKey,
        JSON.stringify({ title: draftTitle, content: draftContent }),
      );
    } catch {
      // Draft persistence is best-effort when browser storage is unavailable.
    }
  }

  function clearDraft() {
    try {
      window.localStorage.removeItem(draftKey);
    } catch {
      // Ignore unavailable browser storage.
    }
  }

  function handleTitleChange(event) {
    const nextTitle = event.target.value;
    setTitle(nextTitle);
    persistDraft(nextTitle, content);
  }

  /**
   * Word Submit Handler
   * @param {import("react").FormEvent} e
   *
   * @todo handle error for when submission isn't successful
   */
  async function handleSubmit(e) {
    if (
      ["checking", "out-of-date", "syncing"].includes($forkSyncStatus.get())
    ) {
      return;
    }

    if (!hasValidSubmissionContent(title, content, initialContent)) {
      if (content === initialContent) {
        alert(
          "No changes detected. Please update the content before submitting.",
        );
      }
      return;
    }

    $isWordSubmitLoading.set(true);
    const formData = new FormData(e.target);
    try {
      const response = await fetch("/api/dictionary", {
        method: "POST",
        body: formData,
      });
      if (response.status === 200) {
        clearDraft();
        $isWordSubmitted.set(true);
        $isWordSubmitLoading.set(false);
        router.push("/editor");
      } else {
        const data = await response.json();
        if (response.status === 409 && data.status === "out-of-date") {
          $forkSyncStatus.set("out-of-date");
          alert(data.message);
          $isWordSubmitLoading.set(false);
          return;
        }

        /**
         * Temporary workaround for handling deletion of existing reference/branch
         */
        if (
          response.status === 422 &&
          data.message?.includes("Reference already exists")
        ) {
          if (
            confirm(
              "It appears you have an existing reference for the current word, do you wish to clear that reference?",
            )
          ) {
            const deleteResponse = await fetch("/api/dictionary", {
              method: "DELETE",
              body: formData,
            });
            if (deleteResponse.status === 204) {
              alert(
                "Reference cleared successfully! Kindly publish your contribution again!",
              );
            } else {
              const deleteData = await deleteResponse.json();
              alert(
                deleteData.message ?? "Could not clear the existing reference.",
              );
            }
          } else {
            router.push("/editor");
          }
        } else {
          alert(data.message ?? "Could not submit this contribution.");
        }
        $isWordSubmitLoading.set(false);
      }
    } catch (error) {
      $isWordSubmitLoading.set(false);
      alert(error.message ?? "Could not submit this contribution.");
    }
  }

  return (
    <form
      className={`${className} relative`}
      onSubmit={(e) => {
        e.preventDefault();
        handleSubmit(e);
      }}
      id="jargons.dev:word_editor"
      {...props}
    >
      <input
        required
        type="text"
        id="title"
        name="title"
        value={title}
        placeholder="New word here..."
        onChange={handleTitleChange}
        readOnly={action === "edit" || isDone}
        className={`${(action === "edit" || isDone) && "cursor-not-allowed"} block w-full pb-2 px-5 text-gray-900 border-b text-lg font-bold focus:outline-none`}
      />
      <EditorComposer
        content={content}
        disabled={isDone}
        onAction={applyAction}
        onBeforeInput={handleBeforeInput}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder="Write the word definition here..."
        textareaRef={textareaRef}
      />
      <input type="hidden" id="action" name="action" value={action} />
      {action === "edit" && (
        <input
          type="hidden"
          id="metadata"
          name="metadata"
          value={JSON.stringify(eMetadata)}
        />
      )}
    </form>
  );
}

/**
 * Editor Markdown Preview Component
 */
function Preview({ className }) {
  const { title, content } = useWordEditor();

  return (
    <EditorPreview
      className={className}
      title={capitalizeText(title.trim())}
      content={content}
      remarkPlugins={[remarkBreaks]}
    />
  );
}
