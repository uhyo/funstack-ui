// No directive: a DOM read with no React (conventions 7.1).

const SPACES = /\s+/g;

/**
 * What `element` says to the user: its rendered text with the names of its images, without what is hidden
 * or `aria-hidden` (an icon). Blocks and line breaks are spaces, so that two messages in a list stay apart.
 * `""` when nothing of it is on screen.
 */
export function shownText(element: Element): string {
  return read(element).replace(SPACES, " ").trim();
}

function read(element: Element): string {
  if (element.getAttribute("aria-hidden") === "true") return "";
  const { display, visibility } = getComputedStyle(element);
  if (display === "none") return "";
  const tag = element.localName;
  if (tag === "br") return " ";
  if (tag === "script" || tag === "style") return "";
  let text = "";
  if (tag === "img") text = element.getAttribute("alt") ?? "";
  else if (element.getAttribute("role") === "img") text = element.getAttribute("aria-label") ?? "";
  else {
    for (const node of element.childNodes) {
      if (node.nodeType === 3) text += visibility === "visible" ? (node.nodeValue ?? "") : "";
      else if (node.nodeType === 1) text += read(node as Element);
    }
  }
  return display.startsWith("inline") || display === "contents" ? text : ` ${text} `;
}
