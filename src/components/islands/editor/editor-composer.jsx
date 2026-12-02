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
}) {
  return (
    <div className="flex min-h-0 grow flex-col">
      <EditorToolbar
        variant={variant}
        disabled={disabled}
        onAction={onAction}
      />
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
