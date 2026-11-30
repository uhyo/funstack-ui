import { useState } from "react";
import type { ComponentProps } from "react";
import { describe, expectTypeOf, it } from "vitest";
import type { Rejectable } from "../internal/types.js";
import { Accordion } from "./index.js";
import type {
  AccordionItemProps,
  AccordionRootExclusiveProps,
  AccordionRootMultipleProps,
  AccordionRootProps,
  AccordionRootState,
  AccordionValueChangeDetails,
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

describe("Accordion value types", () => {
  it("a declared union types `next`, `details.added` / `removed` and the state", () => {
    const controlled = (
      <Accordion.Root
        value={many}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<Topping[]>();
          expectTypeOf(details).toEqualTypeOf<AccordionValueChangeDetails<Topping> & Rejectable>();
          expectTypeOf(details.added).toEqualTypeOf<readonly Topping[]>();
          expectTypeOf(details.removed).toEqualTypeOf<readonly Topping[]>();
        }}
      >
        {(state) => {
          expectTypeOf(state).toEqualTypeOf<AccordionRootState<Topping>>();
          expectTypeOf(state.value).toEqualTypeOf<readonly Topping[]>();
          return null;
        }}
      </Accordion.Root>
    );
    const readonlyValue = (
      <Accordion.Root
        defaultValue={frozen}
        valueChangeAction={(next) => expectTypeOf(next).toEqualTypeOf<Topping[]>()}
      />
    );
    void [controlled, readonlyValue];
  });

  it("a typed state setter is the action", () => {
    function Typed() {
      const [value, setValue] = useState<Topping[]>([]);
      return <Accordion.Root value={value} valueChangeAction={setValue} />;
    }
    void Typed;
  });

  it("literals and the empty array type `next` as `string[]`", () => {
    const literal = (
      <Accordion.Root
        defaultValue={["cheese"]}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<string[]>();
          expectTypeOf(details.added).toEqualTypeOf<readonly string[]>();
          return next.includes("ham");
        }}
      />
    );
    const empty = (
      <Accordion.Root
        defaultValue={[]}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<string[]>();
          expectTypeOf(details.removed).toEqualTypeOf<readonly string[]>();
          return next.includes("ham");
        }}
      />
    );
    const emptyState = (
      <Accordion.Root value={[]}>
        {(state) => {
          expectTypeOf(state.value).toEqualTypeOf<readonly string[]>();
          return state.value.map((value) => value.toUpperCase());
        }}
      </Accordion.Root>
    );
    const conditional = (
      <Accordion.Root value={many.length > 0 ? many : []} valueChangeAction={save} />
    );
    const absent = (
      <Accordion.Root valueChangeAction={(next) => expectTypeOf(next).toEqualTypeOf<string[]>()} />
    );
    // @ts-expect-error a value is a string
    const notAString = <Accordion.Root value={[1]} />;
    void [literal, empty, emptyState, conditional, absent, notAString];
  });

  it("an annotated action alone fixes `V`", () => {
    const action = <Accordion.Root defaultValue={["cheese"]} valueChangeAction={save} />;
    const inline = (
      <Accordion.Root defaultValue={["cheese"]} valueChangeAction={(next: Topping[]) => next} />
    );
    // @ts-expect-error "chese" is not a Topping
    const outside = <Accordion.Root defaultValue={["chese"]} valueChangeAction={save} />;
    void [action, inline, outside];
  });

  it("an explicit type argument checks the Root and each item part", () => {
    // @ts-expect-error "chese" is not a Topping
    const root = <Accordion.Root<Topping> defaultValue={["chese"]} />;
    const ok = <Accordion.Root<Topping> defaultValue={["cheese"]} />;
    {
      const Bound = Accordion.Item<Topping>;
      const els = (
        <>
          <Accordion.Item<Topping> value="cheese" />
          <Bound value="cheese" />
          <Accordion.Item value="anything" />
          <Accordion.Item
            value={many[0]!}
            className={(state) => {
              expectTypeOf(state.value).toEqualTypeOf<Topping>();
              return undefined;
            }}
          />
          {/* @ts-expect-error "chese" is not a Topping */}
          <Accordion.Item<Topping> value="chese" />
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
      <Accordion.Root
        exclusive
        value={one}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<Topping | null>();
          expectTypeOf(details.added).toEqualTypeOf<readonly Topping[]>();
        }}
      />
    );
    const singleLiteral = (
      <Accordion.Root
        exclusive
        defaultValue="cheese"
        valueChangeAction={(next) => {
          expectTypeOf(next).toEqualTypeOf<string | null>();
          return next === "ham";
        }}
      />
    );
    const singleNull = (
      <Accordion.Root
        exclusive
        defaultValue={null}
        valueChangeAction={(next) => expectTypeOf(next).toEqualTypeOf<string | null>()}
      />
    );
    function Setter() {
      const [value, setValue] = useState<Topping | null>(null);
      return <Accordion.Root exclusive value={value} valueChangeAction={setValue} />;
    }
    // @ts-expect-error "chese" is not a Topping
    const explicit = <Accordion.Root<Topping> exclusive defaultValue="chese" />;
    // @ts-expect-error a single value needs `exclusive`
    const withoutFlag = <Accordion.Root value={one} />;
    void [single, singleLiteral, singleNull, Setter, explicit, withoutFlag];
  });

  it("wrappers spread the props types; `ComponentProps` is the props at `string`", () => {
    function Plain(props: AccordionRootProps) {
      return <Accordion.Root {...props} />;
    }
    function Generic<V extends string>(props: AccordionRootProps<V>) {
      return <Accordion.Root {...props} />;
    }
    function Variant<V extends string>(props: AccordionRootExclusiveProps<V>) {
      return <Accordion.Root {...props} />;
    }
    function MultipleVariant<V extends string>(props: AccordionRootMultipleProps<V>) {
      return <Accordion.Root {...props} />;
    }
    void [Variant, MultipleVariant];
    void [Plain, Generic];
    expectTypeOf<ComponentProps<typeof Accordion.Root>>().toEqualTypeOf<AccordionRootProps>();
    expectTypeOf<AccordionRootProps>().toEqualTypeOf<AccordionRootProps<string>>();
    expectTypeOf<ComponentProps<typeof Accordion.Item>>().toEqualTypeOf<AccordionItemProps>();
    {
      function Wrap<V extends string>(props: AccordionItemProps<V>) {
        return <Accordion.Item {...props} />;
      }
      void Wrap;
    }
  });

  it("a state setter alone, and with a literal `defaultValue`, types the state exactly", () => {
    function Multiple() {
      const [, setValue] = useState<Topping[]>([]);
      return (
        <>
          <Accordion.Root valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<readonly Topping[]>();
              return null;
            }}
          </Accordion.Root>
          <Accordion.Root defaultValue={["cheese"]} valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<readonly Topping[]>();
              return null;
            }}
          </Accordion.Root>
        </>
      );
    }
    void Multiple;
    function Exclusive() {
      const [, setValue] = useState<Topping | null>(null);
      return (
        <>
          <Accordion.Root exclusive valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<readonly Topping[]>();
              return null;
            }}
          </Accordion.Root>
          <Accordion.Root exclusive defaultValue="cheese" valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<readonly Topping[]>();
              return null;
            }}
          </Accordion.Root>
        </>
      );
    }
    void Exclusive;
  });
});
