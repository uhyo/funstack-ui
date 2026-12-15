# #319 selectionMode rename step (dev/selmode)

- Discovery trick that found every call site: temporarily typed `multiple` as `never` in all three
  union members of both Roots, ran `tsc` in packages/ui, fixed each error, then restored. JSX
  overload errors point at the tag, so multi-line `multiple` lines needed the same pass.
- Deprecation warning is advice (`useDevAdvice`, console.warn); mount-switch stays error
  (`useMountFixed` on the resolved mode, message names `selectionMode`). Clarification recorded in
  CHANGELOG "the `multiple` deprecation warning is advice".
- Combobox overloads: multiple, deprecated-multiple, single, general. `ComboboxRootDeprecatedMultipleProps`
  is exported from combobox-root-types.ts only (not index). Listbox's is module-local.
- Docs pages, examples, playground and SKILL.md all use `selectionMode="multiple"`; remaining
  `multiple` on the two Roots is only in the alias rows (combobox-multiple.test.tsx,
  listbox.test.tsx, *.types.test.tsx) and the "Renamed" callouts.
