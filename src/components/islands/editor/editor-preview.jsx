import Markdown from "react-markdown";

export function PreviewToggle({ checked, onChange }) {
  return (
    <label className="inline-flex lg:hidden items-center cursor-pointer">
      <span className="me-3 text-sm font-medium text-gray-900 dark:text-gray-300">
        Preview
      </span>
      <input
        type="checkbox"
        className="sr-only peer"
        checked={checked}
        onChange={onChange}
      />
      <div className="relative w-8 h-5 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-[75%] rtl:peer-checked:after:-translate-x-[75%] peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-gray-600 peer-checked:bg-black"></div>
    </label>
  );
}

export default function EditorPreview({
  title,
  description,
  content,
  cover,
  remarkPlugins,
  className,
}) {
  return (
    <div className={`${className} select-none`}>
      <div className="h-1 grow overflow-auto rounded-xl border p-5 shadow-lg scrollbar">
        <div className="@container mb-6" aria-hidden="true">
          <nav className="flex items-center justify-between pb-4">
            <span className="flex items-center w-6 h-6 justify-center bg-none hover:bg-black text-black hover:text-white rounded-full border border-black/60 transition-color ease-in-out duration-400 cursor-not-allowed">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth="1.5"
                stroke="currentColor"
                className="w-4 h-4"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15.75 19.5 8.25 12l7.5-7.5"
                />
              </svg>
            </span>

            <div className="cursor-not-allowed">
              <div className="relative w-56 text-sm hidden @md:flex items-center justify-between border pl-2.5 p-1 space-x-2 border-gray-400 rounded-xl">
                <div className="flex items-center text-gray-400 space-x-2 overflow-hidden">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth="1.5"
                    stroke="currentColor"
                    className="flex-none w-5 h-5"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
                    />
                  </svg>
                  <span className="focus:outline-none truncate">
                    Search words, concepts, articles...
                  </span>
                </div>
                <kbd className="text-gray-600 py-1 px-2 rounded-lg border border-gray-400 ml-auto bg-gray-100">
                  <span className="text-sm mr-0.5">{"\u2318"}</span>K
                </kbd>
              </div>
              <button
                type="button"
                tabIndex={-1}
                className="cursor-not-allowed flex @md:hidden font-bold"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth="1.5"
                  stroke="currentColor"
                  className="w-5 h-5"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
                  />
                </svg>
              </button>
            </div>
          </nav>
        </div>

        <div className="max-w-4xl space-y-6 mx-auto">
          <div className="w-full">
            {title && <h1 className="text-4xl font-black">{title}</h1>}
          </div>

          {description && (
            <p className="leading-none text-gray-600">{description}</p>
          )}

          {cover?.url && (
            <img
              src={cover.url}
              alt={cover.alt ?? ""}
              decoding="async"
              className="aspect-[2/1] w-full rounded bg-gray-100 object-cover"
            />
          )}

          <article className="w-full max-w-screen-lg prose">
            <Markdown remarkPlugins={remarkPlugins}>{content}</Markdown>
          </article>
        </div>
      </div>
    </div>
  );
}
