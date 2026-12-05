"use client";
import { Suspense, useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ComponentPropsWithRef, CSSProperties, KeyboardEvent, ReactNode } from "react";
import { dataAttr } from "../internal/data-attr.js";
import { consumeEscape, createEscapeRecord, isEscapeRequest } from "../internal/escape-key.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { containsOpenLayer } from "../internal/overlay/open-layer.js";
import { exitAnimations } from "../internal/overlay/use-exit-animation.js";
import { useLatest } from "../internal/use-latest.js";
import { ownsArrows } from "../internal/use-roving-focus.js";
import { resolveStateValue, useRender } from "../internal/use-render.js";
import {
  titleDescriptionRefs,
  useTitleDescriptionPresence,
} from "../internal/use-title-description.js";
import type { DataAttributes } from "../internal/use-render.js";
import type { ToastItem, ToastPriority } from "./toast.js";
import { ToastRootContext, useToastRootContext, useToastViewportContext } from "./toast-context.js";
import type { ToastRootContextValue } from "./toast-context.js";

/**
 * State of `Toast.Root`, `Toast.Title`, `Toast.Description`, passed to the function forms of
 * `className`, `style`, `children` and `render`.
 */
export interface ToastRootState {
  /** The toast this Root renders (the Root's `toast` prop). */
  readonly toast: ToastItem;
  /** `toast.pending`: its promise is unsettled or its Action runs. */
  readonly pending: boolean;
  /** `toast.ending`: closed, kept for its exit animation. */
  readonly ending: boolean;
  /** `toast.type`, rendered as `data-type`. */
  readonly type: string | undefined;
  /** `toast.priority`, resolved (`"normal"` when absent), rendered as `data-priority`. */
  readonly priority: ToastPriority;
}

/**
 * Props of `Toast.Root`.
 *
 * @see https://ui.funstack.work/components/toast
 */
export interface ToastRootProps extends Omit<
  ComponentPropsWithRef<"div">,
  "role" | "tabIndex" | "inert" | "className" | "style" | "children" | "onKeyDown"
> {
  /** The toast to render: an item of the Viewport's `state.toasts`. */
  toast: ToastItem;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, ToastRootState>;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, ToastRootState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, ToastRootState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, ToastRootState>;
  /**
   * Rendered by the Root's own Suspense guard while `children` suspend, in place of the
   * invisible default. The toast's timer and announcement wait for the reveal either way.
   * Parts inside it (a visually hidden `<Toast.Title>` giving the toast a name) gate nothing.
   *
   * @defaultValue `null`
   */
  fallback?: ReactNode;
}

/**
 * The Suspense guard's fallback: renders the Root's `fallback` (nothing by default) and tells
 * the Root its content is suspended, so the timer and the announcement wait for the reveal
 * (design 3.5, 21).
 */
function SuspenseGuard({ children }: { children: ReactNode }) {
  const { setSuspended } = useToastRootContext("Toast.Root");
  useLayoutEffect(() => {
    setSuspended(true);
    return () => setSuspended(false);
  }, [setSuspended]);
  return children;
}

/**
 * One toast: a focusable `div[role=dialog]` (`alertdialog` for `priority: "high"`) named by its
 * Title and described by its Description. Escape dismisses it, ArrowDown / ArrowUp move to the
 * next / previous toast. Its children render inside a Suspense guard whose fallback is the
 * `fallback` prop (invisible by default), so a toast whose content suspends does not pull the whole Viewport into a boundary above it.
 * When the toast closes it stays with `data-ending` (and `inert`) until its exit animations end.
 *
 * Owned keys (conventions 1.2), omitted from the props type: `role`, `tabIndex`, `inert`,
 * `onKeyDown`. Also owned: `data-type`, `data-priority`, `data-pending`, `data-ending`;
 * `aria-labelledby` and `aria-describedby` are token-merged with yours (they stay in the type).
 *
 * @see https://ui.funstack.work/components/toast
 */
export function ToastRoot({
  toast: item,
  children,
  className,
  style,
  render,
  fallback = null,
  ...rest
}: ToastRootProps) {
  const viewport = useToastViewportContext("Toast.Root");
  const id = item.id;
  const baseId = useId();
  const ids = useMemo(
    () => ({ title: `${baseId}title`, description: `${baseId}description` }),
    [baseId],
  );
  // The Root names a Title and a Description only while they are mounted (conventions 1.1.1).
  const parts = useTitleDescriptionPresence(ids);
  const elementRef = useRef<HTMLElement | null>(null);
  const titleRef = useRef<HTMLElement | null>(null);
  const descriptionRef = useRef<HTMLElement | null>(null);

  // Action pending, aggregated over the Action parts inside (normally one).
  const pendingTokens = useRef(new Set<object>());
  const [actionPending, setActionPendingState] = useState(false);
  // Suspended content behind the guard: a ref for effects of the same commit, state to re-run
  // the announcement once it reveals.
  const suspendedRef = useRef(false);
  const [suspended, setSuspendedState] = useState(false);

  const idRef = useLatest(id);
  // The Root's announcement effect has run once: later Title / Description commits are reveals.
  const announcedOnce = useRef(false);
  const revealQueued = useRef(false);

  const setActionPending = useCallback(
    (token: object, pending: boolean) => {
      const tokens = pendingTokens.current;
      if (pending) tokens.add(token);
      else tokens.delete(token);
      const any = tokens.size > 0;
      setActionPendingState(any);
      viewport.setActionPending(idRef.current, any);
    },
    [viewport, idRef],
  );

  const setSuspended = useCallback(
    (value: boolean) => {
      suspendedRef.current = value;
      setSuspendedState(value);
      viewport.setSuspended(idRef.current, value);
    },
    [viewport, idRef],
  );

  const close = useCallback(
    (reason: Parameters<ToastRootContextValue["close"]>[0], event: Event | undefined) =>
      viewport.close([idRef.current], reason, event),
    [viewport, idRef],
  );

  const registerTitle = useCallback((element: HTMLElement | null) => {
    titleRef.current = element;
  }, []);
  const registerDescription = useCallback((element: HTMLElement | null) => {
    descriptionRef.current = element;
  }, []);

  const pending = item.pending || actionPending;
  const priority = item.priority ?? "normal";

  // Announce once the content has committed un-suspended (design 5): the Title and Description
  // text exists now. The Viewport skips text it already announced for this toast and speaks the
  // batch a microtask later.
  const announceNow = (): void => {
    if (item.ending || suspendedRef.current) return;
    const resolver = item.announce ?? viewport.announcer();
    let text: string | null;
    if (resolver !== undefined) text = resolver(item);
    else {
      text = [titleRef.current?.textContent, descriptionRef.current?.textContent]
        .map((t) => (t ?? "").trim())
        .filter((t) => t !== "")
        .join(" ");
    }
    viewport.announce(item.id, text, priority);
  };
  const announceRef = useLatest(announceNow);

  // A Title or Description inside the consumer's own `<Suspense>` commits after the Root (the
  // boundary's retry does not re-run the Root's effect). Read once the whole reveal committed,
  // so a Title and a Description revealed together are announced as one text.
  const contentCommitted = useCallback(() => {
    if (!announcedOnce.current || revealQueued.current) return;
    revealQueued.current = true;
    queueMicrotask(() => {
      revealQueued.current = false;
      announceRef.current();
    });
  }, [announceRef]);
  const state = useMemo<ToastRootState>(
    () => ({ toast: item, pending, ending: item.ending, type: item.type, priority }),
    [item, pending, priority],
  );

  const context = useMemo<ToastRootContextValue>(
    () => ({
      toast: item,
      ids,
      parts,
      state,
      registerTitle,
      registerDescription,
      contentCommitted,
      setActionPending,
      setSuspended,
      close,
    }),
    [
      item,
      ids,
      parts,
      state,
      registerTitle,
      registerDescription,
      contentCommitted,
      setActionPending,
      setSuspended,
      close,
    ],
  );

  // Escape (design 7, conventions 15 rule 4): recorded on the Root in capture, with the
  // stand-down snapshot, and decided last, so a `stopPropagation()` inside the toast does not
  // keep it and a `preventDefault()` does. A Tooltip or HoverCard that is showing decides first
  // (a global layer); a popover with a close watcher or a dialog open inside takes this Escape
  // (read now: the watcher closes it after the dispatch); the next one dismisses the toast.
  const endingRef = useLatest(item.ending);
  const rootRef = useCallback(
    (element: HTMLElement) => {
      elementRef.current = element;
      viewport.registerRoot(id, element);
      const escape = createEscapeRecord();
      const onEscape = (event: globalThis.KeyboardEvent): void => {
        if (!isEscapeRequest(event) || endingRef.current) return;
        const standDown = containsOpenLayer(element, event);
        escape.record(event, () => {
          if (standDown || endingRef.current) return;
          consumeEscape(event);
          close("dismiss", event);
        });
      };
      element.addEventListener("keydown", onEscape, true);
      return () => {
        element.removeEventListener("keydown", onEscape, true);
        escape.cancel();
        if (elementRef.current === element) elementRef.current = null;
        viewport.registerRoot(id, null);
      };
    },
    [viewport, id, endingRef, close],
  );

  // A layout effect, so toasts announce in queue order (before the Viewport's own effect
  // announces the queued ones).
  useLayoutEffect(() => {
    announcedOnce.current = true;
    announceRef.current();
  }, [item, suspended, priority, announceRef]);

  // Exit (design 10.2): keep the ending toast until the animations the ending state started
  // settle, then drop it. Animations that ran before (a progress bar, paused with the region or
  // not) are not waited for: the Viewport recorded them just before marking the toast ending.
  useLayoutEffect(() => {
    if (!item.ending) return;
    const element = elementRef.current;
    const baseline = viewport.exitBaseline(item.id);
    const animations = element === null ? [] : exitAnimations(element, baseline);
    if (animations.length === 0) {
      viewport.drop(item.id);
      return;
    }
    let cancelled = false;
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (!cancelled) viewport.drop(item.id);
    });
    return () => {
      cancelled = true;
    };
  }, [item.ending, item.id, viewport]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.defaultPrevented || item.ending) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      // A text field, select or slider inside the toast keeps its arrows (the roving rule,
      // toggle-group.md 6.3).
      if (ownsArrows(event.target as Element)) return;
      event.preventDefault();
      viewport.focusSibling(id, event.key === "ArrowDown" ? 1 : -1);
    }
  };

  const libraryProps: ComponentPropsWithRef<"div"> & DataAttributes = {
    role: priority === "high" ? "alertdialog" : "dialog",
    tabIndex: 0,
    // Only the parts that are mounted (conventions 1.1.1); a key without one is omitted.
    ...titleDescriptionRefs(parts),
    inert: item.ending || undefined,
    "data-type": item.type,
    "data-priority": priority,
    "data-pending": dataAttr(pending),
    "data-ending": dataAttr(item.ending),
    onKeyDown,
  };

  const element = useRender<ComponentPropsWithRef<"div">, ToastRootState>({
    defaultElement: "div",
    render,
    state,
    className,
    style,
    children: (s: ToastRootState) => (
      <Suspense fallback={<SuspenseGuard>{fallback}</SuspenseGuard>}>
        {resolveStateValue(children, s)}
      </Suspense>
    ),
    props: rest,
    libraryProps,
    ref: rootRef,
  });

  return <ToastRootContext value={context}>{element}</ToastRootContext>;
}

ToastRoot.displayName = "ToastRoot";
