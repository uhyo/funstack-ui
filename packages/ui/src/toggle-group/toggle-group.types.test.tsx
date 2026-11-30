import { useState } from "react";
import type { ComponentProps } from "react";
import { describe, expectTypeOf, it } from "vitest";
import type { Rejectable } from "../internal/types.js";
import { ToggleGroup } from "./index.js";
import type {
  ToggleGroupItemProps,
  ToggleGroupRootExclusiveProps,
  ToggleGroupRootMultipleProps,
  ToggleGroupRootProps,
  ToggleGroupRootState,
  ToggleGroupValueChangeDetails,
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
const one = "basil" as Topping | null;

describe("ToggleGroup value types", () => {
  it("a declared union types `next`, `details.added` / `removed` and the state", () => {
    const controlled = (
      <ToggleGroup.Root
        value={many}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<Topping[]>();
          expectTypeOf(details).toEqualTypeOf<
            ToggleGroupValueChangeDetails<Topping> & Rejectable
          >();
          expectTypeOf(details.added).toEqualTypeOf<readonly Topping[]>();
          expectTypeOf(details.removed).toEqualTypeOf<readonly Topping[]>();
        }}
      >
        {(state) => {
          expectTypeOf(state).toEqualTypeOf<ToggleGroupRootState<Topping>>();
          expectTypeOf(state.value).toEqualTypeOf<readonly Topping[]>();
          return null;
        }}
      </ToggleGroup.Root>
    );
    const readonlyValue = (
      <ToggleGroup.Root
        defaultValue={frozen}
        valueChangeAction={(next) => expectTypeOf(next).toEqualTypeOf<Topping[]>()}
      />
    );
    void [controlled, readonlyValue];
  });

  it("a typed state setter is the action", () => {
    function Typed() {
      const [value, setValue] = useState<Topping[]>([]);
      return <ToggleGroup.Root value={value} valueChangeAction={setValue} />;
    }
    void Typed;
  });

  it("literals and the empty array type `next` as `string[]`", () => {
    const literal = (
      <ToggleGroup.Root
        defaultValue={["cheese"]}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<string[]>();
          expectTypeOf(details.added).toEqualTypeOf<readonly string[]>();
          return next.includes("ham");
        }}
      />
    );
    const empty = (
      <ToggleGroup.Root
        defaultValue={[]}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<string[]>();
          expectTypeOf(details.removed).toEqualTypeOf<readonly string[]>();
          return next.includes("ham");
        }}
      />
    );
    const emptyState = (
      <ToggleGroup.Root value={[]}>
        {(state) => {
          expectTypeOf(state.value).toEqualTypeOf<readonly string[]>();
          return state.value.map((value) => value.toUpperCase());
        }}
      </ToggleGroup.Root>
    );
    const conditional = (
      <ToggleGroup.Root value={many.length > 0 ? many : []} valueChangeAction={save} />
    );
    const absent = (
      <ToggleGroup.Root
        valueChangeAction={(next) => expectTypeOf(next).toEqualTypeOf<string[]>()}
      />
    );
    // @ts-expect-error a value is a string
    const notAString = <ToggleGroup.Root value={[1]} />;
    void [literal, empty, emptyState, conditional, absent, notAString];
  });

  it("an annotated action alone fixes `V`", () => {
    const action = <ToggleGroup.Root defaultValue={["cheese"]} valueChangeAction={save} />;
    const inline = (
      <ToggleGroup.Root defaultValue={["cheese"]} valueChangeAction={(next: Topping[]) => next} />
    );
    // @ts-expect-error "chese" is not a Topping
    const outside = <ToggleGroup.Root defaultValue={["chese"]} valueChangeAction={save} />;
    void [action, inline, outside];
  });

  it("an explicit type argument checks the Root and each item part", () => {
    // @ts-expect-error "chese" is not a Topping
    const root = <ToggleGroup.Root<Topping> defaultValue={["chese"]} />;
    const ok = <ToggleGroup.Root<Topping> defaultValue={["cheese"]} />;
    {
      const Bound = ToggleGroup.Item<Topping>;
      const els = (
        <>
          <ToggleGroup.Item<Topping> value="cheese" />
          <Bound value="cheese" />
          <ToggleGroup.Item value="anything" />
          <ToggleGroup.Item
            value={many[0]!}
            className={(state) => {
              expectTypeOf(state.value).toEqualTypeOf<Topping>();
              return undefined;
            }}
          />
          {/* @ts-expect-error "chese" is not a Topping */}
          <ToggleGroup.Item<Topping> value="chese" />
          {/* @ts-expect-error "chese" is not a Topping */}
          <Bound value="chese" />
        </>
      );
      void els;
    }
    void [root, ok];
  });

  it("`exclusive` selects the shape; a single value without it is an error", () => {
    const single = (
      <ToggleGroup.Root
        exclusive
        value={one}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<Topping | null>();
          expectTypeOf(details.added).toEqualTypeOf<readonly Topping[]>();
        }}
      />
    );
    const singleLiteral = (
      <ToggleGroup.Root
        exclusive
        defaultValue="cheese"
        valueChangeAction={(next) => {
          expectTypeOf(next).toEqualTypeOf<string | null>();
          return next === "ham";
        }}
      />
    );
    const singleNull = (
      <ToggleGroup.Root
        exclusive
        defaultValue={null}
        valueChangeAction={(next) => expectTypeOf(next).toEqualTypeOf<string | null>()}
      />
    );
    function Setter() {
      const [value, setValue] = useState<Topping | null>(null);
      return <ToggleGroup.Root exclusive value={value} valueChangeAction={setValue} />;
    }
    // @ts-expect-error "chese" is not a Topping
    const explicit = <ToggleGroup.Root<Topping> exclusive defaultValue="chese" />;
    // @ts-expect-error a single value needs `exclusive`
    const withoutFlag = <ToggleGroup.Root value={one} />;
    void [single, singleLiteral, singleNull, Setter, explicit, withoutFlag];
  });

  it("wrappers spread the props types; `ComponentProps` is the props at `string`", () => {
    function Plain(props: ToggleGroupRootProps) {
      return <ToggleGroup.Root {...props} />;
    }
    function Generic<V extends string>(props: ToggleGroupRootProps<V>) {
      return <ToggleGroup.Root {...props} />;
    }
    function Variant<V extends string>(props: ToggleGroupRootExclusiveProps<V>) {
      return <ToggleGroup.Root {...props} />;
    }
    function MultipleVariant<V extends string>(props: ToggleGroupRootMultipleProps<V>) {
      return <ToggleGroup.Root {...props} />;
    }
    void [Variant, MultipleVariant];
    void [Plain, Generic];
    expectTypeOf<ComponentProps<typeof ToggleGroup.Root>>().toEqualTypeOf<ToggleGroupRootProps>();
    expectTypeOf<ToggleGroupRootProps>().toEqualTypeOf<ToggleGroupRootProps<string>>();
    expectTypeOf<ComponentProps<typeof ToggleGroup.Item>>().toEqualTypeOf<ToggleGroupItemProps>();
    {
      function Wrap<V extends string>(props: ToggleGroupItemProps<V>) {
        return <ToggleGroup.Item {...props} />;
      }
      void Wrap;
    }
  });

  it("a state setter alone, and with a literal `defaultValue`, types the state exactly", () => {
    function Multiple() {
      const [, setValue] = useState<Topping[]>([]);
      return (
        <>
          <ToggleGroup.Root valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<readonly Topping[]>();
              return null;
            }}
          </ToggleGroup.Root>
          <ToggleGroup.Root defaultValue={["cheese"]} valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<readonly Topping[]>();
              return null;
            }}
          </ToggleGroup.Root>
        </>
      );
    }
    void Multiple;
    function Exclusive() {
      const [, setValue] = useState<Topping | null>(null);
      return (
        <>
          <ToggleGroup.Root exclusive valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<readonly Topping[]>();
              return null;
            }}
          </ToggleGroup.Root>
          <ToggleGroup.Root exclusive defaultValue="cheese" valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<readonly Topping[]>();
              return null;
            }}
          </ToggleGroup.Root>
        </>
      );
    }
    void Exclusive;
  });
});
