"use client";
import {
  use,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import { createActionDetails } from "../internal/action/action-details.js";
import { callAction, chainAction } from "../internal/action/call-action.js";
import { afterDispatch } from "../internal/after-dispatch.js";
import { announce, canAnnounce } from "../internal/announce.js";
import { FieldContext } from "../internal/form/field-context.js";
import { dismissOrCancelOpen } from "../internal/overlay/fact-hide.js";
import { isPopoverOpen } from "../internal/overlay/popover-open.js";
import { capturePointer } from "../internal/pointer-capture.js";
import { resolveFieldDefaults, useFieldValueChange } from "../internal/form/use-field-control.js";
import type { ChangeAction, ChangeReason, InferredValue, StateValue } from "../internal/types.js";
import { transitionTypes } from "../internal/transition-types.js";
import { useControllableAction } from "../internal/action/use-controllable-action.js";
import { useDevAdvice, useDevWarning } from "../internal/use-dev-warning.js";
import { useLatest } from "../internal/use-latest.js";
import { popoverDetails, usePopoverRoot } from "../internal/overlay/use-overlay-root.js";
import { resolveStateValue } from "../internal/use-render.js";
import { useResetTarget } from "../internal/form/use-form-reset.js";
import { HiddenValues } from "../internal/form/hidden-values.js";
import { useNextValidity } from "../internal/form/use-next-validity.js";
import { setEntries } from "../internal/form/validity.js";
import { useMountFixed } from "../internal/use-mount-fixed.js";
import { toSet } from "../internal/value-set.js";
import type { SetPatch } from "../internal/value-set.js";
import { ComboboxContext } from "./combobox-context.js";
import { useComboboxPost } from "./use-combobox-post.js";
import { useComboboxForm } from "./use-combobox-form.js";
import { createComboboxKeyDown } from "./combobox-keyboard.js";
import type { ComboboxEarlyEnter, ComboboxMultipleKeys } from "./combobox-keyboard.js";
import { useComboboxText } from "./use-combobox-text.js";
import {
  useLabelCache,
  useLearnJoinedLabels,
  useLearningRegistration,
} from "../internal/collection/use-label-cache.js";
import { itemText, useCollectionRegistry } from "../internal/collection/use-collection-registry.js";
import type { CollectionItem } from "../internal/collection/use-collection-registry.js";
import {
  enabledValue,
  scrollActiveIntoView,
  useVirtualFocus,
} from "../internal/collection/use-virtual-focus.js";
import { useRegisterCount } from "../internal/use-register-count.js";
import { useListboxPopup } from "../internal/use-listbox-popup.js";
import { createChipKeyDown, useComboboxChips } from "./use-combobox-chips.js";
import { useMultipleSelection } from "../internal/action/use-multiple-selection.js";
import { usePartPresence } from "../internal/use-part-presence.js";
import { defaultRemovedAnnouncement } from "../internal/tag-removal.js";
import { isRendered } from "../internal/is-rendered.js";
import type { ComboboxChipsValue, ComboboxContextValue } from "./combobox-context.js";

export type {
  ComboboxValueChangeDetails,
  ComboboxInputValueChangeDetails,
  ComboboxOpenChangeDetails,
  ComboboxRootState,
  ComboboxMultipleValueChangeDetails,
  ComboboxMultipleRootState,
  ComboboxRootBaseProps,
  ComboboxRootSingleProps,
  ComboboxRootMultipleProps,
  ComboboxRootProps,
} from "./combobox-root-types.js";
import type {
  ComboboxValueChangeDetails,
  ComboboxOpenChangeDetails,
  ComboboxRootState,
  ComboboxMultipleValueChangeDetails,
  ComboboxMultipleRootState,
  ComboboxRootBaseProps,
  ComboboxRootSingleProps,
  ComboboxRootMultipleProps,
  ComboboxRootDeprecatedMultipleProps,
  ComboboxRootProps,
} from "./combobox-root-types.js";

/**
 * The `allowCustomValue` restriction of the public signatures (conventions 9.4.1): committed free
 * text is not an option's value, so with a `value` or action narrower than `string` the prop
 * must be absent or `false`.
 */
type CustomValueGuard<V> =
  string extends InferredValue<V>
    ? unknown
    : {
        /**
         * Not available with a typed value: committed free text is not one of your values, so
         * `allowCustomValue` needs `V = string`. Type `value` and the action as `string` (or
         * `string | null`), or drop `allowCustomValue` (conventions 9.4.1).
         */
        allowCustomValue?: false;
      };

/** Both variants as one shape, for the implementation. */
interface InternalProps extends ComboboxRootBaseProps {
  selectionMode?: "single" | "multiple";
  /** Deprecated alias of `selectionMode="multiple"` (design 15.2). */
  multiple?: boolean;
  value?: string | null | readonly string[];
  defaultValue?: string | null | readonly string[];
  valueChangeAction?: (next: never, details: never) => unknown;
  announce?: (count: number, state: never) => string | null;
  announceRemoved?: (labels: readonly string[], state: ComboboxMultipleRootState) => string | null;
  children?: StateValue<ReactNode, never>;
}

/** The default announcement (design 6.4; conventions 11: English, always overridable). */
function defaultComboboxAnnouncement(count: number): string {
  if (count === 0) return "No results";
  if (count === 1) return "1 result";
  return `${count} results`;
}

const VALUE_TRANSITION_TYPES = transitionTypes("combobox", "select");

const isDev = process.env.NODE_ENV !== "production";

/** What a value dispatch carries for the Root's own rollback (by `details` identity). */
interface DispatchMeta {
  readonly id: number;
}

/** The text the library wrote for a user dispatch, reverted if the value does not land. */
interface TextRecord {
  readonly id: number;
  readonly value: string | null;
  readonly text: string;
  settled: boolean;
  /** Its action failed (`settled` too). */
  failed: boolean;
}

/**
 * Owns the two states of a combobox (design/components/combobox.md 2): the selection (`value`,
 * a transition with `useOptimistic`, like every other value) and the text (`inputValue`, the
 * library's **urgent** lane: the `onInputValueChange` handler is called synchronously, outside
 * any transition). The results render from `useDeferredValue(inputValue)`; the active option is
 * urgent virtual focus (`aria-activedescendant`); the listbox is a `popover="auto"` opened by the
 * library with the input as `source`. Renders no DOM, except one `<input type="hidden">` when
 * `name` is given (in multiple mode, one per value: design 15.8).
 *
 * In multiple mode (fixed at mount, design 15) the selection is a set under the shared set-valued
 * rules (`useMultipleSelection`), a pick toggles the option, clears the text and leaves the
 * listbox open, and the chips (`Combobox.Chips`) render from the optimistic value.
 *
 * @see https://ui.funstack.work/components/combobox
 */
export function ComboboxRoot<V extends {} = string>(
  props: ComboboxRootMultipleProps<V & string> & CustomValueGuard<V>,
): ReactNode;
export function ComboboxRoot<V extends {} = string>(
  props: ComboboxRootDeprecatedMultipleProps<V & string> & CustomValueGuard<V>,
): ReactNode;
export function ComboboxRoot<V extends {} = string>(
  props: ComboboxRootSingleProps<V & string> & CustomValueGuard<V>,
): ReactNode;
export function ComboboxRoot<V extends string = string>(
  props: ComboboxRootProps<V> & CustomValueGuard<V>,
): ReactNode;
export function ComboboxRoot(publicProps: ComboboxRootProps) {
  const props = publicProps as InternalProps;
  const {
    value: valueProp,
    defaultValue: defaultValueProp,
    inputValue: inputValueProp,
    defaultInputValue,
    open,
    defaultOpen,
    openChangeAction,
    allowCustomValue = false,
    autoHighlight: autoHighlightProp,
    openOnClick = false,
    loop = false,
    form,
    children,
  } = props;

  // The mode is fixed at mount (design 15.2): the selection hook below is built for it.
  // `multiple` is the deprecated alias; `selectionMode` wins when both are given.
  const multiple = useMountFixed(
    (props.selectionMode ?? (props.multiple === true ? "multiple" : "single")) === "multiple",
    isDev &&
      "Combobox.Root: `selectionMode` changed after mount. Switching between single and " +
        "multiple selection is not supported; the combobox keeps the mode it mounted with.",
  );
  // Free text in single mode: the text is a value of its own, so Enter keeps it (design 6.5).
  const autoHighlight = autoHighlightProp ?? (multiple || !allowCustomValue);
  useDevAdvice(
    props.multiple !== undefined,
    isDev && 'Combobox.Root: "multiple" is deprecated. Use selectionMode="multiple".',
  );
  const value = multiple ? undefined : (valueProp as string | null | undefined);
  const defaultValue = multiple ? undefined : (defaultValueProp as string | null | undefined);
  const valueChangeAction = multiple
    ? undefined
    : (props.valueChangeAction as
        | ChangeAction<string | null, ComboboxValueChangeDetails>
        | undefined);

  // Inside a Field.Root (design/components/field-form.md 7.2): the Input is the Field's control
  // (its id is the Field's, so `Field.Label` points at it), the hidden input's `name` and
  // `disabled` default from the Field, and the List is named by `Field.Label` when no
  // `Combobox.Label` is mounted.
  const field = use(FieldContext);
  const { name, disabled, readOnly } = resolveFieldDefaults(field, {
    name: props.name,
    disabled: props.disabled ?? false,
    required: false,
    readOnly: props.readOnly ?? false,
  });
  const fieldControlId = field?.ids.control;

  const id = useId();
  const ids = useMemo(
    () => ({
      input: fieldControlId ?? `${id}-input`,
      label: `${id}-label`,
      list: `${id}-list`,
      optionPrefix: `${id}-option-`,
    }),
    [id, fieldControlId],
  );

  const popover = usePopoverRoot<ComboboxOpenChangeDetails>({
    component: "combobox",
    part: "Combobox.Root",
    mode: "library",
    open,
    defaultOpen,
    openChangeAction,
    props,
    details: popoverDetails,
  });

  // --- Refs the handlers read after an `await` or from a timer ------------------------------

  const propsRef = useLatest(props);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLElement | null>(null);
  const hiddenRef = useRef<HTMLInputElement | null>(null);
  const chipsRef = useRef<HTMLElement | null>(null);
  /** The Input's `required` (combobox-input.tsx writes it). */
  const requiredRef = useRef(false);

  // `details.valid` (field-form.md 7.5): computed, since the hidden inputs change only in the
  // next commit. `required` is on the Input and means "empty text"; a committed value always
  // has text (an Option's label, or the free text itself) and a cleared one has none, so the
  // selection decides. Read-only bars the Input from validation.
  const nextValidity = useNextValidity();
  const validity = (): ((next: readonly string[]) => boolean) => {
    const required = requiredRef.current && !readOnly && !disabled;
    const check = nextValidity.now();
    return (next) =>
      check(
        !(required && next.length === 0),
        setEntries(name, multiple ? next : [next[0] ?? ""], disabled),
      );
  };

  // --- Text: the urgent lane (design 4) ------------------------------------------------------

  const { text, query, isLabel, labelText, stale, textRef, writeText, markLabel, writeCountRef } =
    useComboboxText({
      inputValue: inputValueProp,
      defaultInputValue,
      onInputValueChange: props.onInputValueChange,
      // Design 6.2 rule 1: the text given with a non-null value at mount is its label.
      initialLabel: !multiple && (value !== undefined ? value : (defaultValue ?? null)) !== null,
    });
  // Design 6.2 rule 1: a controlled parent that changes `value` and `inputValue` together gives
  // the selection's label; one that changes the text alone ends the rule (`search` compares).
  // Adjusted during render (React's "storing information from previous renders").
  const [prevControlled, setPrevControlled] = useState({ value, text: inputValueProp });
  if (!Object.is(prevControlled.value, value) || prevControlled.text !== inputValueProp) {
    setPrevControlled({ value, text: inputValueProp });
    if (
      !multiple &&
      value != null &&
      inputValueProp !== undefined &&
      !Object.is(prevControlled.value, value) &&
      prevControlled.text !== inputValueProp
    ) {
      markLabel(inputValueProp);
    }
  }

  // --- Labels (design 2.3) -------------------------------------------------------------------

  // `multiple`: the chips render from the cache's snapshot of its entries for the selected values
  // (design 15.1), written in the pick's event (before the render that shows the chip) and when an
  // Option for a selected value registers.
  const labelCache = useLabelCache(() => {
    const initialValue = value !== undefined ? value : (defaultValue ?? null);
    return initialValue === null
      ? []
      : [[initialValue, defaultInputValue ?? inputValueProp ?? ""] as const];
  });
  const { labels, shown: chipLabels, learn: learnChipLabels } = labelCache;
  const labelFor = useCallback(
    (v: string | null): string => (v === null ? "" : (labels.get(v) ?? "")),
    [labels],
  );
  /**
   * Single selection: the text in the input when an Option refreshed the selection's entry under
   * it (design 2.3, "a refreshed label is not an edit"), with the write count of that moment.
   * Any later write forgets it.
   */
  const shownText = useRef<{ readonly text: string; readonly writes: number } | null>(null);
  /** The text is the unedited old label of the selection (design 2.3). Handlers only. */
  const isShownText = (t: string): boolean => {
    const shown = shownText.current;
    return shown !== null && shown.writes === writeCountRef.current && shown.text === t;
  };

  // --- Selection: a transition (design 3.1, 5.2) --------------------------------------------

  const dispatchSeq = useRef(0);
  const [dispatchMeta] = useState(() => new WeakMap<object, DispatchMeta>());
  const textRecord = useRef<TextRecord | null>(null);

  const runValueAction = (
    next: string | null,
    details: ComboboxValueChangeDetails,
  ): Promise<void> | undefined => {
    const meta = dispatchMeta.get(details);
    return chainAction(
      // Through `callAction`: a `details.reject()` must roll the text back and skip the close
      // too (conventions 2.4.1).
      () =>
        valueChangeAction === undefined
          ? undefined
          : callAction("Combobox.Root", details, (d) => valueChangeAction(next, d)),
      () => {
        // The listbox does not wait for this (design 5.2: one state's action holds one state).
        const record = textRecord.current;
        if (meta !== undefined && record !== null && record.id === meta.id) record.settled = true;
      },
      () => {
        // Walkthrough 4: the text rolls back with the optimistic value, in the layout effect of
        // the commit that undoes it (below): only that knows which value is shown then.
        const record = textRecord.current;
        if (meta !== undefined && record !== null && record.id === meta.id) {
          record.settled = true;
          record.failed = true;
        }
      },
    );
  };

  // Conventions 2.3, "Action prop means the consumer's": the wrapper above is the library's.
  // Uncontrolled with no `valueChangeAction` the hook gets none, and the value is written on the
  // urgent path (nothing to await, nothing to roll back).
  const wrapsValue = value !== undefined || valueChangeAction !== undefined;
  // With `allowCustomValue` the value can be text the user typed, so the event log treats every
  // value of this Root as typed, an option's too (conventions 16.7). For the Root's life once the
  // prop was set: a custom value can stay selected after it is turned off. State adjusted during
  // render, so a render that never commits latches nothing.
  const [hadCustomValues, setHadCustomValues] = useState(allowCustomValue);
  if (allowCustomValue && !hadCustomValues) setHadCustomValues(true);
  const typedInput = allowCustomValue || hadCustomValues ? () => inputRef.current : undefined;
  const selection = useControllableAction<string | null, ComboboxValueChangeDetails>({
    controlled: value,
    defaultValue,
    initialValue: null,
    action: wrapsValue ? runValueAction : undefined,
    consumer: { prop: "valueChangeAction", action: valueChangeAction },
    transitionTypes: () => VALUE_TRANSITION_TYPES,
    warn: { component: "Combobox.Root", prop: "value" },
    log: { component: "Combobox", state: "value", typed: typedInput },
  });

  /** The next change of the optimistic selection comes from the user (a dispatch). */
  const userEdit = useRef(false);
  /**
   * One value dispatch. `text`: what the library wrote with it, rolled back if the value does not
   * land. The listbox's close is the caller's, a request of its own (design 5.2).
   */
  const dispatchValue = (
    next: string | null,
    event: Event | undefined,
    fields: { reason: ChangeReason; custom: boolean },
    text: string | undefined,
  ): void => {
    const details = createActionDetails(event, {
      ...fields,
      valid: validity()(next === null ? [] : [next]),
    });
    const dispatchId = ++dispatchSeq.current;
    dispatchMeta.set(details, { id: dispatchId });
    // The urgent path (no wrapper) has nothing to roll back.
    textRecord.current =
      text === undefined || !wrapsValue
        ? null
        : { id: dispatchId, value: next, text, settled: false, failed: false };
    if (next !== selection.optimistic) userEdit.current = true;
    selection.dispatch(next, details);
  };

  // `multiple` (design 15.4): the set-valued selection. Idle in single mode, as the hook above is
  // in multiple mode (hooks are unconditional; the mode is fixed at mount).
  const multi = useMultipleSelection<{ custom: boolean }>({
    component: "combobox",
    part: "Combobox.Root",
    log: { component: "Combobox", typed: typedInput },
    resetFields: { custom: false },
    enabled: multiple,
    value: multiple ? (valueProp as readonly string[] | undefined) : undefined,
    defaultValue: multiple ? (defaultValueProp as readonly string[] | undefined) : undefined,
    valueChangeAction: multiple
      ? (props.valueChangeAction as
          | ChangeAction<string[], ComboboxMultipleValueChangeDetails>
          | undefined)
      : undefined,
    validity: () => {
      const valid = validity();
      return (next) => valid([...next]);
    },
  });
  /** One user change of the multiple selection (design 15.3). */
  const changeValues = (
    patch: SetPatch,
    fields: { reason: ChangeReason; custom: boolean },
    event: Event | undefined,
  ): void => {
    if (multi.change(patch, fields, event)) userEdit.current = true;
  };

  const valuePending = multiple ? multi.pending : selection.pending;
  const singleValues = useMemo(
    () => (selection.optimistic === null ? [] : [selection.optimistic]),
    [selection.optimistic],
  );
  const values: readonly string[] = multiple ? multi.values : singleValues;
  const isSelected = (v: string): boolean =>
    multiple ? multi.optimistic.has(v) : selection.optimistic === v;
  const isPending = (v: string): boolean =>
    multiple
      ? multi.pending && multi.optimistic.has(v) !== multi.committed.has(v)
      : selection.pending && selection.optimistic === v;

  // --- Option registry and the active option (design 2, 6.5) --------------------------------

  // Read by the registration below (an Option's layout effect, after this commit's insertion
  // effects).
  const selectedRef = useLatest(multi.optimistic);
  const optimisticRef = useLatest(selection.optimistic);
  const registry = useCollectionRegistry("Combobox.Option", "Combobox", "options");
  const { itemCount: optionCount, statusCount, statusCountRef, registerStatus } = registry;
  const { count: labelCount, register: registerLabel } = useRegisterCount();
  const registerOption = useLearningRegistration(
    registry.registerItem,
    labels,
    (optionValue, label, previous) => {
      if (multiple) {
        // A chip learns the text of an Option for its value as the Option registers (design 15.1).
        if (selectedRef.current.has(optionValue)) learnChipLabels([[optionValue, label]]);
        return;
      }
      // The Option refreshed the selection's label under the old one, still in the input: that
      // text was not typed (design 2.3). Nothing is written now; a blur writes the new label.
      if (
        optionValue === optimisticRef.current &&
        previous !== undefined &&
        previous !== label &&
        textRef.current === previous
      ) {
        shownText.current = { text: previous, writes: writeCountRef.current };
      }
    },
  );
  // The List the Input's and Trigger's `aria-controls` name, only while it is mounted
  // (conventions 1.1.1): closed, the Popup renders no children.
  // Seeded with the open state: a closed Popup renders no List, on the server too, so the server
  // HTML of a closed Root has no dangling `aria-controls`; hydration reads the same state.
  const { present: listPresent, register: registerList } = usePartPresence(popover.deferred);
  // `multiple`: a value that joined the selection from outside (a controlled parent, a reset).
  useLearnJoinedLabels(labelCache, multi.values, multiple);

  /** `writeCountRef` right after the user's last edit: any other write ends "typed". */
  const typedWrite = useRef(-1);
  /** The last write to the text was the user's edit (also one that emptied it). */
  const isEdited = (): boolean => typedWrite.current === writeCountRef.current;
  /** The text is a search the user typed: not blank, a label or a text the app put there. */
  const isTyped = (): boolean => isEdited() && textRef.current.trim() !== "" && !isLabel;
  /**
   * The selection's option while the text is its unedited label (single mode), brought into view:
   * the option that is active when the listbox opens (design 6.5).
   */
  const selectedOption = (enabled: readonly CollectionItem[]): string | null => {
    if (!isLabel) return null;
    const item = enabled.find((option) => option.value === optimisticRef.current);
    if (item === undefined) return null;
    scrollActiveIntoView(item);
    return item.value;
  };
  /** The results for the text are on their way: older ones are shown, or a Status in the List. */
  const unsettled = (): boolean => stale || statusCountRef.current > 0;
  const prevInputValue = useRef(inputValueProp);
  /** `writeCountRef` at the previous commit (no write happens before the first one). */
  const writesAtCommit = useRef(0);
  // A controlled text that answers no write is the app's (as in the effect on the labels below,
  // which updates both refs): "typed" ends before the effect of `useVirtualFocus` asks for it, and
  // the option highlighted for the typed text goes after it.
  const typedReplaced = useRef(false);
  useLayoutEffect(() => {
    if (inputValueProp === prevInputValue.current) return;
    if (writeCountRef.current !== writesAtCommit.current) return;
    if (typedWrite.current !== writeCountRef.current) return;
    typedWrite.current = -1;
    typedReplaced.current = true;
  });
  const active = useVirtualFocus({
    popover,
    registry,
    autoTarget: autoHighlight
      ? (enabled) => (isTyped() ? enabled[0]!.value : selectedOption(enabled))
      : null,
    unsettled,
  });
  const { activeValue, activeRef, autoActiveRef, setActive, pendingEdgeRef, autoArmedRef } = active;
  useLayoutEffect(() => {
    if (typedReplaced.current && autoActiveRef.current) setActive(null);
    typedReplaced.current = false;
  });

  // The content renders the results it last showed while the listbox is closed (design 6.2,
  // #287): a pick sets the search to "" (the label rule) in the same event that closes the
  // listbox, and the close hold keeps the List mounted through the hiding commit. Rendered with
  // the new query, an async List would suspend inside its shown boundary, and React would hold
  // that commit (the hide) and the value transition with it until the search for "" loads.
  // Adjusted during render (React's "storing information from previous renders").
  const [shown, setShown] = useState({ query, stale });
  if (popover.deferred && (shown.query !== query || shown.stale !== stale)) {
    setShown({ query, stale });
  }
  const shownQuery = popover.deferred ? query : shown.query;
  const shownStale = popover.deferred ? stale : shown.stale;

  // A Status inside the List is a Suspense fallback: the results are loading (design 6.3).
  const loading = statusCount > 0;
  const empty = optionCount === 0 && !stale && !loading;

  // The selection did not land (a controlled parent refused it, or the caught-inside variant of
  // a controlled parent): the text goes back to the committed value's label (design 2.2).
  // Labels for values set from outside are learnt from the text the consumer passed with them,
  // and a controlled text the consumer changed on its own names the selection (design 2.3).
  const prevCommitted = useRef(selection.committed);
  useLayoutEffect(() => {
    // A library write since the previous commit: this commit's text answers it (typed text, a
    // handler's transform of it). Writes later in this effect count for the next commit. The
    // Root's layout effect runs after its Options', so the consumer's text wins over an Option
    // that registers in the same commit. A write that causes no Root commit (a controlled parent
    // that ignores it) stays counted until the next one, whose rename is then not learnt (2.3).
    // The selection named is this commit's: a text committed before its value (the value in a
    // parent's transition) renames the old selection, as 2.3 documents.
    const answersWrite = writeCountRef.current !== writesAtCommit.current;
    writesAtCommit.current = writeCountRef.current;
    const valueChanged = prevCommitted.current !== selection.committed;
    let consumerText = false;
    if (inputValueProp !== undefined && inputValueProp !== prevInputValue.current) {
      if (!answersWrite && !multiple && inputValueProp !== "") {
        if (valueChanged && selection.committed !== null) {
          // A value the parent changed together with the text (design 2.3): the text is the
          // consumer's for that value, also when it is not the pick's (a "create new" option
          // answered with the created id, #280). Nothing of the pick is rolled back over it
          // (design 2.2, third row); the entry is written below with the committed value.
          consumerText = true;
          shownText.current = null;
          textRecord.current = null;
        } else if (selection.optimistic !== null) {
          consumerText = true;
          labels.set(selection.optimistic, inputValueProp);
          shownText.current = null;
          // A pending pick rolls back from the text the consumer renamed it to.
          const pending = textRecord.current;
          if (pending !== null) textRecord.current = { ...pending, text: inputValueProp };
        }
      }
    }
    prevInputValue.current = inputValueProp;

    const record = textRecord.current;
    // A failed pick has left the screen, whatever else is pending (conventions 2.5 rule 7). What
    // shows then can be a pick before it whose value is not committed yet.
    const undone = record?.failed === true && selection.optimistic !== record.value;
    if (
      record !== null &&
      (undone || (record.settled && !selection.pending && selection.latestInFlight() === null))
    ) {
      textRecord.current = null;
      const back = undone ? selection.optimistic : selection.committed;
      if (back !== record.value && textRef.current === record.text) {
        // Back to that value's known text: `""` for a value with none (design 2.2;
        // never the picked text, which may name another record). A text already shown is not
        // written again: the pick wrote it as a label (6.2), and it is one unless edited.
        const target = labelFor(back);
        if (target !== textRef.current) writeText(target, "dismiss", undefined, true);
      }
    }
    if (valueChanged) {
      prevCommitted.current = selection.committed;
      const committed = selection.committed;
      if (
        committed !== null &&
        textRecord.current === null &&
        (consumerText || !labels.has(committed))
      ) {
        labels.set(committed, textRef.current);
      }
    }
  });

  // --- What the form posts while the user types (design 11.1.1) -------------------------------

  // After the effect above, which learns the labels that tell the selection's text from a search.
  const post = useComboboxPost({
    multiple,
    allowCustomValue,
    locked: disabled || readOnly,
    name,
    values,
    // With no selection, only the empty text: a controlled parent can take the selection away
    // under its label.
    isSelectionText: (t) =>
      selection.optimistic === null
        ? t === ""
        : t === labelText || t === labelFor(selection.optimistic) || isShownText(t),
    inputRef,
    hiddenRef,
    requiredRef,
    typed: (next, event) => typed(next, event),
  });

  // Inside a Field: React writes the hidden input with no `input` / `change` event, so the Field
  // is told after the commit (its `validate` reads the hidden input; a user's pick dismisses a
  // shown server error like typing would).
  const takeEdit = () => {
    const edit = userEdit.current;
    userEdit.current = false;
    return edit;
  };
  useFieldValueChange(multiple ? multi.values : selection.optimistic, takeEdit, { name });

  // --- Announcements (design 6.4, 15.7) -----------------------------------------------------

  const baseState = {
    inputValue: text,
    query,
    stale,
    activeValue,
    open: popover.optimistic,
    pending: valuePending || popover.pending,
    disabled,
    readOnly,
  };
  const state: ComboboxRootState | ComboboxMultipleRootState = multiple
    ? { ...baseState, value: multi.values }
    : { ...baseState, value: selection.optimistic };

  const lastAnnounced = useRef<string | null>(null);
  useEffect(() => {
    if (!popover.deferred) {
      lastAnnounced.current = null;
      return;
    }
    if (unsettled()) return;
    // The registry, not `optionCount`: a commit's passive effects can run before the re-render
    // that the Options' registration scheduled.
    const count = registry.items.size;
    const key = `${count}\u0000${query}`;
    if (lastAnnounced.current === key) return;
    const list = listRef.current;
    // In hidden content the count waits: it was not spoken.
    if (list !== null && !isRendered(list)) return;
    lastAnnounced.current = key;
    if (list === null || !canAnnounce(list)) return;
    const compose = (propsRef.current.announce ?? defaultComboboxAnnouncement) as (
      count: number,
      state: ComboboxRootState | ComboboxMultipleRootState,
    ) => string | null;
    const message = compose(count, state);
    if (message !== null) announce(list, message);
  });

  // --- Form: hidden inputs, reset, mount reconciliation (design 11.1, 15.8) -------------------

  // Reset targets (conventions 3.8 rule 6): uncontrolled, the latest `defaultValue`; controlled,
  // the mount-time `value`.
  const resetTarget = useResetTarget(valueProp, defaultValueProp);
  useComboboxForm({
    inputValue: inputValueProp,
    defaultInputValue,
    inputRef,
    hiddenRef,
    textRef,
    writeText,
    // Design 6.2 rule 1: the reset's text is the label of a non-null reset value.
    markLabel: (resetText) =>
      markLabel(
        !multiple && ((resetTarget as string | null | undefined) ?? null) !== null
          ? resetText
          : null,
      ),
    resetValue: (event) => {
      if (multiple) {
        multi.reset(toSet((resetTarget as readonly string[] | undefined) ?? []), event);
        return;
      }
      const next = (resetTarget as string | null | undefined) ?? null;
      if (next === selection.optimistic) return;
      dispatchValue(next, event, { reason: "platform", custom: false }, undefined);
    },
    submitted: (event) => {
      post.adopt();
      if (multiple || disabled || readOnly) return;
      if (allowCustomValue || textRef.current === "") commitText(event, false);
      // The edit was before this submission, which has its value (field-form.md 3.2).
      userEdit.current = false;
    },
  });

  const [missingText] = useState(
    () =>
      !multiple &&
      (value ?? defaultValue ?? null) !== null &&
      inputValueProp === undefined &&
      defaultInputValue === undefined,
  );
  useDevWarning(
    missingText,
    isDev &&
      "Combobox.Root: `value` / `defaultValue` is set but neither `inputValue` nor " +
        "`defaultInputValue` is: the input will show no text for the selection. The library never " +
        "derives the text from the value; pass the selected option's label as well.",
  );

  // --- Chips (design 15.1, 15.6, 15.7) -------------------------------------------------------

  // The registry and the focus repair of a focused chip that unmounted (after the children's
  // layout effects, as this position puts them).
  const { registerChip, registerRemove, orderedChips, announcedName } = useComboboxChips(inputRef);

  /**
   * Announces removed chips on the Input (design 15.7): the Chip's `label`, else the cache's
   * entry, else the chip's text, read before the optimistic render unmounts it.
   */
  const announceRemoval = (removed: readonly string[]): void => {
    const input = inputRef.current;
    if (removed.length === 0 || input === null || !canAnnounce(input)) return;
    const chipTexts = removed.map((v) => announcedName(v, labels.get(v)));
    const compose = propsRef.current.announceRemoved ?? defaultRemovedAnnouncement;
    // The state after the removal (conventions 11), which has not rendered yet.
    const message = compose(chipTexts, {
      ...baseState,
      inputValue: textRef.current,
      value: multi.values.filter((v) => !removed.includes(v)),
      pending: baseState.pending || propsRef.current.valueChangeAction !== undefined,
    });
    if (message !== null) announce(input, message);
  };

  /** Removes one value outside the listbox (Backspace, Delete, `ChipRemove`) and announces it. */
  const removeValue = (removedValue: string, event: Event): void => {
    if (disabled || readOnly || !multi.optimistic.has(removedValue)) return;
    announceRemoval([removedValue]);
    changeValues(
      { added: [], removed: [removedValue] },
      { reason: "activate", custom: false },
      event,
    );
  };

  const focusInput = (): void => {
    inputRef.current?.focus();
  };

  // --- Interaction (design 5, 8, 15.3, 15.6) -------------------------------------------------

  const acceptSingle = (optionValue: string, event: Event): void => {
    if (disabled || readOnly) return;
    const entry = registry.items.get(optionValue);
    if (entry === undefined || entry.disabled) return;
    const label = itemText(entry);
    labels.set(optionValue, label);
    pendingEdgeRef.current = null;
    if (activeRef.current !== optionValue) setActive(optionValue);
    writeText(label, "activate", event, true);
    // Re-accepting the selected option dispatches nothing (conventions 2.3 item 8).
    if (optionValue !== selection.optimistic) {
      dispatchValue(optionValue, event, { reason: "activate", custom: false }, label);
    }
    // Design 5.2: the close is a request of its own, made in the pick's event on `open`'s own
    // path; it does not wait for the value's action (conventions 2.3, "One state's action holds
    // one state").
    popover.requestClose(event, "activate");
  };

  /**
   * A pick in multiple mode (design 15.3): toggle, clear the text, leave the listbox open.
   * `searched`: Enter for a typed text, on the option the text made active. It only adds, and
   * leaves nothing active: a second Enter must not take the value away again.
   */
  const acceptMultiple = (optionValue: string, event: Event, searched = false): void => {
    if (disabled || readOnly) return;
    const entry = registry.items.get(optionValue);
    if (entry === undefined || entry.disabled) return;
    const label = itemText(entry);
    labels.set(optionValue, label);
    // Before the dispatch: the chip's first render already has its label.
    learnChipLabels([[optionValue, label]]);
    pendingEdgeRef.current = null;
    setActive(searched ? null : optionValue);
    if (textRef.current !== "") {
      // The search is used up: nothing is highlighted until the user types the next one.
      writeText("", "activate", event);
    }
    const patch =
      !searched && multi.optimistic.has(optionValue)
        ? { added: [], removed: [optionValue] }
        : { added: [optionValue], removed: [] };
    changeValues(patch, { reason: "activate", custom: false }, event);
  };

  const accept = multiple ? acceptMultiple : acceptSingle;

  /** Free text as the value (design 5.3). Returns whether it dispatched. */
  const commitText = (event: Event, close: boolean): boolean => {
    if (readOnly) return false;
    const current = selection.optimistic;
    const typed = textRef.current;
    // The selection's label, or its old label under an Option's refresh (design 2.3): not typed.
    if (typed === labelFor(current) || isShownText(typed)) return false;
    const next = typed === "" ? null : typed;
    if (next === current) return false;
    if (next !== null) labels.set(next, typed);
    // Design 6.2 rule 1: the committed free text is the selection's label. Not under an open
    // listbox at a submission: the user is still searching with it.
    if (event.type !== "submit" || !popover.intended()) markLabel(typed);
    dispatchValue(next, event, { reason: "activate", custom: next !== null }, typed);
    // Enter (design 5.3): the close is the pick's own request, as for an option (5.2).
    if (close) popover.requestClose(event, "activate");
    return true;
  };

  /**
   * `multiple` with `allowCustomValue` (design 15.9): adds the text as a value (nothing when it
   * already is one) and clears it.
   */
  const addText = (event: Event, reason: ChangeReason): void => {
    const typed = textRef.current;
    if (typed === "" || readOnly) return;
    if (!multi.optimistic.has(typed)) {
      if (!labels.has(typed)) labels.set(typed, typed);
      learnChipLabels([[typed, labels.get(typed) ?? typed]]);
    }
    changeValues({ added: [typed], removed: [] }, { reason: "activate", custom: true }, event);
    writeText("", reason, event);
  };

  const clear = (event: Event): void => {
    if (disabled || readOnly) return;
    if (textRef.current !== "") writeText("", "activate", event);
    if (multiple) {
      // One change that removes every value (design 15.3).
      const removed = [...multi.optimistic];
      if (removed.length > 0) {
        announceRemoval(removed);
        changeValues({ added: [], removed }, { reason: "activate", custom: false }, event);
      }
    } else if (selection.optimistic !== null) {
      dispatchValue(null, event, { reason: "activate", custom: false }, "");
    }
    inputRef.current?.focus();
  };

  const typed = (next: string, event: Event): void => {
    // Read-only: native `readonly` refuses typing; an `input` that arrives anyway (autofill) is
    // not adopted, and react-dom writes the shown text back.
    if (disabled || readOnly) return;
    writeText(next, "activate", event);
    typedWrite.current = writeCountRef.current;
    pendingEdgeRef.current = null;
    // APG: editing moves visual focus back to the input; `autoHighlight` makes the first option
    // active again once the results for the new text settle.
    if (activeRef.current !== null) setActive(null);
    autoArmedRef.current = true;
    popover.requestOpen(event, "activate");
    // A controlled parent that keeps its text: react-dom writes it back with no commit.
    if (inputValueProp !== undefined) afterDispatch(event, post.changed);
  };

  const removeLast = (event: Event): void => {
    const last = [...multi.optimistic].at(-1);
    if (last !== undefined) removeValue(last, event);
  };
  const focusLastChip = (): boolean => {
    const last = orderedChips().at(-1);
    if (last === undefined) return false;
    last.element.focus();
    return true;
  };
  const addTypedText = (event: Event): void => addText(event, "activate");
  const clearSearch = (event: Event): void => {
    if (textRef.current !== "") writeText("", "dismiss", event);
  };
  // An Enter pressed before the results for the text were there (design 6.6): `autoHighlight`
  // would have made the first match active. With the text it was pressed for.
  const heldEnter = useRef<{ readonly event: KeyboardEvent; readonly text: string } | null>(null);
  /** The listbox is to be shown, and it or the results for the text are still on their way. */
  const waiting = (): boolean => popover.intended() && (!popover.deferred || unsettled());
  const early: ComboboxEarlyEnter = {
    opening: () => popover.intended() && !popover.deferred && isEdited(),
    hold: (event) => {
      if (!autoHighlight || !autoArmedRef.current || !isTyped() || !waiting()) return false;
      heldEnter.current = { event, text: textRef.current };
      return true;
    },
    take: () => {
      const held = heldEnter.current;
      heldEnter.current = null;
      // A pick, Clear, a reset or a controlled parent changed the text: the Enter is void.
      return held !== null && held.text === textRef.current ? held.event : null;
    },
    settleWithText: (event) => {
      if (!allowCustomValue) return;
      if (multiple) {
        addTypedText(event);
        return;
      }
      const open = popover.intended();
      if (!commitText(event, open) && open) popover.requestClose(event, "activate");
    },
  };
  // Decided in the commit that has the results, after `useVirtualFocus`'s effect made the first
  // match active, or when the listbox closed (then there is nothing to pick from).
  useLayoutEffect(() => {
    if (heldEnter.current === null || waiting()) return;
    const event = early.take();
    if (event === null || disabled) return;
    const match = popover.intended() ? enabledValue(registry, activeRef.current) : null;
    if (match !== null) accept(match, event, true);
    else early.settleWithText(event);
  });
  // The pointer over an Option. Not while an Enter waits (design 6.6): it was pressed for the first
  // match, and a pointer that happens to be over an older option must not change that.
  const hover = (optionValue: string): void => {
    if (heldEnter.current?.text !== textRef.current) setActive(optionValue);
  };
  const multipleKeys: ComboboxMultipleKeys = {
    textRef,
    hasChips: () => multi.optimistic.size > 0,
    removeLast,
    focusLastChip,
    addText: addTypedText,
    clearText: clearSearch,
  };

  /**
   * Escape with the listbox closed (design 8, conventions 15): the text goes back to the committed
   * value's text. Single: the optimistic selection's label (with `allowCustomValue`, the committed
   * custom value is its own label), `""` with no selection; `multiple`: `""`, the search is
   * cleared and the chips stay. Urgent, `"dismiss"`, no value dispatched.
   */
  const revertText = (event: Event | undefined): boolean => {
    const target = multiple ? "" : labelFor(selection.optimistic);
    if (textRef.current === target) return false;
    writeText(target, "dismiss", event, !multiple);
    return true;
  };

  // The factory only builds the `keydown` handler: the refs the `multiple` keys read are read when
  // a key is pressed, never during render.
  // oxlint-disable-next-line react/refs
  const keyDown = createComboboxKeyDown({
    disabled,
    readOnly,
    loop,
    allowCustomValue,
    popover,
    registry,
    active,
    accept,
    commitText,
    revertText,
    multiple: multiple ? multipleKeys : undefined,
    openEdge: (edge) =>
      autoHighlight
        ? (enabled) =>
            selectedOption(enabled) ?? (edge === "first" ? enabled[0] : enabled.at(-1))!.value
        : edge,
    early,
  });

  /**
   * Focus has left the input, the popup and the chips (design 5.4, 15.6): `hide` closes a shown
   * listbox at once, as a dismissal.
   */
  const leave = (event: Event, hide: (event: Event) => void): void => {
    // `disabled`: nothing dispatches (disabling a focused input blurs it).
    if (disabled) return;
    hide(event);
    // Read-only: nothing commits; text that differs (edited before the lock) is reverted.
    if (readOnly) {
      revertText(event);
      return;
    }
    if (multiple) {
      // The text was a search: added as a value with `allowCustomValue`, else dropped (15.9).
      if (textRef.current === "") return;
      if (allowCustomValue) addText(event, "dismiss");
      else writeText("", "dismiss", event);
      return;
    }
    const label = labelFor(selection.optimistic);
    // The old label an Option refreshed under unedited text gives way to the new one, in both
    // modes (design 2.2, fourth row; 2.3).
    // An emptied input is no selection, in both modes (design 5.3).
    if ((allowCustomValue || textRef.current === "") && !isShownText(textRef.current)) {
      commitText(event, false);
      return;
    }
    if (textRef.current !== label) writeText(label, "dismiss", event, true);
  };
  // When `readOnly` turns on (conventions 3.6.1 rule 8): a popup that is open, or on its way,
  // gets a close request, so a controlled `open` parent decides as for any other; edited text
  // goes back to the committed value's text (a search is cleared) with `"dismiss"`, as TextField
  // and NumberField drop their draft: the native `readonly` would leave it unfixable.
  const {
    hide: hideListbox,
    focusIn,
    focusOut,
  } = useListboxPopup({
    popover,
    pendingEdgeRef,
    readOnly,
    onReadOnly: () => {
      revertText(undefined);
    },
    dismiss: (event) => dismissOrCancelOpen(popover.popupRef.current, popover, event),
    surfaceRef: inputRef,
    chipsRef,
    leave,
  });

  // The keys of a focused chip (design 15.6). The factory only builds the handler: the refs it
  // reads are read when a key is pressed, never during render.
  // oxlint-disable-next-line react/refs
  const chipKeyDown = createChipKeyDown({
    disabled,
    readOnly,
    multiple,
    orderedChips,
    focusInput,
    removeValue,
  });

  const chips: ComboboxChipsValue = {
    chipsRef,
    labelOf: (chipValue) => chipLabels.get(chipValue),
    registerChip,
    registerRemove,
    removeChip: (chipValue, event) => {
      removeValue(chipValue, event);
      focusInput();
    },
    keyDown: chipKeyDown,
    focusIn: (event) => {
      // With focus on a chip the listbox has no active descendant and cannot be operated: a shown
      // one hides at once, an open still on its way (a slow `openChangeAction`, a commit not
      // landed yet) is cancelled by a close request, so it never shows under the chip. A
      // request, not a dismissal (nothing was shown): `openChangeAction(false)` with
      // `"activate"`, as Alt+ArrowUp (design 15.6).
      hideListbox(event);
      focusIn(event);
    },
    focusOut,
    click: () => {
      if (!disabled) focusInput();
    },
  };

  const inputClick = (event: MouseEvent): void => {
    if (disabled || readOnly || !openOnClick) return;
    // The click of a press that light-dismissed the listbox (a `<label>`'s, forwarded to the
    // input): that press was the dismissal, told at its `beforetoggle` (conventions 3.9.2.1), and
    // it opens nothing, as a non-button Trigger's (3.9.2.2).
    if (popover.hiddenBeforeToggle()) return;
    popover.requestOpen(event, "activate");
  };

  // A press on the field while the listbox is shown: `source` is no light-dismiss exemption, so
  // the release goes to the Popup, whose topmost clicked popover is the listbox itself (design
  // 5.4). Judged on `:popover-open`, not the intent: a press during a pending close must
  // not dismiss either. Primary button only (a right click keeps the field's own context menu).
  // The engine releases the capture after `pointerup`; the press tracking above still sees
  // the release on the document.
  const inputPointerDown = (event: PointerEvent): void => {
    if (disabled || event.button !== 0) return;
    const popup = popover.popupRef.current;
    if (popup !== null && isPopoverOpen(popup)) capturePointer(popup, event.pointerId);
  };

  const context: ComboboxContextValue = {
    popover,
    ids,
    value: multiple ? null : selection.optimistic,
    multiple,
    values,
    isSelected,
    isPending,
    valuePending,
    pending: baseState.pending,
    inputValue: text,
    query,
    stale,
    shownQuery,
    shownStale,
    shownEmpty: optionCount === 0 && !shownStale && !loading,
    activeValue,
    empty,
    loading,
    hasLabel: labelCount > 0,
    listPresent,
    fieldLabelId: field?.referencedIds.label,
    disabled,
    readOnly,
    inputRef,
    post,
    requiredRef,
    listRef,
    registerOption,
    registerStatus,
    registerLabel,
    registerList,
    setActive: hover,
    accept,
    clear,
    keyDown,
    focusIn,
    focusOut,
    inputClick,
    inputPointerDown,
    chips,
  };

  // The form value (design 11.1, 15.8): one hidden input, or in multiple mode one per value, in
  // value order. An empty multiple selection keeps one nameless input, which posts nothing but is
  // the form-associated element of the reset listener and an enclosing Field. A disabled Combobox
  // (its own prop or the Field's) is not submitted: the hidden inputs are `disabled` too
  // (conventions 3.6, design 11.1).
  let hidden: ReactNode = null;
  if (name !== undefined) {
    if (!multiple) {
      hidden = (
        <input
          ref={hiddenRef}
          type="hidden"
          name={name}
          form={form}
          value={selection.optimistic ?? ""}
          disabled={disabled}
        />
      );
    } else {
      hidden = (
        <>
          <HiddenValues
            name={name}
            form={form}
            values={multi.values}
            inputRef={hiddenRef}
            disabled={disabled}
          />
          {/* The typed text, one more value (design 15.8): `post` writes its name and value. */}
          {allowCustomValue && (
            <input ref={post.textHiddenRef} type="hidden" form={form} disabled={disabled} />
          )}
        </>
      );
    }
  }

  return (
    <ComboboxContext value={context}>
      {hidden}
      {resolveStateValue(children as StateValue<ReactNode, typeof state>, state)}
    </ComboboxContext>
  );
}

ComboboxRoot.displayName = "ComboboxRoot";
