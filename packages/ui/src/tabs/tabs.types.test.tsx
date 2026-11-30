import { useState } from "react";
import type { ComponentProps } from "react";
import { describe, expectTypeOf, it } from "vitest";
import type { Rejectable } from "../internal/types.js";
import { Tabs } from "./index.js";
import type {
  TabsPanelProps,
  TabsRootProps,
  TabsRootState,
  TabsTabProps,
  TabsValueChangeDetails,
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

describe("Tabs value types", () => {
  it("a declared union types `next`, the details and the state", () => {
    const controlled = (
      <Tabs.Root
        value={section}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<Section>();
          expectTypeOf(details).toEqualTypeOf<TabsValueChangeDetails & Rejectable>();
        }}
        className={(state) => {
          expectTypeOf(state).toEqualTypeOf<TabsRootState<Section>>();
          return undefined;
        }}
      >
        {(state) => {
          expectTypeOf(state.value).toEqualTypeOf<Section | null>();
          return null;
        }}
      </Tabs.Root>
    );
    const uncontrolled = (
      <Tabs.Root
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
          <Tabs.Root value={nonNull} valueChangeAction={setNonNull} />
          <Tabs.Root value={nullable} valueChangeAction={setNonNull} />
        </>
      );
    }
    void Typed;
  });

  it("literals, `null` and nothing type `next` as `string`", () => {
    const literal = (
      <Tabs.Root
        defaultValue="billing"
        valueChangeAction={(next) => {
          expectTypeOf(next).toEqualTypeOf<string>();
          return next === "danger";
        }}
      />
    );
    const conditional = (
      <Tabs.Root
        value={cond ? "a" : "b"}
        valueChangeAction={(next) => {
          expectTypeOf(next).toEqualTypeOf<string>();
          return next === "c";
        }}
      />
    );
    const none = (
      <Tabs.Root
        defaultValue={null}
        valueChangeAction={(next) => {
          expectTypeOf(next).toEqualTypeOf<string>();
          return next === "c";
        }}
      />
    );
    const absent = (
      <Tabs.Root valueChangeAction={(next) => expectTypeOf(next).toEqualTypeOf<string>()} />
    );
    // @ts-expect-error a value is a string
    const notAString = <Tabs.Root value={1} />;
    void [literal, conditional, none, absent, notAString];
  });

  it("an annotated action alone fixes `V`", () => {
    const action = <Tabs.Root defaultValue="billing" valueChangeAction={save} />;
    const inline = <Tabs.Root defaultValue="billing" valueChangeAction={(next: Section) => next} />;
    // @ts-expect-error "biling" is not a Section
    const outside = <Tabs.Root defaultValue="biling" valueChangeAction={save} />;
    void [action, inline, outside];
  });

  it("an explicit type argument checks the Root and each item part", () => {
    // @ts-expect-error "biling" is not a Section
    const root = <Tabs.Root<Section> defaultValue="biling" />;
    const ok = <Tabs.Root<Section> defaultValue="billing" />;
    {
      const Bound = Tabs.Tab<Section>;
      const els = (
        <>
          <Tabs.Tab<Section> value="general" />
          <Bound value="danger" />
          <Tabs.Tab value="anything" />
          <Tabs.Tab
            value={section}
            className={(state) => {
              expectTypeOf(state.value).toEqualTypeOf<Section>();
              return undefined;
            }}
          />
          {/* @ts-expect-error "biling" is not a Section */}
          <Tabs.Tab<Section> value="biling" />
          {/* @ts-expect-error "biling" is not a Section */}
          <Bound value="biling" />
        </>
      );
      void els;
    }
    {
      const Bound = Tabs.Panel<Section>;
      const els = (
        <>
          <Tabs.Panel<Section> value="general" />
          <Bound value="danger" />
          <Tabs.Panel value="anything" />
          <Tabs.Panel
            value={section}
            className={(state) => {
              expectTypeOf(state.value).toEqualTypeOf<Section>();
              return undefined;
            }}
          />
          {/* @ts-expect-error "biling" is not a Section */}
          <Tabs.Panel<Section> value="biling" />
          {/* @ts-expect-error "biling" is not a Section */}
          <Bound value="biling" />
        </>
      );
      void els;
    }
    void [root, ok];
  });

  it("wrappers spread the props types; `ComponentProps` is the props at `string`", () => {
    function Plain(props: TabsRootProps) {
      return <Tabs.Root {...props} />;
    }
    function Generic<V extends string>(props: TabsRootProps<V>) {
      return <Tabs.Root {...props} />;
    }
    void [Plain, Generic];
    expectTypeOf<ComponentProps<typeof Tabs.Root>>().toEqualTypeOf<TabsRootProps>();
    expectTypeOf<TabsRootProps>().toEqualTypeOf<TabsRootProps<string>>();
    expectTypeOf<ComponentProps<typeof Tabs.Tab>>().toEqualTypeOf<TabsTabProps>();
    {
      function Wrap<V extends string>(props: TabsTabProps<V>) {
        return <Tabs.Tab {...props} />;
      }
      void Wrap;
    }
    expectTypeOf<ComponentProps<typeof Tabs.Panel>>().toEqualTypeOf<TabsPanelProps>();
    {
      function Wrap<V extends string>(props: TabsPanelProps<V>) {
        return <Tabs.Panel {...props} />;
      }
      void Wrap;
    }
  });

  it("a state setter alone, and with a literal `defaultValue`, types the state exactly", () => {
    function Setter() {
      const [, setValue] = useState<Section>("billing");
      return (
        <>
          <Tabs.Root valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<Section | null>();
              return null;
            }}
          </Tabs.Root>
          <Tabs.Root defaultValue="billing" valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<Section | null>();
              return null;
            }}
          </Tabs.Root>
        </>
      );
    }
    void Setter;
  });
});
