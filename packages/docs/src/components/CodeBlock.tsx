import { codeToHtml } from "shiki";

interface CodeBlockProps {
  children: string;
  language?: "tsx" | "typescript" | "bash" | "json" | "css" | "html";
  /** Optional file name shown above the code. */
  title?: string;
}

// Highlighted HTML by language and code. An example's stylesheet is shown once per example (five
// times for dialog.css), and the converter's tests render the same examples again and again, so
// each snippet is tokenized once per process.
const highlighted = new Map<string, Promise<string>>();

function highlight(code: string, language: string): Promise<string> {
  const key = `${language}\0${code}`;
  let html = highlighted.get(key);
  if (html === undefined) {
    html = codeToHtml(code, { lang: language, theme: "github-dark" });
    highlighted.set(key, html);
  }
  return html;
}

// Server Component: highlighting happens at build time, no highlighter ships to the browser.
export async function CodeBlock({ children, language = "tsx", title }: CodeBlockProps) {
  const code = children.trim();
  const html = await highlight(code, language);

  // data-language tells the Markdown edition (src/markdown) the code fence's language.
  return (
    <div className="code-block" data-language={language}>
      {title && <div className="code-block-title">{title}</div>}
      <div className="code-block-wrapper" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
