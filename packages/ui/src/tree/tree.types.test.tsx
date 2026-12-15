import { useState } from "react";
import { describe, expectTypeOf, it } from "vitest";
import type { Rejectable } from "../internal/types.js";
import { Tree } from "./index.js";
import type {
  TreeMultipleValueChangeDetails,
  TreeOpenChangeDetails,
  TreeRootState,
  TreeValueChangeDetails,
} from "./index.js";

/**
 * Value types (conventions 9.4.1; testing.md 10.1 "Value types (type)"; tree.md 10).
 * `expectTypeOf` is a no-op at runtime; `pnpm typecheck` (`tsc` over the test files) makes these
 * fail, including an unused `@ts-expect-error`. Nothing here is rendered.
 */
type Path = "src" | "src/index.ts" | "docs";
const path = "src" as Path | null;
const paths = ["src"] as Path[];

describe("Tree value types", () => {
  it("none (the default): the open set types `next`, the details and the state", () => {
    const none = (
      <Tree.Root
        open={paths}
        openChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<Path[]>();
          expectTypeOf(details).toEqualTypeOf<TreeOpenChangeDetails<Path> & Rejectable>();
          expectTypeOf(details.added).toEqualTypeOf<readonly Path[]>();
        }}
      >
        {(state) => {
          expectTypeOf(state).toEqualTypeOf<TreeRootState<Path, undefined>>();
          expectTypeOf(state.open).toEqualTypeOf<readonly Path[]>();
          return null;
        }}
      </Tree.Root>
    );
    void none;
  });

  it("single: one value; the open set and the value share the value type", () => {
    const single = (
      <Tree.Root
        selectionMode="single"
        value={path}
        defaultOpen={paths}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<Path | null>();
          expectTypeOf(details).toEqualTypeOf<TreeValueChangeDetails & Rejectable>();
        }}
      >
        {(state) => {
          expectTypeOf(state).toEqualTypeOf<TreeRootState<Path, Path | null>>();
          return null;
        }}
      </Tree.Root>
    );
    void single;
  });

  it("multiple: a list; the details carry added / removed and no `valid`", () => {
    const multiple = (
      <Tree.Root
        selectionMode="multiple"
        value={paths}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<Path[]>();
          expectTypeOf(details).toEqualTypeOf<TreeMultipleValueChangeDetails<Path> & Rejectable>();
          expectTypeOf(details.removed).toEqualTypeOf<readonly Path[]>();
          // @ts-expect-error A tree is not a form control: no validity.
          void details.valid;
        }}
      >
        {(state) => {
          expectTypeOf(state.value).toEqualTypeOf<readonly Path[]>();
          return null;
        }}
      </Tree.Root>
    );
    void multiple;
  });

  it("`selectionMode` narrows; without selection there is no value prop", () => {
    // @ts-expect-error No selection (the default): no `value`.
    const a = <Tree.Root value="src" />;
    // @ts-expect-error No selection: no `valueChangeAction`.
    const b = <Tree.Root selectionMode="none" valueChangeAction={() => {}} />;
    // @ts-expect-error A single Tree holds one value.
    const c = <Tree.Root selectionMode="single" value={paths} />;
    // @ts-expect-error A multiple Tree holds a list.
    const d = <Tree.Root selectionMode="multiple" value={path} />;
    // @ts-expect-error No `multiple` alias on Tree (tree.md 4).
    const e = <Tree.Root multiple />;
    void [a, b, c, d, e];
  });

  it("no typed prop: `string`; typed state setters are the actions", () => {
    const untyped = (
      <Tree.Root openChangeAction={(next) => expectTypeOf(next).toEqualTypeOf<string[]>()} />
    );
    function Typed() {
      const [open, setOpen] = useState<string[]>([]);
      const [value, setValue] = useState<string | null>(null);
      return (
        <Tree.Root
          selectionMode="single"
          open={open}
          openChangeAction={setOpen}
          value={value}
          valueChangeAction={setValue}
        />
      );
    }
    function TypedMultiple() {
      const [value, setValue] = useState<string[]>([]);
      return <Tree.Root selectionMode="multiple" value={value} valueChangeAction={setValue} />;
    }
    void [untyped, Typed, TypedMultiple];
  });
});
