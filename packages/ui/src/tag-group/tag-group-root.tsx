"use client";
import { addTransitionType, useCallback, useId, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createActionDetails } from "../internal/action/action-details.js";
import { callAction } from "../internal/action/call-action.js";
import { useActionTrigger } from "../internal/action/use-action-trigger.js";
import { useConnected } from "../internal/action/use-connected.js";
import { isThenable } from "../internal/action/is-thenable.js";
import { afterScope } from "../internal/action/action-scope.js";
import { isActionPending } from "../internal/action/pending-actions.js";
import { usePatches } from "../internal/action/use-patches.js";
import { useTurns } from "../internal/action/use-turns.js";
import { announce, canAnnounce } from "../internal/announce.js";
import {
  useCollectionRegistry,
  useRegistrySettled,
} from "../internal/collection/use-collection-registry.js";
import type { ServerContentSelectors } from "../internal/collection/use-collection-registry.js";
import {
  useCollectionStoreMirror,
  useSettled,
  useSettling,
} from "../internal/collection/use-collection-store.js";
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
import { TagGroupContext, TagGroupSnapshotContext } from "./tag-group-context.js";
import type {
  TagGroupContextValue,
  TagGroupSnapshot,
  TagGroupStoreState,
} from "./tag-group-context.js";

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
   * the action, with the updater form (`setTags((tags) => …)`): the call for a tag removed
   * meanwhile was made for the older list. Awaited; a rejection shows the tag again. May be a
   * Server Function.
   */
  removeAction?: Action<[value: InferredValue<V>, details: TagGroupRemoveDetails & Rejectable]>;
  /**
   * The screen-reader announcement of a removal, made on the List when the user presses a
   * Remove. `labels` are the removed tags' texts (a Tag's `label`, else its text without the
   * Remove). `state` is the Root's state after the press: `removing` lists the tag.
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

/** A removal in flight: one press, so that a tag that failed can be removed again. */
interface Removal {
  readonly value: string;
  /** Its action has settled. */
  over?: boolean;
  /** The app has rendered the Tag anew since the press: it took it away and put it back (Undo). */
  back?: boolean;
}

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

  /**
   * The removals that hide nothing any more, while React holds their patches for another action:
   * they failed, or the app has put the tag back.
   */
  const [ended, setEnded] = useState<readonly Removal[]>([]);
  const { patches, hold, release } = usePatches<Removal>();
  const removing = useMemo(
    () => [...new Set(patches.filter((p) => !ended.includes(p)).map(({ value }) => value))],
    [patches, ended],
  );
  const turns = useTurns("TagGroup.Root", "removeAction");
  const trigger = useActionTrigger({
    part: "TagGroup.Root",
    turns: { of: turns, keep: "all" },
    consumer: { prop: "removeAction", action: props.removeAction },
  });
  // The end of a removal moves the settled snapshot in its transition (collection.md 17.11).
  const { epoch, settleAfter } = useSettling();
  const { pending } = trigger;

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

  const latest = useLatest({ props, state, patches, removing, disabled, trigger, settleAfter });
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
        const message = compose([text !== "" ? text : value], {
          ...currentState,
          removing: [...currentState.removing, value],
          pending: true,
        });
        if (message !== null) announce(list, message);
      }

      // 2. The dispatch: hidden at once while the action is awaited, in the Root's transition. An
      // action called in the event that returns no promise (conventions 2.3) hides nothing: what
      // it did to the consumer's list is on screen already.
      const details = createActionDetails(event, {}) as TagGroupRemoveDetails;
      const removal: Removal = { value };
      latest.current.trigger.run(
        () => {
          const settling = latest.current.settleAfter(action, false)!;
          // A tag that comes back does so now, also while something else is pending (conventions 2.5
          // rule 7): then not with the end of the transition, which React would hold.
          const end = (comesBack: boolean): void => {
            removal.over = true;
            if (comesBack && isActionPending()) {
              afterScope(() => setEnded((prev) => [...prev, removal]));
            }
            release(removal);
          };
          const over = (): void => end(removal.back === true);
          const failed = (): void => end(true);
          let result: unknown;
          try {
            result = callAction("TagGroup.Root", details, (d) => settling(value, d));
          } catch (error) {
            failed();
            throw error;
          }
          if (isThenable(result)) result.then(over, failed);
          else over();
          return result;
        },
        undefined,
        () => {
          for (const type of TYPES) addTransitionType(type);
          hold(removal);
        },
      );
    },
    [latest, registry.items, removes, hold, release],
  );

  // After a success the tag stays hidden until the app's own update is there, which React may hold:
  // the library cannot see it coming. A Tag that mounts is a sign that it was there.
  const tagMounted = useCallback(
    (value: string): void => {
      const returned = latest.current.patches.filter((removal) => removal.value === value);
      for (const removal of returned) removal.back = true;
      const over = returned.filter((removal) => removal.over === true);
      if (over.length > 0) setEnded((prev) => [...prev, ...over]);
    },
    [latest],
  );

  // The item state in the store, and its settled copy in context (collection.md 17.11 rule 1);
  // both mirrored in the store after each commit, with the registry facts.
  const snapshot = useMemo<TagGroupSnapshot>(
    () => ({ removing, pending, disabled }),
    [removing, pending, disabled],
  );
  const facts = useMemo(() => ({ disabled }), [disabled]);
  const settledSnapshot = useSettled(snapshot, epoch, facts);
  const store = useCollectionStoreMirror<TagGroupStoreState>({
    snapshot,
    base: settledSnapshot,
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
      tagMounted,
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
      tagMounted,
    ],
  );

  return (
    <TagGroupContext value={context}>
      <TagGroupSnapshotContext value={settledSnapshot}>
        {resolveStateValue(children, state)}
      </TagGroupSnapshotContext>
    </TagGroupContext>
  );
}

TagGroupRoot.displayName = "TagGroupRoot";
