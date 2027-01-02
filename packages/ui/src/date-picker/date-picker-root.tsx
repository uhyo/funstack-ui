"use client";
import { use, useCallback, useMemo, useRef } from "react";
import type { CalendarRootSingleProps } from "../calendar/calendar-root.js";
import { DateFieldContext } from "../date-field/date-field-context.js";
import type { DateFieldContextValue } from "../date-field/date-field-context.js";
import { useDateFieldRoot } from "../date-field/date-field-root.js";
import type {
  DateFieldRootProps,
  DateFieldState,
  DateFieldValueChangeDetails,
} from "../date-field/date-field-root.js";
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

/**
 * Props of `DatePicker.Root`: those of `DateField.Root` and the popup's.
 *
 * @see https://ui.funstack.work/components/date-picker
 */
export interface DatePickerRootProps extends DateFieldRootProps {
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
   * A pick closes the popup.
   *
   * @defaultValue `true`
   */
  closeOnPick?: boolean;
}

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
export function DatePickerRoot(props: DatePickerRootProps) {
  const {
    weekStartsOn,
    open,
    defaultOpen,
    openChangeAction,
    closeOnPick = true,
    ref: consumerRef,
    // `usePopoverRoot` tells a JavaScript caller about it; it must not get to the element.
    onOpenChange: _unsupported,
    ...fieldProps
  } = props as DatePickerRootProps & { onOpenChange?: unknown };
  const rootRef = useRef<HTMLDivElement | null>(null);
  const ref = useMergedRefs<HTMLDivElement | null>(rootRef, consumerRef);
  const field = useDateFieldRoot({ ...fieldProps, ref }, "DatePicker");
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

  const { labelId } = field.context;
  const { present: hasLabel, register: registerLabel } = usePartPresence();
  const fieldLabelId = use(FieldContext)?.referencedIds.label;
  const labelledBy = hasLabel ? labelId : fieldLabelId;

  const { context: base, optimistic, committed, pending } = field;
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
      // As a blur does, not as Enter: a draft that an action refused is not requested again.
      latest.current.base.start.commitDraft(event, false);
    },
    [latest],
  );
  const prepareFocusReturn = useCallback(() => {
    const { base: input, popover: root } = latest.current;
    const active = input.start.visibleRef.current?.ownerDocument.activeElement ?? null;
    if (active === input.start.visibleRef.current) return;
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
      owner: { optimistic, committed, pending, isOpen: popover.deferred, pick },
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
      popover,
      labelId,
      registerLabel,
      labelledBy,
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
    () => ({ ...base, start: { ...base.start, keyDown } }),
    [base, keyDown],
  );

  return (
    <DateFieldContext value={fieldContext}>
      <DatePickerContext value={context}>{field.element}</DatePickerContext>
    </DateFieldContext>
  );
}

DatePickerRoot.displayName = "DatePickerRoot";
