import { useState } from "react";
import type { ComponentProps } from "react";
import { describe, expectTypeOf, it } from "vitest";
import type { Rejectable } from "../internal/types.js";
import { Select } from "./index.js";
import type {
  SelectOptionProps,
  SelectRootProps,
  SelectRootState,
  SelectValueChangeDetails,
} from "./index.js";

/**
 * Value types (conventions 9.4.1; testing.md 10.1 "Value types (type)"). `expectTypeOf` is a
 * no-op at runtime; `pnpm typecheck` (`tsc` over the test files) makes these fail, including an
 * unused `@ts-expect-error`. Nothing here is rendered.
 */
type Section = "general" | "billing" | "danger";
const section = "billing" as Section;
const save = async (next: Section): Promise<void> => void next;
const cond = Math.random() > 0.5;

describe("Select value types", () => {
  it("a declared union types `next`, the details and the state", () => {
    const controlled = (
      <Select.Root
        value={section}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<Section>();
          expectTypeOf(details).toEqualTypeOf<SelectValueChangeDetails & Rejectable>();
        }}
        className={(state) => {
          expectTypeOf(state).toEqualTypeOf<SelectRootState<Section>>();
          return undefined;
        }}
      >
        {(state) => {
          expectTypeOf(state.value).toEqualTypeOf<Section>();
          return null;
        }}
      </Select.Root>
    );
    const uncontrolled = (
      <Select.Root
        defaultValue={section}
        valueChangeAction={(next) => expectTypeOf(next).toEqualTypeOf<Section>()}
      />
    );
    void [controlled, uncontrolled];
  });

  it("`next` is never `null`: a typed state setter is the action", () => {
    function Typed() {
      const [nonNull, setNonNull] = useState<Section>("general");
      return (
        <>
          <Select.Root value={nonNull} valueChangeAction={setNonNull} />
          <Select.Root defaultValue={nonNull} valueChangeAction={setNonNull} />
        </>
      );
    }
    void Typed;
  });

  it("literals and nothing type `next` as `string`", () => {
    const literal = (
      <Select.Root
        defaultValue="billing"
        valueChangeAction={(next) => {
          expectTypeOf(next).toEqualTypeOf<string>();
          return next === "danger";
        }}
      />
    );
    const conditional = (
      <Select.Root
        value={cond ? "a" : "b"}
        valueChangeAction={(next) => {
          expectTypeOf(next).toEqualTypeOf<string>();
          return next === "c";
        }}
      />
    );
    const absent = (
      <Select.Root valueChangeAction={(next) => expectTypeOf(next).toEqualTypeOf<string>()} />
    );
    // @ts-expect-error a value is a string
    const notAString = <Select.Root value={1} />;
    void [literal, conditional, absent, notAString];
  });

  it("an annotated action alone fixes `V`", () => {
    const action = <Select.Root defaultValue="billing" valueChangeAction={save} />;
    const inline = (
      <Select.Root defaultValue="billing" valueChangeAction={(next: Section) => next} />
    );
    // @ts-expect-error "biling" is not a Section
    const outside = <Select.Root defaultValue="biling" valueChangeAction={save} />;
    void [action, inline, outside];
  });

  it("an explicit type argument checks the Root and each item part", () => {
    // @ts-expect-error "biling" is not a Section
    const root = <Select.Root<Section> defaultValue="biling" />;
    const ok = <Select.Root<Section> defaultValue="billing" />;
    {
      const Bound = Select.Option<Section>;
      const els = (
        <>
          <Select.Option<Section> value="general" />
          <Bound value="danger" />
          <Select.Option value="anything" />
          <Select.Option
            value={section}
            className={(state) => {
              expectTypeOf(state.value).toEqualTypeOf<Section>();
              return undefined;
            }}
          />
          {/* @ts-expect-error "biling" is not a Section */}
          <Select.Option<Section> value="biling" />
          {/* @ts-expect-error "biling" is not a Section */}
          <Bound value="biling" />
        </>
      );
      void els;
    }
    void [root, ok];
  });

  it("wrappers spread the props types; `ComponentProps` is the props at `string`", () => {
    function Plain(props: SelectRootProps) {
      return <Select.Root {...props} />;
    }
    function Generic<V extends string>(props: SelectRootProps<V>) {
      return <Select.Root {...props} />;
    }
    void [Plain, Generic];
    expectTypeOf<ComponentProps<typeof Select.Root>>().toEqualTypeOf<SelectRootProps>();
    expectTypeOf<SelectRootProps>().toEqualTypeOf<SelectRootProps<string>>();
    expectTypeOf<ComponentProps<typeof Select.Option>>().toEqualTypeOf<SelectOptionProps>();
    {
      function Wrap<V extends string>(props: SelectOptionProps<V>) {
        return <Select.Option {...props} />;
      }
      void Wrap;
    }
  });

  it("a state setter alone, and with a literal `defaultValue`, types the state exactly", () => {
    function Setter() {
      const [, setValue] = useState<Section>("billing");
      return (
        <>
          <Select.Root valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<Section>();
              return null;
            }}
          </Select.Root>
          <Select.Root defaultValue="billing" valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<Section>();
              return null;
            }}
          </Select.Root>
        </>
      );
    }
    void Setter;
  });
});
