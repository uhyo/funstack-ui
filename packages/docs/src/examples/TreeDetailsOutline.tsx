// No "use client": a Server Component that needs no JavaScript. Nested <details> is an outline
// of disclosures, not a tree: every summary is a Tab stop, there are no levels and no arrow keys,
// and find-in-page opens a closed section to show a match.
interface Section {
  readonly title: string;
  readonly children?: readonly Section[];
}

const OUTLINE: readonly Section[] = [
  {
    title: "src",
    children: [
      { title: "components", children: [{ title: "Button.tsx" }, { title: "Tree.tsx" }] },
      { title: "index.ts" },
    ],
  },
  { title: "docs", children: [{ title: "getting-started.md" }] },
  { title: "README.md" },
];

function Outline({ sections }: { sections: readonly Section[] }) {
  return (
    <ul className="demo-outline">
      {sections.map((section) => (
        <li key={section.title}>
          {section.children ? (
            <details open={section.title === "src"}>
              <summary>{section.title}</summary>
              <Outline sections={section.children} />
            </details>
          ) : (
            section.title
          )}
        </li>
      ))}
    </ul>
  );
}

export function TreeDetailsOutline() {
  return (
    <nav aria-label="Project outline">
      <Outline sections={OUTLINE} />
    </nav>
  );
}
