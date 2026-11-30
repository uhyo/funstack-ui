# Review: #254 generic value types (`dev/254`, 39090c92 + 33ff1978)

Reviewed against conventions 9.4.1, testing.md "Value types (type)", the nine component type
blocks and the CHANGELOG entry "2026-11-30, #254 and #255". Probes in a scratch consumer that
installs the packed tarball (`npm pack --ignore-scripts`), `skipLibCheck: false`, every package
entry point imported, checked with TypeScript 5.4.5, 5.9.3 and 7.0.2.

**Verdict: acceptable with minor fixes.** No blocking finding. One should-fix is a false claim in
the design's inference table (and the docs that copy it), the other is docs for the new error the
change predicts.

## Should fix

### S1. A state setter alone does not give "the parameter's type" on a single-valued Root

Conventions 9.4.1's inference table (row 3), the docs' "Typed values" table
(`packages/docs/src/pages/ActionPropsPage.tsx`) and skill item 23's spirit say a state setter alone
fixes `V` to the parameter's type. The parameter of `Dispatch<SetStateAction<T>>` is
`SetStateAction<T>`, so `V` is inferred as that, and `V & string` keeps the function member:

```tsx
const [tab, setTab] = useState<Vis>("team");
<Tabs.Root valueChangeAction={setTab}>
  {(s) => { const v: Vis | null = s.value; ... }}   // error (TS 5.9 and 7)
</Tabs.Root>
// s.value: (SetStateAction<Vis> & string) | null
//        = Vis | (((prevState: Vis) => Vis) & string) | null
```

Same with a literal `defaultValue` (`<Tabs.Root defaultValue="team" valueChangeAction={setTab}>`,
`<Select.Root defaultValue="team" valueChangeAction={setTab}>`), on `Menu.RadioGroup`, RadioGroup,
`exclusive` ToggleGroup / Accordion (state `value: readonly (Vis | (fn & string))[]`) and single
Combobox. The editor hover shows the junk type. A `defaultValue="teem"` is still caught. Set-valued
Roots are fine (inferring into `V[]` ignores the function member), and so is any Root given
`value` of the declared type (the existing test rows all pass `value`, so nothing covers the
setter alone).

Fix: either a type-level fix (architect; note `Extract<V, string>` in the props position stops
literal widening, as 9.4.1 already found, I re-checked) or amend the row to "a state setter
together with `value`" and say what to write without `value` (`<Tabs.Root<Vis>>`). In both
cases add a test row for the setter alone. Design amendment plus CHANGELOG entry, docs table,
skill wording if it changes.

### S2. The predicted new error reads badly; the docs should show it and the fix

The CHANGELOG's "Breaking" bullet predicts a setter of a non-null state on RadioGroup (and
`exclusive`, Combobox) becomes a type error. It does, but the first error is on `value`, with a
`V` TypeScript picked from the union's last member:

```
<RadioGroup.Root value={tab} valueChangeAction={setTab} />   // tab: Vis
error TS2322: Type 'Vis' is not assignable to type '"private" | null | undefined'.
error TS2322: Type 'Dispatch<SetStateAction<Vis>>' is not assignable to type
  'ChangeAction<"private" | null, RadioGroupValueChangeDetails>'. ... Type 'null' is not
  assignable to type 'SetStateAction<Vis>'.
```

(TS 5.9 and 7 alike.) The second message is the real one. The "Typed values" bullet on `null`
(`ActionPropsPage.tsx`) says this is a type error but not what to write instead: add the
fix (`(next) => { if (next !== null) setTab(next); }`, or a nullable state) and say the error can
show up on `value` first. Same for the release note.

## Nits

- N1. `allowCustomValue` beside a narrowed value reports only "Type 'true' is not assignable to type
  'false'" (TS 7: "The last overload gave the following error"). Nothing says why. A JSDoc on the
  guard's property (`{ /** Free text is not a V: needs V = string (conventions 9.4.1). */
  allowCustomValue?: false }`) would at least show up when the prop is hovered.
  `combobox-root.tsx`, `CustomValueGuard`.
- N2. `value={1}` now reports "Type 'number' is not assignable to type 'null | undefined'"
  (`V & string` is `never`); before, it said `string`. Built into the `V & string` design; it
  doesn't need a code change. Mention it only if the docs gain a "reading the errors" note (S2).
- N3. TypeScript 5.x: `<Combobox.Root multiple value={many} allowCustomValue />` compiles, and with
  an unannotated action `next` is `string[]` (the last overload widens `V` to `string`). That is sound
  and matches the design's "a narrowed `value` **and** action". TypeScript 7 rejects all forms.
  The docs' wording ("next to a narrower value and action") is accurate. No change needed.
  Recorded so nobody files it as a bug.
- N4. `packages/docs/src/pages/AccordionPage.tsx:100` (`exclusive` row) still says "string | null
  when exclusive, string[] otherwise": now `V | null` / `V[]`.
- N5. The release note for the "Breaking" bullet (task 5) isn't tracked in
  `memo/developer/issue-254.md`; flag it to the PO for the next release.
- N6. The developer's edge case `value={["a"]} defaultValue={[]}` infers `V = "a"`. I accept it:
  controlled plus default is not a meaningful pair, and each alone, as well as
  `value={cond ? ["a"] : []}` / `defaultValue={cond ? [] : ["bold"]}`, gives `string` (checked).
  No design rule is needed; one clause in the merge's changelog entry is enough. Splitting the
  old `accordion.types.test.tsx` row is fine.

## Verified

- **Runtime:** the built `dist` of the branch and master differ in 21 `.mjs` files, and in every one
  the only change is a removed JSDoc block (the comment moved onto the overload). I diffed with
  comment lines filtered out and nothing remained. Contexts and hooks are unchanged.
- **`.d.ts`:** compiles with `skipLibCheck: false` on TS 5.4.5, 5.9.3 and 7.0.2.
  `CustomValueGuard` stays local (the d.ts ends in `export {}`; importing it fails), and
  `declare namespace ComboboxRoot { var displayName }` between the overloads is accepted. The
  return type changes from `JSX.Element` to `ReactNode`, as `Slider.Root` already has.
- **Hover** (language service): `next` is `"team" | "public" | "private" | null` for a declared
  union and `string | null` for `defaultValue="team"`; details show
  `ToggleGroupValueChangeDetails<"team" | ...> & Rejectable`.
- **Overloads:** TS 7 reports against the last overload, and its messages are readable. A single
  value without `exclusive` says "Property 'exclusive' is missing", a good hint. TS 5.9 lists all
  three overloads for mode mistakes, but the last entry is the useful one.
- **Wrappers:** `ComponentProps<typeof X>` equals the unparameterised props type for
  ToggleGroup.Root, Accordion.Root, Combobox.Root and RadioGroup.Item. A wrapper typed with
  `RadioGroupRootProps`, `<V>` generic wrappers (RadioGroup, ToggleGroup with `Omit`,
  ComboboxRootSingleProps, TabsTabProps) and a wrapper that forwards `value` / action separately
  all compile.
- **`CustomValueGuard`** accepts: no value, `string`, `string | null` with a `string | null`
  Server Function, `defaultValue={null}` / `"x"` / `cond ? "a" : "b"`, `<Combobox.Root<string>>`,
  `multiple` with nothing, `[]`, `["a"]` or `string[]`, `allowCustomValue={false}` with a
  narrowed value, and `"a" | "b" | (string & {})`. It rejects a narrowed value, single or
  multiple (TS 7; TS 5 see N3), and `<Combobox.Root<Vis> allowCustomValue>`.
- **Type tests fail without the generics:** a non-generic `RadioGroupRoot` gives 9 errors.
  `V extends string` on RadioGroupRoot (literal narrowing) gives 4. `CustomValueGuard = unknown`
  gives 3. `InferredValue<V> = V` gives errors in 7 files. A non-generic `TabsPanel` breaks the
  item rows. Dropping ToggleGroup's two variant overloads gives 5.
- **Docs:** the props tables of the nine pages match the declarations (apart from N4). The "Typed
  values" table matches 9.4.1 (apart from S1). Skill item 23 is accurate. The examples have no
  remaining casts.
