import { useRef } from "react";
import EditorToolbar from "./editor-toolbar.jsx";

export default function EditorComposer({
  content,
  disabled = false,
  fieldId = "content",
  fieldName = "content",
  onAction,
  onBeforeInput,
  onChange,
  onKeyDown,
  placeholder,
  textareaRef,
  variant = "dictionary",
  onImageUpload,
  imageUploadFolder,
}) {
  const imageInputRef = useRef(null);

  async function handleToolbarAction(action) {
    if (action === "image") {
      imageInputRef.current?.click();
      return;
    }
    onAction?.(action);
  }

  async function handleImageChange(event) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;

    if (onImageUpload) {
      await onImageUpload(file, { folder: imageUploadFolder });
    }
    event.currentTarget.value = "";
  }
  return (
    <div className="flex min-h-0 grow flex-col">
      <EditorToolbar
        variant={variant}
        disabled={disabled}
        onAction={handleToolbarAction}
      />
      {variant === "article" && (
        <input
          ref={imageInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={handleImageChange}
        />
      )}
      <textarea
        ref={textareaRef}
        required
        id={fieldId}
        name={fieldName}
        value={content}
        placeholder={placeholder}
        onBeforeInput={onBeforeInput}
        onChange={onChange}
        onKeyDown={onKeyDown}
        readOnly={disabled}
        className={`${disabled ? "cursor-not-allowed select-none" : ""} h-1 w-full grow resize-none appearance-none border-none px-5 font-mono focus:outline-none scrollbar`}
      />
    </div>
  );
}
