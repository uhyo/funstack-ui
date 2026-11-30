import { useState } from "react";
import type { ComponentProps } from "react";
import { describe, expectTypeOf, it } from "vitest";
import type { Rejectable } from "../internal/types.js";
import { MultiSelect } from "./index.js";
import type {
  MultiSelectOptionProps,
  MultiSelectRootProps,
  MultiSelectRootState,
  MultiSelectValueChangeDetails,
} from "./index.js";

/**
 * Value types (conventions 9.4.1; testing.md 10.1 "Value types (type)"). `expectTypeOf` is a
 * no-op at runtime; `pnpm typecheck` (`tsc` over the test files) makes these fail, including an
 * unused `@ts-expect-error`. Nothing here is rendered.
 */
type Topping = "cheese" | "olives" | "basil";
const many = ["cheese"] as Topping[];
const frozen: readonly Topping[] = ["olives"];
const save = async (next: Topping[]): Promise<void> => void next;

describe("MultiSelect value types", () => {
  it("a declared union types `next`, `details.added` / `removed` and the state", () => {
    const controlled = (
      <MultiSelect.Root
        value={many}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<Topping[]>();
          expectTypeOf(details).toEqualTypeOf<
            MultiSelectValueChangeDetails<Topping> & Rejectable
          >();
          expectTypeOf(details.added).toEqualTypeOf<readonly Topping[]>();
          expectTypeOf(details.removed).toEqualTypeOf<readonly Topping[]>();
        }}
      >
        {(state) => {
          expectTypeOf(state).toEqualTypeOf<MultiSelectRootState<Topping>>();
          expectTypeOf(state.value).toEqualTypeOf<readonly Topping[]>();
          expectTypeOf(state.activeValue).toEqualTypeOf<Topping | null>();
          return null;
        }}
      </MultiSelect.Root>
    );
    const readonlyValue = (
      <MultiSelect.Root
        defaultValue={frozen}
        valueChangeAction={(next) => expectTypeOf(next).toEqualTypeOf<Topping[]>()}
      />
    );
    void [controlled, readonlyValue];
  });

  it("a typed state setter is the action", () => {
    function Typed() {
      const [value, setValue] = useState<Topping[]>([]);
      return <MultiSelect.Root value={value} valueChangeAction={setValue} />;
    }
    void Typed;
  });

  it("literals and the empty array type `next` as `string[]`", () => {
    const literal = (
      <MultiSelect.Root
        defaultValue={["cheese"]}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<string[]>();
          expectTypeOf(details.added).toEqualTypeOf<readonly string[]>();
          return next.includes("ham");
        }}
      />
    );
    const empty = (
      <MultiSelect.Root
        defaultValue={[]}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<string[]>();
          expectTypeOf(details.removed).toEqualTypeOf<readonly string[]>();
          return next.includes("ham");
        }}
      />
    );
    const emptyState = (
      <MultiSelect.Root value={[]}>
        {(state) => {
          expectTypeOf(state.value).toEqualTypeOf<readonly string[]>();
          return state.value.map((value) => value.toUpperCase());
        }}
      </MultiSelect.Root>
    );
    const conditional = (
      <MultiSelect.Root value={many.length > 0 ? many : []} valueChangeAction={save} />
    );
    const absent = (
      <MultiSelect.Root
        valueChangeAction={(next) => expectTypeOf(next).toEqualTypeOf<string[]>()}
      />
    );
    // @ts-expect-error a value is a string
    const notAString = <MultiSelect.Root value={[1]} />;
    void [literal, empty, emptyState, conditional, absent, notAString];
  });

  it("an annotated action alone fixes `V`", () => {
    const action = <MultiSelect.Root defaultValue={["cheese"]} valueChangeAction={save} />;
    const inline = (
      <MultiSelect.Root defaultValue={["cheese"]} valueChangeAction={(next: Topping[]) => next} />
    );
    // @ts-expect-error "chese" is not a Topping
    const outside = <MultiSelect.Root defaultValue={["chese"]} valueChangeAction={save} />;
    void [action, inline, outside];
  });

  it("an explicit type argument checks the Root and each item part", () => {
    // @ts-expect-error "chese" is not a Topping
    const root = <MultiSelect.Root<Topping> defaultValue={["chese"]} />;
    const ok = <MultiSelect.Root<Topping> defaultValue={["cheese"]} />;
    {
      const Bound = MultiSelect.Option<Topping>;
      const els = (
        <>
          <MultiSelect.Option<Topping> value="cheese" />
          <Bound value="cheese" />
          <MultiSelect.Option value="anything" />
          <MultiSelect.Option
            value={many[0]!}
            className={(state) => {
              expectTypeOf(state.value).toEqualTypeOf<Topping>();
              return undefined;
            }}
          />
          {/* @ts-expect-error "chese" is not a Topping */}
          <MultiSelect.Option<Topping> value="chese" />
          {/* @ts-expect-error "chese" is not a Topping */}
          <Bound value="chese" />
        </>
      );
      void els;
    }
    void [root, ok];
  });

  it("wrappers spread the props types; `ComponentProps` is the props at `string`", () => {
    function Plain(props: MultiSelectRootProps) {
      return <MultiSelect.Root {...props} />;
    }
    function Generic<V extends string>(props: MultiSelectRootProps<V>) {
      return <MultiSelect.Root {...props} />;
    }
    void [Plain, Generic];
    expectTypeOf<ComponentProps<typeof MultiSelect.Root>>().toEqualTypeOf<MultiSelectRootProps>();
    expectTypeOf<MultiSelectRootProps>().toEqualTypeOf<MultiSelectRootProps<string>>();
    expectTypeOf<
      ComponentProps<typeof MultiSelect.Option>
    >().toEqualTypeOf<MultiSelectOptionProps>();
    {
      function Wrap<V extends string>(props: MultiSelectOptionProps<V>) {
        return <MultiSelect.Option {...props} />;
      }
      void Wrap;
    }
  });

  it("a state setter alone, and with a literal `defaultValue`, types the state exactly", () => {
    function Setter() {
      const [, setValue] = useState<Topping[]>([]);
      return (
        <>
          <MultiSelect.Root valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<readonly Topping[]>();
              return null;
            }}
          </MultiSelect.Root>
          <MultiSelect.Root defaultValue={["cheese"]} valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<readonly Topping[]>();
              return null;
            }}
          </MultiSelect.Root>
        </>
      );
    }
    void Setter;
  });
});
