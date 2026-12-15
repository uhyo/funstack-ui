import { Suspense, use, useState } from "react";
import { Tree } from "@funstack/ui/tree";
import { DemoErrorBoundary } from "./shared/DemoErrorBoundary.js";
import { fakeSave, sleep } from "./shared/fake-backend.js";
import { Demo } from "./shared/Demo.js";
import "./tree-demo.css";

const FOLDERS: Record<string, readonly string[]> = {
  "": ["src/", "docs/", "empty/", "package.json"],
  "src/": ["components/", "lib/", "index.ts"],
  "src/components/": ["Button.tsx", "Tree.tsx"],
  "src/lib/": ["a.ts", "b.ts", "c.ts"],
  "docs/": ["intro.md", "api.md"],
  "empty/": [],
};

// One cached promise per folder: a folder lists after a delay the first time it opens.
const listings = new Map<string, Promise<readonly string[]>>();
function listing(folder: string): Promise<readonly string[]> {
  let p = listings.get(folder);
  if (p === undefined) {
    p = sleep(folder === "" ? 0 : 1200).then(() => FOLDERS[folder] ?? []);
    listings.set(folder, p);
  }
  return p;
}

function Entries({ folder, boundary }: { folder: string; boundary: boolean }) {
  return use(listing(folder)).map((name) => {
    const path = folder + name;
    const isFolder = name.endsWith("/");
    const children = <Entries folder={path} boundary={boundary} />;
    return (
      <Tree.Item key={path} value={path} branch={isFolder} disabled={path === "docs/api.md"}>
        <Tree.Row className="tr-row">
          {({ pending }) => (
            <>
              <Tree.Indicator className="tr-chevron">{isFolder ? "▸" : ""}</Tree.Indicator>
              {name}
              {pending && <span className="tr-pending"> …</span>}
            </>
          )}
        </Tree.Row>
        {isFolder && (
          <Tree.Group className="tr-group" transition="tr-group">
            {boundary ? (
              <Suspense fallback={<Tree.Status className="tr-status">Loading…</Tree.Status>}>
                {children}
              </Suspense>
            ) : (
              children
            )}
          </Tree.Group>
        )}
      </Tree.Item>
    );
  });
}

/** Lazy folders (with or without a Status boundary), slow saves that may fail, both actions. */
function Files() {
  const [mode, setMode] = useState<"none" | "single" | "multiple">("multiple");
  const [boundary, setBoundary] = useState(true);
  const [fail, setFail] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const note = (line: string) => setLog((prev) => [line, ...prev].slice(0, 6));
  const list = (
    <Tree.List className="tr-list">
      <Suspense fallback={<Tree.Status className="tr-status">Loading…</Tree.Status>}>
        <Entries folder="" boundary={boundary} />
      </Suspense>
    </Tree.List>
  );
  const openChangeAction = async (
    _next: string[],
    { added, removed }: { added: readonly string[]; removed: readonly string[] },
  ) => {
    note(`open +${added.join(",")} -${removed.join(",")}`);
    await fakeSave("tree open", { added, removed }, { ms: 300, fail });
  };
  return (
    <section>
      <h3>Files (selectionMode: {mode})</h3>
      <DemoErrorBoundary>
        {mode === "none" ? (
          <Tree.Root key="none" disabled={disabled} openChangeAction={openChangeAction}>
            <Tree.Label>Files</Tree.Label>
            {list}
          </Tree.Root>
        ) : mode === "single" ? (
          <Tree.Root
            key="single"
            selectionMode="single"
            disabled={disabled}
            openChangeAction={openChangeAction}
            valueChangeAction={async (next) => {
              note(`pick ${next}`);
              await fakeSave("tree value", next, { fail });
            }}
          >
            <Tree.Label>Files</Tree.Label>
            {list}
          </Tree.Root>
        ) : (
          <Tree.Root
            key="multiple"
            selectionMode="multiple"
            disabled={disabled}
            openChangeAction={openChangeAction}
            valueChangeAction={async (_next, { added, removed }) => {
              note(`select +${added.join(",")} -${removed.join(",")}`);
              await fakeSave("tree value", { added, removed }, { fail });
            }}
          >
            {({ value }) => (
              <>
                <Tree.Label>Files</Tree.Label>
                {list}
                <p>
                  Selected: <code>{JSON.stringify(value)}</code>
                </p>
              </>
            )}
          </Tree.Root>
        )}
      </DemoErrorBoundary>
      <p>
        <select
          aria-label="selectionMode"
          value={mode}
          onChange={(e) => setMode(e.target.value as typeof mode)}
        >
          <option value="none">none</option>
          <option value="single">single</option>
          <option value="multiple">multiple</option>
        </select>{" "}
        <label>
          <input
            type="checkbox"
            checked={boundary}
            onChange={(e) => setBoundary(e.target.checked)}
          />{" "}
          Status boundary in folders
        </label>{" "}
        <label>
          <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} /> Make
          saves fail
        </label>{" "}
        <label>
          <input
            type="checkbox"
            checked={disabled}
            onChange={(e) => setDisabled(e.target.checked)}
          />{" "}
          Disabled
        </label>
      </p>
      <ul className="tr-log">
        {log.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    </section>
  );
}

/** A navigation tree: link Rows, no selection. */
function Navigation() {
  return (
    <section>
      <h3>Navigation (link rows)</h3>
      <Tree.Root defaultOpen={["guide"]}>
        <Tree.List aria-label="Docs" className="tr-list">
          <Tree.Item value="guide" branch>
            <Tree.Row className="tr-row" render={<a href="#guide" />}>
              <Tree.Indicator className="tr-chevron">▸</Tree.Indicator>
              Guide
            </Tree.Row>
            <Tree.Group>
              {["intro", "install", "usage"].map((page) => (
                <Tree.Item key={page} value={`guide/${page}`}>
                  <Tree.Row className="tr-row" render={<a href={`#${page}`} />}>
                    <Tree.Indicator className="tr-chevron" />
                    {page}
                  </Tree.Row>
                </Tree.Item>
              ))}
            </Tree.Group>
          </Tree.Item>
          <Tree.Item value="api">
            <Tree.Row className="tr-row" render={<a href="#api" />}>
              <Tree.Indicator className="tr-chevron" />
              API
            </Tree.Row>
          </Tree.Item>
        </Tree.List>
      </Tree.Root>
    </section>
  );
}

export function TreeDemo() {
  return (
    <Demo title="Tree" className="tr-demo">
      <Files />
      <Navigation />
    </Demo>
  );
}
