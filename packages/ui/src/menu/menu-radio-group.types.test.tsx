import { useState } from "react";
import type { ComponentProps } from "react";
import { describe, expectTypeOf, it } from "vitest";
import type { Rejectable } from "../internal/types.js";
import { Menu } from "./index.js";
import type {
  MenuRadioGroupProps,
  MenuRadioGroupState,
  MenuRadioGroupValueChangeDetails,
  MenuRadioItemProps,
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

describe("Menu.RadioGroup value types", () => {
  it("a declared union types `next`, the details and the state", () => {
    const controlled = (
      <Menu.RadioGroup
        value={section}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<Section>();
          expectTypeOf(details).toEqualTypeOf<MenuRadioGroupValueChangeDetails & Rejectable>();
        }}
        className={(state) => {
          expectTypeOf(state).toEqualTypeOf<MenuRadioGroupState<Section>>();
          return undefined;
        }}
      >
        {(state) => {
          expectTypeOf(state.value).toEqualTypeOf<Section | null>();
          return null;
        }}
      </Menu.RadioGroup>
    );
    const uncontrolled = (
      <Menu.RadioGroup
        defaultValue={section}
        valueChangeAction={(next) => expectTypeOf(next).toEqualTypeOf<Section>()}
      />
    );
    void [controlled, uncontrolled];
  });

  it("`next` is never `null`: a typed state setter is the action", () => {
    function Typed() {
      const [nullable] = useState<Section | null>(null);
      const [nonNull, setNonNull] = useState<Section>("general");
      return (
        <>
          <Menu.RadioGroup value={nonNull} valueChangeAction={setNonNull} />
          <Menu.RadioGroup value={nullable} valueChangeAction={setNonNull} />
        </>
      );
    }
    void Typed;
  });

  it("literals, `null` and nothing type `next` as `string`", () => {
    const literal = (
      <Menu.RadioGroup
        defaultValue="billing"
        valueChangeAction={(next) => {
          expectTypeOf(next).toEqualTypeOf<string>();
          return next === "danger";
        }}
      />
    );
    const conditional = (
      <Menu.RadioGroup
        value={cond ? "a" : "b"}
        valueChangeAction={(next) => {
          expectTypeOf(next).toEqualTypeOf<string>();
          return next === "c";
        }}
      />
    );
    const none = (
      <Menu.RadioGroup
        defaultValue={null}
        valueChangeAction={(next) => {
          expectTypeOf(next).toEqualTypeOf<string>();
          return next === "c";
        }}
      />
    );
    const absent = (
      <Menu.RadioGroup valueChangeAction={(next) => expectTypeOf(next).toEqualTypeOf<string>()} />
    );
    // @ts-expect-error a value is a string
    const notAString = <Menu.RadioGroup value={1} />;
    void [literal, conditional, none, absent, notAString];
  });

  it("an annotated action alone fixes `V`", () => {
    const action = <Menu.RadioGroup defaultValue="billing" valueChangeAction={save} />;
    const inline = (
      <Menu.RadioGroup defaultValue="billing" valueChangeAction={(next: Section) => next} />
    );
    // @ts-expect-error "biling" is not a Section
    const outside = <Menu.RadioGroup defaultValue="biling" valueChangeAction={save} />;
    void [action, inline, outside];
  });

  it("an explicit type argument checks the Root and each item part", () => {
    // @ts-expect-error "biling" is not a Section
    const root = <Menu.RadioGroup<Section> defaultValue="biling" />;
    const ok = <Menu.RadioGroup<Section> defaultValue="billing" />;
    {
      const Bound = Menu.RadioItem<Section>;
      const els = (
        <>
          <Menu.RadioItem<Section> value="general" />
          <Bound value="danger" />
          <Menu.RadioItem value="anything" />
          <Menu.RadioItem
            value={section}
            className={(state) => {
              expectTypeOf(state.value).toEqualTypeOf<Section>();
              return undefined;
            }}
          />
          {/* @ts-expect-error "biling" is not a Section */}
          <Menu.RadioItem<Section> value="biling" />
          {/* @ts-expect-error "biling" is not a Section */}
          <Bound value="biling" />
        </>
      );
      void els;
    }
    void [root, ok];
  });

  it("wrappers spread the props types; `ComponentProps` is the props at `string`", () => {
    function Plain(props: MenuRadioGroupProps) {
      return <Menu.RadioGroup {...props} />;
    }
    function Generic<V extends string>(props: MenuRadioGroupProps<V>) {
      return <Menu.RadioGroup {...props} />;
    }
    void [Plain, Generic];
    expectTypeOf<ComponentProps<typeof Menu.RadioGroup>>().toEqualTypeOf<MenuRadioGroupProps>();
    expectTypeOf<MenuRadioGroupProps>().toEqualTypeOf<MenuRadioGroupProps<string>>();
    expectTypeOf<ComponentProps<typeof Menu.RadioItem>>().toEqualTypeOf<MenuRadioItemProps>();
    {
      function Wrap<V extends string>(props: MenuRadioItemProps<V>) {
        return <Menu.RadioItem {...props} />;
      }
      void Wrap;
    }
  });

  it("a state setter alone, and with a literal `defaultValue`, types the state exactly", () => {
    function Setter() {
      const [, setValue] = useState<Section>("billing");
      return (
        <>
          <Menu.RadioGroup valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<Section | null>();
              return null;
            }}
          </Menu.RadioGroup>
          <Menu.RadioGroup defaultValue="billing" valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<Section | null>();
              return null;
            }}
          </Menu.RadioGroup>
        </>
      );
    }
    void Setter;
  });
});
