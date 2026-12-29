"use client";
import { use, useCallback, useId, useMemo, useRef } from "react";
import type { ReactNode, RefObject } from "react";
import { createActionDetails } from "../internal/action/action-details.js";
import {
  intendedValue,
  useControllableAction,
} from "../internal/action/use-controllable-action.js";
import { useMultipleSelection } from "../internal/action/use-multiple-selection.js";
import { anchorAt, rangeGesture, selectAllPatch } from "../internal/collection/range-selection.js";
import type { RangeAnchor } from "../internal/collection/range-selection.js";
import {
  useCollectionRegistry,
  useRegistrySettled,
} from "../internal/collection/use-collection-registry.js";
import {
  useCollectionStoreMirror,
  useSettled,
  useSettling,
} from "../internal/collection/use-collection-store.js";
import { useRealFocus } from "../internal/collection/use-real-focus.js";
import { FieldContext } from "../internal/form/field-context.js";
import { HiddenValues } from "../internal/form/hidden-values.js";
import { resolveFieldDefaults, useFieldValueChange } from "../internal/form/use-field-control.js";
import { useFormReset, useResetTarget } from "../internal/form/use-form-reset.js";
import { useNextValidity } from "../internal/form/use-next-validity.js";
import { setEntries } from "../internal/form/validity.js";
import { createTypeaheadBuffer } from "../internal/typeahead.js";
import type {
  ActionDetails,
  ChangeAction,
  ChangeReason,
  InferredValue,
  Orientation,
  StateValue,
} from "../internal/types.js";
import { useLatest } from "../internal/use-latest.js";
import { useDevAdvice } from "../internal/use-dev-warning.js";
import { useMountFixed } from "../internal/use-mount-fixed.js";
import { usePartPresence } from "../internal/use-part-presence.js";
import { resolveStateValue } from "../internal/use-render.js";
import { applyPatch, toSet } from "../internal/value-set.js";
import type { SetPatch } from "../internal/value-set.js";
import { ListboxContext, ListboxSnapshotContext } from "./listbox-context.js";
import type { ListboxContextValue, ListboxSnapshot, ListboxStoreState } from "./listbox-context.js";
import { createListboxKeyDown } from "./listbox-keyboard.js";

const isDev = process.env.NODE_ENV !== "production";

/** Details passed as the second argument of `Listbox.Root`'s `valueChangeAction`. */
export interface ListboxValueChangeDetails extends ActionDetails {
  /**
   * The control would be valid holding this value: `required` ("a value is selected") and,
   * inside a Field, `validate` for the next selection. Information only: the change is
   * dispatched either way (conventions 2.2).
   */
  readonly valid: boolean;
  /**
   * `"activate"`: a pick, a range gesture or select-all (`details.event` is the `keydown` or
   * `click`).
   * `"platform"`: a form reset (`details.event` is the `reset` event).
   */
  readonly reason: ChangeReason;
}

/** Details passed as the second argument of `Listbox.Root selectionMode="multiple"`'s `valueChangeAction`. */
export interface ListboxMultipleValueChangeDetails<
  V extends string = string,
> extends ListboxValueChangeDetails {
  /** Values this dispatch added: one for a toggle, in document order for a range or select-all. */
  readonly added: readonly V[];
  /** Values this dispatch removed, in value order. */
  readonly removed: readonly V[];
}

/** State of `Listbox.Root`, passed to the function form of `children`. */
export interface ListboxRootState<Value> {
  /** Optimistic selection. Content rendered from it must not suspend. */
  readonly value: Value;
  /** A `valueChangeAction` dispatched through this Root is in flight. */
  readonly pending: boolean;
  /** The `disabled` prop, or the enclosing Field's. */
  readonly disabled: boolean;
  /** The `readOnly` prop, or the enclosing Field's. */
  readonly readOnly: boolean;
}

/** The props of `Listbox.Root` in both modes. */
export interface ListboxRootCommonProps {
  /**
   * The arrow keys follow it; rendered as `aria-orientation` and `data-orientation` on the List.
   *
   * @defaultValue `"vertical"`
   */
  orientation?: Orientation;
  /**
   * Wrap from the last option to the first and back with the arrow keys.
   *
   * @defaultValue `false`
   */
  loop?: boolean;
  /**
   * Form participation: hidden inputs with this name, one per selected value (single: one input,
   * nothing posted while the value is `null`).
   */
  name?: string;
  /** The `form` attribute of the hidden inputs and of the validity element. */
  form?: string;
  /**
   * A value must be selected for the form to submit: a visually hidden validity element after
   * the List is `required` while the optimistic selection is empty, and the List carries
   * `aria-required`.
   *
   * @defaultValue `false`
   */
  required?: boolean;
  /**
   * Nothing dispatches; the options stay reachable with the keys (the List keeps its Tab stop)
   * and the hidden inputs are disabled, so the value is not submitted.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /**
   * Nothing dispatches; focus and the move keys work and the value is still submitted
   * (conventions 3.6.1).
   *
   * @defaultValue `false`
   */
  readOnly?: boolean;
}

/**
 * Props of `Listbox.Root` with a single selection (the default): `value` is `string | null`.
 *
 * @see https://ui.funstack.work/components/listbox
 */
export interface ListboxRootSingleProps<V extends string = string> extends ListboxRootCommonProps {
  /**
   * One value (the default). `"multiple"` switches to a list of values (see
   * `ListboxRootMultipleProps`). Fixed at mount.
   *
   * @defaultValue `"single"`
   */
  selectionMode?: "single";
  /** @deprecated Use `selectionMode`. Removed before 1.0. */
  multiple?: false;
  /** Controlled selection. `null`: nothing selected. `undefined`: uncontrolled. */
  value?: V | null;
  /**
   * Initial selection in uncontrolled mode; also the form-reset target (the latest value).
   *
   * @defaultValue `null`
   */
  defaultValue?: V | null;
  /**
   * Runs inside the Root's transition when the user picks an option that is not selected, or
   * the form resets. Awaited; a rejection rolls the selection back. May be a Server Function.
   */
  valueChangeAction?: ChangeAction<InferredValue<V> | null, ListboxValueChangeDetails>;
  /** The parts, or a function of the Root's state. */
  children?: StateValue<ReactNode, ListboxRootState<InferredValue<V> | null>>;
}

/**
 * Props of `Listbox.Root selectionMode="multiple"`: the selection is a list of values in pick order. A click,
 * Space or Enter toggles an option; Shift+arrow, Shift+click, Shift+Space and Ctrl+A / Meta+A
 * extend.
 *
 * @see https://ui.funstack.work/components/listbox
 */
export interface ListboxRootMultipleProps<
  V extends string = string,
> extends ListboxRootCommonProps {
  /** The selection is a list of values. Fixed at mount. */
  selectionMode: "multiple";
  /** @deprecated Use `selectionMode="multiple"`. Removed before 1.0. */
  multiple?: true;
  /** Controlled selection. `[]`: nothing selected. `undefined`: uncontrolled. Duplicates are ignored. */
  value?: readonly V[];
  /**
   * Initial selection in uncontrolled mode; also the form-reset target (the latest value).
   *
   * @defaultValue `[]`
   */
  defaultValue?: readonly V[];
  /**
   * Runs inside the Root's transition for every change of the selection. `next` is the whole
   * intended selection as a fresh array; `details.added` / `details.removed` say what this
   * dispatch changed. Awaited; a rejection rolls this change back and nothing else. May be a
   * Server Function. Persist the diff, not `next`: `next` can contain an earlier change that
   * fails later.
   */
  valueChangeAction?: ChangeAction<
    InferredValue<V>[],
    ListboxMultipleValueChangeDetails<InferredValue<V>>
  >;
  /** The parts, or a function of the Root's state. */
  children?: StateValue<ReactNode, ListboxRootState<readonly InferredValue<V>[]>>;
}

/**
 * The deprecated spelling of the multiple variant, `<Listbox.Root multiple>` (listbox.md 3):
 * `multiple: true` required, `selectionMode` optional. Kept through the beta so existing code
 * compiles (editors strike `multiple` through); not exported under a name of its own.
 */
type ListboxRootDeprecatedMultipleProps<V extends string = string> = Omit<
  ListboxRootMultipleProps<V>,
  "selectionMode" | "multiple"
> & {
  selectionMode?: "multiple";
  /** @deprecated Use `selectionMode="multiple"`. Removed before 1.0. */
  multiple: true;
};

/**
 * Props of `Listbox.Root`, discriminated on `selectionMode`.
 *
 * @see https://ui.funstack.work/components/listbox
 */
export type ListboxRootProps<V extends string = string> =
  | ListboxRootSingleProps<V>
  | ListboxRootMultipleProps<V>
  | ListboxRootDeprecatedMultipleProps<V>;

/** Both modes' props as the implementation reads them. */
type InternalProps = ListboxRootCommonProps & {
  selectionMode?: "single" | "multiple";
  /** Deprecated alias of `selectionMode="multiple"` (listbox.md 3). */
  multiple?: boolean;
  value?: string | null | readonly string[];
  defaultValue?: string | null | readonly string[];
  valueChangeAction?: (next: never, details: never) => unknown;
  children?: StateValue<ReactNode, ListboxRootState<never>>;
};

/** The focused element of the event's document. */
function activeElementOf(event: Event): Element | null {
  const target = event.target;
  return target instanceof Node ? (target.ownerDocument?.activeElement ?? null) : null;
}

const SINGLE_TYPES = ["fsui-listbox", "fsui-listbox-select"] as const;
const NO_VALUES: readonly string[] = [];

/**
 * Owns an inline listbox (design/components/listbox.md, design/collection.md): the selection (a
 * transition with `useOptimistic`; in multiple mode a set in pick order under the shared
 * set-valued rules), the item registry, the real-focus strategy (the focused option is the
 * active one; nothing about it is React state), the range anchor and the form-reset listener.
 * Renders no DOM, except the hidden inputs when `name` is given.
 *
 * @see https://ui.funstack.work/components/listbox
 */
export function ListboxRoot<V extends {} = string>(
  props: ListboxRootMultipleProps<V & string>,
): ReactNode;
export function ListboxRoot<V extends {} = string>(
  props: ListboxRootDeprecatedMultipleProps<V & string>,
): ReactNode;
export function ListboxRoot<V extends {} = string>(
  props: ListboxRootSingleProps<V & string>,
): ReactNode;
export function ListboxRoot<V extends string = string>(props: ListboxRootProps<V>): ReactNode;
export function ListboxRoot(publicProps: ListboxRootProps) {
  const props = publicProps as InternalProps;
  const { orientation = "vertical", loop = false, form, children } = props;
  // `multiple` is the deprecated alias; `selectionMode` wins when both are given (listbox.md 3).
  const multiple = useMountFixed(
    (props.selectionMode ?? (props.multiple === true ? "multiple" : "single")) === "multiple",
    isDev &&
      "Listbox.Root: `selectionMode` changed after mount. It selects the value type and is read " +
        "once; render a new Root (a different `key`) to switch modes.",
  );
  useDevAdvice(
    props.multiple !== undefined,
    isDev && 'Listbox.Root: "multiple" is deprecated. Use selectionMode="multiple".',
  );

  // Inside a Field.Root (listbox.md 7): `name`, `disabled`, `required` and `readOnly` default
  // from the Field; the List is the Field's control.
  const field = use(FieldContext);
  const { name, disabled, required, readOnly } = resolveFieldDefaults(field, {
    name: props.name,
    disabled: props.disabled ?? false,
    required: props.required ?? false,
    readOnly: props.readOnly ?? false,
  });

  const id = useId();
  const ids = useMemo(
    () => ({
      label: `${id}-label`,
      list: `${id}-list`,
      empty: `${id}-empty`,
      optionPrefix: `${id}-option-`,
    }),
    [id],
  );

  const hiddenRef = useRef<HTMLInputElement | null>(null);
  const validityRef = useRef<HTMLSelectElement | null>(null);

  // --- Selection (collection.md 17.6) --------------------------------------------------------

  // `details.valid` (field-form.md 7.5): the same predicate as the validity element's `required`
  // (listbox-list.tsx); the patch is what the hidden inputs will submit.
  const nextValidity = useNextValidity();
  const validity = (): ((next: readonly string[]) => boolean) => {
    const check = nextValidity.now();
    return (next) =>
      check(
        !(required && !readOnly && !disabled && next.length === 0),
        setEntries(name, next, disabled),
      );
  };

  const singleValue = multiple ? undefined : (props.value as string | null | undefined);
  const singleDefault = multiple ? undefined : (props.defaultValue as string | null | undefined);
  // The end of a value action moves the settled snapshot in its transition (collection.md 17.11).
  const { epoch, settleAfter } = useSettling();
  const single = useControllableAction<string | null, ListboxValueChangeDetails>({
    controlled: singleValue,
    defaultValue: singleDefault,
    initialValue: null,
    action: multiple
      ? undefined
      : settleAfter(
          props.valueChangeAction as ChangeAction<string | null, ListboxValueChangeDetails>,
          singleValue !== undefined,
        ),
    consumer: {
      prop: "valueChangeAction",
      action: multiple ? undefined : props.valueChangeAction,
    },
    transitionTypes: () => SINGLE_TYPES,
    warn: { component: "Listbox.Root", prop: "value" },
    log: { component: "Listbox", state: "value" },
  });

  const multi = useMultipleSelection<Record<never, never>>({
    component: "listbox",
    part: "Listbox.Root",
    log: { component: "Listbox" },
    enabled: multiple,
    value: multiple ? (props.value as readonly string[] | undefined) : undefined,
    defaultValue: multiple ? (props.defaultValue as readonly string[] | undefined) : undefined,
    valueChangeAction: multiple
      ? settleAfter(
          props.valueChangeAction as Parameters<
            typeof useMultipleSelection
          >[0]["valueChangeAction"],
          props.value !== undefined,
        )
      : undefined,
    consumerAction: { given: props.valueChangeAction },
    resetFields: {},
    validity: () => {
      const valid = validity();
      return (next) => valid([...next]);
    },
  });

  const singleList = useMemo(
    () => (single.optimistic === null ? NO_VALUES : [single.optimistic]),
    [single.optimistic],
  );
  const values = multiple ? multi.values : singleList;
  const pending = multiple ? multi.pending : single.pending;
  // The selections as sets for the store (collection.md 17.11): Options select their own answer.
  const singleSelected = useMemo(() => toSet(single.optimistic), [single.optimistic]);
  const singleCommitted = useMemo(() => toSet(single.committed), [single.committed]);
  const selected = multiple ? multi.optimistic : singleSelected;
  const committed = multiple ? multi.committed : singleCommitted;

  const isSelected = (v: string): boolean => selected.has(v);
  // The entry item (17.4 rule 3) reads the selection when focus arrives.
  const isSelectedRef = useLatest(isSelected);

  /** The next change of the optimistic selection comes from the user (a dispatch). */
  const userEdit = useRef(false);
  // Inside a Field: React writes the hidden inputs with no `input` / `change` event, so the
  // Field is told after the commit (a user's pick dismisses a shown server error like typing).
  useFieldValueChange(
    values,
    () => {
      const edit = userEdit.current;
      userEdit.current = false;
      return edit;
    },
    true,
  );

  // --- Registry and focus (collection.md 17.3, 17.4, 17.5) -----------------------------------

  const registry = useCollectionRegistry("Listbox.Option", "Listbox");
  const { settled, observeServerContent } = useRegistrySettled(registry);
  const focus = useRealFocus({ registry, isSelected: isSelectedRef });
  // The List names the Label only while one is mounted, assumed so until the first commit (the
  // server HTML carries the reference; conventions 1.1.1).
  const { present: hasLabel, register: registerLabel } = usePartPresence();
  // While it renders, the Empty after the List describes the List (listbox.md 6).
  const { present: hasEmpty, register: registerEmpty } = usePartPresence();
  // A Status inside the List is a Suspense fallback: the options are loading (17.8). Until the
  // registry has settled (the server HTML, the hydrating render, and a Suspense boundary in the
  // List whose server HTML has not hydrated yet) the counts are not known: the List is
  // busy and not empty (17.9), so a server-rendered fallback is busy and no Empty shows under
  // server-rendered options.
  const loading = !settled || registry.statusCount > 0;
  const empty = settled && registry.itemCount === 0 && registry.statusCount === 0;

  // --- Form: hidden inputs, reset (listbox.md 7) ---------------------------------------------

  // Reset targets (conventions 3.8 rule 6): uncontrolled, the latest `defaultValue`; controlled,
  // the mount-time `value`.
  const resetTarget = useResetTarget(props.value, props.defaultValue);
  const formElement = useMemo<RefObject<Element | null>>(
    () => ({
      get current() {
        // With neither `name` nor `required` the List is the element: its form owner is the
        // nearest form ancestor (`useFormOwnerEvent`).
        return hiddenRef.current ?? validityRef.current ?? focus.containerRef.current;
      },
      set current(_ignored) {},
    }),
    [focus.containerRef],
  );
  useFormReset(formElement, (event) => {
    if (multiple) {
      multi.reset(toSet((resetTarget as readonly string[] | undefined) ?? []), event);
      return;
    }
    const target = (resetTarget as string | null | undefined) ?? null;
    const from = intendedValue(single.latestInFlight, single.optimistic);
    if (target === from && single.latestInFlight() === null) return;
    single.dispatch(
      target,
      createActionDetails(event, {
        reason: "platform" as const,
        valid: validity()(target === null ? [] : [target]),
      }),
    );
  });

  // --- Picks and ranges (listbox.md 4, collection.md 17.6) -----------------------------------

  /** The range anchor and base (17.6 rule 5). Urgent, never rendered. */
  const anchor = useRef<RangeAnchor | null>(null);
  /** The option that had focus when a Shift+press started, for its click. */
  const pressFocus = useRef<string | null>(null);
  const editable = !disabled && !readOnly;

  const changeMultiple = (patch: SetPatch, event: Event): boolean => {
    const dispatched = multi.change(patch, { reason: "activate" }, event);
    if (dispatched) userEdit.current = true;
    return dispatched;
  };

  /** A plain pick of an enabled option (17.6 rule 4). */
  const pick = (value: string, event: Event): void => {
    if (!editable) return;
    const entry = registry.items.get(value);
    if (entry === undefined || entry.disabled) return;
    if (!multiple) {
      // Picking the selected option does nothing: a single selection is not cleared (decided, #319).
      if (single.optimistic === value) return;
      userEdit.current = true;
      single.dispatch(
        value,
        createActionDetails(event, { reason: "activate" as const, valid: validity()([value]) }),
      );
      return;
    }
    const patch: SetPatch = multi.optimistic.has(value)
      ? { added: [], removed: [value] }
      : { added: [value], removed: [] };
    changeMultiple(patch, event);
    anchor.current = anchorAt(value, applyPatch(multi.optimistic, patch));
  };

  /** A range gesture to `target` (17.6 rule 5); `focused` is the item that had focus. */
  const range = (target: string, focused: string | null, event: Event): void => {
    if (!multiple || !editable) return;
    const result = rangeGesture(
      registry.ordered(),
      anchor.current,
      focused,
      target,
      multi.optimistic,
    );
    if (result === null) return;
    anchor.current = result.anchor;
    changeMultiple(result.patch, event);
  };

  const selectAll = (event: Event): void => {
    if (!multiple || !editable) return;
    changeMultiple(selectAllPatch(registry.ordered(), multi.optimistic), event);
  };

  const typeahead = useRef(createTypeaheadBuffer());
  // The factory only builds the `keydown` handler: the refs it reads are read when a key is
  // pressed, never during render.
  // oxlint-disable-next-line react/refs
  const keyDown = createListboxKeyDown({
    multiple,
    orientation,
    loop,
    registry,
    focus,
    typeahead,
    pick,
    range,
    selectAll,
  });

  const optionClick = (value: string, event: MouseEvent): void => {
    if (event.shiftKey && multiple) {
      // The item that had focus when the gesture started (17.6 rule 5): the press moved focus.
      const focused = pressFocus.current ?? focus.itemOf(activeElementOf(event))?.value ?? null;
      pressFocus.current = null;
      range(value, focused, event);
      return;
    }
    pressFocus.current = null;
    pick(value, event);
  };
  const optionMouseDown = (value: string, event: MouseEvent): void => {
    pressFocus.current = null;
    if (!event.shiftKey || event.button !== 0) return;
    if (multiple) pressFocus.current = focus.itemOf(activeElementOf(event))?.value ?? null;
    // No text selection from the focused option to here (single mode too, where Shift is
    // ignored); focus moves as a plain press would move it.
    event.preventDefault();
    registry.items.get(value)?.element.focus({ preventScroll: true });
  };

  // Stable for the memoized Option views (collection.md 17.8); they read the latest handlers.
  const latestEvents = useLatest({ optionClick, optionMouseDown });
  const optionEvents = useMemo<ListboxContextValue["optionEvents"]>(
    () => ({
      click: (value, event) => latestEvents.current.optionClick(value, event),
      mouseDown: (value, event) => latestEvents.current.optionMouseDown(value, event),
    }),
    [latestEvents],
  );

  // The item state in the store, and its settled copy in context (collection.md 17.11 rule 1);
  // both mirrored in the store after each commit, with the registry facts.
  const snapshot = useMemo<ListboxSnapshot>(
    () => ({ selected, committed, pending, disabled, readOnly, required }),
    [selected, committed, pending, disabled, readOnly, required],
  );
  const facts = useMemo(
    () => ({ committed, disabled, readOnly, required }),
    [committed, disabled, readOnly, required],
  );
  const settledSnapshot = useSettled(snapshot, epoch, facts);
  const store = useCollectionStoreMirror<ListboxStoreState>({
    snapshot,
    base: settledSnapshot,
    empty,
    loading,
    hasLabel,
    hasEmpty,
    orientation,
    form,
  });

  // Stable: the List reads the latest handler.
  const latestKeyDown = useLatest(keyDown);
  const stableKeyDown = useCallback<ListboxContextValue["keyDown"]>(
    (event) => latestKeyDown.current(event),
    [latestKeyDown],
  );

  // Only values that never change (17.11 rule 1): the same object for the Root's lifetime.
  const context = useMemo<ListboxContextValue>(
    () => ({
      ids,
      multiple,
      store,
      validityRef,
      focus,
      registerOption: registry.registerItem,
      registerStatus: registry.registerStatus,
      registerLabel,
      registerEmpty,
      observeServerContent,
      keyDown: stableKeyDown,
      optionEvents,
    }),
    [
      ids,
      multiple,
      store,
      focus,
      registry.registerItem,
      registry.registerStatus,
      registerLabel,
      registerEmpty,
      observeServerContent,
      stableKeyDown,
      optionEvents,
    ],
  );

  const state: ListboxRootState<string | null | readonly string[]> = {
    value: multiple ? multi.values : single.optimistic,
    pending,
    disabled,
    readOnly,
  };

  return (
    <ListboxContext value={context}>
      <ListboxSnapshotContext value={settledSnapshot}>
        {/* A disabled Listbox is not submitted (conventions 3.6, listbox.md 7). */}
        <HiddenValues
          name={name}
          form={form}
          values={values}
          inputRef={hiddenRef}
          disabled={disabled}
        />
        {resolveStateValue(children as StateValue<ReactNode, typeof state>, state)}
      </ListboxSnapshotContext>
    </ListboxContext>
  );
}

ListboxRoot.displayName = "ListboxRoot";
