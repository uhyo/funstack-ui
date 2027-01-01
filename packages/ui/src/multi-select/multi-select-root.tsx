"use client";
import { use, useId, useMemo, useRef } from "react";
import type { ReactNode, RefObject } from "react";
import { useMultipleSelection } from "../internal/action/use-multiple-selection.js";
import { itemText, useCollectionRegistry } from "../internal/collection/use-collection-registry.js";
import {
  useLabelCache,
  useLearnJoinedLabels,
  useLearningRegistration,
} from "../internal/collection/use-label-cache.js";
import { useVirtualFocus } from "../internal/collection/use-virtual-focus.js";
import type { PendingEdge } from "../internal/collection/use-virtual-focus.js";
import { FieldContext } from "../internal/form/field-context.js";
import { HiddenValues } from "../internal/form/hidden-values.js";
import type { FormAssociatedElement } from "../internal/form/use-form-owner-event.js";
import { useFormReset, useResetTarget } from "../internal/form/use-form-reset.js";
import { resolveFieldDefaults, useFieldValueChange } from "../internal/form/use-field-control.js";
import { useNextValidity } from "../internal/form/use-next-validity.js";
import { setEntries } from "../internal/form/validity.js";
import { dismissOrCancelOpen } from "../internal/overlay/fact-hide.js";
import { isForwardedFromPopup } from "../internal/overlay/label-click.js";
import { toggleFromTrigger } from "../internal/overlay/use-popover-trigger.js";
import { popoverDetails, usePopoverRoot } from "../internal/overlay/use-overlay-root.js";
import { createTypeaheadBuffer } from "../internal/typeahead.js";
import type {
  ActionDetails,
  ChangeAction,
  ChangeKind,
  ChangeReason,
  InferredValue,
  StateValue,
} from "../internal/types.js";
import { useListboxPopup } from "../internal/use-listbox-popup.js";
import { useLatest } from "../internal/use-latest.js";
import { useRegisterCount } from "../internal/use-register-count.js";
import { usePartPresence } from "../internal/use-part-presence.js";
import { resolveStateValue } from "../internal/use-render.js";
import { toSet } from "../internal/value-set.js";
import { MultiSelectContext } from "./multi-select-context.js";
import type { MultiSelectContextValue } from "./multi-select-context.js";
import { createMultiSelectKeyDown } from "./multi-select-keyboard.js";

/** Details passed as the second argument of `MultiSelect.Root`'s `valueChangeAction`. */
export interface MultiSelectValueChangeDetails<V extends string = string> extends ActionDetails {
  /**
   * `"activate"`: the user toggled an option (Enter, Space, click; `details.event` is the
   * `keydown` or `click`).
   * `"platform"`: a form reset (`details.event` is the `reset` event).
   */
  readonly reason: ChangeReason;
  /** Values this dispatch added, in the order they join the value. */
  readonly added: readonly V[];
  /** Values this dispatch removed, in value order. */
  readonly removed: readonly V[];
  /**
   * The control would be valid holding this value: `required` ("not empty") and, inside a
   * Field, `validate` for the next selection. Not a server error. Information only: the change
   * is dispatched either way (conventions 2.2).
   */
  readonly valid: boolean;
}

/** Details passed as the second argument of `MultiSelect.Root`'s `openChangeAction`. */
export interface MultiSelectOpenChangeDetails extends ActionDetails {
  /**
   * `"request"`: asked, before the change. What the action returns is awaited, and
   * `details.reject()` refuses. `"fact"`: told, after the listbox closed (a dismissal). Not
   * awaited; on a controlled Root, `details.reject()` shows it again. A call with `true` is
   * always a request.
   */
  readonly kind: ChangeKind;
  /**
   * `"activate"`: the Trigger (click, Enter, Space, arrows, Home, End, a typed character),
   * Alt+ArrowUp, or a foreign invoker.
   * `"dismiss"`: Escape, light dismiss, focus leaving, another top-layer element.
   * `"platform"`: a script's `showPopover()` (`event` is the cancelled `beforetoggle`), or the
   * popup was found open at mount (`event` is `undefined`).
   */
  readonly reason: ChangeReason;
}

/** State of `MultiSelect.Root`, passed to the function form of `children`. */
export interface MultiSelectRootState<V extends string = string> {
  /** Optimistic selection, in pick order. Content rendered from it must not suspend. */
  readonly value: readonly V[];
  /** The value of the option `aria-activedescendant` points at, or `null`. */
  readonly activeValue: V | null;
  /** Optimistic open state. */
  readonly open: boolean;
  /** A `valueChangeAction` or `openChangeAction` dispatched through this Root is in flight. */
  readonly pending: boolean;
  /** The `disabled` prop, or the enclosing Field's. */
  readonly disabled: boolean;
  /** The `readOnly` prop, or the enclosing Field's (`data-readonly`). */
  readonly readOnly: boolean;
  /** The `required` prop, or the enclosing Field's. */
  readonly required: boolean;
}

/**
 * Props of `MultiSelect.Root`.
 *
 * @see https://ui.funstack.work/components/multi-select
 */
export interface MultiSelectRootProps<V extends string = string> {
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
    MultiSelectValueChangeDetails<InferredValue<V>>
  >;

  /**
   * Controlled open state. `undefined`: uncontrolled. A controlled Root needs
   * `openChangeAction={setOpen}`, which hears every change, also when the browser closes the listbox
   * without asking (development warns when it is missing).
   */
  open?: boolean;
  /**
   * Initial open state when uncontrolled. Opens after hydration.
   *
   * @defaultValue `false`
   */
  defaultOpen?: boolean;
  /**
   * The one callback of `open`.
   *
   * **Asked for a request** (`details.kind: "request"`), and awaited: for opens and for the closes
   * the parts ask for (the Trigger, Alt+ArrowUp). A rejection leaves `open` as it was and is
   * reported to the nearest `ActionErrorProvider`.
   *
   * **Told a fact** (`details.kind: "fact"`, always `false`): the listbox was closed without the
   * library closing it on request (Escape, light dismiss, focus leaving the Trigger, another
   * top-layer element, script). Called synchronously in the platform's closing `beforetoggle` event
   * (the listbox is still shown), outside any Transition, and not awaited: nothing is pending and
   * no view transition runs. Set your state here (`openChangeAction={setOpen}`). On a controlled
   * Root the listbox stays closed until a returned promise settles; `details.reject()`, or a parent
   * that keeps `open={true}`, shows it again. It may run inside a React commit: do not call
   * `flushSync`.
   */
  openChangeAction?: ChangeAction<boolean, MultiSelectOpenChangeDetails>;

  /**
   * Wrap from the last option to the first and back with the arrow keys.
   *
   * @defaultValue `false`
   */
  loop?: boolean;
  /** Form participation: one hidden input with this name per value (nothing posted for `[]`). */
  name?: string;
  /** The `form` attribute of the hidden inputs and of the validity element. */
  form?: string;
  /**
   * At least one value must be selected for the form to submit: a visually hidden validity
   * element after the Trigger is `required` while the optimistic selection is empty, and the
   * Trigger carries `aria-required`.
   *
   * @defaultValue `false`
   */
  required?: boolean;
  /**
   * Disables the Trigger natively; nothing opens or dispatches. The hidden inputs still post.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /**
   * The selection is shown, focusable and submitted, and cannot be changed: the Trigger stays an
   * enabled button with `aria-readonly="true"`, the popup never opens (a press, Enter, Space,
   * the arrows and typeahead request nothing), nothing dispatches, and the validity element's
   * `required` is withheld. Inside a `Field.Root`, the Field's `readOnly` also applies.
   *
   * @defaultValue `false`
   */
  readOnly?: boolean;
  /** The parts, or a function of the Root's state. */
  children?: StateValue<ReactNode, MultiSelectRootState<InferredValue<V>>>;
}

/**
 * Owns a multi-select listbox (design/components/multi-select.md): the selection (`value`, a set
 * in pick order under the shared set-valued rules, a transition with `useOptimistic`), the open
 * state (`usePopoverRoot`, library mode), the active option (urgent virtual focus through the
 * Trigger's `aria-activedescendant`), the Option and Status registries, the label cache and the
 * form-reset listener. Renders no DOM, except one `<input type="hidden">` per value when `name`
 * is given.
 *
 * @see https://ui.funstack.work/components/multi-select
 */
export function MultiSelectRoot<V extends {} = string>(
  props: MultiSelectRootProps<V & string>,
): ReactNode;
export function MultiSelectRoot(props: MultiSelectRootProps) {
  const {
    value,
    defaultValue,
    valueChangeAction,
    open,
    defaultOpen,
    openChangeAction,
    loop = false,
    form,
    children,
  } = props;

  // Inside a Field.Root (design/components/field-form.md 7.2): the Trigger is the Field's control
  // (its id is the Field's, so `Field.Label` points at it); `name`, `disabled` and `required`
  // default from the Field, and the List is named by `Field.Label` when no Label is mounted.
  const field = use(FieldContext);
  const { name, disabled, required, readOnly } = resolveFieldDefaults(field, {
    name: props.name,
    disabled: props.disabled ?? false,
    required: props.required ?? false,
    readOnly: props.readOnly ?? false,
  });
  const fieldControlId = field?.ids.control;

  const id = useId();
  const ids = useMemo(
    () => ({
      trigger: fieldControlId ?? `${id}-trigger`,
      label: `${id}-label`,
      list: `${id}-list`,
      optionPrefix: `${id}-option-`,
    }),
    [id, fieldControlId],
  );

  const popover = usePopoverRoot<MultiSelectOpenChangeDetails>({
    component: "multi-select",
    part: "MultiSelect.Root",
    mode: "library",
    open,
    defaultOpen,
    openChangeAction,
    props,
    details: popoverDetails,
  });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLElement | null>(null);
  const hiddenRef = useRef<HTMLInputElement | null>(null);
  const validityRef = useRef<HTMLSelectElement | null>(null);

  // --- Selection: a set, pick order (B.6) ---------------------------------------------------

  // `details.valid` (field-form.md 7.5): computed, since the hidden inputs and the validity
  // `<select>` change only in the next commit. The same predicate as the validity element's
  // `required` (multi-select-trigger.tsx); the patch is what the hidden inputs will submit.
  const nextValidity = useNextValidity();
  const validity = (): ((next: ReadonlySet<string>) => boolean) => {
    const check = nextValidity.now();
    return (next) =>
      check(
        !(required && !readOnly && !disabled && next.size === 0),
        setEntries(name, [...next], disabled),
      );
  };

  const multi = useMultipleSelection<Record<never, never>>({
    component: "multi-select",
    part: "MultiSelect.Root",
    log: { component: "MultiSelect" },
    enabled: true,
    value,
    defaultValue,
    valueChangeAction,
    resetFields: {},
    validity,
  });
  const selectedRef = useLatest(multi.optimistic);

  /** The next change of the optimistic selection comes from the user (a dispatch). */
  const userEdit = useRef(false);
  // Inside a Field: React writes the hidden inputs with no `input` / `change` event, so the
  // Field is told after the commit (a user's pick dismisses a shown server error like typing).
  useFieldValueChange(
    multi.values,
    () => {
      const edit = userEdit.current;
      userEdit.current = false;
      return edit;
    },
    { name, attempts: true },
  );

  // --- Labels (B.7; the label cache of combobox.md 2.3) --------------------------------------

  // The cache is a mutable map read by handlers; `Value` renders from its snapshot of the
  // entries for the selected values, written in the pick's event and when an Option for a
  // selected value registers.
  const labelCache = useLabelCache();
  const { labels, shown: valueLabels, learn: learnLabels } = labelCache;

  const registry = useCollectionRegistry("MultiSelect.Option", "MultiSelect", "options");
  const { itemCount: optionCount, statusCount, statusCountRef, registerStatus } = registry;
  const { count: labelCount, register: registerLabel } = useRegisterCount();
  const registerOption = useLearningRegistration(
    registry.registerItem,
    labels,
    (optionValue, label) => {
      if (selectedRef.current.has(optionValue)) learnLabels([[optionValue, label]]);
    },
  );
  // The List the Trigger's `aria-controls` names, only while it is mounted (conventions 1.1.1,
  // conventions 1.1.1): closed, the Popup renders no children.
  // Seeded with the open state: a closed Popup renders no List, on the server too, so the server
  // HTML of a closed Root has no dangling `aria-controls`; hydration reads the same state.
  const { present: listPresent, register: registerList } = usePartPresence(popover.deferred);
  // A value that joined the selection from outside (a controlled parent, a reset).
  useLearnJoinedLabels(labelCache, multi.values);

  // A Status inside the List is a Suspense fallback: the options are loading (combobox.md 6.3).
  const loading = statusCount > 0;
  const empty = optionCount === 0 && !loading;

  const active = useVirtualFocus({
    popover,
    registry,
    autoTarget: null,
    loading: () => statusCountRef.current > 0,
  });
  const { activeValue, activeRef, setActive, pendingEdgeRef } = active;

  /** The initial active option (B.8): the first selected option, else the first or last one. */
  const selectedEdge = (fallback: "first" | "last"): PendingEdge => {
    return (enabled) => {
      const selected = selectedRef.current;
      const first = enabled.find((option) => selected.has(option.value));
      if (first !== undefined) return first.value;
      return (fallback === "first" ? enabled[0] : enabled.at(-1))?.value ?? null;
    };
  };

  // --- Form: hidden inputs, reset (B.10) -----------------------------------------------------

  // Reset targets (conventions 3.8 rule 6): uncontrolled, the latest `defaultValue`; controlled,
  // the mount-time `value`.
  const resetTarget = useResetTarget(value, defaultValue);
  const formElement = useMemo<RefObject<FormAssociatedElement | null>>(
    () => ({
      get current() {
        // A button has a form owner too: the reset listener works without `name` and `required`.
        return (hiddenRef.current ??
          validityRef.current ??
          triggerRef.current) as FormAssociatedElement | null;
      },
      set current(_ignored) {},
    }),
    [],
  );
  useFormReset(formElement, (event) => {
    multi.reset(toSet(resetTarget ?? []), event);
  });

  // --- Interaction (B.4, B.5, B.8) -----------------------------------------------------------

  const toggle = (optionValue: string, event: Event): void => {
    if (disabled || readOnly) return;
    const entry = registry.items.get(optionValue);
    if (entry === undefined || entry.disabled) return;
    const label = itemText(entry);
    labels.set(optionValue, label);
    // Before the dispatch: the Value's first render with the value already has its label.
    learnLabels([[optionValue, label]]);
    pendingEdgeRef.current = null;
    if (activeRef.current !== optionValue) setActive(optionValue);
    const patch = multi.optimistic.has(optionValue)
      ? { added: [], removed: [optionValue] }
      : { added: [optionValue], removed: [] };
    if (multi.change(patch, { reason: "activate" }, event)) userEdit.current = true;
    // No close, no focus move: the listbox stays open (B.5).
  };

  const typeahead = useRef(createTypeaheadBuffer());
  // The factory only builds the `keydown` handler: the refs it reads are read when a key is
  // pressed, never during render.
  // Read-only (conventions 3.6.1 rule 8): no key opens, toggles or types ahead.
  // oxlint-disable-next-line react/refs
  const keyDown = createMultiSelectKeyDown({
    disabled,
    readOnly,
    loop,
    popover,
    registry,
    active,
    typeahead,
    selectedEdge,
    toggle,
  });

  const triggerClick = (event: MouseEvent): void => {
    // Cancelled first, whatever follows: the popover toggle of `popovertarget` never runs (the
    // library opens the listbox), so the click toggles against the state the user saw (B.4).
    event.preventDefault();
    if (disabled || readOnly) return;
    // A click in the listbox, when a `<label>` is around the whole MultiSelect (B.4).
    if (isForwardedFromPopup(event, popover.popupRef.current)) return;
    // WebKit does not focus a button on a mouse press; the keys and the leave rule need focus.
    const trigger = triggerRef.current;
    if (trigger !== null && trigger.ownerDocument.activeElement !== trigger) trigger.focus();
    toggleFromTrigger(popover, event, () => {
      pendingEdgeRef.current = selectedEdge("first");
    });
  };

  // A popup that is open, or on its way, when `readOnly` turns on closes (conventions 3.6.1
  // rule 8). Focus leaving the Trigger and the Popup (B.4): a shown listbox closes as a
  // dismissal.
  const { focusIn, focusOut } = useListboxPopup({
    popover,
    pendingEdgeRef,
    readOnly,
    dismiss: (event) => dismissOrCancelOpen(popover.popupRef.current, popover, event),
    surfaceRef: triggerRef,
    leave: (event, hide) => {
      pendingEdgeRef.current = null;
      if (disabled) return;
      hide(event);
    },
  });

  const labelClick = (event: MouseEvent): void => {
    // A `<label for>` on a button forwards the click, which would open the listbox; a label on
    // a native `<select>` only focuses it (B.8).
    event.preventDefault();
    if (!disabled) triggerRef.current?.focus();
  };

  const valueLabelsList = useMemo(
    () => multi.values.map((v) => valueLabels.get(v)),
    [multi.values, valueLabels],
  );

  const pending = multi.pending || popover.pending;
  const context: MultiSelectContextValue = {
    popover,
    ids,
    values: multi.values,
    labels: valueLabelsList,
    isSelected: (v) => multi.optimistic.has(v),
    isPending: (v) => multi.pending && multi.optimistic.has(v) !== multi.committed.has(v),
    pending,
    activeValue,
    empty,
    loading,
    hasLabel: labelCount > 0,
    listPresent,
    fieldLabelId: field?.referencedIds.label,
    disabled,
    readOnly,
    required,
    form,
    triggerRef,
    listRef,
    validityRef,
    registerOption,
    registerStatus,
    registerLabel,
    registerList,
    // Hover on an option: as the keys, it disarms an edge waiting for the options to load.
    setActive: (v) => {
      pendingEdgeRef.current = null;
      setActive(v);
    },
    toggle,
    triggerClick,
    keyDown,
    focusIn,
    focusOut,
    labelClick,
  };

  const state: MultiSelectRootState = {
    value: multi.values,
    activeValue,
    open: popover.optimistic,
    pending,
    disabled,
    readOnly,
    required,
  };

  return (
    <MultiSelectContext value={context}>
      {/* A disabled MultiSelect is not submitted (conventions 3.6, design B.10). */}
      <HiddenValues
        name={name}
        form={form}
        values={multi.values}
        inputRef={hiddenRef}
        disabled={disabled}
      />
      {resolveStateValue(children, state)}
    </MultiSelectContext>
  );
}

MultiSelectRoot.displayName = "MultiSelectRoot";
