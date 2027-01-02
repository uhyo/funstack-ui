"use client";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { createActionDetails } from "../internal/action/action-details.js";
import { dataAttr } from "../internal/data-attr.js";
import { transitionTypes } from "../internal/transition-types.js";
import type {
  ActionDetails,
  ChangeAction,
  ChangeReason,
  InferredValue,
  RenderProp,
  StateValue,
} from "../internal/types.js";
import {
  intendedValue,
  useControllableAction,
} from "../internal/action/use-controllable-action.js";
import { useFieldValueChange } from "../internal/form/use-field-control.js";
import { useFieldsetGroup } from "../internal/form/use-fieldset-group.js";
import { useNextValidity } from "../internal/form/use-next-validity.js";
import { setEntries } from "../internal/form/validity.js";
import { useItemOrder } from "../internal/use-item-order.js";
import type { ItemLayout } from "../internal/use-item-order.js";
import { useNativeGroupReconciliation } from "../internal/form/use-native-group-reconciliation.js";
import { useLatest } from "../internal/use-latest.js";
import { useRender } from "../internal/use-render.js";
import { useValueSet } from "../internal/use-value-set.js";
import { applyPatch, EMPTY_SET, setsEqual, sortByOrder } from "../internal/value-set.js";
import type { ValueSet } from "../internal/value-set.js";
import { CheckboxGroupContext, enabledValues } from "./checkbox-group-context.js";
import type { CheckboxGroupContextValue, CheckboxGroupPatch } from "./checkbox-group-context.js";

const isDev = process.env.NODE_ENV !== "production";

/** Details passed as the second argument of `valueChangeAction`. */
export interface CheckboxGroupValueChangeDetails<V extends string = string> extends ActionDetails {
  /**
   * `"activate"`: the user toggled an Item or a Parent (click, Space, label click; `event` is the
   * native `click`). `"platform"`: the checked boxes changed with no user event the library saw:
   * a form reset (`event` is the `reset` event), or a value found at mount (`event` is
   * `undefined`), which clicks before hydration or the browser restoring the form may have
   * caused.
   */
  readonly reason: ChangeReason;
  /** Values this dispatch checked, in document order of their Items (values with no Item last). */
  readonly added: readonly V[];
  /** Values this dispatch unchecked, same order. */
  readonly removed: readonly V[];
  /**
   * The group would be valid holding this value: `required` ("at least one") and, inside a
   * Field, `validate` for the next set. Not a server error. Information only: the change is
   * dispatched either way (conventions 2.2).
   */
  readonly valid: boolean;
}

/**
 * State of `CheckboxGroup.Root`, `CheckboxGroup.Label`, passed to the function forms of
 * `className`, `style`, `children` and `render`.
 */
export interface CheckboxGroupRootState<V extends string = string> {
  /**
   * Optimistic checked values, in document order of the Items as of the Root's last render
   * (values with no Item last). Items reordered by a component that re-renders without the Root
   * keep the previous order here until the Root renders again; `next` and `details` of
   * `valueChangeAction` always read the current DOM order. The server render and the first client
   * render use the value's own order. Content rendered from it must not suspend.
   */
  readonly value: readonly V[];
  /** An action dispatched through this group is in flight. */
  readonly pending: boolean;
  /** The `disabled` prop (or the enclosing `Field.Root`'s). */
  readonly disabled: boolean;
  /** Inside a `Field.Root`: an error is shown for the field (`data-invalid`). `false` outside. */
  readonly invalid: boolean;
  /** The `required` prop, or the enclosing Field's. */
  readonly required: boolean;
  /** The `readOnly` prop, or the enclosing Field's (`data-readonly`). */
  readonly readOnly: boolean;
}

/**
 * Props of `CheckboxGroup.Root`.
 *
 * @see https://ui.funstack.work/components/checkbox-group
 */
export interface CheckboxGroupRootProps<V extends string = string> extends Omit<
  ComponentPropsWithRef<"fieldset">,
  | "className"
  | "style"
  | "children"
  | "defaultValue"
  | "defaultChecked"
  | "name"
  | "disabled"
  | "form"
> {
  /**
   * Controlled checked values. `[]` checks nothing; `undefined` means uncontrolled. Order is not
   * significant and duplicates are ignored: the value is a set.
   *
   * A form reset returns each box to the `checked` it had when *that box* mounted (React sets
   * `defaultChecked` once, from the initial `checked`). The reset is offered to
   * `valueChangeAction` as a `"platform"` change; for a stable target use `defaultValue`.
   */
  value?: readonly V[];
  /**
   * Initial values in uncontrolled mode. Also the values a form reset returns
   * to: the latest prop value is mirrored into the boxes' `defaultChecked`.
   *
   * @defaultValue `[]`
   */
  defaultValue?: readonly V[];
  /**
   * Runs inside the Root's transition whenever the set of checked values changes. May be sync or
   * async (also a Server Function); a rejection rolls the change back and is reported to the
   * nearest `ActionErrorProvider`.
   *
   * `next` is the whole set as a fresh array in document order of the Items; treat it as a set.
   * `details.added` / `details.removed` say what changed. When controlled and updating after
   * your own `await`, prefer a functional update keyed by `added` / `removed` over
   * `setValue(next)`: two overlapping actions completing out of order would otherwise land the
   * older whole set last. A `setState` placed after your own `await` is not a Transition update;
   * wrap it in `startTransition` (React limitation). `details.event.preventDefault()` is not a
   * veto; use controlled mode to veto a change.
   */
  valueChangeAction?: ChangeAction<
    InferredValue<V>[],
    CheckboxGroupValueChangeDetails<InferredValue<V>>
  >;
  /**
   * The `name` shared by every Item (form data key: `formData.getAll(name)`). Pass a real name
   * when the group is inside a `<form>` you submit.
   *
   * @defaultValue a `useId()` value
   */
  name?: string;
  /** The `form` attribute, applied to the fieldset and to every Item. */
  form?: string;
  /**
   * "At least one Item must be checked." Rendered as native `required` on every Item while no
   * enabled Item is checked, and on none once one is: values with no Item and checked disabled
   * Items (neither is submitted) do not satisfy it. Until the Items have mounted (server HTML,
   * before hydration) any checked value satisfies it. Not exposed on the fieldset (ARIA does not
   * allow `aria-required` on role `group`): say it in the `Label` or through `aria-describedby`.
   *
   * @defaultValue `false`
   */
  required?: boolean;
  /**
   * Renders `<fieldset disabled>`: every Item and Parent is disabled and unfocusable.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /**
   * The checked boxes stay as they are: every Item and Parent is focusable and the group is
   * submitted, but no click, Space or label toggles a box (the click is cancelled, so no `input`
   * or `change` fires) and nothing dispatches. Renders `aria-readonly="true"` on every Item and
   * Parent (the `group` role has no such state) and `data-readonly` on every part; the computed
   * "at least one" `required` is withheld. Also `true` when the enclosing `Field.Root` is
   * read-only.
   *
   * @defaultValue `false`
   */
  readOnly?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, CheckboxGroupRootState<InferredValue<V>>>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, CheckboxGroupRootState<InferredValue<V>>>;
  /**
   * The Label, Parents and Items. The function form receives the optimistic value; must not
   * suspend.
   */
  children?: StateValue<ReactNode, CheckboxGroupRootState<InferredValue<V>>>;
  /** Replace the rendered element. Must keep a `<fieldset>`. */
  render?: RenderProp<ComponentPropsWithRef<"fieldset">, CheckboxGroupRootState<InferredValue<V>>>;
}

/** Value → "has an Item without its own `disabled`", over the registered Items. */
type ItemRegistry = Map<object, { readonly value: string; readonly disabled: boolean }>;

function summarize(registry: ItemRegistry): Map<string, boolean> {
  const items = new Map<string, boolean>();
  for (const { value, disabled } of registry.values()) {
    items.set(value, (items.get(value) ?? false) || !disabled);
  }
  return items;
}

function disabledOf(items: ReadonlyMap<string, boolean> | null): ValueSet {
  if (items === null) return EMPTY_SET;
  const disabled = new Set<string>();
  for (const [value, enabled] of items) if (!enabled) disabled.add(value);
  return disabled.size === 0 ? EMPTY_SET : disabled;
}

function mapsEqual(a: ReadonlyMap<string, boolean>, b: ReadonlyMap<string, boolean>): boolean {
  if (a.size !== b.size) return false;
  for (const [k, v] of a) if (b.get(k) !== v) return false;
  return true;
}

const NO_ORDER: ItemLayout = { order: [] };

/** The group's Items: checkboxes of this `name` in the fieldset (Parents have none). */
function readItems(fieldset: HTMLFieldSetElement | null, name: string): HTMLInputElement[] {
  if (fieldset === null) return [];
  return [...fieldset.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].filter(
    (box) => box.name === name,
  );
}

/**
 * `<fieldset>` that owns the group's state (a set of values), the transition, the shared `name`,
 * the form-reset listener, the mount reconciliation and the group-level `required`
 * (design/components/checkbox-group.md 14.3). Carries `data-pending` while `valueChangeAction`
 * is in flight. Its implicit role is `group`; no `role` is written.
 *
 * Owned keys (conventions 1.2): `disabled`, `form`, `data-pending`, `data-disabled`,
 * `data-readonly`; inside a
 * `Field.Root` also `aria-labelledby` (→ `Field.Label`, token-merged), `aria-describedby`
 * (token-merged), `aria-invalid` and `data-invalid`, and `name` / `required` / `disabled` default
 * from the Field.
 *
 * Unlike RadioGroup, Items may hydrate after their Root (a Suspense boundary between them): a
 * click before an Item hydrated is reconciled when it does.
 *
 * @see https://ui.funstack.work/components/checkbox-group
 */
export function CheckboxGroupRoot<V extends {} = string>(
  props: CheckboxGroupRootProps<V & string>,
): ReactNode;
export function CheckboxGroupRoot({
  value,
  defaultValue,
  valueChangeAction,
  name: nameProp,
  form,
  required: requiredProp,
  disabled: disabledProp,
  readOnly: readOnlyProp,
  className,
  style,
  children,
  render,
  ...rest
}: CheckboxGroupRootProps) {
  // `required` is "at least one" (design section 7).
  const { field, name, required, disabled, readOnly, invalid, fieldsetRef, rootRef } =
    useFieldsetGroup({
      component: "CheckboxGroup.Root",
      name: nameProp,
      disabled: disabledProp,
      required: requiredProp,
      readOnly: readOnlyProp,
    });
  /** Parent reports waiting for the next mount read (design 8.1). */
  const parentReports = useRef<{ values: readonly string[]; checked: boolean }[]>([]);

  // Item registration (design 6.2, 7): each Item reports its value and own `disabled` from a
  // layout effect. The ref is current for the residual-path reads; the state, set only when the
  // summary changes, is what render uses. `null` until an Item registered, so the server render
  // and the hydration render (which cannot know) agree.
  const itemRegistry = useRef<ItemRegistry>(new Map());
  const [items, setItems] = useState<ReadonlyMap<string, boolean> | null>(null);
  const registerItem = useCallback((value: string, disabled: boolean) => {
    const publish = () => {
      const next = summarize(itemRegistry.current);
      setItems((prev) => (prev !== null && mapsEqual(prev, next) ? prev : next));
    };
    const token = {};
    itemRegistry.current.set(token, { value, disabled });
    publish();
    return () => {
      itemRegistry.current.delete(token);
      publish();
    };
  }, []);
  const disabledItems = useMemo(() => disabledOf(items), [items]);

  const controlledSet = useValueSet(value);
  const defaultSet = useValueSet(defaultValue);

  /** Sorts by the Items' current document order. Reads the DOM: handlers and effects only. */
  const documentOrder = (): string[] =>
    readItems(fieldsetRef.current, name).map((item) => item.value);
  const sortByDocument = (values: Iterable<string>): string[] =>
    sortByOrder(values, documentOrder());

  // `details.valid` (field-form.md 7.5): computed, never read, since a Parent click changes the
  // Items only in the next commit. The native half is the derived `required` below
  // (`itemsRequired`) for the next set; the patch is what the form submits for it: the values
  // whose Item is enabled, in document order.
  const nextValidity = useNextValidity();
  const validity = (): ((next: ValueSet) => boolean) => {
    const registry = summarize(itemRegistry.current);
    const order = documentOrder();
    const check = nextValidity.now();
    return (next) => {
      const submitted = sortByOrder(next, order).filter((v) => registry.get(v) === true);
      const missing =
        required &&
        !readOnly &&
        !disabled &&
        (registry.size === 0 ? next.size === 0 : submitted.length === 0);
      return check(!missing, setEntries(name, submitted, disabled));
    };
  };

  const { optimistic, committed, pending, dispatch, latestInFlight, writes } =
    useControllableAction<ValueSet, CheckboxGroupValueChangeDetails>({
      controlled: controlledSet,
      defaultValue: defaultSet,
      initialValue: EMPTY_SET,
      action:
        valueChangeAction && ((next, details) => valueChangeAction(sortByDocument(next), details)),
      consumer: { prop: "valueChangeAction", action: valueChangeAction },
      transitionTypes: (_next, _prev, details) => [
        ...transitionTypes("checkbox-group"),
        ...(details.added.length > 0 ? ["fsui-checkbox-group-check"] : []),
        ...(details.removed.length > 0 ? ["fsui-checkbox-group-uncheck"] : []),
      ],
      // A patch, re-based on the committed set, and applied to the uncontrolled value when it
      // resolved (conventions 3.3). A form reset is absolute: `dispatchPatch` dispatches it with
      // `whole`, so it bypasses this reducer and leaves nothing of the changes before it.
      reducer: (prev, _next, details) => applyPatch(prev, details),
      validity,
      warn: { component: "CheckboxGroup.Root", prop: "value" },
      log: { component: "CheckboxGroup", state: "value", value: sortByDocument },
    });
  // Deliberately no warning when neither `value` nor `defaultValue` is given: an empty group is
  // the HTML default (design 3.1).

  const base = (): ValueSet => intendedValue(latestInFlight, optimistic);
  const writeItems = () => {
    const want = base();
    for (const item of readItems(fieldsetRef.current, name)) item.checked = want.has(item.value);
  };

  /** The latest dispatch was a form reset (see `reducer`); read by `dispatchEqualReset`. */
  const latestIsReset = useRef(false);
  /**
   * Dispatches `patch` on top of `from`, with the details of design 3.1. `reset`: a form reset,
   * dispatched whole (absolute, see `reducer`).
   */
  const dispatchPatch = (
    from: ValueSet,
    patch: CheckboxGroupPatch,
    reason: ChangeReason,
    event: Event | undefined,
    reset = false,
  ): void => {
    const added = sortByDocument(patch.added);
    const removed = sortByDocument(patch.removed);
    const next = applyPatch(from, { added, removed });
    const details = createActionDetails(event, {
      reason,
      added,
      removed,
      valid: validity()(next),
    });
    latestIsReset.current = reset;
    dispatch(next, details, { whole: reset });
  };

  /**
   * The group as the DOM shows it (`checked`) or as a form reset leaves it (`defaultChecked`),
   * laid over `base()` so that values with no Item are kept (they have no DOM to read).
   */
  const readDom = (prop: "checked" | "defaultChecked"): Map<string, boolean> =>
    new Map(readItems(fieldsetRef.current, name).map((item) => [item.value, item[prop]]));
  const readGroup = (
    prop: "checked" | "defaultChecked",
    from: ValueSet,
    dom: ReadonlyMap<string, boolean> = readDom(prop),
  ): Set<string> => {
    const next = new Set(from);
    for (const [v, isChecked] of dom) {
      if (isChecked) next.add(v);
      else next.delete(v);
    }
    return next;
  };

  /**
   * The Root's own mount reconciliation ran: later member mounts are "late" (8.3). Set after the
   * adapter's mount effect; reset by the cleanup (StrictMode included).
   */
  const rootMounted = useRef(false);
  /**
   * Late mounts: the members' `checked` read in the first late member's mount layout effect. The
   * adapter reads the group in a microtask, but the Items' registration re-renders the group
   * right after the layout effects, and that re-render re-applies each Item's `checked`, erasing a
   * click made before the Item hydrated. Every member of the commit is in the DOM by then.
   */
  const lateSnapshot = useRef<Map<string, boolean> | null>(null);

  // The residual browser paths (design section 8): one dispatch per group, from here. Items and
  // Parents that mount after the Root report through `onItemMounted`.
  const { onItemMounted: onMemberMounted } = useNativeGroupReconciliation<ValueSet>({
    element: fieldsetRef,
    readCurrent: () => {
      const next = readGroup("checked", base(), lateSnapshot.current ?? undefined);
      lateSnapshot.current = null;
      // A Parent clicked before hydration means what its click means: check / uncheck all of its
      // values whose Items are enabled (8.1, 6.2). Read from the registry ref: the Items of this
      // commit registered before this runs, and render has not caught up yet.
      const disabledNow = disabledOf(summarize(itemRegistry.current));
      for (const report of parentReports.current) {
        for (const v of enabledValues(report.values, disabledNow)) {
          if (report.checked) next.add(v);
          else next.delete(v);
        }
      }
      parentReports.current = [];
      return next;
    },
    // Uncontrolled: start from `defaultValue`, so values with no Item return to it too (they have
    // no `defaultChecked` to read). Controlled: from `base()`, as for the mount read; the parent
    // decides.
    readDefault: () =>
      readGroup("defaultChecked", value === undefined ? (defaultSet ?? EMPTY_SET) : base()),
    base,
    equals: setsEqual,
    // checkbox-group.md 5.4: a reset is absolute (the `reducer` above), so while a change is in
    // flight it is dispatched even when its target equals the intended value; otherwise a failure
    // of that change would roll the group back past the reset. Not when the latest dispatch is
    // itself a reset: nothing after it could be rolled back, and repeated resets stay one dispatch.
    // Controlled: the parent decides.
    dispatchEqualReset: () =>
      value === undefined && latestInFlight() !== null && !latestIsReset.current,
    onPlatformChange: (next, event, path) => {
      const from = base();
      const added = [...next].filter((v) => !from.has(v));
      const removed = [...from].filter((v) => !next.has(v));
      dispatchPatch(from, { added, removed }, "platform", event, path === "reset");
    },
    // Read-only: boxes clicked before hydration are put back, nothing dispatched (the Parents
    // undo their own click when they mount).
    readOnly,
    restore: writeItems,
    writeAfterReset: writeItems,
  });

  useLayoutEffect(() => {
    rootMounted.current = true;
    return () => {
      rootMounted.current = false;
    };
  }, []);
  const onItemMounted = (el: HTMLInputElement | null) => {
    const late = rootMounted.current;
    if (late && lateSnapshot.current === null) lateSnapshot.current = readDom("checked");
    onMemberMounted(el);
    // A snapshot the adapter did not consume (it queues one read per commit, before this).
    if (late) {
      queueMicrotask(() => {
        lateSnapshot.current = null;
      });
    }
  };

  // The state's `value` is in document order (design 14.6: Item values are unique).
  const { renderedValue } = useItemOrder({
    optimistic,
    initial: NO_ORDER,
    read: () => ({ order: readItems(fieldsetRef.current, name).map((item) => item.value) }),
    duplicateMessage:
      isDev &&
      ((duplicate) =>
        `CheckboxGroup.Item: two Items share the value "${duplicate}" in one ` +
        `CheckboxGroup.Root. Item values must be unique; both boxes follow the same value.`),
  });

  // Read-only bars the group from validation (conventions 3.6.1 rule 5): no computed `required`.
  const itemsRequired =
    required &&
    !readOnly &&
    (items === null ? optimistic.size === 0 : ![...optimistic].some((v) => items.get(v) === true));
  // Inside a Field: the Items' `checked` and derived `required` are written by React after the
  // click's `change` (a Parent checks Items with no event of their own), so the Field re-reads
  // validity and `validate` after the commit (design/components/field-form.md 7.2).
  useFieldValueChange(`${[...optimistic].sort().join("\u0000")}|${String(itemsRequired)}`);

  // `aria-invalid` is not supported on role `group` (ARIA 1.2 made it widget-specific): inside a
  // Field it goes on every Item (a `checkbox`) instead; the fieldset keeps `data-invalid` and
  // `aria-describedby`, read when focus enters the group.
  const { "aria-invalid": fieldInvalid, ...groupAttributes } = field.attributes;

  // `renderedValue` is a fresh array on every render: keyed on its contents.
  const renderedKey = JSON.stringify(renderedValue);
  const state = useMemo<CheckboxGroupRootState>(
    () => ({
      value: JSON.parse(renderedKey) as string[],
      pending,
      disabled,
      invalid,
      required,
      readOnly,
    }),
    [renderedKey, pending, disabled, invalid, required, readOnly],
  );

  // The context's callbacks are stable (handlers and member effects only: they read the last
  // committed render), so the context changes only with the values below.
  const latest = useLatest({ optimistic, onItemMounted, sortByDocument, dispatchPatch });
  const callbacks = useMemo(
    () => ({
      onItemMounted: (el: HTMLInputElement | null) => latest.current.onItemMounted(el),
      reportParent: (values: readonly string[], checked: boolean) => {
        parentReports.current.push({ values, checked });
      },
      sortByDocument: (values: Iterable<string>) => latest.current.sortByDocument(values),
      toggle: (item: string, checked: boolean, event: Event) => {
        const { optimistic, dispatchPatch } = latest.current;
        // No-op rule against the optimistic set (conventions 2.3 item 8).
        if (optimistic.has(item) === checked) return;
        const patch = checked ? { added: [item], removed: [] } : { added: [], removed: [item] };
        dispatchPatch(optimistic, patch, "activate", event);
      },
      apply: (patch: CheckboxGroupPatch, event: Event) => {
        const { optimistic, dispatchPatch } = latest.current;
        const added = patch.added.filter((v) => !optimistic.has(v));
        const removed = patch.removed.filter((v) => optimistic.has(v));
        if (added.length === 0 && removed.length === 0) return;
        dispatchPatch(optimistic, { added, removed }, "activate", event);
      },
    }),
    [latest],
  );
  const contextDefault = value === undefined ? (defaultSet ?? EMPTY_SET) : undefined;
  const context = useMemo<CheckboxGroupContextValue>(
    () => ({
      name,
      form,
      fieldInvalid,
      required: itemsRequired,
      disabledItems,
      registerItem,
      optimistic,
      committed,
      state,
      writes,
      defaultValue: contextDefault,
      ...callbacks,
    }),
    [
      name,
      form,
      fieldInvalid,
      itemsRequired,
      disabledItems,
      registerItem,
      optimistic,
      committed,
      state,
      writes,
      contextDefault,
      callbacks,
    ],
  );

  const element = useRender<ComponentPropsWithRef<"fieldset">, CheckboxGroupRootState>({
    defaultElement: "fieldset",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps: {
      ...groupAttributes,
      disabled,
      form,
      "data-pending": dataAttr(pending),
      "data-disabled": dataAttr(disabled),
      "data-readonly": dataAttr(readOnly),
    },
    ref: rootRef,
  });

  return <CheckboxGroupContext value={context}>{element}</CheckboxGroupContext>;
}

CheckboxGroupRoot.displayName = "CheckboxGroupRoot";
