// Ships the platform attribute typings with this subpath (conventions 7.4). Type-only: the built
// JS has no import of it.
import "../internal/platform-attributes.js";
import { TreeEmpty, TreeGroup, TreeStatus } from "./tree-group.js";
import { TreeIndicator, TreeItem, TreeRow } from "./tree-item.js";
import { TreeLabel } from "./tree-label.js";
import { TreeList } from "./tree-list.js";
import { TreeRoot } from "./tree-root.js";

/**
 * A tree view (WAI-ARIA APG Tree View): `Root` (no DOM) > `Label`, `List`
 * (`div[role=tree][tabindex=0]`, the one Tab stop) > `Item` (`div[role=none]`) > `Row`
 * (`div[role=treeitem][tabindex=-1]`, real focus; `Indicator` inside), `Group`
 * (`div[role=group]`, the children of a branch, shown from the committed open state); `Status`
 * (a Suspense fallback) inside the List or a Group, `Empty` after the List. Opening is a
 * transition with optimistic Rows; `selectionMode` is `"none"` (default), `"single"` or
 * `"multiple"`.
 *
 * @see https://ui.funstack.work/components/tree
 */
export const Tree = {
  Root: TreeRoot,
  Label: TreeLabel,
  List: TreeList,
  Item: TreeItem,
  Row: TreeRow,
  Indicator: TreeIndicator,
  Group: TreeGroup,
  Status: TreeStatus,
  Empty: TreeEmpty,
} as const;

export type {
  TreeRootProps,
  TreeRootBaseProps,
  TreeRootNoneProps,
  TreeRootSingleProps,
  TreeRootMultipleProps,
  TreeRootState,
  TreeOpenChangeDetails,
  TreeValueChangeDetails,
  TreeMultipleValueChangeDetails,
} from "./tree-root.js";
export type { TreeLabelProps, TreeLabelState } from "./tree-label.js";
export type { TreeListProps, TreeListState } from "./tree-list.js";
export type {
  TreeItemProps,
  TreeItemState,
  TreeRowProps,
  TreeRowState,
  TreeIndicatorProps,
  TreeIndicatorState,
} from "./tree-item.js";
export type {
  TreeGroupProps,
  TreeGroupState,
  TreeStatusProps,
  TreeStatusState,
  TreeEmptyProps,
  TreeEmptyState,
} from "./tree-group.js";
