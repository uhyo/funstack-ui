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
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { dataAttr } from "../internal/data-attr.js";
import { consumeEscape, isEscapeRequest } from "../internal/escape-key.js";
import { mergeTokenLists } from "../internal/merge-props.js";
import { transitionTypes } from "../internal/transition-types.js";
import type {
  ActionDetails,
  ChangeAction,
  ChangeReason,
  Orientation,
  RenderProp,
  StateValue,
} from "../internal/types.js";
import { useDevAdvice } from "../internal/use-dev-warning.js";
import { FieldContext } from "../internal/form/field-context.js";
import { useFieldControl, useFieldValueChange } from "../internal/form/use-field-control.js";
import { useLatest } from "../internal/use-latest.js";
import { useNativeGroupReconciliation } from "../internal/form/use-native-group-reconciliation.js";
import { syncValueTracker } from "../internal/form/sync-value-tracker.js";
import { useResetTarget } from "../internal/form/use-form-reset.js";
import { useLeftDraft } from "../internal/form/use-left-draft.js";
import { useLateCommit, useRefusalAdvice } from "../internal/form/use-late-commit.js";
import { useNextValidity } from "../internal/form/use-next-validity.js";
import { sortByDocumentOrder } from "../internal/dom-order.js";
import { useRegisterCount } from "../internal/use-register-count.js";
import { useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { useHideEffect } from "../internal/action/use-hide-effect.js";
import { isRendered } from "../internal/is-rendered.js";
import { useStepCommit } from "../internal/action/use-step-commit.js";
import {
  clampToNeighbours,
  equalValues,
  nearestThumb,
  platformDefault,
  pointerValue,
  resolveTie,
  sanitize,
  shapeOf,
  sliderGeometry,
  tiedRange,
  toArray,
} from "./slider-arithmetic.js";
import { SliderContext } from "./slider-context.js";
import type { SliderContextValue, SliderFieldWiring } from "./slider-context.js";
import { useSliderDevWarnings } from "./use-slider-dev-warnings.js";
import { useThumbRegistry } from "./use-thumb-registry.js";

/** One number (one thumb) or one number per thumb, in ascending order. */
export type SliderValue = number | readonly number[];

/**
 * The `next` value `Slider.Root`'s actions receive for a value of type `T`: a `number` for one
 * thumb, a fresh mutable `number[]` for several (a copy per call, so a Server Function typed
 * `(next: number[])` fits), as MultiSelect's and Combobox's `next`.
 */
export type SliderActionValue<T extends SliderValue> = T extends number ? number : number[];

/** The arrow-key axis and layout of a Slider. */
export type SliderOrientation = Orientation;

/** Details passed as the second argument of `Slider.Root`'s `valueChangeAction` (each step). */
export interface SliderValueChangeDetails extends ActionDetails {
  /**
   * `"activate"`: the user moved a thumb (`details.event` is the native `input` event for a key
   * press, the `pointerdown` / `pointermove` / `pointerup` for a drag, the `keydown` for a
   * JS-normalised key).
   * `"platform"`: a form reset (the `reset` event) or a value found in the inputs at mount
   * (`undefined`).
   * `"dismiss"` (`undefined`): the slider shows the saved value again. The commit action rejected
   * (uncontrolled mode), or a value left unsaved because it was invalid ended without a step:
   * Escape, a form reset to the saved value, `disabled` or `readOnly`.
   */
  readonly reason: ChangeReason;
  /** Index of the thumb that moved; `null` on a platform path or a revert, where several may change. */
  readonly thumb: number | null;
  /**
   * The slider would be valid holding this value: inside a Field, `validate` for it (a range is
   * never invalid natively, so `true` without one). Not a server error. Information only: this
   * action hears every step (conventions 2.2); a gesture that ends on an invalid value does not
   * call `valueCommitAction`, a form reset to one does.
   */
  readonly valid: boolean;
}

/** Details passed as the second argument of `Slider.Root`'s `valueCommitAction` (each gesture). */
export interface SliderValueCommitDetails extends ActionDetails {
  /**
   * `"activate"`: a gesture ended (`details.event` is the native `change` event for a key press,
   * or the `keyup` or `blur` where Firefox fires none, the `pointerup` / `pointercancel` / `lostpointercapture` for a drag, the `keydown` for a
   * JS-normalised key). `"platform"`: a form reset (the `reset` event) or mount reconciliation
   * (`undefined`). Never `"dismiss"`.
   */
  readonly reason: ChangeReason;
  /** Index of the thumb the gesture moved; `null` on a platform path. */
  readonly thumb: number | null;
  /**
   * A Field's `validate` returns no message for this value. `false` only for a form reset to a
   * value it refuses.
   */
  readonly valid: boolean;
}

/**
 * State of `Slider.Root` and `Slider.Label`, passed to the function forms of `className`,
 * `style`, `children` and `render`.
 */
export interface SliderRootState<T extends SliderValue = number> {
  /**
   * The value the thumbs show: the value a gesture has reached while a pointer is captured, a
   * step or commit is in flight or that value is `unsaved`, else the optimistic value. Content
   * rendered from it must not suspend.
   */
  readonly value: T;
  /** `value` as an array, one entry per thumb, in thumb order. */
  readonly values: readonly number[];
  /**
   * The thumbs show a value that was not saved, because a Field's `validate` refused it
   * (`data-unsaved`). Ends with a gesture to a valid value, Escape on a thumb, a form reset,
   * `disabled` or `readOnly`.
   */
  readonly unsaved: boolean;
  /** A step or commit dispatched through this Slider is in flight. */
  readonly pending: boolean;
  /** A pointer is captured on a thumb. */
  readonly dragging: boolean;
  /** The `orientation` prop. */
  readonly orientation: SliderOrientation;
  /** The `disabled` prop, or the enclosing Field's. */
  readonly disabled: boolean;
  /** The `readOnly` prop, or the enclosing Field's (`data-readonly`). */
  readonly readOnly: boolean;
  /**
   * Inside a `Field.Root`: an error is shown for the field (`data-invalid` on the Root and the
   * Thumbs). `false` outside.
   */
  readonly invalid: boolean;
  /** The `min` prop. */
  readonly min: number;
  /** The `max` prop. */
  readonly max: number;
  /** The `step` prop. */
  readonly step: number;
}

/**
 * Props of `Slider.Root`. `T` is `number` (one thumb) or `readonly number[]` (one entry per
 * thumb), inferred from `value` / `defaultValue`.
 *
 * @see https://ui.funstack.work/components/slider
 */
export interface SliderRootProps<T extends SliderValue = number> extends Omit<
  ComponentPropsWithRef<"div">,
  | "defaultValue"
  | "role"
  | "className"
  | "style"
  | "children"
  // The value attributes are the native inputs' (design 8): never authored.
  | "aria-valuemin"
  | "aria-valuemax"
  | "aria-valuenow"
  | "aria-valuetext"
  | "aria-orientation"
> {
  /** Controlled value: one number, or one per thumb in ascending order. `undefined`: uncontrolled. */
  value?: T;
  /**
   * Initial value in uncontrolled mode; also the form-reset target (latest value).
   *
   * @defaultValue the platform's midpoint, `min + (max - min) / 2`, snapped to `step`
   */
  defaultValue?: T;
  /**
   * Runs inside the Root's step transition on every step: each pointer move, each key press,
   * each platform change, and the revert after a rejected commit (`reason: "dismiss"`,
   * uncontrolled). Awaited; `data-pending` meanwhile (without this action a step starts no
   * transition and is never pending). Adopt the value here in a controlled
   * parent (`setValue(next)` in the sync prefix is a transition update). Not the place for a
   * save: a pending async action entangles every transition in the app, and while its promise is
   * unsettled only the newest step waits to be told. A `setState` after your own `await` needs `startTransition`. With several thumbs
   * `next` is a fresh `number[]`.
   */
  valueChangeAction?: ChangeAction<SliderActionValue<T>, SliderValueChangeDetails>;
  /**
   * Runs inside the Root's commit transition once per gesture: pointer release, each key press,
   * a form reset, a value found at mount. Never called with a value of the user's that a Field's
   * `validate` refuses: the thumbs stay on it, unsaved, and it is committed when it becomes valid
   * without another gesture. A form reset is the one call with `details.valid` `false`. Awaited; the thumb keeps the gesture's value and shows
   * `data-pending` until it settles; in uncontrolled mode the value is committed when it
   * resolves and reverts to the previous value if it rejects. May be a Server Function. With
   * several thumbs `next` is a fresh `number[]`.
   */
  valueCommitAction?: ChangeAction<SliderActionValue<T>, SliderValueCommitDetails>;
  /**
   * Lower bound of the range.
   *
   * @defaultValue `0`
   */
  min?: number;
  /**
   * Upper bound of the range. A `max` that is not on the step grid from `min` is unreachable, as
   * on a native range (dev warning).
   *
   * @defaultValue `100`
   */
  max?: number;
  /**
   * Must be positive. Values snap to `min + n × step`.
   *
   * @defaultValue `1`
   */
  step?: number;
  /**
   * Minimum number of steps between two adjacent thumbs.
   *
   * @defaultValue `0` (thumbs may share a value)
   */
  minStepsBetweenThumbs?: number;
  /**
   * Layout and arrow-key axis. Vertical sliders have `min` at the bottom.
   *
   * @defaultValue `"horizontal"`
   */
  orientation?: SliderOrientation;
  /**
   * `aria-valuetext` for a thumb, from the value it shows. Set it when the number alone is not
   * meaningful ("3 of 5 stars", "Tuesday"). Default: none (the number is announced).
   */
  getAriaValueText?: (value: number, index: number) => string;
  /**
   * Form field name for every thumb's input (a Thumb's own `name` wins). With several thumbs,
   * read with `FormData.getAll()`.
   */
  name?: string;
  /** The `form` attribute for every thumb's input (a Thumb's own `form` wins). */
  form?: string;
  /**
   * Disables every input (native `disabled`; not submitted) and the pointer. Never set while
   * pending. Inside a `Field.Root`, the Field's `disabled` also applies.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /**
   * Every input stays focusable and is submitted, and nothing steps or commits: the pointer
   * does nothing, the keys that move a range are cancelled, and a native change that arrives
   * anyway is written back. Renders `aria-readonly="true"` on every input and `data-readonly` on
   * every part. Turning it on during a drag ends the stepping; the gesture commits where it
   * stopped. Inside a `Field.Root`, the Field's `readOnly` also applies.
   *
   * @defaultValue `false`
   */
  readOnly?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, SliderRootState<T>>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, SliderRootState<T>>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, SliderRootState<T>>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, SliderRootState<T>>;
}

const isDev = process.env.NODE_ENV !== "production";

const STEP_TYPES = transitionTypes("slider", "change");

/** The keys that move a native range; cancelled while read-only (conventions 3.6.1 rule 6). */
const RANGE_KEYS: ReadonlySet<string> = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
  "PageUp",
  "PageDown",
]);
const COMMIT_TYPES = transitionTypes("slider", "commit");

/** The `details` fields of both actions. */
interface SliderDetailsFields {
  readonly reason: ChangeReason;
  readonly thumb: number | null;
}

/**
 * The `details.valid` patch of a slider (field-form.md 7.5): each enabled, named thumb input
 * submits its next value, in document order per name (the order of `formData.getAll(name)`).
 */
function thumbPatch(
  registry: ReadonlyMap<number, HTMLInputElement>,
  next: readonly number[],
): (formData: FormData) => void {
  return (formData) => {
    const inputs = sortByDocumentOrder([...registry], ([, input]) => input).filter(
      ([, input]) => input.name !== "" && !input.disabled,
    );
    for (const name of new Set(inputs.map(([, input]) => input.name))) formData.delete(name);
    for (const [index, input] of inputs) {
      const v = next[index];
      if (v !== undefined) formData.append(input.name, String(v));
    }
  };
}

/**
 * The action as the step core calls it (`next: T`), handing the consumer's action a fresh
 * `number[]` for an array value (`SliderActionValue<T>`).
 */
function withFreshArray<T extends SliderValue, D extends ActionDetails>(
  action: ChangeAction<SliderActionValue<T>, D> | undefined,
): ChangeAction<T, D> | undefined {
  if (action === undefined) return undefined;
  return (next, details) => {
    const value: SliderValue = next;
    return action(
      (typeof value === "number" ? value : [...value]) as SliderActionValue<T>,
      details,
    );
  };
}

function replaceAt(values: readonly number[], index: number, value: number): readonly number[] {
  return values.map((v, i) => (i === index ? value : v));
}

/** Writes each registered input's `defaultValue` (the attribute a form reset restores). */
function writeDefaults(
  registry: ReadonlyMap<number, HTMLInputElement>,
  target: readonly number[],
): void {
  for (const [index, input] of registry) {
    const entry = target[index];
    if (entry !== undefined) input.defaultValue = String(entry);
  }
}

/** Writes `values` into the registered inputs, where they differ. */
function writeValues(
  registry: ReadonlyMap<number, HTMLInputElement>,
  values: readonly number[],
): void {
  for (const [index, input] of registry) {
    const v = values[index];
    if (v !== undefined && input.value !== String(v)) input.value = String(v);
  }
}

/** A pointer captured on a Thumb or the Track (design 4.1). */
interface ActiveGesture {
  readonly pointerId: number;
  readonly thumb: number;
  /** Detaches the gesture's listeners. */
  readonly detach: () => void;
}

/**
 * Owns the slider's state (design/components/slider.md 2): the committed value through
 * `useControllableAction` with `valueCommitAction` (once per gesture), each step through its own
 * transition (`valueChangeAction`), and the value a gesture has reached in the urgent lane
 * (`live`), which the thumbs show while a pointer is captured or anything is in flight. Also the
 * pointer gesture, the Thumb registry, mount reconciliation and form reset, and the geometry
 * custom properties `--slider-start`, `--slider-end` and `--slider-value-<i>`.
 *
 * Owned keys (conventions 1.2): `role` (`"group"` with several thumbs), `aria-labelledby` (the
 * Label's id while a Label is mounted and there are several thumbs; token-merged with the
 * consumer's), `data-pending`, `data-unsaved`, `data-dragging`, `data-orientation`, `data-disabled`,
 * `data-readonly`. The custom
 * properties are merged into `style`, where the consumer's entries win.
 *
 * Inside a `Field.Root` (design 9.4) the Root calls `useFieldControl`: with one thumb, Thumb 0's
 * input is the Field's labelable control; with several, the Root registers itself as the group
 * and also owns the Field label in `aria-labelledby`, the Field's `aria-describedby` and
 * `data-invalid`. `name` / `disabled` / `readOnly` default from the Field.
 */
function SliderRootImpl<T extends SliderValue = number>(props: SliderRootProps<T>) {
  const {
    value,
    defaultValue,
    valueChangeAction,
    valueCommitAction,
    min = 0,
    max = 100,
    step: stepProp = 1,
    minStepsBetweenThumbs = 0,
    orientation = "horizontal",
    getAriaValueText,
    name: nameProp,
    form,
    disabled: disabledProp = false,
    readOnly: readOnlyProp = false,
    className,
    style,
    children,
    render,
    ...rest
  } = props;

  const stepValid = Number.isFinite(stepProp) && stepProp > 0;
  const step = stepValid ? stepProp : 1;
  const gap = Math.max(0, minStepsBetweenThumbs) * step;

  const id = useId();
  const labelId = `${id}-label`;

  // The shape (one number or an array) is fixed at mount (design 3.1).
  const [shape] = useState<"number" | "array">(() => shapeOf(value ?? defaultValue) ?? "number");
  const fromArray = useCallback(
    (values: readonly number[]): T => (shape === "number" ? values[0] : values) as T,
    [shape],
  );

  // --- State (design 2) ----------------------------------------------------------------------

  const [gestureThumb, setGestureThumb] = useState<number | null>(null);
  const nextValidity = useNextValidity();
  const enclosingField = use(FieldContext);
  const adviseRefusal = useRefusalAdvice("Slider.Root");
  const activeGesture = useRef<ActiveGesture | null>(null);
  /** The Thumb of the latest key step. */
  const steppedThumb = useRef<number | null>(null);
  const trackRef = useRef<HTMLElement | null>(null);

  // Each action call gets its own copy of an array value (design 3.1): the value inside is also
  // the optimistic and shown state, which a consumer's mutation of `next` must not reach.
  const stepAction = useMemo(() => withFreshArray(valueChangeAction), [valueChangeAction]);
  const commitAction = useMemo(() => withFreshArray(valueCommitAction), [valueCommitAction]);

  // The step and commit core (design 2.4), shared with NumberField; values are arrays inside.
  // A controlled array is often a new object each render (`value={[low, high]}`). Kept by
  // content, as `useValueSet` keeps the set-valued owners', so that an urgent re-render of the
  // parent with an equal value is no change: the hook's `deferred` would lag behind a new
  // identity and flash `data-pending` for one commit. Slider values are finite
  // numbers, so JSON round-trips them.
  const valueKey = value === undefined ? undefined : JSON.stringify(value);
  const stableValue = useMemo(
    () => (valueKey === undefined ? undefined : (JSON.parse(valueKey) as T)),
    [valueKey],
  );
  const {
    shown,
    shownRef,
    optimisticShown: optimisticValues,
    unsaved,
    pending,
    pendingSource: pendingThumb,
    step: stepTo,
    commit: commitGesture,
    openGesture,
    captureGesture,
    markGestureStart,
    takeEdit,
    endKept,
    isKept,
    commitKept,
  } = useStepCommit<T, readonly number[], number, SliderDetailsFields>({
    controlled: stableValue,
    defaultValue,
    initialValue: platformDefault(min, max, step) as T,
    stepAction,
    commitAction,
    consumerActions: { step: valueChangeAction, commit: valueCommitAction },
    stepTypes: STEP_TYPES,
    commitTypes: COMMIT_TYPES,
    warn: { component: "Slider.Root", prop: "value" },
    log: { component: "Slider", state: "value" },
    toShown: toArray,
    fromShown: fromArray,
    equals: equalValues,
    details: (reason, thumb) => ({ reason, thumb }),
    // A range is never invalid (design 9), so only `validate` refuses a value; it sees each
    // thumb's next value (`registry` is declared below, read in events).
    isValid: (next) => nextValidity(true, thumbPatch(registry, next)),
    keepsLive: true,
    onInvalid: (next, _thumb, reason) => {
      if (reason === "platform") return;
      // The Field reads the inputs, which react-dom writes only at the commit.
      writeValues(registry, next);
      // Spoken when the error appears, not again at each key press from there.
      enclosingField?.showCommitError(!enclosingField.state.invalid);
      adviseRefusal(
        formElement.current,
        typeof children === "function" || typeof render === "function",
      );
    },
    captured: gestureThumb !== null,
  });

  // --- Inside a Field.Root (design 9.4) ------------------------------------------------------

  // One thumb: its input is the Field's labelable control. Several: the Root (`role="group"`)
  // registers, `Field.Label` drops `for` and names the group through `aria-labelledby`.
  const thumbCount = shown.length;
  const field = useFieldControl({
    labelable: thumbCount === 1,
    name: nameProp,
    disabled: disabledProp,
    readOnly: readOnlyProp,
    component: "Slider.Root",
  });
  const fieldName = field.fieldName;
  const name = field.name;
  const disabled = field.disabled;
  const readOnly = field.readOnly;
  const fieldId = field.id;
  const thumbId = useCallback(
    (index: number) => (index === 0 && fieldId !== undefined ? fieldId : `${id}-thumb-${index}`),
    [id, fieldId],
  );
  const rootRef = thumbCount > 1 ? field.ref : undefined;
  useDevAdvice(
    field.inField && field.required,
    isDev &&
      "Slider.Root: a range is never empty, so `required` on the enclosing Field.Root has no " +
        "effect on the slider.",
  );
  // A pointer gesture and the JS-normalised keys fire no `input` / `change` the Field hears:
  // tell it at the commit, when the optimistic value changes (design 9.4.4). `"activate"`
  // dismisses a shown server error, a rollback does not.
  // An unsaved value is in the inputs with no optimistic value either.
  useFieldValueChange((unsaved ? shown : optimisticValues).join("\u0000"), takeEdit, {
    name: field.name,
  });
  const {
    "aria-labelledby": fieldLabelledBy,
    "aria-describedby": fieldDescribedBy,
    "aria-invalid": fieldInvalid,
    "data-invalid": fieldDataInvalid,
  } = field.attributes;
  const inField = field.inField;
  const fieldRef = field.ref;
  const fieldWiring = useMemo<SliderFieldWiring | null>(() => {
    if (!inField) return null;
    const single = thumbCount === 1;
    return {
      inputRef: single ? fieldRef : undefined,
      describedBy: single ? fieldDescribedBy : undefined,
      invalid: fieldInvalid,
      dataInvalid: fieldDataInvalid,
      name: fieldName,
    };
  }, [inField, fieldRef, thumbCount, fieldDescribedBy, fieldInvalid, fieldDataInvalid, fieldName]);

  const latest = useLatest({
    min,
    max,
    step,
    gap,
    orientation,
    disabled,
    readOnly,
  });

  // --- Thumb registry ------------------------------------------------------------------------

  const { registry, registerThumb, formElement } = useThumbRegistry();

  // --- Labels --------------------------------------------------------------------------------

  // The ref is for the dev warning, which can run before the re-render the registration scheduled.
  const {
    count: labelCount,
    register: registerLabel,
    countRef: labelCountRef,
  } = useRegisterCount();

  // --- Residual browser paths: mount reconciliation and form reset (design 9.2, 9.3) --------

  // Neither mode's target given: the current value (controlled after an uncontrolled mount), else
  // the platform default.
  const resetBase = useResetTarget(value, defaultValue);
  const resetTarget = (): readonly number[] =>
    toArray(resetBase ?? value ?? platformDefault(min, max, step));

  const readCurrent = (): readonly number[] =>
    shownRef.current.map((v, index) => {
      const input = registry.get(index);
      if (input === undefined) return v;
      const read = Number(input.value);
      return Number.isFinite(read) ? read : v;
    });

  const { onItemMounted } = useNativeGroupReconciliation<readonly number[]>({
    element: formElement,
    readCurrent,
    readDefault: () => {
      // The reset algorithm wrote the values past react-dom's value tracker (rule 6).
      for (const input of registry.values()) syncValueTracker(input);
      const target = resetTarget();
      // Back to the saved value: no commit, one `"dismiss"` for the preview channel (design 2.3).
      if (equalValues(target, optimisticValues)) endKept();
      return target;
    },
    // An unsaved value is not the slider's: a reset to the same one still makes it that.
    base: () => (isKept() ? optimisticValues : shownRef.current),
    // Compare as the DOM would hold the values: a consumer's off-grid value is sanitised by the
    // browser (not by jsdom), and that is not a platform change.
    equals: (a, b) => {
      const reference = shownRef.current;
      return equalValues(
        sanitize(a, reference, min, max, step, gap),
        sanitize(b, reference, min, max, step, gap),
      );
    },
    onPlatformChange: (next, event) => {
      if (next.length !== shownRef.current.length) return;
      openGesture();
      stepTo(next, null, "platform", event);
      commitGesture(null, "platform", event);
    },
    // Read-only (internal-hooks 3.8 rule 10): a key pressed before hydration is undone.
    readOnly,
    restore: () => writeValues(registry, shownRef.current),
    writeAfterReset: () => writeValues(registry, shownRef.current),
    onResetEvent: () => {
      // react-dom writes `defaultValue = value` after every update of a controlled input, so the
      // reset target is written here, right before the browser's reset algorithm reads it.
      writeDefaults(registry, resetTarget());
    },
  });

  // An unsaved value that became valid with no gesture (conventions 3.3.1 rule 6).
  useLateCommit({
    element: formElement,
    owns: (node) => [...registry.values()].some((input) => input === node),
    isOpen: isKept,
    isKept,
    isValid: () => nextValidity(true, thumbPatch(registry, shownRef.current)),
    commit: commitKept,
  });

  // An open gesture starts from the unsaved value, and its end leaves that on the value of then.
  useLeftDraft({
    value: valueKey,
    pending,
    isHeld: isKept,
    isInside: () => false,
    end: () => endKept(true),
  });

  // `disabled` or `readOnly` turning on ends an unsaved value (conventions 3.3.1 rule 5).
  useLayoutEffect(() => {
    if (disabled || readOnly) endKept();
  }, [disabled, readOnly, endKept]);

  // --- Keyboard (design 4.2) -----------------------------------------------------------------

  const inputStep = useCallback(
    (index: number, raw: number, event: Event) => {
      if (!Number.isFinite(raw)) return;
      const before = shownRef.current;
      if (index >= before.length) return;
      // A key press is a one-step gesture: it starts at the value shown before it.
      if (stepTo(replaceAt(before, index, raw), index, "activate", event)) {
        markGestureStart(before);
        steppedThumb.current = index;
      }
    },
    [markGestureStart, shownRef, stepTo],
  );

  const inputCommit = useCallback(
    (index: number, event: Event) => {
      // A pointer gesture commits at its release.
      if (activeGesture.current !== null) return;
      // Read-only: nothing was stepped, so there is nothing to commit (a stray native `change`).
      if (latest.current.readOnly) return;
      commitGesture(index, "activate", event);
    },
    [commitGesture, latest],
  );

  const inputKeyDown = useCallback(
    (index: number, event: KeyboardEvent) => {
      const {
        orientation: axis,
        disabled: off,
        min: lo,
        max: hi,
        step: inc,
        gap: g,
        readOnly: ro,
      } = latest.current;
      if (off) return;
      // Read-only (conventions 3.6.1 rule 6): the keys that move a range are cancelled, with a
      // modifier too, so the browser steps nothing and no native `input` fires.
      if (ro) {
        if (RANGE_KEYS.has(event.key)) event.preventDefault();
        return;
      }
      if (event.key === "Escape") {
        // An unsaved value goes back to the saved one and the key is consumed (conventions 15).
        if (!isEscapeRequest(event) || activeGesture.current !== null || !endKept()) return;
        consumeEscape(event);
        return;
      }
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      // Vertical: Firefox decreases a vertical range on ArrowRight; the APG says increase.
      // Horizontal RTL: the track is mirrored (min on the right), so ArrowLeft increases;
      // Chromium and Firefox mirror a native range, WebKit does not (design 7). LTR stays native.
      let increaseKey: "ArrowLeft" | "ArrowRight";
      if (axis === "vertical") {
        increaseKey = "ArrowRight";
      } else {
        // Read at the keydown: the direction may come from any ancestor and change at any time.
        const input = event.currentTarget as Element | null;
        if (input === null || getComputedStyle(input).direction !== "rtl") return;
        increaseKey = "ArrowLeft";
      }
      event.preventDefault();
      const before = shownRef.current;
      const current = before[index];
      if (current === undefined) return;
      const delta = event.key === increaseKey ? inc : -inc;
      const next = replaceAt(
        before,
        index,
        clampToNeighbours(before, index, current + delta, lo, hi, inc, g),
      );
      if (activeGesture.current !== null) {
        stepTo(next, index, "activate", event);
        return;
      }
      openGesture();
      stepTo(next, index, "activate", event);
      commitGesture(index, "activate", event);
    },
    [commitGesture, endKept, latest, openGesture, shownRef, stepTo],
  );

  // --- Pointer (design 4.1) ------------------------------------------------------------------

  const warnedNoTrack = useRef(false);
  const beginGesture = useCallback(
    (index: number | null, event: PointerEvent, element: HTMLElement) => {
      const { disabled: off, readOnly: ro } = latest.current;
      if (off || ro || event.button !== 0 || activeGesture.current !== null) return;
      // Disabled by the platform (an ancestor `<fieldset disabled>`): the range inputs match
      // `:disabled` while the Root's state does not see it, and the Track and Thumb spans still
      // take the pointer (conventions 3.6). Read at the press, like the direction.
      for (const input of registry.values()) {
        if (input.matches(":disabled")) return;
      }
      const track = trackRef.current;
      if (track === null) {
        if (isDev && !warnedNoTrack.current) {
          warnedNoTrack.current = true;
          console.error(
            "Slider.Thumb: a pointer press needs a Slider.Track to map the pointer to a value. " +
              "Without a Track the slider is keyboard-only.",
          );
        }
        return;
      }
      // No text selection, no focus change through the compatibility `mousedown`.
      event.preventDefault();
      const rtl = getComputedStyle(track).direction === "rtl";

      const valueAt = (clientX: number, clientY: number): number => {
        const { min: lo, max: hi, orientation: axis } = latest.current;
        const rect = (trackRef.current ?? track).getBoundingClientRect();
        return pointerValue(rect, clientX, clientY, axis, rtl, lo, hi);
      };
      const moveTo = (thumb: number, raw: number, cause: Event): void => {
        const { min: lo, max: hi, step: inc, gap: g, readOnly: ro } = latest.current;
        // Read-only turned on during the gesture (conventions 3.6.1 rule 12): no further step;
        // the release commits where it stopped.
        if (ro) return;
        const before = shownRef.current;
        if (thumb >= before.length) return;
        stepTo(
          replaceAt(before, thumb, clampToNeighbours(before, thumb, raw, lo, hi, inc, g)),
          thumb,
          "activate",
          cause,
        );
      };

      const start = valueAt(event.clientX, event.clientY);
      const startValues = shownRef.current;
      // A press on a Thumb that shares its value with a neighbour (stacked thumbs) moves the one
      // that can go toward the pointer, the Track's tie rule; when the press is exactly on the
      // value, the first move decides. Otherwise a Thumb press moves that Thumb.
      const tied = index === null ? null : tiedRange(startValues, index);
      /** The thumb the gesture moves; `null` while a press on stacked thumbs is undecided. */
      let decided: number | null =
        index === null ? nearestThumb(startValues, start) : tied ? resolveTie(tied, start) : index;
      /** The thumb shown as dragging and focused meanwhile. */
      let thumb = decided ?? index ?? 0;
      const pointerId = event.pointerId;
      try {
        element.setPointerCapture(pointerId);
      } catch {
        // An inactive pointer id (a synthetic event): the gesture still follows the element.
      }

      const decide = (raw: number): boolean => {
        if (decided !== null) return true;
        decided = resolveTie(tied, raw);
        if (decided === null) return false;
        if (decided !== thumb) {
          thumb = decided;
          setGestureThumb(thumb);
          registry.get(thumb)?.focus({ focusVisible: false } as FocusOptions);
        }
        return true;
      };
      const follow = (pointerEvent: PointerEvent): void => {
        const raw = valueAt(pointerEvent.clientX, pointerEvent.clientY);
        if (decide(raw)) moveTo(thumb, raw, pointerEvent);
      };

      // Hidden with its effects running (a `hidden` attribute, a closed `<details>`): the track has
      // no size to compute a value from, so the gesture ends on its last one (internal-hooks.md
      // 3.8 rule 13).
      const onScreen = (): boolean => isRendered(trackRef.current ?? track);
      const onMove = (moveEvent: PointerEvent): void => {
        if (moveEvent.pointerId !== pointerId) return;
        if (onScreen()) follow(moveEvent);
        else end(moveEvent);
      };
      const end = (cause: Event): void => {
        detach();
        activeGesture.current = null;
        setGestureThumb(null);
        commitGesture(thumb, "activate", cause);
      };
      const onEnd = (endEvent: PointerEvent): void => {
        if (endEvent.pointerId !== pointerId) return;
        // The release position is the gesture's last (an engine may coalesce the final move
        // into the `pointerup`); a cancel or a lost capture keeps the last move's value.
        if (endEvent.type === "pointerup" && onScreen()) follow(endEvent);
        end(endEvent);
      };
      const detach = (): void => {
        element.removeEventListener("pointermove", onMove);
        element.removeEventListener("pointerup", onEnd);
        element.removeEventListener("pointercancel", onEnd);
        element.removeEventListener("lostpointercapture", onEnd);
      };
      element.addEventListener("pointermove", onMove);
      element.addEventListener("pointerup", onEnd);
      element.addEventListener("pointercancel", onEnd);
      element.addEventListener("lostpointercapture", onEnd);

      activeGesture.current = { pointerId, thumb, detach };
      setGestureThumb(thumb);
      // A capture alone holds `live` on screen, from what is shown (a press exactly on the
      // current value steps nothing).
      captureGesture();
      // `:focus-visible` does not match after a pointer press, as on a native range.
      registry.get(thumb)?.focus({ focusVisible: false } as FocusOptions);
      if (decided !== null) moveTo(thumb, start, event);
    },
    [captureGesture, commitGesture, latest, registry, shownRef, stepTo],
  );

  // Hidden mid-gesture (tabs.md 5.8): no `pointerup` or `keyup` is heard any more, so the gesture
  // ends as at a lost capture, on its last value. Before the effect below, which drops it.
  useHideEffect(() => {
    const drag = activeGesture.current;
    if (drag !== null) {
      drag.detach();
      activeGesture.current = null;
      setGestureThumb(null);
    }
    commitGesture(drag?.thumb ?? steppedThumb.current, "activate", undefined);
  });

  // An unmount mid-gesture leaves no listener behind.
  useEffect(
    () => () => {
      activeGesture.current?.detach();
      activeGesture.current = null;
    },
    [],
  );

  // --- Development warnings ------------------------------------------------------------------

  useSliderDevWarnings({
    stepProp,
    stepValid,
    min,
    max,
    step,
    value,
    defaultValue,
    shape,
    // Inside a Field, `Field.Label` names the group (design 9.4.2).
    unnamedGroup:
      shown.length > 1 &&
      !inField &&
      rest["aria-label"] === undefined &&
      rest["aria-labelledby"] === undefined,
    labelCountRef,
  });

  // --- Render --------------------------------------------------------------------------------

  const count = shown.length;
  const geometry = sliderGeometry(shown, min, max);

  const shownValue = fromArray(shown);
  const dragging = gestureThumb !== null;
  const invalid = fieldInvalid === "true";
  const state = useMemo<SliderRootState<T>>(
    () => ({
      value: shownValue,
      values: shown,
      unsaved,
      pending,
      dragging,
      orientation,
      disabled,
      readOnly,
      invalid,
      min,
      max,
      step,
    }),
    [
      shownValue,
      shown,
      unsaved,
      pending,
      dragging,
      orientation,
      disabled,
      readOnly,
      invalid,
      min,
      max,
      step,
    ],
  );

  // Memoised: the functions are stable, so this changes only with the state below.
  const context = useMemo<SliderContextValue>(
    () => ({
      state: state as SliderRootState<SliderValue>,
      shown,
      min,
      max,
      step,
      gap,
      orientation,
      disabled,
      readOnly,
      pending,
      draggingThumb: gestureThumb,
      pendingThumb,
      name,
      form,
      getAriaValueText,
      labelId,
      thumbId,
      trackRef,
      inputStep,
      inputCommit,
      inputKeyDown,
      beginGesture,
      registerThumb,
      registerLabel,
      onItemMounted,
      field: fieldWiring,
    }),
    [
      state,
      shown,
      min,
      max,
      step,
      gap,
      orientation,
      disabled,
      readOnly,
      pending,
      gestureThumb,
      pendingThumb,
      name,
      form,
      getAriaValueText,
      labelId,
      thumbId,
      inputStep,
      inputCommit,
      inputKeyDown,
      beginGesture,
      registerThumb,
      registerLabel,
      onItemMounted,
      fieldWiring,
    ],
  );

  // Several thumbs: the Field's label, then `Slider.Label` while one is mounted (the consumer's
  // tokens come first through the merge). Only when there is one: an owned `undefined` would
  // remove the consumer's own tokens.
  const labelledBy =
    count > 1 ? mergeTokenLists(fieldLabelledBy, labelCount > 0 ? labelId : undefined) : "";
  const libraryProps: Partial<ComponentPropsWithRef<"div">> & DataAttributes = {
    role: count > 1 ? "group" : undefined,
    ...(labelledBy !== "" ? { "aria-labelledby": labelledBy } : {}),
    // The group element is described (read when focus enters it); one thumb: its input is.
    ...(count > 1 && fieldDescribedBy !== undefined
      ? { "aria-describedby": fieldDescribedBy }
      : {}),
    // Inside a Field only (`aria-invalid` goes on the inputs, never on the group).
    ...(inField ? { "data-invalid": fieldDataInvalid } : {}),
    "data-pending": dataAttr(pending),
    "data-unsaved": dataAttr(unsaved),
    "data-dragging": dataAttr(dragging),
    "data-orientation": orientation,
    "data-disabled": dataAttr(disabled),
    "data-readonly": dataAttr(readOnly),
  };

  const element = useRender<ComponentPropsWithRef<"div">, SliderRootState<T>>({
    defaultElement: "div",
    render,
    state,
    className,
    // The geometry properties lose to the consumer's own entries (design 3.1).
    style,
    libraryStyle: geometry as CSSProperties,
    styleId: id,
    children,
    props: rest,
    libraryProps,
    ref: rootRef,
  });

  return <SliderContext value={context}>{element}</SliderContext>;
}

SliderRootImpl.displayName = "SliderRoot";

/**
 * `Slider.Root`. Overloaded so that the value's shape is inferred from `value` / `defaultValue`
 * as `number` or `readonly number[]` (an array literal would otherwise infer a mutable
 * `number[]`), and every action and state function receives that shape (design 3.1).
 *
 * @see https://ui.funstack.work/components/slider
 */
export const SliderRoot = SliderRootImpl as {
  (props: SliderRootProps<number>): ReactNode;
  (props: SliderRootProps<readonly number[]>): ReactNode;
  (props: SliderRootProps<SliderValue>): ReactNode;
  displayName?: string;
};
