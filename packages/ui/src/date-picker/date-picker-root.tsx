"use client";
import { use, useCallback, useInsertionEffect, useMemo, useRef } from "react";
import type { ReactNode, Ref } from "react";
import type { CalendarRootSingleProps } from "../calendar/calendar-root.js";
import { DateFieldContext } from "../date-field/date-field-context.js";
import type { DateFieldContextValue } from "../date-field/date-field-context.js";
import { useDateFieldRoot } from "../date-field/date-field-root.js";
import type {
  DateFieldRootHook,
  DateFieldRootSingleProps,
  DateFieldState,
  DateFieldValueChangeDetails,
} from "../date-field/date-field-root.js";
import { useDateRangeRoot } from "../date-field/use-date-range-root.js";
import type {
  DateFieldRangeValueChangeDetails,
  DateFieldRootRangeProps,
  DateFieldRootRangeState,
  DateRangeRootHook,
} from "../date-field/use-date-range-root.js";
import type { DateRange } from "../internal/date/date-like.js";
import { isComposingKey } from "../internal/escape-key.js";
import { FieldContext } from "../internal/form/field-context.js";
import { hideLayer } from "../internal/overlay/layer-gate.js";
import { isPopoverOpen } from "../internal/overlay/popover-open.js";
import { toggleFromTrigger } from "../internal/overlay/use-popover-trigger.js";
import { popoverDetails, usePopoverRoot } from "../internal/overlay/use-overlay-root.js";
import type {
  ActionDetails,
  ChangeAction,
  ChangeKind,
  ChangeReason,
  DraftKeepable,
} from "../internal/types.js";
import { useLatest } from "../internal/use-latest.js";
import { useMergedRefs } from "../internal/use-merged-refs.js";
import { usePartPresence } from "../internal/use-part-presence.js";
import { DatePickerContext } from "./date-picker-context.js";
import type { DatePickerContextValue } from "./date-picker-context.js";

/**
 * Details passed as the second argument of `DatePicker.Root`'s `valueChangeAction`. `details.event` is
 * the `focusout`, the Enter `keydown` or the event that opened the calendar for a typed day, and the
 * `click` or `keydown` of the pick for a day of the calendar.
 */
export type DatePickerValueChangeDetails = DateFieldValueChangeDetails;

/** Details passed as the second argument of `DatePicker.Root selectionMode="range"`'s `valueChangeAction`. */
export type DatePickerRangeValueChangeDetails = DateFieldRangeValueChangeDetails;

/** Details passed as the second argument of `DatePicker.Root`'s `openChangeAction`. */
export interface DatePickerOpenChangeDetails extends ActionDetails {
  /**
   * `"request"`: asked, before the change (the Trigger, Alt+ArrowDown in the Input). `"fact"`: told,
   * when the popup closes by a pick or a dismissal. Not awaited.
   */
  readonly kind: ChangeKind;
  /**
   * `"activate"`: the Trigger, Alt+ArrowDown, or a pick (a fact). `"dismiss"`: Escape, a click
   * outside. `"platform"`: a script, or a popup opened before hydration.
   */
  readonly reason: ChangeReason;
}

/** The state every field part's function props receive: a DateField's. */
export type DatePickerState = DateFieldState;
/** State of `DatePicker.Root` (conventions 9.4). */
export type DatePickerRootState = DateFieldState;
/** State of `DatePicker.Root selectionMode="range"`. */
export type DatePickerRootRangeState = DateFieldRootRangeState;

/** What `DatePicker.Root` adds to `DateField.Root` in both modes. */
interface DatePickerRootCommonProps {
  /**
   * The first day of the week in the calendar, `1` (Monday) to `7` (Sunday).
   *
   * @defaultValue the locale's
   */
  weekStartsOn?: CalendarRootSingleProps["weekStartsOn"];
  /** Controlled open state of the popup. Needs `openChangeAction={setOpen}`. */
  open?: boolean;
  /**
   * Initial open state in uncontrolled mode. Opens after hydration.
   *
   * @defaultValue `false`
   */
  defaultOpen?: boolean;
  /**
   * The one callback of `open`. **Asked for a request** (`details.kind: "request"`), and awaited: the
   * Trigger, Alt+ArrowDown. **Told a fact** (`details.kind: "fact"`, always `false`), in the event and
   * not awaited: a pick and a dismissal close the popup at once. A parent that keeps `open={true}`
   * shows it again.
   */
  openChangeAction?: ChangeAction<boolean, DatePickerOpenChangeDetails>;
  /**
   * A pick closes the popup; in a range the second one.
   *
   * @defaultValue `true`
   */
  closeOnPick?: boolean;
}

/**
 * Props of `DatePicker.Root` for one day (the default): those of `DateField.Root` and the popup's.
 *
 * @see https://ui.funstack.work/components/date-picker
 */
export interface DatePickerRootSingleProps
  extends DateFieldRootSingleProps, DatePickerRootCommonProps {
  /**
   * The one action of the day, typed or picked. Runs inside the Root's transition. A typed day: as
   * `DateField.Root`'s, also when the user opens the calendar with a typed text in the input. A picked day:
   * the popup closes at once, and a failure shows the saved day again and is reported;
   * `details.keepDraft(message?)` keeps the day in the input, unsaved. Not called for the day that is the
   * value. A Server Function receives a string: wrap it, `(date) => save(date?.toString() ?? null)`.
   */
  valueChangeAction?: ChangeAction<
    Temporal.PlainDate | null,
    DatePickerValueChangeDetails & DraftKeepable
  >;
}

/**
 * Props of `DatePicker.Root selectionMode="range"`: two inputs, one calendar, and one request for both days.
 *
 * @see https://ui.funstack.work/components/date-picker
 */
export interface DatePickerRootRangeProps
  extends DateFieldRootRangeProps, DatePickerRootCommonProps {
  /**
   * The one action of the range, typed or picked. Runs inside the Root's transition. Typed dates: as
   * `DateField.Root`'s. The second pick closes the popup at once; a failure shows the saved range again and is
   * reported, `details.keepDraft(message?)` keeps the dates in the inputs, unsaved. The first pick calls
   * nothing. A Server Function receives strings: wrap it.
   */
  valueChangeAction?: ChangeAction<
    DateRange | null,
    DatePickerRangeValueChangeDetails & DraftKeepable
  >;
}

/**
 * Props of `DatePicker.Root`, discriminated on `selectionMode`.
 *
 * @see https://ui.funstack.work/components/date-picker
 */
export type DatePickerRootProps = DatePickerRootSingleProps | DatePickerRootRangeProps;

/**
 * A `DateField` with a calendar in a popover (design/components/date-picker.md): a `<div>` that owns one
 * day, typed or picked, and the open state of the popup. Every prop of `DateField.Root` works the
 * same way.
 *
 * Owned keys (conventions 1.2): `data-pending`, `data-unsaved`, `data-disabled`, `data-readonly`,
 * `data-invalid` (inside a Field).
 *
 * @see https://ui.funstack.work/components/date-picker
 */
export function DatePickerRoot(props: DatePickerRootRangeProps): ReactNode;
export function DatePickerRoot(props: DatePickerRootSingleProps): ReactNode;
export function DatePickerRoot(props: DatePickerRootProps): ReactNode;
export function DatePickerRoot(props: DatePickerRootProps): ReactNode {
  return props.selectionMode === "range" ? <RangeRoot {...props} /> : <SingleRoot {...props} />;
}

DatePickerRoot.displayName = "DatePickerRoot";

/** The popup's props apart from the field's, which get the ref of the Root. */
function useSplitProps<P extends DatePickerRootCommonProps & { ref?: Ref<HTMLDivElement> }>(
  props: P,
) {
  const {
    weekStartsOn,
    open,
    defaultOpen,
    openChangeAction,
    closeOnPick = true,
    ref: consumerRef,
    // `usePopoverRoot` tells a JavaScript caller about it; it must not get to the element.
    onOpenChange: _unsupported,
    ...rest
  } = props as P & { onOpenChange?: unknown };
  const rootRef = useRef<HTMLDivElement | null>(null);
  const ref = useMergedRefs<HTMLDivElement | null>(rootRef, consumerRef);
  // The field is called before the popup, and asks after the render.
  const openRef = useRef(false);
  const isPopupOpen = useCallback(() => openRef.current, []);
  return {
    fieldProps: { ...rest, ref },
    isPopupOpen,
    popup: {
      weekStartsOn,
      open,
      defaultOpen,
      openChangeAction,
      closeOnPick,
      rootRef,
      openRef,
      props,
    },
  };
}

function SingleRoot(props: DatePickerRootSingleProps) {
  const { fieldProps, isPopupOpen, popup } = useSplitProps(props);
  return useDatePicker(useDateFieldRoot(fieldProps, "DatePicker", isPopupOpen), popup);
}

function RangeRoot(props: DatePickerRootRangeProps) {
  const { fieldProps, isPopupOpen, popup } = useSplitProps(props);
  return useDatePicker(
    useDateRangeRoot(fieldProps as DateFieldRootRangeProps, "DatePicker", isPopupOpen),
    popup,
  );
}

/** The popup and the calendar around a field of either mode. */
function useDatePicker(
  field: DateFieldRootHook | DateRangeRootHook,
  {
    weekStartsOn,
    open,
    defaultOpen,
    openChangeAction,
    closeOnPick,
    rootRef,
    openRef,
    props,
  }: ReturnType<typeof useSplitProps>["popup"],
): ReactNode {
  const popover = usePopoverRoot<DatePickerOpenChangeDetails>({
    component: "date-picker",
    part: "DatePicker.Root",
    open,
    defaultOpen,
    openChangeAction,
    props,
    // The calendar opens on the day of a draft, which React has to render first (design 2.2).
    mode: "library",
    details: popoverDetails,
  });

  const isOpen = popover.deferred || popover.optimistic;
  useInsertionEffect(() => {
    openRef.current = isOpen;
  }, [openRef, isOpen]);

  const { labelId } = field.context;
  const { present: hasLabel, register: registerLabel } = usePartPresence();
  const fieldLabelId = use(FieldContext)?.referencedIds.label;
  const labelledBy = hasLabel ? labelId : fieldLabelId;

  const { context: base, optimistic, committed, pending } = field;
  const range = "begin" in field ? field : null;
  const { anchor = null, begin, cancel } = range ?? {};
  const ownerRange = useMemo(
    () => (begin === undefined || cancel === undefined ? undefined : { anchor, begin, cancel }),
    [anchor, begin, cancel],
  );
  const { disabled, readOnly } = base.state;
  const locked = disabled || readOnly;
  const latest = useLatest({ pick: field.pick, base, popover, closeOnPick, locked });

  const pick = useCallback(
    (date: string, event: Event) => {
      const { pick: request, popover: root, closeOnPick: closes } = latest.current;
      // After the value action and outside its transition, which would hold the close until the save ends
      // (design 2.1). A fact: nobody is asked.
      request(date, event, () => {
        const popup = root.popupRef.current;
        if (!closes || popup === null || !isPopoverOpen(popup)) return;
        root.recordCloseIntent({ reason: "activate", event });
        hideLayer(popup);
      });
    },
    [latest],
  );
  const commitDraft = useCallback(
    (event: Event) => {
      // As a blur does, not as Enter: a draft that an action refused is not requested again. In a range it is
      // the pair's commit, from either input.
      latest.current.base.start.commitDraft(event, false);
    },
    [latest],
  );
  const prepareFocusReturn = useCallback(() => {
    const { base: input, popover: root } = latest.current;
    const inputs = [input.start, input.end].map((one) => one?.visibleRef.current ?? null);
    if (inputs.some((one) => one !== null && one === one.ownerDocument.activeElement)) return;
    // The platform returns focus to what had it: never another element of the page (design 3).
    root.triggerRef.current?.focus({ preventScroll: true });
  }, [latest]);
  const keyDown = useCallback(
    (event: KeyboardEvent) => {
      const { base: input, popover: root, locked: off } = latest.current;
      const opens =
        event.key === "ArrowDown" &&
        event.altKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.shiftKey;
      if (!opens || isComposingKey(event)) {
        input.start.keyDown(event);
        return;
      }
      if (off) return;
      event.preventDefault();
      if (event.repeat || root.intended()) return;
      toggleFromTrigger(root, event, () => input.start.commitDraft(event, false));
    },
    [latest],
  );

  const { min, max, today } = field;
  const { locale } = base;
  const context = useMemo<DatePickerContextValue>(
    () => ({
      popover,
      rootRef,
      labelId,
      registerLabel,
      labelledBy,
      isRange: base.end !== null,
      owner: {
        optimistic,
        committed,
        pending,
        isOpen: popover.deferred,
        pick,
        ...(ownerRange !== undefined && { range: ownerRange }),
      },
      calendar: {
        min: min ?? undefined,
        max: max ?? undefined,
        today: today ?? undefined,
        locale,
        weekStartsOn,
        disabled,
        readOnly,
      },
      locked,
      commitDraft,
      prepareFocusReturn,
    }),
    [
      rootRef,
      popover,
      labelId,
      registerLabel,
      labelledBy,
      base.end,
      ownerRange,
      optimistic,
      committed,
      pending,
      pick,
      min,
      max,
      today,
      locale,
      weekStartsOn,
      disabled,
      readOnly,
      locked,
      commitDraft,
      prepareFocusReturn,
    ],
  );
  const fieldContext = useMemo<DateFieldContextValue>(
    () => ({
      ...base,
      start: { ...base.start, keyDown },
      end: base.end === null ? null : { ...base.end, keyDown },
    }),
    [base, keyDown],
  );

  return (
    <DateFieldContext value={fieldContext}>
      <DatePickerContext value={context}>{field.element}</DatePickerContext>
    </DateFieldContext>
  );
}
