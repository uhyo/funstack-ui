import { describe, expect, it } from "vitest";
import { navigateTree, treeRemovalCandidates, treeSiblings } from "./tree-navigation.js";
import type { TreeEntry } from "./tree-navigation.js";

// src
//   src/a
//   src/lib
//     src/lib/x
//     src/lib/y
//   src/b
// docs
//   docs/intro
// README
const SEQ: readonly TreeEntry[] = [
  { value: "src", parent: null },
  { value: "src/a", parent: "src" },
  { value: "src/lib", parent: "src" },
  { value: "src/lib/x", parent: "src/lib" },
  { value: "src/lib/y", parent: "src/lib" },
  { value: "src/b", parent: "src" },
  { value: "docs", parent: null },
  { value: "docs/intro", parent: "docs" },
  { value: "README", parent: null },
];
const at = (value: string) => SEQ.findIndex((e) => e.value === value);
const values = (it: Iterable<TreeEntry>) => [...it].map((e) => e.value);

describe("navigateTree (collection.md 17.3 rule 5)", () => {
  it("list moves are the list function over the whole sequence, across levels", () => {
    expect(navigateTree(SEQ, at("src/lib/y"), "next", false)).toBe(at("src/b"));
    expect(navigateTree(SEQ, at("docs"), "prev", false)).toBe(at("src/b"));
    expect(navigateTree(SEQ, at("README"), "next", false)).toBe(at("README"));
    expect(navigateTree(SEQ, at("README"), "next", true)).toBe(0);
    expect(navigateTree(SEQ, -1, "last", false)).toBe(at("README"));
  });

  it("parent: the entry named by `parent`; none at the top level", () => {
    expect(navigateTree(SEQ, at("src/lib/y"), "parent", false)).toBe(at("src/lib"));
    expect(navigateTree(SEQ, at("src/b"), "parent", false)).toBe(at("src"));
    expect(navigateTree(SEQ, at("docs"), "parent", false)).toBe(-1);
    expect(navigateTree(SEQ, -1, "parent", false)).toBe(-1);
  });

  it("first-child: the first later entry whose parent is the current one; none for a leaf", () => {
    expect(navigateTree(SEQ, at("src"), "first-child", false)).toBe(at("src/a"));
    expect(navigateTree(SEQ, at("src/lib"), "first-child", false)).toBe(at("src/lib/x"));
    expect(navigateTree(SEQ, at("src/a"), "first-child", false)).toBe(-1);
    expect(navigateTree(SEQ, at("README"), "first-child", false)).toBe(-1);
  });
});

describe("treeRemovalCandidates (collection.md 17.5 rule 4)", () => {
  it("next siblings, then previous siblings nearest first, then the parent, then upward", () => {
    expect(values(treeRemovalCandidates(SEQ, at("src/lib")))).toEqual([
      "src/b",
      "src/a",
      "src",
      "docs",
      "README",
    ]);
    expect(values(treeRemovalCandidates(SEQ, at("src/lib/x")))).toEqual([
      "src/lib/y",
      "src/lib",
      "src/b",
      "src/a",
      "src",
      "docs",
      "README",
    ]);
  });

  it("a top-level entry: its siblings only", () => {
    expect(values(treeRemovalCandidates(SEQ, at("docs")))).toEqual(["README", "src"]);
  });

  it("never yields a descendant of the removed entry, nor an unrelated deeper entry", () => {
    const candidates = values(treeRemovalCandidates(SEQ, at("src")));
    expect(candidates).toEqual(["docs", "README"]);
  });

  it("stops where the caller stops (a generator)", () => {
    const gen = treeRemovalCandidates(SEQ, at("src/lib/x"));
    expect(gen.next().value?.value).toBe("src/lib/y");
  });

  it("an index outside the sequence yields nothing", () => {
    expect(values(treeRemovalCandidates(SEQ, -1))).toEqual([]);
  });
});

describe("treeSiblings", () => {
  it("the entries with the same parent, itself included, in order", () => {
    expect(values(treeSiblings(SEQ, at("src/lib")))).toEqual(["src/a", "src/lib", "src/b"]);
    expect(values(treeSiblings(SEQ, at("docs")))).toEqual(["src", "docs", "README"]);
  });
});
