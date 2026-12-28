"use client";
import { useCallback, useMemo, useRef } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { createActionDetails } from "../internal/action/action-details.js";
import { dataAttr } from "../internal/data-attr.js";
import { compareDocumentOrder } from "../internal/dom-order.js";
import { useToolbarContext } from "../internal/toolbar-context.js";
import { transitionTypes } from "../internal/transition-types.js";
import type {
  ActionDetails,
  ChangeAction,
  ChangeReason,
  InferredValue,
  RenderProp,
  StateValue,
} from "../internal/types.js";
import { useControllableAction } from "../internal/action/use-controllable-action.js";
import { useDevAdvice } from "../internal/use-dev-warning.js";
import { useMountFixed } from "../internal/use-mount-fixed.js";
import { useItemOrder } from "../internal/use-item-order.js";
import type { ItemLayout } from "../internal/use-item-order.js";
import { useLatest } from "../internal/use-latest.js";
import { useNativeFocusgroup } from "../internal/use-native-focusgroup.js";
import { useRender } from "../internal/use-render.js";
import { useRovingFocus } from "../internal/use-roving-focus.js";
import { useValueSet } from "../internal/use-value-set.js";
import { applyPatch, EMPTY_SET, arraysEqual, sortByOrder } from "../internal/value-set.js";
import type { SetPatch, ValueSet } from "../internal/value-set.js";
import { ToggleGroupContext } from "./toggle-group-context.js";
import type { ToggleGroupContextValue, ToggleGroupOrientation } from "./toggle-group-context.js";

export type { ToggleGroupOrientation } from "./toggle-group-context.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Details passed as the second argument of `valueChangeAction`, in both modes: the set diff of
 * every set-valued component (conventions 2.2).
 */
export interface ToggleGroupValueChangeDetails<V extends string = string> extends ActionDetails {
  /**
   * Always `"activate"`: a ToggleGroup has no platform path (no form reset, no find-in-page). The
   * field exists because every change details type has it (conventions 2.2), so one handler types
   * against every component.
   */
  readonly reason: ChangeReason;
  /** Values this dispatch pressed (document order of their Items). Exclusive mode: `[next]` or `[]`. */
  readonly added: readonly V[];
  /** Values this dispatch released. Exclusive mode: `[previous]` or `[]`. */
  readonly removed: readonly V[];
}

/**
 * State of `ToggleGroup.Root`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface ToggleGroupRootState<V extends string = string> {
  /**
   * Optimistic pressed values in document order of the Items (exclusive mode: `[value]` or `[]`,
   * so one state shape serves both modes). The server render and the first client render use the
   * value's own order. Content rendered from it must not suspend.
   */
  readonly value: readonly V[];
  /** An action dispatched through this group is in flight. */
  readonly pending: boolean;
  /** The `disabled` prop. */
  readonly disabled: boolean;
  /** The effective orientation: the Toolbar's when inside one. */
  readonly orientation: ToggleGroupOrientation;
}

/**
 * The props both variants of `ToggleGroup.Root` share.
 *
 * @see https://ui.funstack.work/components/toggle-group
 */
export interface ToggleGroupRootBaseProps<V extends string = string> extends Omit<
  ComponentPropsWithRef<"div">,
  | "role"
  | "onKeyDown"
  | "onFocus"
  | "onBlur"
  | "onPointerDown"
  | "focusgroup"
  | "defaultValue"
  | "className"
  | "style"
  | "children"
> {
  /**
   * Axis of the arrow keys and `data-orientation`. Ignored inside a Toolbar (dev warning).
   *
   * @defaultValue `"horizontal"`
   */
  orientation?: ToggleGroupOrientation;
  /**
   * Whether arrows wrap from the last Item to the first. Ignored inside a Toolbar (dev warning).
   *
   * @defaultValue `true`
   */
  loop?: boolean;
  /**
   * Disables every Item: native `disabled` standalone, `aria-disabled="true"` inside a
   * `Toolbar.Root`, where a disabled Item stays in the Toolbar's arrow sequence (conventions 3.6).
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /**
   * Render `focusgroup="toolbar …"` and, where the browser implements it, let the browser move
   * focus between the Items. Chromium 150+ only; elsewhere the JS path stays active. Ignored
   * inside a Toolbar (a nested focusgroup would split the Toolbar's sequence; dev warning).
   *
   * @defaultValue `false`
   */
  experimental_focusGroup?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, ToggleGroupRootState<InferredValue<V>>>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, ToggleGroupRootState<InferredValue<V>>>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, ToggleGroupRootState<InferredValue<V>>>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, ToggleGroupRootState<InferredValue<V>>>;
}

/**
 * Props of `ToggleGroup.Root` in multiple mode (the default): any number of Items pressed, `value`
 * is a `string[]`.
 *
 * @see https://ui.funstack.work/components/toggle-group
 */
export interface ToggleGroupRootMultipleProps<
  V extends string = string,
> extends ToggleGroupRootBaseProps<V> {
  /**
   * `true` switches to exclusive mode (at most one Item pressed; see
   * `ToggleGroupRootExclusiveProps`).
   *
   * @defaultValue `false`
   */
  exclusive?: false;
  /**
   * Controlled pressed values. `[]` presses nothing; `undefined` means uncontrolled. Order is not
   * significant; duplicates ignored.
   */
  value?: readonly V[];
  /**
   * Initial pressed values in uncontrolled mode.
   *
   * @defaultValue `[]`
   */
  defaultValue?: readonly V[];
  /**
   * Runs inside the Root's transition whenever the set of pressed Items changes. Sync or async (a
   * Server Function may be passed directly); a rejection rolls the change back and is reported to
   * the nearest `ActionErrorProvider`. `next` is the whole set as a fresh array in document order;
   * `details.added` / `details.removed` say what changed. A `setState` after your own `await` is
   * not a Transition update; wrap it in `startTransition`. Prefer a functional update keyed by
   * `added` / `removed` when controlled.
   */
  valueChangeAction?: ChangeAction<
    InferredValue<V>[],
    ToggleGroupValueChangeDetails<InferredValue<V>>
  >;
  /**
   * Exclusive mode only: a type error here (TypeScript's union excess-property check would let it
   * through otherwise).
   */
  deselectable?: never;
}

/**
 * Props of `ToggleGroup.Root` in exclusive mode (`exclusive`): at most one Item pressed, `value` is
 * `string | null`.
 *
 * @see https://ui.funstack.work/components/toggle-group
 */
export interface ToggleGroupRootExclusiveProps<
  V extends string = string,
> extends ToggleGroupRootBaseProps<V> {
  /** At most one Item is pressed; `value` is `string | null`. */
  exclusive: true;
  /** Controlled pressed value. `null` presses nothing; `undefined` means uncontrolled. */
  value?: V | null;
  /**
   * Initial pressed value in uncontrolled mode.
   *
   * @defaultValue `null`
   */
  defaultValue?: V | null;
  /**
   * Whether pressing the pressed Item releases it (`next === null`). With `false` that press is a
   * no-op and dispatches nothing; `value` stays `string | null` because the group may start with
   * nothing pressed, but the action is then never called with `null`.
   *
   * @defaultValue `true`
   */
  deselectable?: boolean;
  /**
   * See {@link ToggleGroupRootMultipleProps.valueChangeAction}; `next` is the pressed value or
   * `null`.
   */
  valueChangeAction?: ChangeAction<V | null, ToggleGroupValueChangeDetails<V>>;
}

/**
 * Props of `ToggleGroup.Root`, discriminated on `exclusive`.
 *
 * @see https://ui.funstack.work/components/toggle-group
 */
export type ToggleGroupRootProps<V extends string = string> =
  | ToggleGroupRootMultipleProps<V>
  | ToggleGroupRootExclusiveProps<V>;

type GroupValue = readonly string[] | string | null;

/** Both variants as one shape, for the implementation. */
interface InternalProps extends ToggleGroupRootBaseProps {
  exclusive?: boolean;
  value?: GroupValue;
  defaultValue?: GroupValue;
  deselectable?: boolean;
  valueChangeAction?: ChangeAction<string[] | string | null, ToggleGroupValueChangeDetails>;
}

/** Standalone entry (design 6.2): the first pressed item, else the first item (radio-like). */
function pressedFirst(items: readonly HTMLElement[]): HTMLElement | undefined {
  return items.find((el) => el.getAttribute("aria-pressed") === "true") ?? items[0];
}

/** The Items' document order and their disabled values, as of the Root's last commit. */
interface ToggleGroupLayout extends ItemLayout {
  readonly disabled: readonly string[];
}

const NO_LAYOUT: ToggleGroupLayout = { order: [], disabled: [] };

/**
 * `<div role="group">` that owns the pressed set, the transition and, when standalone, the roving
 * focus over its Items (design/components/toggle-group.md 16.2). Inside a `Toolbar.Root` it runs
 * no engine of its own: its Items are members of the Toolbar's sequence.
 *
 * Owned keys (conventions 1.5): `role`, `data-orientation`, `data-pending`, `data-disabled`,
 * `focusgroup` (the token list standalone with the flag, removed otherwise: inside a Toolbar it
 * would split the Toolbar's single Tab stop); standalone also `onKeyDown`, `onFocus`, `onBlur`,
 * `onPointerDown`.
 *
 * @see https://ui.funstack.work/components/toggle-group
 */
export function ToggleGroupRoot<V extends {} = string>(
  props: ToggleGroupRootExclusiveProps<V & string>,
): ReactNode;
export function ToggleGroupRoot<V extends {} = string>(
  props: ToggleGroupRootMultipleProps<V & string>,
): ReactNode;
export function ToggleGroupRoot<V extends string = string>(
  props: ToggleGroupRootProps<V>,
): ReactNode;
export function ToggleGroupRoot(props: ToggleGroupRootProps) {
  const {
    exclusive = false,
    value,
    defaultValue,
    valueChangeAction,
    deselectable = true,
    orientation: orientationProp,
    loop: loopProp,
    disabled = false,
    experimental_focusGroup: focusgroupProp,
    className,
    style,
    children,
    render,
    ...rest
  } = props as InternalProps;

  const toolbar = useToolbarContext();
  const inToolbar = toolbar !== null;
  useDevAdvice(
    inToolbar && orientationProp !== undefined,
    isDev &&
      "ToggleGroup.Root: `orientation` is ignored inside a Toolbar.Root; the group follows the " +
        "Toolbar's orientation.",
  );
  useDevAdvice(
    inToolbar && loopProp !== undefined,
    isDev &&
      "ToggleGroup.Root: `loop` is ignored inside a Toolbar.Root; the Toolbar's `loop` applies.",
  );
  useDevAdvice(
    inToolbar && focusgroupProp === true,
    isDev &&
      "ToggleGroup.Root: `experimental_focusGroup` is ignored inside a Toolbar.Root. A nested " +
        "focusgroup would split the Toolbar's single Tab stop; set the flag on the Toolbar.Root.",
  );
  const orientation: ToggleGroupOrientation =
    toolbar?.orientation ?? orientationProp ?? "horizontal";
  const loop = loopProp ?? true;
  const flag = !inToolbar && focusgroupProp === true;

  // The mode is fixed at mount (design 3.1).
  const mountExclusive = useMountFixed(
    exclusive,
    isDev &&
      "ToggleGroup.Root: `exclusive` changed after mount. Switching between exclusive and " +
        "multiple mode is not supported; the group keeps the mode it mounted with.",
  );

  const controlledSet = useValueSet(value);
  const defaultSet = useValueSet(defaultValue);

  // Item registration (design 16.2): element → value, written from the Items' callback refs.
  const registry = useRef(new Map<HTMLElement, string>());
  const registerItem = useCallback((element: HTMLElement, itemValue: string) => {
    registry.current.set(element, itemValue);
    return () => {
      registry.current.delete(element);
    };
  }, []);
  const sortedItems = (): [HTMLElement, string][] =>
    [...registry.current].sort(([a], [b]) => compareDocumentOrder(a, b));
  /** Sorts by the Items' current document order. Reads the DOM: handlers and effects only. */
  const sortByDocument = (values: Iterable<string>): string[] =>
    sortByOrder(
      values,
      sortedItems().map(([, v]) => v),
    );

  /** The value the action receives. Reads the DOM: handlers and effects only. */
  const valueOf = (next: ValueSet) =>
    mountExclusive ? ([...next][0] ?? null) : sortByDocument(next);

  const { optimistic, committed, pending, dispatch } = useControllableAction<
    ValueSet,
    ToggleGroupValueChangeDetails
  >({
    controlled: controlledSet,
    defaultValue: defaultSet,
    initialValue: EMPTY_SET,
    action: valueChangeAction && ((next, details) => valueChangeAction(valueOf(next), details)),
    consumer: { prop: "valueChangeAction", action: valueChangeAction },
    transitionTypes: (_next, _prev, details) => [
      ...transitionTypes("toggle-group"),
      ...(details.added.length > 0 ? ["fsui-toggle-group-press"] : []),
      ...(details.removed.length > 0 ? ["fsui-toggle-group-release"] : []),
    ],
    // Multiple: a patch, re-based on the committed set; it is also how the uncontrolled commit is
    // folded over the resolved dispatches (conventions 3.3). Exclusive is single-valued: no
    // reducer, so the optimistic value is `next` and the latest dispatch commits it, like Tabs.
    reducer: mountExclusive ? undefined : (prev, _next, details) => applyPatch(prev, details),
    warn: { component: "ToggleGroup.Root", prop: "value" },
    log: { component: "ToggleGroup", state: "value", value: valueOf },
  });

  // Read by the stable `toggle`: a handler only runs against the committed UI.
  const latest = useLatest({ optimistic, exclusive: mountExclusive, deselectable });
  const toggle = useCallback(
    (itemValue: string, event: Event) => {
      const { optimistic, exclusive, deselectable } = latest.current;
      let patch: SetPatch;
      if (optimistic.has(itemValue)) {
        // Exclusive and not deselectable: pressing the pressed Item is a no-op (design 5.2).
        if (exclusive && !deselectable) return;
        patch = { added: [], removed: [itemValue] };
      } else {
        patch = { added: [itemValue], removed: exclusive ? [...optimistic] : [] };
      }
      dispatch(
        applyPatch(optimistic, patch),
        createActionDetails(event, { reason: "activate", ...patch }),
      );
    },
    [dispatch, latest],
  );

  // `state.value` is in document order; `focusgroupstart` also renders from which values have a
  // disabled Item.
  const { layout, renderedValue } = useItemOrder<ToggleGroupLayout>({
    optimistic,
    initial: NO_LAYOUT,
    read: () => {
      const items = sortedItems();
      return {
        order: items.map(([, v]) => v),
        disabled: items.filter(([el]) => el.matches(":disabled")).map(([, v]) => v),
      };
    },
    changed: (prev, next) =>
      flag && (!arraysEqual(next.order, prev.order) || !arraysEqual(next.disabled, prev.disabled)),
    duplicateMessage:
      isDev &&
      ((duplicate) =>
        `ToggleGroup.Item: two Items share the value "${duplicate}" in one ToggleGroup.Root. ` +
        "Item values must be unique; both follow the same pressed state."),
  });

  const native = useNativeFocusgroup(flag);

  const focusgroupStartValue =
    flag && !disabled
      ? (renderedValue.find(
          (v) =>
            (layout.order.length === 0 || layout.order.includes(v)) && !layout.disabled.includes(v),
        ) ?? null)
      : null;

  const rootRef = useRef<HTMLElement | null>(null);
  const roving = useRovingFocus(rootRef, {
    enabled: !inToolbar,
    orientation,
    loop,
    native,
    entry: pressedFirst,
    memory: false,
  });

  const context = useMemo<ToggleGroupContextValue>(
    () => ({
      optimistic,
      committed,
      pending,
      disabled,
      orientation,
      focusgroupStartValue,
      toggle,
      registerItem,
    }),
    [
      optimistic,
      committed,
      pending,
      disabled,
      orientation,
      focusgroupStartValue,
      toggle,
      registerItem,
    ],
  );

  const state: ToggleGroupRootState = { value: renderedValue, pending, disabled, orientation };

  const focusgroup = flag
    ? `toolbar ${orientation === "vertical" ? "block" : "inline"} ${loop ? "wrap" : "nowrap"} nomemory`
    : undefined;

  const element = useRender<ComponentPropsWithRef<"div">, ToggleGroupRootState>({
    defaultElement: "div",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps: {
      role: "group",
      "data-orientation": orientation,
      "data-pending": dataAttr(pending),
      "data-disabled": dataAttr(disabled),
      // Inside a Toolbar the group has no engine: the keys are not owned there.
      ...(!inToolbar && roving),
      // Owned in every mode (conventions 1.5): without the flag, or inside a Toolbar, a `render`
      // element's own `focusgroup` would work against the JS engine or the Toolbar's.
      focusgroup,
    },
    ref: rootRef,
  });

  return <ToggleGroupContext value={context}>{element}</ToggleGroupContext>;
}

ToggleGroupRoot.displayName = "ToggleGroupRoot";
