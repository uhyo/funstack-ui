"use client";
import { Tree } from "@funstack/ui/tree";

interface Page {
  readonly path: string;
  readonly title: string;
  readonly children?: readonly Page[];
}

const SITE: readonly Page[] = [
  {
    path: "/concepts/action-props",
    title: "Concepts",
    children: [
      { path: "/concepts/action-props", title: "Actions" },
      { path: "/concepts/pending-and-optimistic", title: "Suspense" },
      { path: "/concepts/transitions", title: "Transitions" },
    ],
  },
  {
    path: "/components/listbox",
    title: "Collections",
    children: [
      { path: "/components/listbox", title: "Listbox" },
      { path: "/components/tag-group", title: "TagGroup" },
      { path: "/components/tree", title: "Tree" },
    ],
  },
  { path: "/roadmap", title: "Roadmap" },
];

const CURRENT = "/components/tree";

function Pages({ pages, prefix }: { pages: readonly Page[]; prefix: string }) {
  return pages.map((page) => {
    const value = `${prefix}${page.title}`;
    return (
      <Tree.Item key={value} value={value} branch={page.children !== undefined}>
        {/* The Row is the link: click, Enter, middle click and Ctrl+click are the browser's. */}
        <Tree.Row
          className="demo-tree-row"
          render={
            <a
              href={page.path}
              aria-current={page.path === CURRENT && !page.children ? "page" : undefined}
            />
          }
        >
          <Tree.Indicator className="demo-tree-chevron">{page.children ? "›" : ""}</Tree.Indicator>
          {page.title}
        </Tree.Row>
        {page.children && (
          <Tree.Group className="demo-tree-group">
            <Pages pages={page.children} prefix={`${value}/`} />
          </Tree.Group>
        )}
      </Tree.Item>
    );
  });
}

// A navigation tree (no selection): every Row is a link and the current page is marked with
// `aria-current`. A section opens and closes through its chevron and the arrow keys; following
// its link is the browser's.
export function TreeNavigation() {
  return (
    <Tree.Root defaultOpen={["Collections"]}>
      <Tree.List aria-label="Site" className="demo-tree demo-tree-nav">
        <Pages pages={SITE} prefix="" />
      </Tree.List>
    </Tree.Root>
  );
}
