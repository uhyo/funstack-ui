// No "use client": the pure half of `useRender`, usable from a directive-free part (a Root that
// may run as a Server Component, design/components/progress.md 8.1 and implementation note 14.1).
import { cloneElement, createElement, isValidElement, use } from "react";
import type { CSSProperties, MouseEvent, ReactNode, Ref } from "react";
import { warnOnce } from "./dev-warn.js";
import { recipeStyle } from "./inline-style-recipes.js";
import type { StyleRecipe } from "./inline-style-recipes.js";
import { mergeProps, mergeRefs } from "./merge-props.js";
import type { RenderProp, StateValue } from "./types.js";

export interface ElementLikeProps {
  className?: string | undefined;
  style?: CSSProperties | undefined;
  children?: ReactNode;
  ref?: Ref<unknown> | undefined;
}

/** `data-*` attributes are valid JSX but absent from the element prop types. */
export type DataAttributes = { [key: `data-${string}`]: string | undefined };

export interface RenderElementOptions<Props extends ElementLikeProps, State> {
  /** Intrinsic element rendered when `render` is not given. */
  defaultElement: string;
  render: RenderProp<Props, State> | undefined;
  state: State;
  className: StateValue<string | undefined, State> | undefined;
  style: StateValue<CSSProperties | undefined, State> | undefined;
  children: StateValue<ReactNode, State> | undefined;
  /**
   * The part's pass-through props for the element. A `render` element's own props win over
   * these. Their `ref` is replaced by `ref` below.
   */
  props: Omit<Props, "className" | "style" | "children"> & DataAttributes;
  /**
   * Library-controlled attributes the part computes (`role`, `aria-*` state, id wiring, `data-*`
   * state, the library's own event handlers). These win over a `render` element's props
   * (conventions 1.2).
   */
  libraryProps?: Partial<Omit<Props, "className" | "style" | "children">> & DataAttributes;
  /**
   * The element's ref, already merged from the library's ref, the consumer's `ref` and the
   * `render` element's ref. The `render` element's own ref is not attached separately.
   */
  ref: Ref<unknown> | undefined;
  /**
   * The part's constant library styles (design/placement.md 12.1): their entries sit under
   * `libraryStyle`, and while the style is withheld their tokens are `data-fsui-style`.
   */
  styleRecipe?: readonly StyleRecipe[] | undefined;
  /**
   * The part's library entries that no recipe covers (values: a slider's percentage, an anchor
   * name), merged with the recipes' (they never share a property) and under the consumer's
   * `style` (conventions 1.3).
   */
  libraryStyle?: CSSProperties | undefined;
  /**
   * While set, the element has no `style` (the consumer's and a `render` element's included, and
   * none in the props a function-form `render` receives) and carries these `data-fsui-style`
   * tokens instead (`undefined`: no attribute). Decided by `useStyleWithheld`; `undefined` while
   * the style is rendered. `data-fsui-style` is owned either way.
   */
  withheld?: { readonly tokens: string | undefined } | undefined;
  /**
   * The part is unavailable (conventions 3.6.2): the element's only `onClick` is `cancelClick`
   * (`true`) or the given handler (the `<summary>` Triggers, whose cancel leaves a click on a
   * nested control alone); the pass-through and `render` element `onClick`s are dropped. While
   * the element is not natively disabled it is no invoker either (rule 5): `popoverTarget`,
   * `commandfor` and `command` are owned as `undefined`. Use `availability` to compute it.
   */
  unavailable?: boolean | ((event: MouseEvent<HTMLElement>) => void) | undefined;
  /**
   * A pure trigger ignoring while pending (`whilePending="ignore"`, conventions 2.5.1 and 3.6.2):
   * read at the click, and while it returns `true` the click runs no `onClick` at all (the
   * element's, the pass-through one, the library's) and is cancelled, as with `unavailable`. A
   * press of the primary mouse button then moves no focus: its `mousedown` is cancelled after every
   * `onMouseDown` ran. Read at the event rather than from the render because the guard is the synchronous in-flight
   * counter: in a held-commit window the part still shows `aria-disabled` but accepts the click
   * (design/components/button.md 5.2). The click itself is passed, for a development message.
   */
  ignoresNow?: ((click?: MouseEvent<HTMLElement>) => boolean) | undefined;
}

const isDev = process.env.NODE_ENV !== "production";

const REACT_LAZY_TYPE = Symbol.for("react.lazy");
const REACT_MEMO_TYPE = Symbol.for("react.memo");
const REACT_FORWARD_REF_TYPE = Symbol.for("react.forward_ref");

interface LazyNode {
  $$typeof: symbol;
  _payload: unknown;
  _init: (payload: unknown) => unknown;
}

function isLazy(value: unknown): value is LazyNode {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { $$typeof?: unknown }).$$typeof === REACT_LAZY_TYPE
  );
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { then?: unknown }).then === "function"
  );
}

/**
 * What `resolveRender` returns for a lazy that resolved to a component (`render={LazyComp}`, a
 * `React.lazy` component passed without JSX): not the function form, which would call the
 * component as `render(props, state)`. Neither an element nor a function, so `renderElement`
 * renders the default element and warns.
 */
class LazyComponentRender {
  readonly name: string;
  constructor(component: unknown) {
    const named = component as { displayName?: unknown; name?: unknown };
    this.name = String(named.displayName ?? named.name ?? "");
  }
}

/**
 * The value a `render` prop stands for (conventions 1.2): itself, or for a **lazy element**
 * (`$$typeof` `react.lazy`) the value it resolves to, unwrapped through nested lazies. A
 * Server Component's element prop can reach a part as a lazy wrapper when its Flight chunk is
 * still blocked (the dev stream of `next dev`, #226); `isValidElement` rejects the wrapper, so
 * without this the part would drop the element and render a different one in SSR than on the
 * client.
 *
 * Undocumented React behaviour: the lazy object's shape (`_init(_payload)` returns the value or
 * throws a thenable while pending), shared by the Flight client's wrapper and `React.lazy`, and
 * read the same way by React's reconciler and `Children`. Pinned by `render-lazy.test.tsx`,
 * which uses both a Flight-shaped wrapper and a real `React.lazy`. The value is returned as it
 * resolved, not flattened: an array stays an array (not an element, `renderElement` warns, as
 * for a plain array), a component becomes a `LazyComponentRender`.
 *
 * Pending: the outermost lazy's thenable goes to `use()`, which suspends the part and replays
 * it when the thenable settles. A thenable of a **nested** lazy (one the outer lazy resolved
 * to) is thrown as is, a plain Suspense suspension: on a replay the outer lazy no longer throws,
 * so `use()` would meet the nested thenable at the outer one's index (React's "uncached
 * promise"). A thenable thrown again after `use()` saw it settle (a lazy that breaks the
 * contract) is thrown as is too, so this cannot loop. A rejected lazy throws its error. Called
 * during render only, by every reader of `render`: `useRender`, `renderElement`, the predicates
 * below and the parts that read `render.type` / `render.props`.
 */
export function resolveRender<R>(render: R): R {
  if (!isLazy(render)) return render;
  let value: unknown = render;
  let depth = 0;
  const settled = new Set<unknown>();
  while (isLazy(value)) {
    const lazy: LazyNode = value;
    try {
      value = lazy._init(lazy._payload);
      depth++;
    } catch (thrown) {
      if (!isThenable(thrown) || depth > 0 || settled.has(thrown)) throw thrown;
      // Throws to suspend while pending; returns once the thenable has settled, and the next
      // pass of the initializer returns the value.
      // oxlint-disable-next-line react-hooks/rules-of-hooks -- `use` may be called conditionally; this runs during the render of every caller
      use(thrown);
      settled.add(thrown);
    }
  }
  return (typeof value === "function" ? new LazyComponentRender(value) : value) as R;
}

function describeRender(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "an array";
  if (typeof value === "string") return "a string";
  if (value instanceof LazyComponentRender) {
    return `a lazy component${value.name === "" ? "" : ` (${value.name})`}, not an element`;
  }
  const type = (value as { $$typeof?: unknown } | undefined)?.$$typeof;
  if (type === REACT_MEMO_TYPE || type === REACT_FORWARD_REF_TYPE) {
    return "a component (memo / forwardRef), not an element";
  }
  return `a value of type ${typeof value}`;
}

/**
 * Warns in development when a resolved `render` is neither an element, a function nor
 * `undefined`: the part would otherwise silently drop it and render its default element.
 * Called behind `isDev`, so the message does not reach a production bundle.
 */
function warnInvalidRender(render: unknown, defaultElement: string): void {
  if (render === undefined || typeof render === "function" || isValidElement(render)) return;
  const what = describeRender(render);
  warnOnce(
    `render:invalid:${defaultElement}:${what}`,
    `FUNSTACK UI: a part's \`render\` prop is ${what}, which is neither an element nor a ` +
      `function; the part renders its default <${defaultElement}> instead. Pass an element ` +
      "(`render={<X />}`, not `render={X}`), a function `(props, state) => …`, or nothing.",
  );
}
export function resolveStateValue<T, State>(value: StateValue<T, State>, state: State): T {
  return typeof value === "function" ? (value as (state: State) => T)(state) : value;
}

/**
 * Whether a part whose default element is a `<button>` should add `type="button"` (conventions
 * 1.2): no `render`, the function form (it receives button props and decides itself what to
 * spread), a host `<button>` element, or a **component** element (assumed to render a
 * `<button>`; if it renders a link, `type` is a harmless ignored attribute, while a missing
 * `type` on a `<button>` in a form is a silent submit). Only a host element of another tag (an
 * `<a>`) does not get it.
 */
export function rendersButton<Props, State>(
  renderProp: RenderProp<Props, State> | undefined,
): boolean {
  const render = resolveRender(renderProp);
  if (render === undefined || typeof render === "function") return true;
  if (!isValidElement(render)) return false;
  return typeof render.type !== "string" || render.type === "button";
}

/**
 * Whether the rendered element is certainly a host `<button>`: no `render`, the function form, or
 * a host `"button"` element. The strict predicate for native `disabled`, which means nothing on a
 * link and would expose it as enabled to assistive technology; anything else (a link, a
 * component) takes the `aria-disabled` branch (design/components/button.md).
 */
export function isHostButton<Props, State>(
  renderProp: RenderProp<Props, State> | undefined,
): boolean {
  const render = resolveRender(renderProp);
  if (render === undefined || typeof render === "function") return true;
  return isValidElement(render) && render.type === "button";
}

/**
 * Whether a part will act on a click (conventions 3.6.2), from `availability`. Pass `disabled` to
 * the part's state, `data-disabled` and `disabledButton`, and `unavailable` to `useRender`.
 */
export interface Availability {
  /**
   * The part is disabled: its own or its owner's `disabled` (`options.disabled`), its `render`
   * element's `disabled` (rule 3), or a `disabled={true}` an outer part wrote into its props
   * (rule 4).
   */
  readonly disabled: boolean;
  /**
   * It will not act on any click: disabled, or an `aria-disabled` `true` / `"true"` in its props
   * (an outer part's focusable branch or its pending `"ignore"`, rule 4). A pure trigger's own
   * ignoring while pending is decided at the click instead (`useRender`'s `ignoresNow`).
   */
  readonly unavailable: boolean;
}

function isAriaTrue(value: unknown): boolean {
  return value === true || value === "true";
}

/**
 * Rules 3 and 4 of conventions 3.6.2 for a part that can be disabled: joins the part's own
 * disablement (`options.disabled`: its prop, its owner's) with its `render` element's `disabled`
 * (read after `resolveRender`; the function form has no element to read) and with the
 * `disabled` / `aria-disabled` an outer part of a composition wrote into its `props` (the
 * pass-through rest).
 */
export function availability(
  props: object,
  renderProp: unknown,
  options: { readonly disabled: boolean },
): Availability {
  const incoming = props as { readonly disabled?: unknown; readonly "aria-disabled"?: unknown };
  const render = resolveRender(renderProp);
  const disabled =
    options.disabled ||
    incoming.disabled === true ||
    (isValidElement<{ disabled?: unknown }>(render) && render.props.disabled === true);
  return { disabled, unavailable: disabled || isAriaTrue(incoming["aria-disabled"]) };
}

export interface DisabledButton {
  /**
   * Owned keys, spread where `disabled` goes: `disabled` (owned as absent in the focusable
   * branch, where the element may not be a host `<button>` and the click is cancelled, so a
   * render element's own is removed), and in that branch only `aria-disabled` (a host button
   * keeps a consumer's own).
   */
  readonly props: {
    readonly disabled: boolean | undefined;
    readonly "aria-disabled"?: true | undefined;
  };
  /**
   * Whether an invoker part may render `popovertarget` or `commandfor` / `command`: not while
   * unavailable and not natively disabled (the focusable branch, or an outer part's
   * `aria-disabled`), where nothing native stops the command (a component render spreading onto
   * a real `<button>` would be a live invoker before hydration; conventions 3.6.2 rule 5).
   */
  readonly invoker: boolean;
}

/**
 * Whether the rendered element certainly cannot be natively disabled: a host element of a tag
 * other than `<button>` / `<input>` (an `<a>`, a `<div>`). No `render`, the function form and a
 * component element may render a button.
 */
function certainlyNotDisableable<Props, State>(
  render: RenderProp<Props, State> | undefined,
): boolean {
  if (rendersButton(render)) return false;
  const element = resolveRender(render);
  return !(isValidElement(element) && element.type === "input");
}

/**
 * The disabled rule of a button-like part that accepts an arbitrary `render` (conventions 1.2,
 * design/components/button.md 17). Native `disabled` on a host `<button>` (the function form
 * included), and wherever the element may be a button and the click's effect is the browser's
 * own (`handlesClick: false`: a submitter, a reset button, a JS-free invoker; only native
 * `disabled` stops those before hydration). `aria-disabled` otherwise: on an element that
 * certainly cannot be natively disabled (a host `<a>`, `<div>`), on a component or other
 * non-button render whose own handler is the action (`handlesClick: true`, the default), and
 * with `alwaysFocusable` (an opt-in focusable disabled control: a menu item, a Toolbar or
 * `focusableWhenDisabled` Button). In every branch the click of an unavailable part is
 * cancelled by the merge (`useRender`'s `unavailable`, conventions 3.6.2).
 *
 * Render the result with `useButtonRender`, which delays a native `disabled` that turns on while
 * the element has focus (button.md 5.3).
 *
 * `state` is the part's `availability` (a boolean stands for one where both are equal). When
 * `disabled` and the part's pending `aria-disabled` meet, the native `disabled` wins:
 * `pendingAriaDisabled` below.
 */
export function disabledButton<Props, State>(
  render: RenderProp<Props, State> | undefined,
  state: Availability | boolean,
  options: { readonly handlesClick?: boolean; readonly alwaysFocusable?: boolean } = {},
): DisabledButton {
  const { handlesClick = true, alwaysFocusable = false } = options;
  const disabled = typeof state === "boolean" ? state : state.disabled;
  const unavailable = typeof state === "boolean" ? state : state.unavailable;
  const focusable =
    alwaysFocusable || (handlesClick ? !isHostButton(render) : certainlyNotDisableable(render));
  return {
    props: {
      disabled: focusable ? undefined : disabled,
      ...(focusable && { "aria-disabled": disabled ? true : undefined }),
    },
    invoker: !(unavailable && (focusable || !disabled)),
  };
}

/**
 * The only `onClick` of an unavailable part (conventions 3.6.2, `renderElement`'s
 * `unavailable`): cancels the click, so a disabled link does not navigate, a submitter does not
 * submit and an invoker runs no command.
 */
export function cancelClick(event: { preventDefault(): void }): void {
  event.preventDefault();
}

/** The invoker attributes an unavailable element owns as absent (conventions 3.6.2 rule 5). */
const UNAVAILABLE_INVOKER_KEYS = {
  popoverTarget: undefined,
  commandfor: undefined,
  command: undefined,
} as const;

/**
 * The owned `aria-disabled` of a pure trigger that also renders it while pending (conventions
 * 3.6): the focusable-disabled branch's `true`; nothing while natively disabled (native
 * `disabled` wins, a second unavailable state on the same element says nothing new); otherwise
 * `true` exactly while the part ignores activations (`ignoringPending`).
 */
export function pendingAriaDisabled(
  disabledProps: DisabledButton["props"],
  ignoringPending: boolean,
): true | undefined {
  if (disabledProps.disabled === true) return undefined;
  if (disabledProps["aria-disabled"] === true) return true;
  return ignoringPending ? true : undefined;
}

/**
 * The ref of a part with no library ref, merged from the consumer's `ref` and a `render`
 * element's ref without memoisation (the directive-free half of `use-render.tsx`,
 * progress.md 8.1). A fresh callback ref per render is correct because every merged callback
 * returns a cleanup; a single ref is passed through untouched.
 */
export function mergeRenderRef(
  consumerRef: Ref<unknown> | undefined,
  renderProp: unknown,
): Ref<unknown> | undefined {
  const render = resolveRender(renderProp);
  const elementRef = isValidElement<ElementLikeProps>(render) ? render.props.ref : undefined;
  if (consumerRef != null && elementRef != null) return mergeRefs(consumerRef, elementRef);
  return consumerRef ?? elementRef;
}

/**
 * Resolves `render` and the function-form `className` / `style` / `children` of a part against
 * its state and produces the element (conventions 1.2, 1.3, 1.4). Pure: the caller merges the
 * refs (`useRender` memoises the merge; a directive-free part merges unmemoised).
 */
export function renderElement<Props extends ElementLikeProps, State>(
  options: RenderElementOptions<Props, State>,
): ReactNode {
  const { defaultElement, state, className, style, children, props, libraryProps, ref } = options;
  const { styleRecipe, libraryStyle, withheld } = options;
  const render = resolveRender(options.render);
  if (isDev) warnInvalidRender(render, defaultElement);

  const consumerStyle = resolveStateValue(style, state);
  const hasLibrary =
    (styleRecipe !== undefined && styleRecipe.length > 0) || libraryStyle !== undefined;
  const partProps = {
    ...props,
    ref,
    className: resolveStateValue(className, state),
    style: hasLibrary
      ? // Values first: the order the parts rendered before the recipes existed (Slider.Thumb's
        // `--slider-value` before its `touch-action`), so the default mode's HTML is unchanged.
        // The two never share a property.
        { ...libraryStyle, ...recipeStyle(styleRecipe ?? []), ...consumerStyle }
      : consumerStyle,
    children: resolveStateValue(children, state),
  } as Record<string, unknown>;
  // `data-fsui-style` is owned in both modes, so a `render` element never carries a token of its
  // own; while withheld the whole merged `style` is owned as absent (placement.md 12.1).
  const { unavailable } = options;
  const controlled = {
    ...libraryProps,
    "data-fsui-style": withheld?.tokens,
    ...(withheld !== undefined && { style: undefined }),
    // Conventions 3.6.2 rule 6: the element's only `onClick` cancels the click.
    ...(unavailable !== undefined &&
      unavailable !== false && { onClick: unavailable === true ? cancelClick : unavailable }),
  } as Record<string, unknown>;
  const mergeOptions = { soleOnClick: unavailable !== undefined && unavailable !== false };

  const { ignoresNow } = options;

  const merge = (elementProps: Record<string, unknown> | undefined): Record<string, unknown> => {
    const merged = mergeProps(partProps, elementProps, controlled, mergeOptions);
    // Rule 5: an unavailable element that is not natively disabled is no invoker.
    if (mergeOptions.soleOnClick) {
      return merged.disabled !== true ? { ...merged, ...UNAVAILABLE_INVOKER_KEYS } : merged;
    }
    if (ignoresNow === undefined) return merged;
    // A pure trigger ignoring a pending run: decided at the click (the counter of unsettled promises).
    type Handler = ((event: MouseEvent<HTMLElement>) => void) | undefined;
    const onClick = merged.onClick as Handler;
    const onMouseDown = merged.onMouseDown as Handler;
    return {
      ...merged,
      // The press of an ignored click leaves the focus where it is, which can be where the action
      // has put it; the part may go away when the action ends (button.md 5.2). Not the other mouse
      // buttons: they are no activation.
      onMouseDown: (event: MouseEvent<HTMLElement>) => {
        onMouseDown?.(event);
        if (event.button === 0 && ignoresNow()) event.preventDefault();
      },
      onClick: (event: MouseEvent<HTMLElement>) => {
        if (ignoresNow(event)) cancelClick(event);
        else onClick?.(event);
      },
    };
  };

  if (isValidElement<ElementLikeProps>(render)) {
    // The element's ref is already part of `ref`.
    const { ref: _ignored, ...elementProps } = render.props as Record<string, unknown>;
    return cloneElement(render, merge(elementProps) as Partial<Props>);
  }
  const resolved = merge(undefined) as unknown as Props;
  if (typeof render === "function") {
    return render(resolved, state);
  }
  return createElement(defaultElement, resolved);
}
