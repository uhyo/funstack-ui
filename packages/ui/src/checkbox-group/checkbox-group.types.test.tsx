import { useState } from "react";
import type { ComponentProps } from "react";
import { describe, expectTypeOf, it } from "vitest";
import type { Rejectable } from "../internal/types.js";
import { CheckboxGroup } from "./index.js";
import type {
  CheckboxGroupItemProps,
  CheckboxGroupParentProps,
  CheckboxGroupRootProps,
  CheckboxGroupRootState,
  CheckboxGroupValueChangeDetails,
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

describe("CheckboxGroup value types", () => {
  it("a declared union types `next`, `details.added` / `removed` and the state", () => {
    const controlled = (
      <CheckboxGroup.Root
        value={many}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<Topping[]>();
          expectTypeOf(details).toEqualTypeOf<
            CheckboxGroupValueChangeDetails<Topping> & Rejectable
          >();
          expectTypeOf(details.added).toEqualTypeOf<readonly Topping[]>();
          expectTypeOf(details.removed).toEqualTypeOf<readonly Topping[]>();
        }}
      >
        {(state) => {
          expectTypeOf(state).toEqualTypeOf<CheckboxGroupRootState<Topping>>();
          expectTypeOf(state.value).toEqualTypeOf<readonly Topping[]>();
          return null;
        }}
      </CheckboxGroup.Root>
    );
    const readonlyValue = (
      <CheckboxGroup.Root
        defaultValue={frozen}
        valueChangeAction={(next) => expectTypeOf(next).toEqualTypeOf<Topping[]>()}
      />
    );
    void [controlled, readonlyValue];
  });

  it("a typed state setter is the action", () => {
    function Typed() {
      const [value, setValue] = useState<Topping[]>([]);
      return <CheckboxGroup.Root value={value} valueChangeAction={setValue} />;
    }
    void Typed;
  });

  it("literals and the empty array type `next` as `string[]`", () => {
    const literal = (
      <CheckboxGroup.Root
        defaultValue={["cheese"]}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<string[]>();
          expectTypeOf(details.added).toEqualTypeOf<readonly string[]>();
          return next.includes("ham");
        }}
      />
    );
    const empty = (
      <CheckboxGroup.Root
        defaultValue={[]}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<string[]>();
          expectTypeOf(details.removed).toEqualTypeOf<readonly string[]>();
          return next.includes("ham");
        }}
      />
    );
    const emptyState = (
      <CheckboxGroup.Root value={[]}>
        {(state) => {
          expectTypeOf(state.value).toEqualTypeOf<readonly string[]>();
          return state.value.map((value) => value.toUpperCase());
        }}
      </CheckboxGroup.Root>
    );
    const conditional = (
      <CheckboxGroup.Root value={many.length > 0 ? many : []} valueChangeAction={save} />
    );
    const absent = (
      <CheckboxGroup.Root
        valueChangeAction={(next) => expectTypeOf(next).toEqualTypeOf<string[]>()}
      />
    );
    // @ts-expect-error a value is a string
    const notAString = <CheckboxGroup.Root value={[1]} />;
    void [literal, empty, emptyState, conditional, absent, notAString];
  });

  it("an annotated action alone fixes `V`", () => {
    const action = <CheckboxGroup.Root defaultValue={["cheese"]} valueChangeAction={save} />;
    const inline = (
      <CheckboxGroup.Root defaultValue={["cheese"]} valueChangeAction={(next: Topping[]) => next} />
    );
    // @ts-expect-error "chese" is not a Topping
    const outside = <CheckboxGroup.Root defaultValue={["chese"]} valueChangeAction={save} />;
    void [action, inline, outside];
  });

  it("an explicit type argument checks the Root and each item part", () => {
    // @ts-expect-error "chese" is not a Topping
    const root = <CheckboxGroup.Root<Topping> defaultValue={["chese"]} />;
    const ok = <CheckboxGroup.Root<Topping> defaultValue={["cheese"]} />;
    {
      const Bound = CheckboxGroup.Item<Topping>;
      const els = (
        <>
          <CheckboxGroup.Item<Topping> value="cheese" />
          <Bound value="cheese" />
          <CheckboxGroup.Item value="anything" />
          <CheckboxGroup.Item
            value={many[0]!}
            className={(state) => {
              expectTypeOf(state.value).toEqualTypeOf<Topping>();
              return undefined;
            }}
          />
          {/* @ts-expect-error "chese" is not a Topping */}
          <CheckboxGroup.Item<Topping> value="chese" />
          {/* @ts-expect-error "chese" is not a Topping */}
          <Bound value="chese" />
        </>
      );
      void els;
    }
    {
      const Bound = CheckboxGroup.Parent<Topping>;
      const els = (
        <>
          <CheckboxGroup.Parent<Topping> values={["cheese", "basil"]} />
          <Bound values={["cheese", "basil"]} />
          <CheckboxGroup.Parent values={["anything"]} />
          <CheckboxGroup.Parent
            values={frozen}
            className={(state) => {
              expectTypeOf(state.values).toEqualTypeOf<readonly Topping[]>();
              return undefined;
            }}
          />
          {/* @ts-expect-error "chese" is not a Topping */}
          <CheckboxGroup.Parent<Topping> values={["chese"]} />
          {/* @ts-expect-error "chese" is not a Topping */}
          <Bound values={["chese"]} />
        </>
      );
      void els;
    }
    void [root, ok];
  });

  it("wrappers spread the props types; `ComponentProps` is the props at `string`", () => {
    function Plain(props: CheckboxGroupRootProps) {
      return <CheckboxGroup.Root {...props} />;
    }
    function Generic<V extends string>(props: CheckboxGroupRootProps<V>) {
      return <CheckboxGroup.Root {...props} />;
    }
    void [Plain, Generic];
    expectTypeOf<
      ComponentProps<typeof CheckboxGroup.Root>
    >().toEqualTypeOf<CheckboxGroupRootProps>();
    expectTypeOf<CheckboxGroupRootProps>().toEqualTypeOf<CheckboxGroupRootProps<string>>();
    expectTypeOf<
      ComponentProps<typeof CheckboxGroup.Item>
    >().toEqualTypeOf<CheckboxGroupItemProps>();
    {
      function Wrap<V extends string>(props: CheckboxGroupItemProps<V>) {
        return <CheckboxGroup.Item {...props} />;
      }
      void Wrap;
    }
    expectTypeOf<
      ComponentProps<typeof CheckboxGroup.Parent>
    >().toEqualTypeOf<CheckboxGroupParentProps>();
    {
      function Wrap<V extends string>(props: CheckboxGroupParentProps<V>) {
        return <CheckboxGroup.Parent {...props} />;
      }
      void Wrap;
    }
  });

  it("a state setter alone, and with a literal `defaultValue`, types the state exactly", () => {
    function Setter() {
      const [, setValue] = useState<Topping[]>([]);
      return (
        <>
          <CheckboxGroup.Root valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<readonly Topping[]>();
              return null;
            }}
          </CheckboxGroup.Root>
          <CheckboxGroup.Root defaultValue={["cheese"]} valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<readonly Topping[]>();
              return null;
            }}
          </CheckboxGroup.Root>
        </>
      );
    }
    void Setter;
  });
});
