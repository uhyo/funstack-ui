import { describe, expect, it } from "vitest";
import { anchorAt, rangeGesture, selectAllPatch } from "./range-selection.js";
import type { RangeItem } from "./range-selection.js";

const seq = (...values: string[]): RangeItem[] =>
  values.map((v) => ({ value: v.replace("!", ""), disabled: v.endsWith("!") }));

describe("rangeGesture (collection.md 17.6 rule 5)", () => {
  it("with no anchor, the focused item anchors and the selection is the base", () => {
    const result = rangeGesture(seq("a", "b", "c", "d"), null, "b", "d", new Set(["a"]));
    expect(result?.patch).toEqual({ added: ["b", "c", "d"], removed: [] });
    expect(result?.anchor.value).toBe("b");
    expect([...result!.anchor.base]).toEqual(["a"]);
  });

  it("with no anchor and no focused item, the target anchors", () => {
    const result = rangeGesture(seq("a", "b"), null, null, "b", new Set());
    expect(result?.patch).toEqual({ added: ["b"], removed: [] });
  });

  it("an anchor whose item is gone falls back to the focused item", () => {
    const anchor = anchorAt("gone", new Set());
    const result = rangeGesture(seq("a", "b", "c"), anchor, "a", "b", new Set());
    expect(result?.anchor.value).toBe("a");
    expect(result?.patch.added).toEqual(["a", "b"]);
  });

  it("moving back towards the anchor removes what left the range, except the base", () => {
    const first = rangeGesture(
      seq("a", "b", "c", "d"),
      anchorAt("a", new Set(["a", "c"])),
      "a",
      "d",
      new Set(["a", "c"]),
    )!;
    expect(first.patch).toEqual({ added: ["b", "d"], removed: [] });
    const back = rangeGesture(
      seq("a", "b", "c", "d"),
      first.anchor,
      "d",
      "b",
      new Set(["a", "b", "c", "d"]),
    )!;
    // d left the range; c is in the base and stays.
    expect(back.patch).toEqual({ added: [], removed: ["d"] });
  });

  it("crossing the anchor: the other side joins in sequence order", () => {
    const first = rangeGesture(
      seq("a", "b", "c"),
      anchorAt("b", new Set(["b"])),
      "b",
      "c",
      new Set(["b"]),
    )!;
    const cross = rangeGesture(seq("a", "b", "c"), first.anchor, "c", "a", new Set(["b", "c"]))!;
    expect(cross.patch).toEqual({ added: ["a"], removed: ["c"] });
  });

  it("disabled items are never added (rule 6)", () => {
    const result = rangeGesture(seq("a", "b!", "c"), null, "a", "c", new Set());
    expect(result?.patch.added).toEqual(["a", "c"]);
  });

  it("an unknown target dispatches nothing", () => {
    expect(rangeGesture(seq("a"), null, "a", "zz", new Set())).toBeNull();
  });
});

describe("selectAllPatch", () => {
  it("selects every enabled item missing, in sequence order", () => {
    expect(selectAllPatch(seq("a", "b!", "c"), new Set(["c"]))).toEqual({
      added: ["a"],
      removed: [],
    });
  });

  it("deselects every enabled item when all are selected; a selected disabled one stays", () => {
    expect(selectAllPatch(seq("a", "b!", "c"), new Set(["a", "b", "c"]))).toEqual({
      added: [],
      removed: ["a", "c"],
    });
  });
});
