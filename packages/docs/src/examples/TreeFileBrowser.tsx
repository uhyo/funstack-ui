"use client";
import { Suspense, use, useState } from "react";
import { Tree } from "@funstack/ui/tree";
import { sleep } from "./fake-api.js";

interface Entry {
  readonly path: string;
  readonly name: string;
  readonly folder: boolean;
}

// A pretend file server: listing a folder takes a moment. One cached promise per folder, read
// with `use()`, so a folder that was opened once opens at once the next time.
const FILES: Record<string, readonly string[]> = {
  "": ["src/", "docs/", "package.json", "README.md"],
  "src/": ["components/", "index.ts", "utils.ts"],
  "src/components/": ["Button.tsx", "Tree.tsx", "Tree.test.tsx"],
  "docs/": ["getting-started.md", "api.md"],
};
const listings = new Map<string, Promise<readonly Entry[]>>();
function list(folder: string): Promise<readonly Entry[]> {
  let listing = listings.get(folder);
  if (listing === undefined) {
    listing = sleep(folder === "" ? 0 : 900).then(() =>
      (FILES[folder] ?? []).map((name) => ({
        path: folder + name,
        name: name.replace(/\/$/, ""),
        folder: name.endsWith("/"),
      })),
    );
    listings.set(folder, listing);
  }
  return listing;
}

function Entries({ folder }: { folder: string }) {
  return use(list(folder)).map((entry) => (
    <Tree.Item key={entry.path} value={entry.path} branch={entry.folder}>
      <Tree.Row className="demo-tree-row">
        <Tree.Indicator className="demo-tree-chevron">{entry.folder ? "›" : ""}</Tree.Indicator>
        <span aria-hidden className="demo-tree-icon">
          {entry.folder ? "📁" : "📄"}
        </span>
        {entry.name}
      </Tree.Row>
      {entry.folder && (
        // The children load when the folder opens: the Group opens at once with the Status row
        // and is `aria-busy`; the files replace it. The Group's `transition` fades it in and out.
        <Tree.Group className="demo-tree-group" transition="demo-tree-group">
          <Suspense fallback={<Tree.Status className="demo-tree-status">Loading…</Tree.Status>}>
            <Entries folder={entry.path} />
          </Suspense>
        </Tree.Group>
      )}
    </Tree.Item>
  ));
}

// A file browser with single selection. A click or Enter selects a file or a folder; the chevron,
// ArrowRight / ArrowLeft and `*` open and close folders. Typeahead jumps to a name.
export function TreeFileBrowser() {
  const [selected, setSelected] = useState<string | null>("README.md");
  return (
    <div className="demo-stack">
      <Tree.Root
        selectionMode="single"
        value={selected}
        valueChangeAction={setSelected}
        defaultOpen={["src/"]}
      >
        <Tree.Label className="demo-field">Files</Tree.Label>
        <Tree.List className="demo-tree">
          <Suspense fallback={<Tree.Status className="demo-tree-status">Loading…</Tree.Status>}>
            <Entries folder="" />
          </Suspense>
        </Tree.List>
      </Tree.Root>
      <output className="demo-readout">
        selected: <code>{JSON.stringify(selected)}</code>
      </output>
    </div>
  );
}
