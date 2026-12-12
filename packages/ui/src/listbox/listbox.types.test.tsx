import { useState } from "react";
import { describe, expectTypeOf, it } from "vitest";
import type { Rejectable } from "../internal/types.js";
import { Listbox } from "./index.js";
import type {
  ListboxMultipleValueChangeDetails,
  ListboxOptionState,
  ListboxRootState,
  ListboxValueChangeDetails,
} from "./index.js";

/**
 * Value types (conventions 9.4.1; testing.md 10.1 "Value types (type)"). `expectTypeOf` is a
 * no-op at runtime; `pnpm typecheck` (`tsc` over the test files) makes these fail, including an
 * unused `@ts-expect-error`. Nothing here is rendered.
 */
type Plan = "free" | "pro" | "team";
const plan = "pro" as Plan | null;
const plans = ["free"] as Plan[];

describe("Listbox value types", () => {
  it("single: a declared union types `next`, the details and the state", () => {
    const single = (
      <Listbox.Root
        value={plan}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<Plan | null>();
          expectTypeOf(details).toEqualTypeOf<ListboxValueChangeDetails & Rejectable>();
        }}
      >
        {(state) => {
          expectTypeOf(state).toEqualTypeOf<ListboxRootState<Plan | null>>();
          return null;
        }}
      </Listbox.Root>
    );
    void single;
  });

  it("multiple: `value` is a list, `next` an array, the details carry added / removed", () => {
    const multiple = (
      <Listbox.Root
        multiple
        value={plans}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<Plan[]>();
          expectTypeOf(details).toEqualTypeOf<
            ListboxMultipleValueChangeDetails<Plan> & Rejectable
          >();
          expectTypeOf(details.added).toEqualTypeOf<readonly Plan[]>();
        }}
      >
        {(state) => {
          expectTypeOf(state.value).toEqualTypeOf<readonly Plan[]>();
          return null;
        }}
      </Listbox.Root>
    );
    void multiple;
  });

  it("`multiple` narrows: a list without it, or one value with it, is an error", () => {
    // @ts-expect-error A single Listbox holds one value.
    const a = <Listbox.Root value={plans} />;
    // @ts-expect-error A multiple Listbox holds a list.
    const b = <Listbox.Root multiple value={plan} />;
    void [a, b];
  });

  it("no value prop: `string`; a typed state setter is the action", () => {
    const untyped = (
      <Listbox.Root
        valueChangeAction={(next) => expectTypeOf(next).toEqualTypeOf<string | null>()}
      />
    );
    function Typed() {
      const [value, setValue] = useState<string | null>(null);
      return <Listbox.Root value={value} valueChangeAction={setValue} />;
    }
    function TypedMultiple() {
      const [value, setValue] = useState<string[]>([]);
      return <Listbox.Root multiple value={value} valueChangeAction={setValue} />;
    }
    void [untyped, Typed, TypedMultiple];
  });

  it("an Option's state carries its value type", () => {
    const option = (
      <Listbox.Option<Plan>
        value="pro"
        className={(state) => {
          expectTypeOf(state).toEqualTypeOf<ListboxOptionState<Plan>>();
          return undefined;
        }}
      />
    );
    void option;
  });
});
