// Ships the platform attribute typings with this subpath (conventions 7.4). Type-only: the built
// JS has no import of it.
import "../internal/platform-attributes.js";
import { ListboxEmpty, ListboxGroup, ListboxGroupLabel, ListboxStatus } from "./listbox-group.js";
import { ListboxLabel } from "./listbox-label.js";
import { ListboxList } from "./listbox-list.js";
import { ListboxOption } from "./listbox-option.js";
import { ListboxRoot } from "./listbox-root.js";

/**
 * An inline listbox (WAI-ARIA APG Listbox) that is always visible in the page: `Root` (no DOM,
 * or hidden inputs with `name`) > `Label`, `List` (`div[role=listbox][tabindex=0]`, the one Tab
 * stop) > `Option` (`div[role=option][tabindex=-1]`, real focus), `Group` > `GroupLabel`;
 * `Status` (a Suspense fallback) inside the List, `Empty` after it. Single selection by default, or
 * `selectionMode="multiple"` with toggles and Shift / Ctrl+A ranges; every change is a transition with an
 * optimistic selection and `data-pending` on the option.
 *
 * @see https://ui.funstack.work/components/listbox
 */
export const Listbox = {
  Root: ListboxRoot,
  Label: ListboxLabel,
  List: ListboxList,
  Option: ListboxOption,
  Group: ListboxGroup,
  GroupLabel: ListboxGroupLabel,
  Empty: ListboxEmpty,
  Status: ListboxStatus,
} as const;

export type {
  ListboxRootProps,
  ListboxRootSingleProps,
  ListboxRootMultipleProps,
  ListboxRootCommonProps,
  ListboxRootState,
  ListboxValueChangeDetails,
  ListboxMultipleValueChangeDetails,
} from "./listbox-root.js";
export type { ListboxLabelProps, ListboxLabelState } from "./listbox-label.js";
export type { ListboxListProps, ListboxListState } from "./listbox-list.js";
export type { ListboxOptionProps, ListboxOptionState } from "./listbox-option.js";
export type {
  ListboxGroupProps,
  ListboxGroupState,
  ListboxGroupLabelProps,
  ListboxGroupLabelState,
  ListboxEmptyProps,
  ListboxEmptyState,
  ListboxStatusProps,
  ListboxStatusState,
} from "./listbox-group.js";
