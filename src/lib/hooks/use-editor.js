import { useEffect, useRef } from "react";
import {
  applyEditorAction,
  continueEditorListOnEnter,
} from "../utils/index.js";

export default function useEditor({ value, onChange, disabled = false }) {
  const textareaRef = useRef(null);
  const pendingSelection = useRef(null);
  const beforeInputSelection = useRef(null);
  const history = useRef({ undo: [], redo: [] });

  useEffect(() => {
    const textarea = textareaRef.current;
    const selection = pendingSelection.current;

    if (!textarea || !selection) return;

    textarea.focus();
    textarea.setSelectionRange(selection.start, selection.end);
    pendingSelection.current = null;
  }, [value]);

  function resetHistory() {
    history.current = { undo: [], redo: [] };
  }

  function recordCurrentContent(selection) {
    const textarea = textareaRef.current;
    history.current.undo.push({
      value,
      start: selection?.start ?? textarea?.selectionStart ?? 0,
      end: selection?.end ?? textarea?.selectionEnd ?? 0,
    });
    if (history.current.undo.length > 100) history.current.undo.shift();
    history.current.redo = [];
  }

  function commitEdit(result) {
    if (disabled || result.value === value) return;

    recordCurrentContent();
    pendingSelection.current = result;
    onChange(result.value);
  }

  function applyAction(action) {
    const textarea = textareaRef.current;
    if (!textarea || disabled) return;

    const linkUrl =
      action === "link" ? window.prompt("Link URL", "https://") : undefined;
    if (action === "link" && !linkUrl) return;

    const result = applyEditorAction(
      action,
      value,
      textarea.selectionStart,
      textarea.selectionEnd,
      { linkUrl },
    );
    if (result) commitEdit(result);
  }

  function handleBeforeInput(event) {
    beforeInputSelection.current = {
      start: event.currentTarget.selectionStart,
      end: event.currentTarget.selectionEnd,
    };
  }

  function handleChange(event) {
    const nextValue = event.currentTarget.value;

    if (nextValue !== value) {
      recordCurrentContent(beforeInputSelection.current);
      onChange(nextValue);
    }

    beforeInputSelection.current = null;
  }

  function applyHistory(direction) {
    const source = history.current[direction];
    if (disabled || source.length === 0) return;

    const textarea = textareaRef.current;
    const target = direction === "undo" ? "redo" : "undo";
    history.current[target].push({
      value,
      start: textarea?.selectionStart ?? 0,
      end: textarea?.selectionEnd ?? 0,
    });
    pendingSelection.current = source.pop();
    onChange(pendingSelection.current.value);
  }

  function handleKeyDown(event) {
    if (disabled) return;

    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      const {
        selectionStart,
        selectionEnd,
        value: currentValue,
      } = event.currentTarget;
      const result = continueEditorListOnEnter(
        currentValue,
        selectionStart,
        selectionEnd,
      );

      if (result) {
        event.preventDefault();
        commitEdit(result);
        return;
      }
    }

    if ((!event.ctrlKey && !event.metaKey) || event.altKey) return;

    const key = event.key.toLowerCase();
    if (key === "z" || key === "y") {
      event.preventDefault();
      applyHistory(key === "y" || event.shiftKey ? "redo" : "undo");
      return;
    }

    if (event.shiftKey) return;

    const actionByKey = { b: "bold", i: "italic" };
    const action = actionByKey[key];
    if (!action) return;

    event.preventDefault();
    applyAction(action);
  }

  return {
    applyAction,
    handleBeforeInput,
    handleChange,
    handleKeyDown,
    resetHistory,
    textareaRef,
  };
}
