"use client";
import {
  addTransitionType,
  useCallback,
  startTransition,
  useId,
  useMemo,
  useOptimistic,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import { createActionDetails } from "../internal/action/action-details.js";
import { callAction } from "../internal/action/call-action.js";
import { useActionTrigger } from "../internal/action/use-action-trigger.js";
import { announce, canAnnounce } from "../internal/announce.js";
import {
  useCollectionRegistry,
  useRegistrySettled,
} from "../internal/collection/use-collection-registry.js";
import type { ServerContentSelectors } from "../internal/collection/use-collection-registry.js";
import { useCollectionStoreMirror } from "../internal/collection/use-collection-store.js";
import { useFocusRepair } from "../internal/collection/use-focus-repair.js";
import type { CollectionItem } from "../internal/collection/use-collection-registry.js";
import { defaultRemovedAnnouncement, tagText } from "../internal/tag-removal.js";
import { transitionTypes } from "../internal/transition-types.js";
import type {
  Action,
  ActionDetails,
  InferredValue,
  Rejectable,
  StateValue,
} from "../internal/types.js";
import { useLatest } from "../internal/use-latest.js";
import { usePartPresence } from "../internal/use-part-presence.js";
import { resolveStateValue } from "../internal/use-render.js";
import { TagGroupContext, TagGroupRemovingContext } from "./tag-group-context.js";
import type { TagGroupContextValue, TagGroupStoreState } from "./tag-group-context.js";

/** Details passed as the second argument of `TagGroup.Root`'s `removeAction`. */
export interface TagGroupRemoveDetails extends ActionDetails {}

/** State of `TagGroup.Root`, passed to the function form of `children` and to `announceRemoved`. */
export interface TagGroupRootState {
  /** The values whose removal is in flight (their Tags are hidden), in the order they were removed. */
  readonly removing: readonly string[];
  /** A `removeAction` dispatched through this Root is in flight. */
  readonly pending: boolean;
  /** The `disabled` prop. */
  readonly disabled: boolean;
}

/**
 * Props of `TagGroup.Root`.
 *
 * @see https://ui.funstack.work/components/tag-group
 */
export interface TagGroupRootProps<V extends string = string> {
  /**
   * Runs inside the Root's transition when the user removes a tag. `value` is the Tag's `value`.
   * The tag is hidden at once and stays hidden while the action runs; update your data inside
   * the action. Awaited; a rejection shows the tag again. May be a Server Function.
   */
  removeAction?: Action<[value: InferredValue<V>, details: TagGroupRemoveDetails & Rejectable]>;
  /**
   * The screen-reader announcement of a removal, made on the List when the user presses a
   * Remove. `labels` are the removed tags' texts (a Tag's `label`, else its text without the
   * Remove). `state` is the Root's state before this removal: `removing` does not list it yet.
   * `null` announces nothing.
   *
   * @defaultValue `` `${labels.join(", ")} removed` ``
   */
  announceRemoved?: (labels: readonly string[], state: TagGroupRootState) => string | null;
  /**
   * Every Remove is disabled; nothing dispatches.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /** The parts, or a function of the Root's state. */
  children?: StateValue<ReactNode, TagGroupRootState>;
}

/** A Tag's `<li>`, a child of the List (collection.md 17.9); there is no `Status` part. */
const TAG_SERVER_CONTENT: ServerContentSelectors = { item: ":scope > li", status: null };

const TYPES = transitionTypes("tag-group", "remove");
const NO_VALUES: readonly string[] = [];

/** A Remove that cannot take focus: natively disabled, or `aria-disabled` (a non-button render). */
function isDisabledControl(element: HTMLElement): boolean {
  return (
    (element as HTMLButtonElement).disabled === true ||
    element.getAttribute("aria-disabled") === "true"
  );
}

/**
 * Owns a TagGroup (design/components/tag-group.md): the registry of mounted Tags, the set of
 * values whose removal is in flight (`useOptimistic`: those Tags render nothing), `removeAction`
 * in the Root's transition, the removal announcement and the focus repair when a Tag that holds
 * focus goes (the next Tag's Remove, else the previous one's, else the List). The library holds
 * no list: the consumer renders the Tags from its own data. Renders no DOM.
 *
 * @see https://ui.funstack.work/components/tag-group
 */
export function TagGroupRoot<V extends {} = string>(
  props: TagGroupRootProps<V & string>,
): ReactNode;
export function TagGroupRoot<V extends string = string>(props: TagGroupRootProps<V>): ReactNode;
export function TagGroupRoot(props: TagGroupRootProps) {
  const { disabled = false, children } = props;
  const hasAction = props.removeAction !== undefined;

  const id = useId();
  const ids = useMemo(() => ({ label: `${id}-label`, empty: `${id}-empty` }), [id]);

  // --- Removing (tag-group.md 3) -------------------------------------------------------------

  const [removing, addRemoving] = useOptimistic(NO_VALUES, (prev, value: string) =>
    prev.includes(value) ? prev : [...prev, value],
  );
  /** Counts the removals that ended; moves only in their transitions. */
  const [epoch, setEpoch] = useState(0);
  const trigger = useActionTrigger();
  const pending = trigger.pending;

  // --- Registry and focus (collection.md 17.3, 17.5, 17.9) -----------------------------------

  const registry = useCollectionRegistry("TagGroup.Tag", "TagGroup.Root", "tags");
  const { settled, observeServerContent } = useRegistrySettled(registry, TAG_SERVER_CONTENT);
  const listRef = useRef<HTMLElement | null>(null);
  /** The mounted Removes by their Tag's value (the focus target), and as a set (the text skip). */
  const [removes] = useState(() => ({
    byValue: new Map<string, HTMLElement>(),
    elements: new Set<HTMLElement>(),
  }));
  const registerRemove = useCallback(
    (value: string, element: HTMLElement) => {
      removes.byValue.set(value, element);
      removes.elements.add(element);
      return () => {
        if (removes.byValue.get(value) === element) removes.byValue.delete(value);
        removes.elements.delete(element);
      };
    },
    [removes],
  );
  // The focus target of a surviving Tag is its enabled Remove (tag-group.md 5); a Tag without
  // one is not a destination. With none left, focus stays on the List.
  const targetOf = useCallback(
    (item: CollectionItem): HTMLElement | null => {
      const button = removes.byValue.get(item.value);
      if (button === undefined || !button.isConnected || !item.element.contains(button)) {
        return null;
      }
      return isDisabledControl(button) ? null : button;
    },
    [removes],
  );
  useFocusRepair({ registry, containerRef: listRef, targetOf, handOverOnRegister: false });

  const attachList = useCallback(
    (element: HTMLElement) => {
      listRef.current = element;
      const unobserve = observeServerContent(element);
      return () => {
        unobserve();
        if (listRef.current === element) listRef.current = null;
      };
    },
    [observeServerContent],
  );

  // The List names the Label only while one is mounted, assumed so until the first commit (the
  // server HTML carries the reference; conventions 1.1.1).
  const { present: hasLabel, register: registerLabel } = usePartPresence();
  const { present: hasEmpty, register: registerEmpty } = usePartPresence();
  // Until the registry has settled (the server HTML, the hydrating render, a Suspense boundary
  // in the List whose server HTML has not hydrated yet) the List is not empty (17.9).
  const empty = settled && registry.itemCount === 0;

  const state: TagGroupRootState = { removing, pending, disabled };

  // --- A press on a Remove (tag-group.md 3, 6) -----------------------------------------------

  const latest = useLatest({ props, state, removing, disabled, trigger });
  const remove = useCallback(
    (value: string, event: Event): void => {
      const { props: current, state: currentState, disabled: off } = latest.current;
      const action = current.removeAction as
        | ((value: string, details: TagGroupRemoveDetails & Rejectable) => unknown)
        | undefined;
      if (off || action === undefined) return;
      if (latest.current.removing.includes(value)) return;

      // 1. The label, read before the optimistic render unmounts the Tag, and the announcement.
      const list = listRef.current;
      if (list !== null && canAnnounce(list)) {
        const entry = registry.items.get(value);
        const text =
          entry === undefined
            ? ""
            : (entry.label ??
              tagText(entry.element, (element) => removes.elements.has(element as HTMLElement)));
        const compose = current.announceRemoved ?? defaultRemovedAnnouncement;
        const message = compose([text !== "" ? text : value], currentState);
        if (message !== null) announce(list, message);
      }

      // 2. The dispatch: hidden at once, the action awaited in the Root's transition.
      const details = createActionDetails(event, {}) as TagGroupRemoveDetails;
      latest.current.trigger.run(() => {
        for (const type of TYPES) addTransitionType(type);
        addRemoving(value);
        const result = callAction("TagGroup.Root", details, (d) => action(value, d));
        // The end of this removal, in the transition that ends it (resolved or rejected): the
        // epoch moves, so the Tags read the removing set of that render (`ended`).
        if (result === undefined) {
          setEpoch((e) => e + 1);
          return result;
        }
        return result.finally(() => startTransition(() => setEpoch((e) => e + 1)));
      });
    },
    [latest, registry.items, removes, addRemoving],
  );

  // Everything that changes after hydration, mirrored after each commit (collection.md 17.11).
  // The removing set as of the last removal that ended, provided in the transition that ended it
  // (`TagGroupRemovingContext`): a tag that comes back renders in that commit, inside its view
  // transition (tag-group.md 8). Keyed on the epoch alone, so it never changes on the urgent path.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  const ended = useMemo(() => ({ epoch, removing }), [epoch]);
  const store = useCollectionStoreMirror<TagGroupStoreState>({
    removing,
    epoch,
    pending,
    disabled,
    empty,
    hasLabel,
    hasEmpty,
    hasAction,
  });

  // Only values that never change (17.11 rule 1): the same object for the Root's lifetime.
  const context = useMemo<TagGroupContextValue>(
    () => ({
      ids,
      store,
      listRef,
      attachList,
      registerTag: registry.registerItem,
      registerRemove,
      registerLabel,
      registerEmpty,
      remove,
    }),
    [
      ids,
      store,
      attachList,
      registry.registerItem,
      registerRemove,
      registerLabel,
      registerEmpty,
      remove,
    ],
  );

  return (
    <TagGroupContext value={context}>
      <TagGroupRemovingContext value={ended}>
        {resolveStateValue(children, state)}
      </TagGroupRemovingContext>
    </TagGroupContext>
  );
}

TagGroupRoot.displayName = "TagGroupRoot";
