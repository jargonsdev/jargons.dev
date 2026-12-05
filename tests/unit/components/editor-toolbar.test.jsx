import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import EditorToolbar from "../../../src/components/islands/editor/editor-toolbar.jsx";

describe("EditorToolbar", () => {
  let container;
  let root;

  async function renderToolbar(variant, onAction = vi.fn()) {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);

    await act(async () => {
      root.render(<EditorToolbar variant={variant} onAction={onAction} />);
    });

    return onAction;
  }

  afterEach(async () => {
    if (root) await act(async () => root.unmount());
    container?.remove();
    root = undefined;
    container = undefined;
  });

  it("keeps the dictionary toolbar limited to its existing six actions", async () => {
    await renderToolbar("dictionary");

    expect(
      [...container.querySelectorAll("button")].map((button) =>
        button.getAttribute("aria-label"),
      ),
    ).toEqual([
      "Bold (Ctrl+B)",
      "Italic (Ctrl+I)",
      "Bulleted list",
      "Numbered list",
      "Inline code",
      "Code block",
    ]);
  });

  it("adds article-only formatting controls", async () => {
    await renderToolbar("article");

    expect(
      [...container.querySelectorAll("button")].map((button) =>
        button.getAttribute("aria-label"),
      ),
    ).toEqual([
      "Bold (Ctrl+B)",
      "Italic (Ctrl+I)",
      "Bulleted list",
      "Numbered list",
      "Inline code",
      "Code block",
      "Heading",
      "Insert link",
      "Insert image",
      "Blockquote",
    ]);
  });

  it("reports the selected action to its editor wrapper", async () => {
    const onAction = await renderToolbar("article");

    await act(async () => {
      container.querySelector('[aria-label="Heading"]').click();
    });

    expect(onAction).toHaveBeenCalledWith("heading");
  });
});
