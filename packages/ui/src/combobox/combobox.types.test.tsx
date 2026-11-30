import { useState } from "react";
import type { ComponentProps } from "react";
import { describe, expectTypeOf, it } from "vitest";
import type { Rejectable } from "../internal/types.js";
import { Combobox } from "./index.js";
import type {
  ComboboxChipProps,
  ComboboxMultipleRootState,
  ComboboxMultipleValueChangeDetails,
  ComboboxOptionProps,
  ComboboxRootMultipleProps,
  ComboboxRootProps,
  ComboboxRootSingleProps,
  ComboboxRootState,
  ComboboxValueChangeDetails,
} from "./index.js";

/**
 * Value types (conventions 9.4.1; testing.md 10.1 "Value types (type)"). `expectTypeOf` is a
 * no-op at runtime; `pnpm typecheck` (`tsc` over the test files) makes these fail, including an
 * unused `@ts-expect-error`. Nothing here is rendered.
 */
type Fruit = "apple" | "banana" | "cherry";
const one = "apple" as Fruit | null;
const many = ["apple"] as Fruit[];
const saveOne = async (next: Fruit | null): Promise<void> => void next;
const saveMany = async (next: Fruit[]): Promise<void> => void next;
const cond = Math.random() > 0.5;

describe("Combobox value types", () => {
  it("single: a declared union types `next` (with `null`) and the state", () => {
    const el = (
      <Combobox.Root
        value={one}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<Fruit | null>();
          expectTypeOf(details).toEqualTypeOf<ComboboxValueChangeDetails & Rejectable>();
        }}
        announce={(count, state) => {
          expectTypeOf(state).toEqualTypeOf<ComboboxRootState<Fruit>>();
          return `${count}`;
        }}
      >
        {(state) => {
          expectTypeOf(state.value).toEqualTypeOf<Fruit | null>();
          expectTypeOf(state.activeValue).toEqualTypeOf<Fruit | null>();
          return null;
        }}
      </Combobox.Root>
    );
    function Setter() {
      const [value, setValue] = useState<Fruit | null>(null);
      const [nonNull, setNonNull] = useState<Fruit>("apple");
      return (
        <>
          <Combobox.Root value={value} valueChangeAction={setValue} />
          {/* @ts-expect-error `next` is `null` after Clear: a non-null setter does not fit */}
          <Combobox.Root value={nonNull} valueChangeAction={setNonNull} />
        </>
      );
    }
    void [el, Setter];
  });

  it("multiple: a declared union types `next`, `details.added` / `removed` and the state", () => {
    const el = (
      <Combobox.Root
        multiple
        value={many}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<Fruit[]>();
          expectTypeOf(details).toEqualTypeOf<
            ComboboxMultipleValueChangeDetails<Fruit> & Rejectable
          >();
          expectTypeOf(details.added).toEqualTypeOf<readonly Fruit[]>();
        }}
      >
        {(state) => {
          expectTypeOf(state).toEqualTypeOf<ComboboxMultipleRootState<Fruit>>();
          expectTypeOf(state.value).toEqualTypeOf<readonly Fruit[]>();
          return null;
        }}
      </Combobox.Root>
    );
    function Setter() {
      const [value, setValue] = useState<Fruit[]>([]);
      return <Combobox.Root multiple value={value} valueChangeAction={setValue} />;
    }
    void [el, Setter];
  });

  it("literals, `null` and the empty array type `next` with `string`", () => {
    const literal = (
      <Combobox.Root
        defaultValue="apple"
        valueChangeAction={(next) => {
          expectTypeOf(next).toEqualTypeOf<string | null>();
          return next === "durian";
        }}
      />
    );
    const none = (
      <Combobox.Root
        defaultValue={null}
        valueChangeAction={(next) => expectTypeOf(next).toEqualTypeOf<string | null>()}
      />
    );
    const empty = (
      <Combobox.Root
        multiple
        defaultValue={[]}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<string[]>();
          expectTypeOf(details.added).toEqualTypeOf<readonly string[]>();
          return next.includes("durian");
        }}
      />
    );
    const arrayLiteral = (
      <Combobox.Root
        multiple
        defaultValue={["apple"]}
        valueChangeAction={(next) => expectTypeOf(next).toEqualTypeOf<string[]>()}
      />
    );
    void [literal, none, empty, arrayLiteral];
  });

  it("an annotated action alone fixes `V`", () => {
    const single = <Combobox.Root defaultValue="apple" valueChangeAction={saveOne} />;
    const multiple = (
      <Combobox.Root multiple defaultValue={["apple"]} valueChangeAction={saveMany} />
    );
    // @ts-expect-error "aple" is not a Fruit
    const outside = <Combobox.Root defaultValue="aple" valueChangeAction={saveOne} />;
    const outsideMany = (
      // @ts-expect-error "aple" is not a Fruit
      <Combobox.Root multiple defaultValue={["aple"]} valueChangeAction={saveMany} />
    );
    void [single, multiple, outside, outsideMany];
  });

  it("`multiple` selects the shape; a list without it is an error", () => {
    // @ts-expect-error a list needs `multiple`
    const withoutFlag = <Combobox.Root value={many} />;
    // @ts-expect-error `multiple` takes a list
    const single = <Combobox.Root multiple value={one} />;
    void [withoutFlag, single];
  });

  it("`allowCustomValue` beside a narrowed value and action is an error, and compiles at `string`", () => {
    const text = "x" as string | null;
    const plain = <Combobox.Root allowCustomValue />;
    const nullValue = <Combobox.Root allowCustomValue value={null} />;
    const stringValue = (
      <Combobox.Root
        allowCustomValue={cond}
        value={text}
        valueChangeAction={(next) => expectTypeOf(next).toEqualTypeOf<string | null>()}
      />
    );
    const multipleEmpty = <Combobox.Root multiple allowCustomValue defaultValue={[]} />;
    const explicitString = <Combobox.Root<string> allowCustomValue />;
    const narrowedWithoutCustom = <Combobox.Root value={one} valueChangeAction={saveOne} />;
    const narrowedFalse = (
      <Combobox.Root allowCustomValue={false} value={one} valueChangeAction={saveOne} />
    );
    // @ts-expect-error free text is not a Fruit
    const narrowed = <Combobox.Root allowCustomValue value={one} valueChangeAction={saveOne} />;
    const narrowedMany = (
      // @ts-expect-error free text is not a Fruit
      <Combobox.Root multiple allowCustomValue value={many} valueChangeAction={saveMany} />
    );
    // @ts-expect-error free text is not a Fruit
    const explicit = <Combobox.Root<Fruit> allowCustomValue />;
    void [
      plain,
      nullValue,
      stringValue,
      multipleEmpty,
      explicitString,
      narrowedWithoutCustom,
      narrowedFalse,
      narrowed,
      narrowedMany,
      explicit,
    ];
  });

  it("an explicit type argument checks the Root, `Option` and `Chip`", () => {
    // @ts-expect-error "aple" is not a Fruit
    const root = <Combobox.Root<Fruit> defaultValue="aple" />;
    const FruitOption = Combobox.Option<Fruit>;
    const FruitChip = Combobox.Chip<Fruit>;
    const els = (
      <>
        <Combobox.Option<Fruit> value="apple" />
        <FruitOption value="banana" />
        <Combobox.Option value="anything" />
        <Combobox.Chip<Fruit> value="cherry" />
        <FruitChip value="apple" />
        <Combobox.Chip value="anything" />
        <Combobox.Option
          value={many[0]!}
          className={(state) => {
            expectTypeOf(state.value).toEqualTypeOf<Fruit>();
            return undefined;
          }}
        />
        <Combobox.Chip
          value={many[0]!}
          className={(state) => {
            expectTypeOf(state.value).toEqualTypeOf<Fruit>();
            return undefined;
          }}
        />
        {/* @ts-expect-error "aple" is not a Fruit */}
        <Combobox.Option<Fruit> value="aple" />
        {/* @ts-expect-error "aple" is not a Fruit */}
        <FruitOption value="aple" />
        {/* @ts-expect-error "aple" is not a Fruit */}
        <Combobox.Chip<Fruit> value="aple" />
        {/* @ts-expect-error "aple" is not a Fruit */}
        <FruitChip value="aple" />
      </>
    );
    void [root, els];
  });

  it("wrappers spread the props types; `ComponentProps` is the props at `string`", () => {
    function Plain(props: ComboboxRootProps) {
      return <Combobox.Root {...props} />;
    }
    function Generic<V extends string>(props: ComboboxRootProps<V>) {
      return <Combobox.Root {...props} />;
    }
    function Single(props: ComboboxRootSingleProps) {
      return <Combobox.Root {...props} />;
    }
    function Multiple(props: ComboboxRootMultipleProps) {
      return <Combobox.Root {...props} />;
    }
    function OptionWrapper<V extends string>(props: ComboboxOptionProps<V>) {
      return <Combobox.Option {...props} />;
    }
    function ChipWrapper<V extends string>(props: ComboboxChipProps<V>) {
      return <Combobox.Chip {...props} />;
    }
    void [Plain, Generic, Single, Multiple, OptionWrapper, ChipWrapper];
    expectTypeOf<ComponentProps<typeof Combobox.Root>>().toEqualTypeOf<ComboboxRootProps>();
    expectTypeOf<ComboboxRootProps>().toEqualTypeOf<ComboboxRootProps<string>>();
    expectTypeOf<ComponentProps<typeof Combobox.Option>>().toEqualTypeOf<ComboboxOptionProps>();
    expectTypeOf<ComponentProps<typeof Combobox.Chip>>().toEqualTypeOf<ComboboxChipProps>();
  });

  it("a state setter alone, and with a literal `defaultValue`, types the state exactly", () => {
    function Single() {
      const [, setValue] = useState<Fruit | null>(null);
      return (
        <>
          <Combobox.Root valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<Fruit | null>();
              return null;
            }}
          </Combobox.Root>
          <Combobox.Root defaultValue="apple" valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<Fruit | null>();
              return null;
            }}
          </Combobox.Root>
        </>
      );
    }
    void Single;
    function Multiple() {
      const [, setValue] = useState<Fruit[]>([]);
      return (
        <>
          <Combobox.Root multiple valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<readonly Fruit[]>();
              return null;
            }}
          </Combobox.Root>
          <Combobox.Root multiple defaultValue={["apple"]} valueChangeAction={setValue}>
            {(state) => {
              expectTypeOf(state.value).toEqualTypeOf<readonly Fruit[]>();
              return null;
            }}
          </Combobox.Root>
        </>
      );
    }
    void Multiple;
  });
});
