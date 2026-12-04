// Markup of the stand from nodes only: no HTML strings (eslint.config.mjs, NO_RAW_HTML).

/** Creates an element with text; the stand builds its markup from nodes only. */
export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== undefined) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
