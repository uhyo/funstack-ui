# #254: typed values (generic V on the nine value Roots)

Branch `dev/254`. Design: conventions 9.4.1, testing.md "Value types (type)", changelog entry
"2026-11-30, #254 and #255".

## What was done

- `InferredValue<V>` in `internal/types.ts`, exported from `types/index.ts` and the root entry.
- Props / state / set-valued details interfaces take `<V extends string = string>`; the public
  signature(s) are overloads in front of the unchanged implementation (JSDoc moved onto the
  first overload, which is what editors show). Union Roots (ToggleGroup, Accordion: exclusive,
  multiple, union; Combobox: multiple, single, union, each `& CustomValueGuard<V>`).
- `CustomValueGuard<V>` is a non-exported alias in `combobox-root.tsx`; the `.d.ts` keeps it as
  a local type (fine with `skipLibCheck: false`).
- Item parts: RadioGroup.Item, Menu.RadioItem, Select.Option, ToggleGroup.Item, Tabs.Tab,
  Tabs.Panel, Accordion.Item, Combobox.Option, Combobox.Chip, MultiSelect.Option,
  CheckboxGroup.Item, CheckboxGroup.Parent (`values`).
- Contexts, hooks, Select's shared-state aliases (`SelectTriggerState` …), Accordion
  Trigger/Panel, Tabs.Indicator stay `string`.

## Type tests

`<component>.types.test.tsx` per Root (accordion: `accordion-value.types.test.tsx` next to the
existing `accordion.types.test.tsx`). Generated from templates, then formatted: after oxfmt
re-wraps a long JSX line, a `@ts-expect-error` above `const x = (` no longer covers the JSX;
put it inside the parentheses.

Runtime note: the test bodies run under vitest, so no `declare const` (ReferenceError); use
`"x" as Union` constants.

## TypeScript versions

Repo: 7.0.2. Also ran 5.9.3 and 5.4.5 (`npm i typescript@x` in the scratchpad,
`tsc -p packages/ui/tsconfig.json`): no error in any of the new type tests or the nine
components; the only errors are DOM-lib gaps (Popover/Invoker typings) in unrelated files.

## Finding (not in the design's table)

`<Accordion.Root value={["a"]} defaultValue={[]}>` (a literal array plus an empty one) infers
`V = "a"`, so `next` is `"a"[]`: the literal is not widened when the other candidate is the
`never` of `[]`. Each prop alone gives `string`. The existing `accordion.types.test.tsx` row used
exactly this pair; split into two elements. Controlled `value` with `defaultValue` is not a
meaningful combination, so left as is.

## Review follow-up (review/254, design/254b)

- `InferredValue` also drops function members; single-valued Roots' function forms take
  `State<InferredValue<V>>`. Setter rows in every types test (they fail without the fix on the
  single-valued Roots and the `exclusive` variants).
- Hover check: scratchpad script on the TS 5.9 language service (`getQuickInfoAtPosition`). The
  state parameter is clean; the attribute hover and signature help show the raw `V`. The guard's
  JSDoc shows only when the call resolves, not on the `allowCustomValue` error itself (tried
  putting the guard first in the intersection: no change).
- Changelog entry "2026-11-30, #254: implementation notes" appended.
