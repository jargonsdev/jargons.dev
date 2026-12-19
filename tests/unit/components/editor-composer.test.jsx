import { act } from "react";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import EditorComposer from "../../../src/components/islands/editor/editor-composer.jsx";
import useEditor from "../../../src/lib/hooks/use-editor.js";

function EditorHarness({ disabled = false }) {
  const [content, setContent] = useState("hello");
  const editor = useEditor({
    value: content,
    onChange: setContent,
    disabled,
  });

  return (
    <>
      <EditorComposer
        content={content}
        disabled={disabled}
        onAction={editor.applyAction}
        onBeforeInput={editor.handleBeforeInput}
        onChange={editor.handleChange}
        onKeyDown={editor.handleKeyDown}
        textareaRef={editor.textareaRef}
        variant="article"
      />
      <output>{content}</output>
    </>
  );
}

describe("EditorComposer", () => {
  let container;
  let root;

  async function renderEditor(props) {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);

    await act(async () => root.render(<EditorHarness {...props} />));
  }

  afterEach(async () => {
    if (root) await act(async () => root.unmount());
    container?.remove();
    root = undefined;
    container = undefined;
  });

  it("applies article toolbar actions and restores the selection", async () => {
    await renderEditor();
    const textarea = container.querySelector("textarea");
    textarea.setSelectionRange(0, 5);

    await act(async () => {
      container.querySelector('[aria-label="Heading"]').click();
    });

    expect(container.querySelector("output").textContent).toBe("## hello");
    expect(textarea.selectionStart).toBe(3);
    expect(textarea.selectionEnd).toBe(8);
  });

  it("adds an image file input for article editors", async () => {
    await renderEditor();
    const toolbar = container.querySelector(
      '[aria-label="Article formatting"]',
    );
    expect(toolbar).toBeInTheDocument();

    await act(async () => {
      container.querySelector('[aria-label="Insert image"]').click();
    });
    expect(container.querySelector('input[type="file"]')).toBeInTheDocument();
  });

  it("keeps keyboard bold formatting available in the shared editor", async () => {
    await renderEditor();
    const textarea = container.querySelector("textarea");
    textarea.setSelectionRange(0, 5);

    await act(async () => {
      textarea.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "b",
          ctrlKey: true,
          bubbles: true,
        }),
      );
    });

    expect(container.querySelector("output").textContent).toBe("**hello**");
    expect(textarea.selectionStart).toBe(2);
    expect(textarea.selectionEnd).toBe(7);
  });

  it("disables formatting actions when the editor is read-only", async () => {
    await renderEditor({ disabled: true });

    expect(container.querySelector('[aria-label="Heading"]').disabled).toBe(
      true,
    );
    expect(container.querySelector("textarea").readOnly).toBe(true);
  });
});
