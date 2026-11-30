import { useState } from "react";
import type { ComponentProps } from "react";
import { describe, expectTypeOf, it } from "vitest";
import type { Rejectable } from "../internal/types.js";
import { RadioGroup } from "./index.js";
import type {
  RadioGroupItemProps,
  RadioGroupRootProps,
  RadioGroupRootState,
  RadioGroupValueChangeDetails,
} from "./index.js";

/**
 * Value types (conventions 9.4.1; testing.md 10.1 "Value types (type)"). `expectTypeOf` is a
 * no-op at runtime; `pnpm typecheck` (`tsc` over the test files) makes these fail, including an
 * unused `@ts-expect-error`. Nothing here is rendered.
 */
type Visibility = "public" | "team" | "private";
const visibility = "team" as Visibility;
const save = async (next: Visibility | null): Promise<void> => void next;
const cond = Math.random() > 0.5;

describe("RadioGroup value types", () => {
  it("a declared union types `next` (with `null`), the details and the state", () => {
    const controlled = (
      <RadioGroup.Root
        value={visibility}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<Visibility | null>();
          expectTypeOf(details).toEqualTypeOf<RadioGroupValueChangeDetails & Rejectable>();
        }}
        className={(state) => {
          expectTypeOf(state).toEqualTypeOf<RadioGroupRootState<Visibility>>();
          return undefined;
        }}
      >
        {(state) => {
          expectTypeOf(state.value).toEqualTypeOf<Visibility | null>();
          return null;
        }}
      </RadioGroup.Root>
    );
    const uncontrolled = (
      <RadioGroup.Root
        defaultValue={visibility}
        valueChangeAction={(next) => expectTypeOf(next).toEqualTypeOf<Visibility | null>()}
      />
    );
    void [controlled, uncontrolled];
  });

  it("a `null` in the state's type is not part of `V`; the `null` of `next` is real", () => {
    function Typed() {
      const [nullable, setNullable] = useState<Visibility | null>(null);
      const [nonNull, setNonNull] = useState<Visibility>("team");
      return (
        <>
          <RadioGroup.Root value={nullable} valueChangeAction={setNullable} />
          {/* @ts-expect-error `next` may be `null` (a form reset): a non-null setter does not fit */}
          <RadioGroup.Root value={nonNull} valueChangeAction={setNonNull} />
        </>
      );
    }
    void Typed;
  });

  it("literals, `null` and nothing type `next` as `string`", () => {
    const literal = (
      <RadioGroup.Root
        defaultValue="team"
        valueChangeAction={(next) => {
          expectTypeOf(next).toEqualTypeOf<string | null>();
          return next === "private";
        }}
      />
    );
    const conditional = (
      <RadioGroup.Root
        value={cond ? "a" : "b"}
        valueChangeAction={(next) => {
          expectTypeOf(next).toEqualTypeOf<string | null>();
          return next === "c";
        }}
      />
    );
    const none = (
      <RadioGroup.Root
        defaultValue={null}
        valueChangeAction={(next) => {
          expectTypeOf(next).toEqualTypeOf<string | null>();
          return next === "c";
        }}
      />
    );
    const absent = (
      <RadioGroup.Root
        valueChangeAction={(next) => expectTypeOf(next).toEqualTypeOf<string | null>()}
      />
    );
    // @ts-expect-error a value is a string
    const notAString = <RadioGroup.Root value={1} />;
    void [literal, conditional, none, absent, notAString];
  });

  it("an annotated action alone fixes `V`", () => {
    const action = <RadioGroup.Root defaultValue="team" valueChangeAction={save} />;
    const inline = (
      <RadioGroup.Root defaultValue="team" valueChangeAction={(next: Visibility | null) => next} />
    );
    // @ts-expect-error "teem" is not a Visibility
    const outside = <RadioGroup.Root defaultValue="teem" valueChangeAction={save} />;
    void [action, inline, outside];
  });

  it("an explicit type argument checks the Root and the Item", () => {
    const VisibilityItem = RadioGroup.Item<Visibility>;
    const el = (
      <RadioGroup.Root<Visibility> defaultValue="team">
        <RadioGroup.Item<Visibility> value="public" />
        <VisibilityItem value="private" />
        <RadioGroup.Item value="anything" />
        <RadioGroup.Item
          value={visibility}
          className={(state) => {
            expectTypeOf(state.value).toEqualTypeOf<Visibility>();
            return undefined;
          }}
        />
      </RadioGroup.Root>
    );
    // @ts-expect-error "teem" is not a Visibility
    const root = <RadioGroup.Root<Visibility> defaultValue="teem" />;
    // @ts-expect-error "teem" is not a Visibility
    const item = <RadioGroup.Item<Visibility> value="teem" />;
    // @ts-expect-error "teem" is not a Visibility
    const bound = <VisibilityItem value="teem" />;
    void [el, root, item, bound];
  });

  it("wrappers spread the props types; `ComponentProps` is the props at `string`", () => {
    function Plain(props: RadioGroupRootProps) {
      return <RadioGroup.Root {...props} />;
    }
    function Generic<V extends string>(props: RadioGroupRootProps<V>) {
      return <RadioGroup.Root {...props} />;
    }
    function PlainItem(props: RadioGroupItemProps) {
      return <RadioGroup.Item {...props} />;
    }
    function GenericItem<V extends string>(props: RadioGroupItemProps<V>) {
      return <RadioGroup.Item {...props} />;
    }
    void [Plain, Generic, PlainItem, GenericItem];
    expectTypeOf<ComponentProps<typeof RadioGroup.Root>>().toEqualTypeOf<RadioGroupRootProps>();
    expectTypeOf<ComponentProps<typeof RadioGroup.Item>>().toEqualTypeOf<RadioGroupItemProps>();
    expectTypeOf<RadioGroupRootProps>().toEqualTypeOf<RadioGroupRootProps<string>>();
  });

  it("a state setter alone, and with a literal `defaultValue`, types the state exactly", () => {
    function Setter() {
      const [, setValue] = useState<Visibility | null>(null);
      return (
        <>
          <RadioGroup.Root valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<Visibility | null>();
              return null;
            }}
          </RadioGroup.Root>
          <RadioGroup.Root defaultValue="team" valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<Visibility | null>();
              return null;
            }}
          </RadioGroup.Root>
        </>
      );
    }
    void Setter;
  });
});
