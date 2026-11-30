// #254 S1 probe: a state setter as the only inference site (conventions 9.4.1). Compile as types.tsx.
import { useState } from "react";
import type { ReactNode } from "react";
type ChangeAction<T, D = { readonly reason: string }> = (next: T, details: D) => unknown;
type InferredValue<V> = [V] extends [never] ? string : Exclude<V, (...args: never[]) => unknown>;
type Vis = "public" | "team" | "private";
declare const cond: boolean;
interface TabsProps<V extends string = string> {
  value?: V | null;
  defaultValue?: V | null;
  valueChangeAction?: ChangeAction<V>;
  children?: ReactNode | ((state: { readonly value: InferredValue<V> | null }) => ReactNode);
}
declare function Tabs<V extends {} = string>(props: TabsProps<V & string>): ReactNode;
interface RadioProps<V extends string = string> {
  value?: V | null;
  defaultValue?: V | null;
  valueChangeAction?: ChangeAction<V | null>;
  children?: ReactNode | ((state: { readonly value: InferredValue<V> | null }) => ReactNode);
}
declare function Radio<V extends {} = string>(props: RadioProps<V & string>): ReactNode;
type Eq<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
function eq<A>() { return <B,>(_: B, ok: Eq<A, B>) => ok; }
export function Cases() {
  const [tab, setTab] = useState<Vis>("team");
  const [n, setN] = useState<Vis | null>(null);
  return (
    <>
      <Tabs valueChangeAction={setTab}>{(s) => (eq<Vis | null>()(s.value, true), null)}</Tabs>
      <Tabs defaultValue="team" valueChangeAction={setTab}>{(s) => (eq<Vis | null>()(s.value, true), null)}</Tabs>
      {/* @ts-expect-error not a Vis */}
      <Tabs defaultValue="teem" valueChangeAction={setTab} />
      <Radio valueChangeAction={setN}>{(s) => (eq<Vis | null>()(s.value, true), null)}</Radio>
      <Radio defaultValue="team" valueChangeAction={setN}>{(s) => (eq<Vis | null>()(s.value, true), null)}</Radio>
      <Tabs value={tab} valueChangeAction={setTab}>{(s) => (eq<Vis | null>()(s.value, true), null)}</Tabs>
      <Tabs value={tab}>{(s) => (eq<Vis | null>()(s.value, true), null)}</Tabs>
      <Tabs defaultValue="team" valueChangeAction={(next) => next === "x"}>{(s) => (eq<string | null>()(s.value, true), null)}</Tabs>
      <Tabs value={cond ? "a" : "b"}>{(s) => (eq<string | null>()(s.value, true), null)}</Tabs>
      <Tabs defaultValue={null}>{(s) => (eq<string | null>()(s.value, true), null)}</Tabs>
      <Tabs>{(s) => (eq<string | null>()(s.value, true), null)}</Tabs>
      <Tabs<Vis> defaultValue="team">{(s) => (eq<Vis | null>()(s.value, true), null)}</Tabs>
    </>
  );
}
export function W(props: TabsProps) { return <Tabs {...props} />; }
export function W2<V extends string>(props: TabsProps<V>) { return <Tabs {...props} />; }
