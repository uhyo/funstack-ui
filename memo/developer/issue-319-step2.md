# #319 step 2: Combobox / MultiSelect on the collection base (dev/319b)

Worktree /home/uhyo/repos/funstack-ui-319b, branch dev/319b (push branch only).

## Decisions
- Virtual options keep one layout effect keyed on [value, label, disabled] (re-register), as
  before: the label cache must relearn on label change; no focus to keep. Listbox keeps the
  in-place update.
- useRegistrySettled split out: setCommitted on mount would add a Root render to
  Combobox/MultiSelect. Listbox calls it right after the registry (same effect order).
- Duplicate warning noun param ("options") keeps the combobox test's "two options have the value".
- navigateList page-prev from -1: length - 10 (MultiSelect's old behaviour).
- use-listbox-popup stays flat: pendingEdgeRef typed `{ current: unknown }`.

## Bench (dev React, 2,000 options, vitest browser, scratchpad zz-bench)
- First wall-clock numbers without completion waits were misleading (deferred work bleeds into
  the next step; MultiSelect "open" measured before mount). With waits: equal within noise.
- Deterministic: compareDocumentPosition per keystroke 1999 -> 0; arrows 3998 -> 1999; Root
  renders identical; Option renders equal within window noise.
