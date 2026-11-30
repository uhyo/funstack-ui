// #254 type probe: the signature pattern of conventions 9.4.1. No library import: the shapes
// are restated so that the file compiles alone. Run from a directory with @types/react:
//   tsc --noEmit --strict --jsx react-jsx --module nodenext --skipLibCheck types.tsx
// Passed with TypeScript 7.0.2, 5.9.3 and 5.4.5 (2026-11-30). Every `@ts-expect-error` is a
// claim of the design; an unused one fails the run.
import { useState } from "react";
import type { ComponentProps, ReactNode } from "react";

type ChangeAction<T, D = { readonly reason: string }> = (next: T, details: D) => unknown;
type InferredValue<V> = [V] extends [never] ? string : V;
type Vis = "public" | "team" | "private";
type Eq<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
declare const cond: boolean;
declare function save(next: Vis | null): Promise<void>;
declare function serverFn(next: Vis | null, details: { readonly reason: string }): Promise<void>;

// --- a scalar Root (RadioGroup: `null` in `next`) and one without `null` (Tabs)
interface RadioProps<V extends string = string> {
  value?: V | null;
  defaultValue?: V | null;
  valueChangeAction?: ChangeAction<V | null>;
  children?: ReactNode | ((state: { readonly value: V | null }) => ReactNode);
}
function Radio<V extends {} = string>(props: RadioProps<V & string>): ReactNode;
function Radio(props: RadioProps): ReactNode {
  return props.value;
}
interface TabsProps<V extends string = string> {
  value?: V | null;
  defaultValue?: V | null;
  valueChangeAction?: ChangeAction<V>;
}
declare function Tabs<V extends {} = string>(props: TabsProps<V & string>): ReactNode;

// --- an item
interface ItemProps<V extends string = string> {
  value: V;
  children?: ReactNode | ((state: { readonly value: V }) => ReactNode);
}
declare function Item<V extends {} = string>(props: ItemProps<V & string>): ReactNode;

// --- a Root whose props are a union (ToggleGroup)
interface Details<V extends string = string> {
  readonly reason: string;
  readonly added: readonly V[];
  readonly removed: readonly V[];
}
interface Multi<V extends string = string> {
  exclusive?: false;
  value?: readonly V[];
  defaultValue?: readonly V[];
  valueChangeAction?: ChangeAction<InferredValue<V>[], Details<InferredValue<V>>>;
  children?: ReactNode | ((state: { readonly value: readonly InferredValue<V>[] }) => ReactNode);
}
interface Excl<V extends string = string> {
  exclusive: true;
  value?: V | null;
  defaultValue?: V | null;
  valueChangeAction?: ChangeAction<V | null, Details<V>>;
}
type GroupProps<V extends string = string> = Multi<V> | Excl<V>;
declare function Group<V extends {} = string>(props: Excl<V & string>): ReactNode;
declare function Group<V extends {} = string>(props: Multi<V & string>): ReactNode;
declare function Group<V extends string = string>(props: GroupProps<V>): ReactNode;

// --- Combobox: `allowCustomValue` needs V = string
interface ComboSingle<V extends string = string> {
  multiple?: false;
  allowCustomValue?: boolean;
  value?: V | null;
  valueChangeAction?: ChangeAction<V | null>;
}
interface ComboMulti<V extends string = string> {
  multiple: true;
  allowCustomValue?: boolean;
  value?: readonly V[];
  defaultValue?: readonly V[];
  valueChangeAction?: ChangeAction<InferredValue<V>[], Details<InferredValue<V>>>;
}
type NoCustom<V> = string extends InferredValue<V> ? unknown : { allowCustomValue?: false };
declare function Combo<V extends {} = string>(props: ComboMulti<V & string> & NoCustom<V>): ReactNode;
declare function Combo<V extends {} = string>(props: ComboSingle<V & string> & NoCustom<V>): ReactNode;
declare function Combo<V extends string = string>(
  props: (ComboSingle<V> | ComboMulti<V>) & NoCustom<V>,
): ReactNode;

const NS = { Root: Radio, Item } as const;
export const defaults: [
  Eq<ComponentProps<typeof Radio>, RadioProps<string>>,
  Eq<ComponentProps<typeof Item>, ItemProps<string>>,
] = [true, true];
// An instantiation expression binds the type and is the same function at runtime.
const VisItem = NS.Item<Vis>;
const VisRoot = NS.Root<Vis>;

export function Scalar() {
  const [vis, setVis] = useState<Vis>("team");
  const [visOrNull, setVisOrNull] = useState<Vis | null>(null);
  const [text, setText] = useState("one");
  return (
    <>
      {/* a declared type is kept, without its null */}
      <Radio value={vis} valueChangeAction={(next) => void (next satisfies Vis | null)} />
      <Radio value={visOrNull} valueChangeAction={setVisOrNull} />
      <Radio defaultValue={vis} valueChangeAction={(next) => void (next satisfies Vis | null)} />
      {/* @ts-expect-error the null is real: a setter of a non-null state does not fit */}
      <Radio value={vis} valueChangeAction={setVis} />
      <Tabs value={vis} valueChangeAction={setVis} />
      <Tabs defaultValue="team" valueChangeAction={setVis} />
      {/* literals widen: comparing with another literal compiles */}
      <Radio defaultValue="team" valueChangeAction={(next) => next === "private"} />
      <Radio value={cond ? "a" : "b"} valueChangeAction={(next) => next === "c"} />
      <Radio value="one" valueChangeAction={(next) => next === "two"} />
      <Radio defaultValue={null} valueChangeAction={(next) => next === "two"} />
      <Radio value={undefined} valueChangeAction={(next) => next === "two"} />
      <Radio valueChangeAction={(next) => void (next satisfies string | null)} />
      <Radio value={text} valueChangeAction={(next) => next !== null && setText(next)} />
      {/* the action's parameter alone */}
      <Radio defaultValue="team" valueChangeAction={save} />
      <Radio defaultValue="team" valueChangeAction={serverFn} />
      <Radio defaultValue="team" valueChangeAction={(next: Vis | null) => save(next)} />
      {/* @ts-expect-error not a Vis */}
      <Radio defaultValue="teem" valueChangeAction={save} />
      {/* explicit */}
      <Radio<Vis> defaultValue="team" />
      {/* @ts-expect-error not a Vis */}
      <Radio<Vis> defaultValue="teem" />
      <VisRoot defaultValue="team" />
      {/* @ts-expect-error not a string */}
      <Radio value={1} />
      {/* function-form state */}
      <Radio value={vis}>{(state) => (state.value satisfies Vis | null)}</Radio>
      {/* items */}
      <Item value="anything" />
      <Item<Vis> value="team" />
      {/* @ts-expect-error not a Vis */}
      <Item<Vis> value="teem" />
      <VisItem value="team" />
      {/* @ts-expect-error not a Vis */}
      <VisItem value="teem" />
      <Item value={vis}>{(state) => (state.value satisfies Vis)}</Item>
    </>
  );
}

export function SetValued() {
  const [many, setMany] = useState<Vis[]>([]);
  const [frozen] = useState<readonly Vis[]>([]);
  const [one, setOne] = useState<Vis | null>(null);
  const [texts, setTexts] = useState<string[]>([]);
  return (
    <>
      <Group value={many} valueChangeAction={setMany} />
      <Group
        value={frozen}
        valueChangeAction={(next, details) => {
          next satisfies Vis[];
          details.added satisfies readonly Vis[];
        }}
      />
      <Group exclusive value={one} valueChangeAction={setOne} />
      <Group exclusive defaultValue="a" valueChangeAction={(next) => next === "b"} />
      <Group exclusive defaultValue={null} valueChangeAction={(next) => next === "b"} />
      {/* literals and the empty array are strings */}
      <Group defaultValue={["a"]} valueChangeAction={(next) => next.includes("b")} />
      <Group defaultValue={[]} valueChangeAction={(next) => next.includes("b")} />
      <Group value={[]}>{(state) => state.value.map((value) => value.toUpperCase())}</Group>
      <Group value={many.length > 0 ? many : []} valueChangeAction={setMany} />
      <Group value={texts} valueChangeAction={setTexts} />
      <Group<Vis> defaultValue={["team"]} />
      {/* @ts-expect-error not a Vis */}
      <Group<Vis> defaultValue={["teem"]} />
      {/* @ts-expect-error a single value needs `exclusive` */}
      <Group value={one} />
      {/* Combobox */}
      <Combo value={one} valueChangeAction={setOne} />
      <Combo allowCustomValue />
      <Combo allowCustomValue value={null} />
      <Combo allowCustomValue={cond} value="x" valueChangeAction={(next) => void (next satisfies string | null)} />
      <Combo multiple allowCustomValue defaultValue={[]} />
      <Combo multiple value={many} valueChangeAction={setMany} />
      <Combo<string> allowCustomValue />
      {/* @ts-expect-error free text is not a Vis */}
      <Combo allowCustomValue value={one} valueChangeAction={setOne} />
      {/* @ts-expect-error free text is not a Vis */}
      <Combo multiple allowCustomValue value={many} valueChangeAction={setMany} />
    </>
  );
}

// Wrappers written against the props types keep compiling.
export function PlainWrapper(props: GroupProps) {
  return <Group {...props} />;
}
export function GenericWrapper<V extends string>(props: GroupProps<V>) {
  return <Group {...props} />;
}
export function RadioWrapper(props: RadioProps) {
  return <Radio {...props} />;
}
export function GenericRadioWrapper<V extends string>(props: RadioProps<V>) {
  return <Radio {...props} />;
}
export function ComboWrapper(props: ComboSingle | ComboMulti) {
  return <Combo {...props} />;
}
