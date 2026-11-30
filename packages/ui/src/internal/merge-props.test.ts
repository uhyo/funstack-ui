import { describe, expect, it, vi } from "vitest";
import { mergeProps, mergeRefs, mergeTokenLists } from "./merge-props.js";

describe("mergeTokenLists", () => {
  it("joins tokens in order without duplicates and ignores non-strings", () => {
    expect(mergeTokenLists("a b", "b c")).toBe("a b c");
    expect(mergeTokenLists(undefined, " x  y ")).toBe("x y");
    expect(mergeTokenLists("x", undefined)).toBe("x");
    expect(mergeTokenLists(undefined, undefined)).toBe("");
  });
});

describe("mergeProps", () => {
  it("lets the render element win over pass-through props, and the library over the element", () => {
    const result = mergeProps(
      { "aria-label": "part", "data-kind": "part", type: "button", title: "part", id: "part" },
      { "aria-label": "element", "data-kind": "element", type: "submit", title: "element" },
      { "aria-pressed": true, "data-pressed": "", id: "library" },
    );
    expect(result).toEqual({
      "aria-label": "element",
      "data-kind": "element",
      type: "submit",
      title: "element",
      id: "library",
      "aria-pressed": true,
      "data-pressed": "",
    });
  });

  it("keeps a library-controlled attribute even when the element sets it", () => {
    const result = mergeProps<Record<string, unknown>>(
      { "data-open": "part", name: "part" },
      {
        role: "switch",
        "aria-pressed": "false",
        "data-pending": "no",
        "data-open": "el",
        name: "g",
      },
      {
        role: "button",
        "aria-pressed": true,
        "data-pending": undefined,
        "data-open": undefined,
        name: undefined,
      },
    );
    // Library-controlled keys are owned: an undefined library value removes the attribute, so
    // neither the element's nor the pass-through value shows through.
    expect(result).toEqual({ role: "button", "aria-pressed": true });
    // Explicit `undefined`, not a deletion, so that `cloneElement` overrides the element's prop.
    expect(Object.keys(result)).toContain("data-pending");
    expect(result["data-pending"]).toBeUndefined();
  });

  it("does not treat undefined as a deletion in the pass-through and element layers", () => {
    const result = mergeProps({ title: "part", id: undefined }, { title: undefined }, {});
    expect(result).toEqual({ title: "part", id: undefined });
  });

  it("merges ARIA id-reference lists as token lists, element tokens first", () => {
    const result = mergeProps(
      { "aria-describedby": "part-desc", "aria-labelledby": "part-label" },
      { "aria-describedby": "el-desc", "aria-labelledby": "el-label", "aria-owns": "el-owned" },
      {
        "aria-describedby": "tip",
        "aria-controls": "panel",
        "aria-owns": "lib-owned el-owned",
      },
    );
    expect(result).toEqual({
      "aria-describedby": "el-desc part-desc tip",
      "aria-labelledby": "el-label part-label",
      "aria-owns": "el-owned lib-owned",
      "aria-controls": "panel",
    });
  });

  it("concatenates className and merges style with the element winning", () => {
    const result = mergeProps(
      { className: "chip", style: { color: "blue", opacity: 0.5 } },
      { className: "x", style: { color: "red" } },
    );
    expect(result).toEqual({ className: "chip x", style: { color: "red", opacity: 0.5 } });

    expect(mergeProps({ className: "" }, { className: "x" })).toEqual({ className: "x" });
    expect(mergeProps({ className: "chip" }, { className: undefined })).toEqual({
      className: "chip",
    });
  });

  it("runs event handlers element first, then pass-through, then library", () => {
    const order: string[] = [];
    const result = mergeProps(
      { onClick: () => order.push("part") },
      { onClick: () => order.push("element") },
      { onClick: () => order.push("library") },
    );
    (result.onClick as () => void)();
    expect(order).toEqual(["element", "part", "library"]);
  });

  it("passes through a lone handler untouched and forwards arguments", () => {
    const element = vi.fn();
    const result = mergeProps<Record<string, unknown>>({}, { onPointerDown: element });
    expect(result["onPointerDown"]).toBe(element);
    (result["onPointerDown"] as (e: string) => void)("evt");
    expect(element).toHaveBeenCalledWith("evt");
  });

  it("ignores undefined element values", () => {
    const result = mergeProps(
      { "aria-label": "part", title: "part" },
      { "aria-label": undefined, title: undefined, id: undefined },
    );
    expect(result).toEqual({ "aria-label": "part", title: "part" });
  });

  it("attaches every ref", () => {
    const a = { current: null as unknown };
    const b = vi.fn();
    const c = { current: null as unknown };
    const result = mergeProps<Record<string, unknown>>({ ref: a }, { ref: b }, { ref: c });
    const node = {};
    const cleanup = (result["ref"] as (n: unknown) => () => void)(node);
    expect(a.current).toBe(node);
    expect(b).toHaveBeenCalledWith(node);
    expect(c.current).toBe(node);
    cleanup();
    expect(a.current).toBeNull();
    expect(b).toHaveBeenLastCalledWith(null);
    expect(c.current).toBeNull();
  });
});

describe("mergeRefs", () => {
  it("uses a callback ref's own cleanup when it returns one", () => {
    const cleanup = vi.fn();
    const ref = vi.fn(() => cleanup);
    const merged = mergeRefs<unknown>(ref, undefined, null);
    const detach = merged({}) as () => void;
    expect(ref).toHaveBeenCalledTimes(1);
    detach();
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(ref).toHaveBeenCalledTimes(1);
  });

  // #243 (conventions 1.4 "Merged refs"): a caller that drops the cleanup and calls with `null`.
  describe("called React-18-style (null, then the node again)", () => {
    const flushMicrotasks = () => new Promise<void>((resolve) => queueMicrotask(resolve));

    it("a re-attach of the same node before the microtask runs no cleanup and no setup", async () => {
      const cleanup = vi.fn();
      const ref = vi.fn((_node: unknown) => cleanup);
      const node = {};
      // An old-style merger calls a new merged function each render, but always ours.
      const merged = mergeRefs<unknown>(ref);
      merged(node);
      for (let i = 0; i < 3; i++) {
        merged(null);
        merged(node);
      }
      await flushMicrotasks();
      expect(ref).toHaveBeenCalledTimes(1);
      expect(cleanup).not.toHaveBeenCalled();
    });

    it("null alone detaches after the microtask, never calling the inner ref with null", async () => {
      const cleanup = vi.fn();
      const ref = vi.fn((_node: unknown) => cleanup);
      const merged = mergeRefs<unknown>(ref);
      merged({});
      merged(null);
      expect(cleanup).not.toHaveBeenCalled();
      await flushMicrotasks();
      expect(cleanup).toHaveBeenCalledTimes(1);
      expect(ref).toHaveBeenCalledTimes(1);
      merged(null);
      await flushMicrotasks();
      expect(cleanup).toHaveBeenCalledTimes(1);
    });

    it("an attach of another node completes the pending detach of the old one first", () => {
      const events: string[] = [];
      const ref = (node: { name: string } | null) => {
        if (node === null) throw new Error("called with null");
        events.push(`attach ${node.name}`);
        return () => {
          events.push(`detach ${node.name}`);
        };
      };
      const merged = mergeRefs(ref);
      merged({ name: "a" });
      merged(null);
      // Another merged function holding the same ref (the part's memo recomputed) gets `b`.
      mergeRefs(ref)({ name: "b" });
      expect(events).toEqual(["attach a", "detach a", "attach b"]);
    });

    it("an attach of another node without null detaches the old one at once", () => {
      const events: string[] = [];
      const ref = (node: { name: string } | null) => {
        if (node === null) throw new Error("called with null");
        events.push(`attach ${node.name}`);
        return () => {
          events.push(`detach ${node.name}`);
        };
      };
      const merged = mergeRefs(ref);
      merged({ name: "a" });
      merged({ name: "b" });
      expect(events).toEqual(["attach a", "detach a", "attach b"]);
    });

    it("an inner ref held on one node by two merged refs is called once, cleaned up after both", () => {
      const cleanup = vi.fn();
      const ref = vi.fn((_node: unknown) => cleanup);
      const node = {};
      const first = mergeRefs<unknown>(ref)(node) as () => void;
      const second = mergeRefs<unknown>(ref)(node) as () => void;
      expect(ref).toHaveBeenCalledTimes(1);
      first();
      expect(cleanup).not.toHaveBeenCalled();
      second();
      expect(cleanup).toHaveBeenCalledTimes(1);
    });

    it("object refs and callback refs without a cleanup follow the same transitions", async () => {
      const object = { current: null as unknown };
      const plain = vi.fn();
      const node = {};
      const merged = mergeRefs<unknown>(object, plain);
      merged(node);
      merged(null);
      merged(node);
      await flushMicrotasks();
      expect(object.current).toBe(node);
      expect(plain.mock.calls).toEqual([[node]]);
      merged(null);
      await flushMicrotasks();
      expect(object.current).toBeNull();
      expect(plain.mock.calls).toEqual([[node], [null]]);
    });

    it("the cleanup React 19 calls still detaches at once", () => {
      const cleanup = vi.fn();
      const merged = mergeRefs<unknown>(() => cleanup);
      const detach = merged({}) as () => void;
      detach();
      expect(cleanup).toHaveBeenCalledTimes(1);
    });
  });
});
