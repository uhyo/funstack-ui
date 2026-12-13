// Ships the platform attribute typings with this subpath (conventions 7.4). Type-only: the built
// JS has no import of it.
import "../internal/platform-attributes.js";
import { TagGroupEmpty } from "./tag-group-empty.js";
import { TagGroupLabel } from "./tag-group-label.js";
import { TagGroupList } from "./tag-group-list.js";
import { TagGroupRoot } from "./tag-group-root.js";
import { TagGroupRemove, TagGroupTag } from "./tag-group-tag.js";

/**
 * A list of tags the app owns, each removable with its own button: `Root` (no DOM) > `Label`,
 * `List` (`<ul tabindex=-1>`) > `Tag` (`<li>`) > `Remove` (`<button>`, a Tab stop); `Empty` after
 * the List. A press on a Remove calls the Root's `removeAction(value, details)` in a transition;
 * the tag is hidden at once and comes back if the action rejects. Focus moves to the next tag's
 * Remove, and the removal is announced.
 *
 * @see https://ui.funstack.work/components/tag-group
 */
export const TagGroup = {
  Root: TagGroupRoot,
  Label: TagGroupLabel,
  List: TagGroupList,
  Tag: TagGroupTag,
  Remove: TagGroupRemove,
  Empty: TagGroupEmpty,
} as const;

export type {
  TagGroupRootProps,
  TagGroupRootState,
  TagGroupRemoveDetails,
} from "./tag-group-root.js";
export type { TagGroupLabelProps, TagGroupLabelState } from "./tag-group-label.js";
export type { TagGroupListProps, TagGroupListState } from "./tag-group-list.js";
export type {
  TagGroupTagProps,
  TagGroupTagState,
  TagGroupRemoveProps,
  TagGroupRemoveState,
} from "./tag-group-tag.js";
export type { TagGroupEmptyProps, TagGroupEmptyState } from "./tag-group-empty.js";
