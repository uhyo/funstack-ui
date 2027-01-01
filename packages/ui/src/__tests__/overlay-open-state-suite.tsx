// Shared open-state suite for the overlays built on `useOverlayRoot` (src/internal/overlay/use-overlay-root.ts):
// Dialog, Popover and Menu (#106, audit T8). It pins the Root's contract through the public
// components: `openChangeAction` plumbing and `details`, optimistic open and pending, part-initiated
// closes (requests, library-owned: awaited, then the library closes) against dismissals (facts:
// the platform closed; told `openChangeAction(false)` synchronously, committed `false` urgently, nothing
// pending; #148, conventions 3.9), rejection and revert, controlled
// refusal (an immediate re-open) and veto, overlapping and superseded dispatches (a fact supersedes
// every request), suspending content, the platform path (an open found on hydration, a controlled
// flip), the warning of a controlled Root with neither callback and the stale close-intent clear
// (design/components/popover.md 2.3).
//
// Each component's test file builds its harness with `createOverlayHarness` and calls
// `describeOverlayOpenState` with a driver; component-specific rows (Dialog's forms and
// `returnValue` leaks, Popover's foreign invokers, Menu's items) stay in those files. The jsdom
// shims stand in for the platform: a dismissal is driven with `requestClose()` / `hidePopover()`,
// which is what Escape or a light dismiss does.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode, Suspense, startTransition, useEffect, useState, useTransition } from "react";
import type {
  ComponentPropsWithRef,
  ComponentType,
  ReactElement,
  ReactNode,
  ViewTransitionClass,
} from "react";
import { describe, expect, it, vi } from "vitest";
import type { Mock, MockInstance } from "vitest";
import type { OverlayCloseIntent } from "../internal/overlay/use-overlay-root.js";
import type { Rejectable } from "../internal/types.js";
import {
  createSuspender,
  deferred,
  expectNotPending,
  expectPending,
  flushTasks,
  hydrateFromServer,
  renderBoth,
  setupUser,
  silenceErrors,
  errorProbe,
  ErrorWatch,
  expectReported,
} from "./helpers.js";
import type { ErrorProbe } from "./helpers.js";
import type { ControlMode, Deferred } from "./helpers.js";
import { EventLogProvider } from "../event-log/index.js";
import type { EventLogEntry } from "../event-log/index.js";
import { spyHide, spyShow } from "./overlay-helpers.js";
import { describeOverlayEventLog } from "./overlay-event-log-suite.js";
import { describeOverlayForeignOpen } from "./overlay-foreign-open-suite.js";
import { describeOverlayOneCallback } from "./overlay-one-callback-suite.js";
import { describeOnBothPaths } from "./dispatch-path.js";
import type { DispatchPath } from "./dispatch-path.js";

/**
 * `"static"`: no open-state props, JS-free mode (Dialog, Popover). `"urgent"`: `defaultOpen` and
 * no `openChangeAction`, the urgent path of conventions 2.3 (#206). `"read-only"`: `open` and no
 * `openChangeAction` (conventions 3.9.13).
 */
export type OverlayHarnessMode = ControlMode | "static" | "urgent" | "read-only";

/** What every overlay's `openChangeAction` details have (Dialog's add `returnValue`). */
export interface OverlayDetailsLike {
  readonly kind: "request" | "fact";
  readonly reason: string;
  readonly event: Event | undefined;
}

export type OpenChangeFn<D> = (next: boolean, details: D) => unknown;

/** The open-state props the harness passes to the component's Root. */
export interface OverlayRootProps<D> {
  open?: boolean;
  defaultOpen?: boolean;
  openChangeAction?: (next: boolean, details: D & Rejectable) => Promise<void>;
}

export interface OverlayHarnessProps<D> {
  mode: OverlayHarnessMode;
  /** Initial committed open state. */
  initialOpen?: boolean;
  /** The consumer's work for a request, awaited by the harness's `openChangeAction`. */
  action?: OpenChangeFn<D & Rejectable>;
  /**
   * The consumer's work for a fact (`details.kind: "fact"`, #148): called by the harness's
   * `openChangeAction` before it adopts the value; what it returns is returned to the library.
   */
  fact?: OpenChangeFn<D>;
  /**
   * How the harness's `openChangeAction` adopts a fact: `"urgent"` (default: `setOpen(next)` in the
   * event, as `openChangeAction={setOpen}` does), `"transition"` (inside `startTransition`), or
   * `"as-request"` (not told apart: `action`, and the value after its `await`).
   */
  factAdoption?: "urgent" | "transition" | "as-request";
  /** Catch errors thrown by `action` (turns a rejection into success for the library). */
  catchErrors?: boolean;
  /** With `catchErrors`: call `details.reject()` after catching (conventions 2.4.1). */
  rejectCaught?: boolean;
  /**
   * Controlled mode: never adopt `false` (a parent that refuses to close), asked or told.
   */
  refuseClose?: boolean;
  /**
   * With `mode="controlled"`: the Root gets `open` and this as its `openChangeAction` (conventions
   * 3.9.1), instead of the harness's own.
   */
  onlyAction?: (
    next: boolean,
    details: D & Rejectable,
    setOpen: (open: boolean) => void,
  ) => unknown;
  /** Controlled mode: never adopt `true` (a parent that vetoes the open). */
  refuseOpen?: boolean;
  /** Wrap the Root in an `EventLogProvider` with this `onEvent` (#288, conventions 16). */
  log?: (entry: EventLogEntry) => void;
  /** Wrap the component in an `ErrorWatch`: where its failed actions go. */
  errors?: ErrorProbe;
  /** Wrap everything in a Suspense boundary (above the Root). */
  suspense?: boolean;
  /** Rendered next to the Root (for controlled tests that flip `open` from outside). */
  outside?: (setOpen: (open: boolean) => void) => ReactNode;
  /** As `outside`, with a plain (urgent) `setOpen` (#206: a controlled overlay opened urgently). */
  outsideUrgent?: (setOpen: (open: boolean) => void) => ReactNode;
}

/**
 * Controlled/uncontrolled parity harness. The controlled variant follows "update on success"
 * (`startTransition` after the await, design 2.2) for requests and adopts facts
 * directly (urgent, conventions 3.9.4); both modes mirror what the consumer was told in
 * `data-testid="committed"`. `renderRoot` renders the component's Root with `rootProps` and the
 * component's own harness props; the parts must carry the test ids `trigger`, `popup` and (in the
 * default content) `content`.
 */
export function createOverlayHarness<D extends OverlayDetailsLike, P extends object>(
  renderRoot: (rootProps: OverlayRootProps<D>, props: P) => ReactNode,
): (props: OverlayHarnessProps<D> & P) => ReactNode {
  return function Harness({
    mode,
    initialOpen = false,
    action,
    fact,
    factAdoption = "urgent",
    catchErrors = false,
    rejectCaught = false,
    refuseClose = false,
    refuseOpen = false,
    onlyAction,
    errors,
    log,
    suspense = false,
    outside,
    outsideUrgent,
    ...rest
  }: OverlayHarnessProps<D> & P) {
    const [open, setOpen] = useState(initialOpen);

    const request = async (next: boolean, details: D & Rejectable) => {
      try {
        await action?.(next, details);
      } catch (error) {
        if (!catchErrors) throw error;
        if (rejectCaught) details.reject();
        return;
      }
      if ((next && refuseOpen) || (!next && refuseClose)) return;
      startTransition(() => setOpen(next));
    };

    const told = (next: boolean, details: D): Promise<void> => {
      const result = fact?.(next, details);
      if (!(next && refuseOpen) && !(!next && refuseClose)) {
        if (factAdoption === "transition") startTransition(() => setOpen(next));
        else setOpen(next);
      }
      return result as Promise<void>;
    };
    const openChangeAction = (next: boolean, details: D & Rejectable): Promise<void> =>
      details.kind === "fact" && factAdoption !== "as-request"
        ? told(next, details)
        : request(next, details);

    const rootProps: OverlayRootProps<D> =
      onlyAction !== undefined
        ? {
            open,
            openChangeAction: (next, details) =>
              onlyAction(next, details, setOpen) as Promise<void>,
          }
        : mode === "static"
          ? {}
          : mode === "controlled"
            ? { open, openChangeAction }
            : mode === "urgent"
              ? { defaultOpen: initialOpen }
              : mode === "read-only"
                ? { open }
                : { defaultOpen: initialOpen, openChangeAction };

    let overlay = renderRoot(rootProps, rest as unknown as P);
    if (log) overlay = <EventLogProvider onEvent={log}>{overlay}</EventLogProvider>;
    if (errors) overlay = <ErrorWatch probe={errors}>{overlay}</ErrorWatch>;

    const body = (
      <>
        <button type="button" data-testid="elsewhere">
          Elsewhere
        </button>
        {overlay}
        {outside?.((next) => startTransition(() => setOpen(next)))}
        {outsideUrgent?.(setOpen)}
        <output data-testid="committed">{String(open)}</output>
      </>
    );
    return suspense ? (
      <Suspense fallback={<span data-testid="fallback">loading</span>}>{body}</Suspense>
    ) : (
      body
    );
  };
}

/** The harness props the suite uses; a component harness accepts at least these. */
export interface OverlaySuiteHarnessProps<D> extends OverlayHarnessProps<D> {
  trigger?:
    | { disabled?: boolean; render?: ReactElement<Partial<ComponentPropsWithRef<"button">>> }
    | false;
  popup?: { className?: string; keepMounted?: boolean; transition?: ViewTransitionClass };
  /** Popup content; the default renders `data-testid="content"` (and Dialog's Close, value "x"). */
  content?: ReactNode;
}

export type User = ReturnType<typeof setupUser>;

/**
 * A component with an async action of its own that waits for `until` once clicked: a transition
 * pending elsewhere in the app, which every other transition is entangled with (conventions 2.3
 * item 5). The row must settle `until` before it ends: React's entangled action lane is
 * module-wide, so a pending one would hold every later file's transitions.
 */
export function Unrelated({ until }: { until: Promise<void> }) {
  const [busy, startBusy] = useTransition();
  return (
    <button
      type="button"
      data-testid="unrelated"
      data-busy={busy ? "" : undefined}
      onClick={() => startBusy(() => until)}
    >
      Unrelated
    </button>
  );
}

/** A library-owned close through a part of the overlay, by a click. */
export interface PartClose {
  /** Names the rows where a component has more than one (`"an item"`, `"the Trigger"`). */
  readonly name: string;
  readonly close: (user: User) => Promise<void>;
  /**
   * The click is cancelled: the part is an invoker whose native close command the library
   * replaces (Dialog's Close, a `popovertarget` Trigger); `false` for Menu's item, which has none.
   */
  readonly cancelsClick: boolean;
  /** The arguments of the library's close call (Dialog: the Close's `"x"`). */
  readonly closeArgs: readonly unknown[];
  /**
   * The close moves focus back to the Trigger from where the click left it inside the popup
   * (Dialog: the platform's dialog close; Menu: the library, also after a Trigger click, which
   * moves no focus). `false` for Popover's Trigger, which takes focus itself.
   */
  readonly returnsFocus: boolean;
}

/** How a row renders the Trigger: the default `<button>`, or a link `render` (no invoker). */
type TriggerKind = "button" | "link";

/** The Root's close-intent record, read through the component's context. */
interface CloseIntents {
  readonly recordCloseIntent: (intent: OverlayCloseIntent | undefined) => void;
  readonly takeCloseIntent: () => OverlayCloseIntent | undefined;
}

export interface OverlayOpenStateConfig<D extends OverlayDetailsLike> {
  /** The describe block's name (`"Dialog"`). */
  readonly name: string;
  /**
   * The component part of its transition types (`fsui-<component>-open`), when it is not the
   * lower-cased `name` (`"navigation-menu"`).
   */
  readonly component?: string;
  readonly Harness: ComponentType<OverlaySuiteHarnessProps<D>>;
  /** Whether the popup is shown (`dialog.open`, `:popover-open`). */
  readonly isOpen: () => boolean;
  /** Spies on the method the library opens the popup with (`showModal`, `showPopover`). */
  readonly spyOpen: () => MockInstance;
  /** Spies on the method the library closes the popup with (`close`, `hidePopover`). */
  readonly spyClose: () => MockInstance;
  /** The arguments of the library's open call through the Trigger (Popover: `{ source }`). */
  readonly openArgs: () => readonly unknown[];
  /**
   * The platform closes the popup, as Escape or a light dismiss does (`requestClose(value)`,
   * `hidePopover()`). Called inside `act`.
   */
  readonly dismiss: (value?: string) => void;
  /**
   * The `type` of the event a dismissal's `details` carry: `"close"` for a dialog,
   * `"beforetoggle"` for a popover part (conventions 3.9.2.1).
   */
  readonly dismissEvent: string;
  /**
   * The library-owned closes through a part, by a click (Dialog: the default content's Close part;
   * Popover: the Trigger; Menu: an action-less item and the Trigger). Every part-initiated close
   * row runs once per entry.
   */
  readonly partCloses: readonly [PartClose, ...PartClose[]];
  /**
   * The sorted keys of a Trigger click's `details` (`event` is virtual, conventions 2.2). With
   * `"returnValue"` (Dialog), `details.returnValue` is asserted (undefined for an open, the part's
   * or the dismissal's value for a close) and so is the dialog's `returnValue` after a part close.
   */
  readonly detailsKeys: readonly string[];
  /**
   * A Trigger click while open closes (Popover, Menu: library-owned, `"activate"`); `false`: the
   * Trigger only opens (Dialog), so a second click while optimistically open does nothing. Menu's
   * Trigger prevents its mousedown while open, so the press moves no focus out of the popup and
   * the click is the only close (design/components/menu.md 2.2, #110).
   */
  readonly triggerToggles: boolean;
  /**
   * The Trigger is a `popovertarget` invoker with no `aria-expanded`, and a non-button `render`
   * renders the `shown` mirror instead (Popover, Menu, #121; not Dialog).
   */
  readonly popoverTarget: boolean;
  /**
   * The opens the library did not start (conventions 3.9.18), run inside `act`: `byScript` with no
   * element behind them (`showPopover()`; `showModal()`, `show()`), `byInvoker` through a
   * consumer's own button that names the popup.
   */
  readonly foreignOpens: {
    readonly byScript: readonly [ForeignOpen, ...ForeignOpen[]];
    readonly byInvoker: readonly [ForeignOpen, ...ForeignOpen[]];
  };
  /** Opens the server-rendered popup the way a click before hydration did. */
  readonly openBeforeHydration: (popup: HTMLElement) => void | Promise<void>;
  /** The open call's arguments for a controlled `open={true}` without a Trigger. */
  readonly controlledOpenArgs: readonly unknown[];
  /** The close call's arguments for a controlled `open={false}` (Dialog: `""`, no part's value). */
  readonly controlledCloseArgs: readonly unknown[];
  /**
   * The component has a JS-free mode (conventions 16.6): the names of the `partCloses` that close
   * the popup natively there (a `commandfor` / `popovertarget` invoker), each logged as an
   * `"activate"` fact. Omit for a component without one (Menu, Combobox, MultiSelect,
   * HoverCard): the JS-free event log rows do not run.
   */
  readonly jsFreeCloses?: readonly string[];
  /**
   * The stale-intent row: renders a Root (no open-state props: JS-free mode where there is one)
   * with a Popup (`data-testid="popup"`) and `probe` where it renders at once, reads the Root's
   * context (`useIntents`) and opens the popup (`open`: natively; omit when `render` already opens
   * it, as Menu's `defaultOpen`, whose library mode would cancel a native open).
   */
  readonly closeIntents?: {
    readonly render: (probe: ReactNode) => ReactNode;
    readonly useIntents: () => CloseIntents;
    readonly open?: (popup: HTMLElement) => void;
  };
}

/** One way to open the popup that is not the library's. */
export interface ForeignOpen {
  /** Names the row (`"showModal()"`). */
  readonly name: string;
  readonly open: () => void;
  /** The `type` of the event the library cancels and passes as `details.event`. */
  readonly event: "beforetoggle" | "command";
}

/** Clicks a consumer's own button with these attributes, next to the overlay, from a script. */
function clickInvoker(attributes: Record<string, string>): void {
  const button = document.createElement("button");
  button.type = "button";
  for (const [name, value] of Object.entries(attributes)) button.setAttribute(name, value);
  document.body.append(button);
  button.click();
  button.remove();
}

/** The driver fields Dialog, AlertDialog and Drawer share for a foreign open. */
export const dialogForeignOpens: OverlayOpenStateConfig<OverlayDetailsLike>["foreignOpens"] = {
  byScript: [
    {
      name: "showModal()",
      open: () => screen.getByTestId<HTMLDialogElement>("popup").showModal(),
      event: "beforetoggle",
    },
    {
      name: "show()",
      open: () => screen.getByTestId<HTMLDialogElement>("popup").show(),
      event: "beforetoggle",
    },
  ],
  byInvoker: [
    {
      name: "a show-modal button",
      open: () =>
        clickInvoker({ commandfor: screen.getByTestId("popup").id, command: "show-modal" }),
      event: "command",
    },
  ],
};

/** The driver fields Popover and Menu share: a `popover` popup opened by a toggling Trigger. */
export function popoverLikeDriver<D extends OverlayDetailsLike>(): Omit<
  OverlayOpenStateConfig<D>,
  "name" | "Harness" | "partCloses" | "closeIntents"
> {
  const popup = () => screen.getByTestId("popup");
  return {
    isOpen: () => popup().matches(":popover-open"),
    spyOpen: spyShow,
    spyClose: spyHide,
    openArgs: () => [{ source: screen.getByTestId("trigger") }],
    dismiss: () => popup().hidePopover(),
    dismissEvent: "beforetoggle",
    detailsKeys: ["kind", "reason"],
    triggerToggles: true,
    popoverTarget: true,
    foreignOpens: {
      byScript: [
        { name: "showPopover()", open: () => popup().showPopover(), event: "beforetoggle" },
        {
          name: "togglePopover()",
          open: () => void popup().togglePopover(),
          event: "beforetoggle",
        },
      ],
      byInvoker: [
        {
          name: "a popovertarget button",
          open: () => clickInvoker({ popovertarget: popup().id }),
          event: "beforetoggle",
        },
        {
          name: "a show-popover button",
          open: () => clickInvoker({ commandfor: popup().id, command: "show-popover" }),
          event: "beforetoggle",
        },
        {
          name: "a toggle-popover button",
          open: () => clickInvoker({ commandfor: popup().id, command: "toggle-popover" }),
          event: "beforetoggle",
        },
      ],
    },
    // A click before hydration ran the `popovertarget` toggle natively; its `toggle` task ran too.
    openBeforeHydration: async (element) => {
      element.showPopover();
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
    controlledOpenArgs: [undefined],
    controlledCloseArgs: [],
  };
}

export function describeOverlayOpenState<D extends OverlayDetailsLike>(
  config: OverlayOpenStateConfig<D>,
): void {
  describeOnBothPaths((path) => describeOverlayOpenStateRows(config, path));
}

/** The development warning of conventions 3.9.13. */
const CONTROLLED_WARNING = "`open` is set without `openChangeAction`";

function describeOverlayOpenStateRows<D extends OverlayDetailsLike>(
  config: OverlayOpenStateConfig<D>,
  path: DispatchPath,
): void {
  const { Harness, isOpen, spyOpen, spyClose, dismiss, partCloses } = config;
  /** The row-name suffix of a part close, where the component has more than one. */
  const partName = (part: PartClose) => (partCloses.length > 1 ? ` [${part.name}]` : "");
  const hasReturnValue = config.detailsKeys.includes("returnValue");
  /** The transition type of the component's open (`fsui-popover-open`). */
  const openType = `fsui-${config.component ?? config.name.toLowerCase()}-open`;
  type Action = OpenChangeFn<D>;

  const trigger = () => screen.getByTestId("trigger");
  const popup = () => screen.getByTestId("popup");
  const content = () => screen.queryByTestId("content");
  const committedText = () => screen.getByTestId("committed").textContent;
  const returnValueOf = (details: D) =>
    (details as unknown as { returnValue?: unknown }).returnValue;
  /**
   * The Trigger kinds a row that reads the exposed open state runs with. A `<button>` Trigger is a
   * `popovertarget` invoker with no `aria-expanded`: the browser exposes the popup's state (#121),
   * which jsdom has no accessibility tree to show. A link `render` is no invoker and renders the
   * `shown` mirror as `aria-expanded` (#118), so the mirror's phases stay observable here. Dialog:
   * the button only.
   */
  const triggerKinds: readonly TriggerKind[] = config.popoverTarget
    ? ["button", "link"]
    : ["button"];
  const kindName = (kind: TriggerKind) => (kind === "link" ? " [link Trigger]" : "");
  const triggerProps = (kind: TriggerKind): Pick<OverlaySuiteHarnessProps<D>, "trigger"> => {
    if (kind === "button") return {};
    // The non-button Trigger's development warning (#115) is expected.
    silenceErrors();
    return { trigger: { render: <a href="#" /> } };
  };
  /**
   * Whether the popup is exposed as shown: a button Trigger names the popup in every phase and
   * renders no `aria-expanded`; a link Trigger renders the mirror's value.
   */
  const expectShown = (kind: TriggerKind, shown: boolean) => {
    if (!config.popoverTarget) return;
    if (kind === "button") {
      expect(trigger()).toHaveAttribute("popovertarget", popup().id);
      expect(trigger()).not.toHaveAttribute("aria-expanded");
    } else {
      expect(trigger()).not.toHaveAttribute("popovertarget");
      expect(trigger()).toHaveAttribute("aria-expanded", String(shown));
    }
  };

  /** Opens through the Trigger and waits for the popup to be shown. */
  async function openThroughTrigger(user: User) {
    await user.click(trigger());
    await flushTasks(2);
    expect(isOpen()).toBe(true);
  }

  describe(`${config.name} open state (shared overlay suite)`, () => {
    renderBoth("sync action", (mode) => {
      it("a Trigger click dispatches (true, details) with the native click, cancelled", async () => {
        const user = setupUser();
        const action = vi.fn<Action>();
        render(<Harness mode={mode} action={action} />);
        await user.click(trigger());
        expect(action).toHaveBeenCalledTimes(1);
        const [next, details] = action.mock.calls[0]!;
        expect(next).toBe(true);
        expect(details.reason).toBe("activate");
        if (hasReturnValue) expect(returnValueOf(details)).toBeUndefined();
        expect(details.event).toBeInstanceOf(MouseEvent);
        expect(details.event!.type).toBe("click");
        // The command was cancelled: the library opens the popup, not the browser.
        expect(details.event!.defaultPrevented).toBe(true);
        // `details` is serialisable; `event` is virtual (conventions 2.2).
        expect(Object.keys(details).sort()).toEqual(config.detailsKeys);
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expect(committedText()).toBe("true");
      });

      it("a disabled Trigger never dispatches", async () => {
        const user = setupUser();
        const action = vi.fn<Action>();
        render(<Harness mode={mode} action={action} trigger={{ disabled: true }} />);
        await user.click(trigger());
        fireEvent.click(trigger());
        await flushTasks(2);
        expect(action).not.toHaveBeenCalled();
        expect(isOpen()).toBe(false);
        expect(trigger()).toHaveAttribute("data-disabled", "");
      });

      if (config.triggerToggles) {
        it("a click while open dispatches (false, 'activate'): a library-owned close", async () => {
          const user = setupUser();
          const action = vi.fn<Action>();
          render(<Harness mode={mode} action={action} />);
          await openThroughTrigger(user);
          await user.click(trigger());
          expect(action).toHaveBeenCalledTimes(2);
          const [next, details] = action.mock.calls[1]!;
          expect(next).toBe(false);
          expect(details.reason).toBe("activate");
          expect(details.event!.type).toBe("click");
          expect(details.event!.defaultPrevented).toBe(true);
          await flushTasks(2);
          expect(isOpen()).toBe(false);
          expect(committedText()).toBe("false");
          // The library's own close echoes back without a second dispatch.
          expect(action).toHaveBeenCalledTimes(2);
        });

        it("the library's own close is no fact: nothing is told", async () => {
          const user = setupUser();
          const fact = vi.fn<Action>();
          render(<Harness mode={mode} fact={fact} />);
          await openThroughTrigger(user);
          await user.click(trigger());
          await flushTasks(2);
          expect(isOpen()).toBe(false);
          expect(fact).not.toHaveBeenCalled();
        });
      } else {
        it("a click while optimistically open never dispatches", async () => {
          const user = setupUser();
          const d = deferred();
          const action = vi.fn<Action>(() => d.promise);
          render(<Harness mode={mode} action={action} />);
          await user.click(trigger());
          await user.click(trigger());
          expect(action).toHaveBeenCalledTimes(1);
          await act(async () => d.resolve());
          await flushTasks(2);
        });
      }
    });

    renderBoth("async action", (mode) => {
      for (const kind of triggerKinds)
        it(`open: pending Trigger, popup closed and content unmounted until it resolves${kindName(kind)}`, async () => {
          const user = setupUser();
          const open = spyOpen();
          const d = deferred();
          render(<Harness mode={mode} {...triggerProps(kind)} action={() => d.promise} />);
          await user.click(trigger());
          // `aria-expanded` is the shown popup (committed); `data-open` the optimistic intent (#118).
          expectShown(kind, false);
          expect(trigger()).toHaveAttribute("data-open", "");
          expectPending(trigger());
          expect(open).not.toHaveBeenCalled();
          expect(isOpen()).toBe(false);
          expect(content()).toBeNull();
          await act(async () => d.resolve());
          expect(open).toHaveBeenCalledTimes(1);
          expect(open).toHaveBeenCalledWith(...config.openArgs());
          expect(isOpen()).toBe(true);
          expect(content()).toBeInTheDocument();
          // `aria-expanded` mirrors the popup's `toggle`, a task after `showPopover()` (#118).
          await flushTasks(2);
          expectShown(kind, true);
          expect(trigger()).toHaveAttribute("data-open", "");
          expectNotPending(trigger());
        });

      for (const part of partCloses)
        for (const kind of triggerKinds)
          it(`part-initiated close: library-owned, open while openChangeAction(false) runs, closed on resolve${kindName(kind)}${partName(part)}`, async () => {
            const user = setupUser();
            const action = vi.fn<Action>();
            render(<Harness mode={mode} {...triggerProps(kind)} action={action} />);
            await openThroughTrigger(user);
            const d = deferred();
            action.mockImplementation(() => d.promise);
            const close = spyClose();
            await part.close(user);
            // The Root dispatched (a part with a native close command: its click was cancelled).
            expect(action).toHaveBeenCalledTimes(2);
            const [next, details] = action.mock.calls[1]!;
            expect(next).toBe(false);
            expect(details.reason).toBe("activate");
            if (hasReturnValue) expect(returnValueOf(details)).toBe("x");
            expect(details.event!.type).toBe("click");
            expect(details.event!.defaultPrevented).toBe(part.cancelsClick);
            // Still open while the action runs; the Trigger shows the Root's pending.
            expect(isOpen()).toBe(true);
            expect(close).not.toHaveBeenCalled();
            expect(content()).toBeInTheDocument();
            expectPending(trigger());
            expect(trigger()).not.toHaveAttribute("data-open");
            // Still shown, so still expanded until the close commits (#118).
            expectShown(kind, true);
            if (part.returnsFocus) expect(trigger()).not.toHaveFocus();
            await flushTasks(2);
            expect(isOpen()).toBe(true);
            expect(close).not.toHaveBeenCalled();
            expect(content()).toBeInTheDocument();
            expectPending(trigger());
            await act(async () => d.resolve());
            expect(close).toHaveBeenCalledTimes(1);
            expect(close).toHaveBeenCalledWith(...part.closeArgs);
            expect(isOpen()).toBe(false);
            if (hasReturnValue) expect((popup() as HTMLDialogElement).returnValue).toBe("x");
            expect(committedText()).toBe("false");
            expectNotPending(trigger());
            await flushTasks(2);
            expect(content()).toBeNull();
            // The close event is an echo: no second dispatch, and no fact.
            expect(action).toHaveBeenCalledTimes(2);
            // Focus moved back from the part to the Trigger.
            if (part.returnsFocus) expect(trigger()).toHaveFocus();
          });

      for (const kind of triggerKinds)
        it(`dismissal: a fact, told (false, 'dismiss') in the platform's event; committed false at once, nothing pending${kindName(kind)}`, async () => {
          const user = setupUser();
          const action = vi.fn<Action>();
          // A promise that never settles: not awaited.
          const fact = vi.fn<Action>(() => new Promise(() => {}));
          render(<Harness mode={mode} {...triggerProps(kind)} action={action} fact={fact} />);
          await openThroughTrigger(user);
          // A listener added after the library's runs after it in the same event: the handler
          // has been called by then (synchronously, in the platform's event).
          const calledInEvent = vi.fn();
          popup().addEventListener(config.dismissEvent, () =>
            calledInEvent(fact.mock.calls.length),
          );
          // What Escape or a click outside does: the platform closes at once.
          await act(async () => dismiss("x"));
          expect(isOpen()).toBe(false);
          await flushTasks(2);
          expect(calledInEvent).toHaveBeenCalledExactlyOnceWith(1);
          expect(fact).toHaveBeenCalledTimes(1);
          const [next, details] = fact.mock.calls[0]!;
          expect(next).toBe(false);
          expect(details.reason).toBe("dismiss");
          if (hasReturnValue) expect(returnValueOf(details)).toBe("x");
          expect(details.event!.type).toBe(config.dismissEvent);
          expect(Object.keys(details).sort()).toEqual(config.detailsKeys);
          // Asked for the open, and nothing else.
          expect(action).toHaveBeenCalledTimes(1);
          // No pending state for a fact; committed (content) and optimistic (data-open) agree.
          expectNotPending(trigger());
          expect(trigger()).not.toHaveAttribute("data-open");
          expectShown(kind, false);
          expect(content()).toBeNull();
          expect(committedText()).toBe("false");
          expect(isOpen()).toBe(false);
        });

      it("a fact while an unrelated async action is pending elsewhere commits at once", async () => {
        const user = setupUser();
        const unrelated = deferred();
        render(
          <Harness
            mode={mode}
            outside={() => <Unrelated until={unrelated.promise} />}
            fact={() => {}}
          />,
        );
        await openThroughTrigger(user);
        // An async action in another component's transition, pending for the rest of the row: a
        // transition commit would be entangled with it (conventions 2.3 item 5), an urgent one is not.
        await user.click(screen.getByTestId("unrelated"));
        await act(async () => dismiss());
        await flushTasks(2);
        expect(screen.getByTestId("unrelated")).toHaveAttribute("data-busy", "");
        expect(content()).toBeNull();
        expect(committedText()).toBe("false");
        expect(trigger()).not.toHaveAttribute("data-open");
        expectNotPending(trigger());
        await act(async () => unrelated.resolve());
        expect(screen.getByTestId("unrelated")).not.toHaveAttribute("data-busy");
      });

      it("a commit between the platform's close and its event does not re-open", async () => {
        const user = setupUser();
        const action = vi.fn<Action>();
        const fact = vi.fn<Action>();
        const { rerender } = render(<Harness mode={mode} action={action} fact={fact} />);
        await openThroughTrigger(user);
        const open = spyOpen();
        await act(async () => {
          dismiss();
          // A re-render of the Root lands before the queued close event.
          rerender(
            <Harness
              mode={mode}
              action={action}
              fact={fact}
              popup={{ className: "re-rendered" }}
            />,
          );
        });
        expect(popup()).toHaveClass("re-rendered");
        expect(isOpen()).toBe(false);
        await flushTasks(2);
        expect(open).not.toHaveBeenCalled();
        expect(isOpen()).toBe(false);
        expect(fact).toHaveBeenLastCalledWith(false, expect.anything());
      });

      for (const part of partCloses)
        it(`a dismissal during a pending part-initiated close supersedes it, and is no second call (3.9.5)${partName(part)}`, async () => {
          const user = setupUser();
          const action = vi.fn<Action>();
          const fact = vi.fn<Action>();
          render(<Harness mode={mode} action={action} fact={fact} />);
          await openThroughTrigger(user);
          const closing = deferred();
          action.mockImplementation(() => closing.promise);
          const close = spyClose();
          await part.close(user);
          expect(action).toHaveBeenCalledTimes(2);
          expect(isOpen()).toBe(true);
          // Escape while openChangeAction(false) runs: the platform closes at once.
          await act(async () => dismiss());
          await flushTasks(2);
          expect(isOpen()).toBe(false);
          // Controlled, the parent has yet to answer the close it was asked for.
          const answered = mode === "uncontrolled";
          expect(content() === null).toBe(answered);
          expect(trigger()).not.toHaveAttribute("data-open");
          // The superseded request is still running: React's pending reports it (2.5, the one
          // honest leftover), without `data-open`.
          expectPending(trigger());
          close.mockClear();
          await act(async () => closing.resolve());
          await flushTasks(2);
          expect(action.mock.calls.map(([next, d]) => [next, d.reason])).toEqual([
            [true, "activate"],
            [false, "activate"],
          ]);
          // The action was at work on this close already: not told.
          expect(fact).not.toHaveBeenCalled();
          expect(committedText()).toBe("false");
          // The apply effect found the popup closed: no second close.
          expect(close).not.toHaveBeenCalled();
          expect(isOpen()).toBe(false);
          expect(content()).toBeNull();
          expectNotPending(trigger());
        });

      for (const part of partCloses)
        for (const second of ["adopted", "refused", "fails too"] as const)
          it(`a superseded part close that rejects: reported, then the dismissal is told once, ${second} (3.9.5)${partName(part)}`, async () => {
            const user = setupUser();
            const errors = errorProbe();
            const action = vi.fn<Action>();
            const again = new Error("again");
            const fact = vi.fn<Action>(() => (second === "fails too" ? Promise.reject(again) : {}));
            render(
              <Harness
                mode={mode}
                action={action}
                fact={fact}
                refuseClose={second === "refused"}
                factAdoption={second === "fails too" ? "as-request" : "urgent"}
                errors={errors}
              />,
            );
            await openThroughTrigger(user);
            const closing = deferred();
            const err = new Error("superseded");
            action.mockImplementationOnce(() => closing.promise);
            if (second === "fails too") action.mockImplementation(() => Promise.reject(again));
            await part.close(user);
            await act(async () => dismiss());
            await flushTasks(2);
            expect(isOpen()).toBe(false);
            expect(action).toHaveBeenCalledTimes(2);
            expect(fact).not.toHaveBeenCalled();
            await act(async () => closing.reject(err));
            await flushTasks(4);
            // Told once: nothing loops on a second failure.
            const told = second === "fails too" ? action.mock.calls.slice(2) : fact.mock.calls;
            expect(told.map(([next, d]) => [next, d.kind, d.reason])).toEqual([
              [false, "fact", "dismiss"],
            ]);
            expect(errors.reported.mock.calls.map(([error]) => error)).toEqual(
              second === "fails too" ? [err, again] : [err],
            );
            expect(screen.getByTestId("popup")).toBeInTheDocument();
            expect(isOpen()).toBe(mode === "controlled" && second !== "adopted");
            expectNotPending(trigger());
          });

      if (mode === "controlled")
        it("a superseded part close that rejects after the app closed and opened the popup itself: nothing is told (3.9.5)", async () => {
          const user = setupUser();
          const errors = errorProbe();
          const action = vi.fn<Action>();
          const fact = vi.fn<Action>();
          let set!: (open: boolean) => void;
          render(
            <Harness
              mode={mode}
              action={action}
              fact={fact}
              errors={errors}
              outsideUrgent={(setOpen) => void (set = setOpen)}
            />,
          );
          await openThroughTrigger(user);
          const closing = deferred();
          action.mockImplementationOnce(() => closing.promise);
          await partCloses[0].close(user);
          await act(async () => dismiss());
          await flushTasks(2);
          await act(async () => set(false));
          await act(async () => set(true));
          await flushTasks(2);
          expect(isOpen()).toBe(true);
          const err = new Error("superseded");
          await act(async () => closing.reject(err));
          await flushTasks(4);
          expect(action).toHaveBeenCalledTimes(2);
          expect(fact).not.toHaveBeenCalled();
          expectReported(errors, err);
          expect(isOpen()).toBe(true);
          expectNotPending(trigger());
        });

      for (const part of partCloses)
        for (const refusal of ["a veto", "details.reject()"] as const)
          it(`a superseded part close that ends with ${refusal}: no second call (3.9.5)${partName(part)}`, async () => {
            const user = setupUser();
            const errors = errorProbe();
            const action = vi.fn<Action>();
            const fact = vi.fn<Action>();
            render(<Harness mode={mode} action={action} fact={fact} refuseClose errors={errors} />);
            await openThroughTrigger(user);
            const closing = deferred();
            action.mockImplementationOnce(async (_next, details) => {
              await closing.promise;
              if (refusal === "details.reject()") (details as Partial<Rejectable>).reject!();
            });
            await part.close(user);
            await act(async () => dismiss());
            await flushTasks(2);
            expect(isOpen()).toBe(false);
            await act(async () => closing.resolve());
            await flushTasks(4);
            expect(action).toHaveBeenCalledTimes(2);
            expect(fact).not.toHaveBeenCalled();
            expect(errors.reported).not.toHaveBeenCalled();
            expect(isOpen()).toBe(mode === "controlled");
            expectNotPending(trigger());
          });
    });

    renderBoth("rejection", (mode) => {
      it("open rejects: reported once, the popup never opened, no data-open", async () => {
        const user = setupUser();
        const open = spyOpen();
        const d = deferred();
        const errors = errorProbe();
        render(<Harness mode={mode} action={() => d.promise} errors={errors} />);
        await user.click(trigger());
        expect(trigger()).toHaveAttribute("data-open", "");
        await act(async () => d.reject(new Error("nope")));
        expectReported(errors, expect.objectContaining({ message: "nope" }));
        expect(errors.reported.mock.calls[0]![1]).toEqual({ component: config.name, scope: [] });
        expect(open).not.toHaveBeenCalled();
        expect(isOpen()).toBe(false);
        expect(trigger()).not.toHaveAttribute("data-open");
        expectNotPending(trigger());
        expect(committedText()).toBe("false");
      });

      it("open rejects with no provider: reportError once, the Trigger stays", async () => {
        const user = setupUser();
        silenceErrors();
        const reportError = vi.fn();
        vi.stubGlobal("reportError", reportError);
        const err = new Error("nope");
        render(<Harness mode={mode} action={() => Promise.reject(err)} />);
        await user.click(trigger());
        await flushTasks(2);
        expect(reportError).toHaveBeenCalledExactlyOnceWith(err);
        expect(isOpen()).toBe(false);
        expect(trigger()).not.toHaveAttribute("data-open");
      });

      it("open rejects and onError throws: the boundary above the Root", async () => {
        const user = setupUser();
        silenceErrors();
        const errors = errorProbe((error) => {
          throw error;
        });
        const err = new Error("nope");
        render(<Harness mode={mode} action={() => Promise.reject(err)} errors={errors} />);
        await user.click(trigger());
        await flushTasks(2);
        expect(errors.caught).toHaveBeenCalledExactlyOnceWith(err);
        expect(screen.getByTestId("error-catcher")).toBeInTheDocument();
      });

      it("open rejects, caught inside: resolves and commits (uncontrolled opens)", async () => {
        const user = setupUser();
        render(
          <Harness
            mode={mode}
            catchErrors
            action={async () => {
              throw new Error("handled");
            }}
          />,
        );
        await user.click(trigger());
        await flushTasks(2);
        // A swallowed error is success: uncontrolled commits; the controlled harness returns
        // early (does not adopt) so it stays closed.
        expect(isOpen()).toBe(mode === "uncontrolled");
        if (mode === "uncontrolled") expect(trigger()).toHaveAttribute("data-open", "");
        else expect(trigger()).not.toHaveAttribute("data-open");
      });

      // #207 (conventions 2.4.1): a rejection the action handled; `open` stays as it was.
      it("open, details.reject(): stays closed, nothing reported", async () => {
        const user = setupUser();
        const reportError = vi.fn();
        vi.stubGlobal("reportError", reportError);
        const open = spyOpen();
        const errors = errorProbe();
        const d = deferred();
        render(
          <Harness mode={mode} errors={errors} catchErrors rejectCaught action={() => d.promise} />,
        );
        await user.click(trigger());
        expect(trigger()).toHaveAttribute("data-open", "");
        await act(async () => d.reject(new Error("refused")));
        await flushTasks(2);
        expect(isOpen()).toBe(false);
        expect(open).not.toHaveBeenCalled();
        expect(trigger()).not.toHaveAttribute("data-open");
        expectReported(errors);
        expect(reportError).not.toHaveBeenCalled();
        expect(committedText()).toBe("false");
      });

      for (const part of partCloses)
        it(`part-initiated close, details.reject(): stays open, nothing reported${partName(part)}`, async () => {
          const user = setupUser();
          const reportError = vi.fn();
          vi.stubGlobal("reportError", reportError);
          const errors = errorProbe();
          const action = vi.fn<Action>();
          render(<Harness mode={mode} action={action} errors={errors} catchErrors rejectCaught />);
          await openThroughTrigger(user);
          const close = spyClose();
          action.mockImplementation(async () => {
            throw new Error("refused");
          });
          await part.close(user);
          await flushTasks(2);
          expect(isOpen()).toBe(true);
          expect(close).not.toHaveBeenCalled();
          expectReported(errors);
          expect(reportError).not.toHaveBeenCalled();
          expect(committedText()).toBe("true");
        });

      for (const part of partCloses)
        it(`part-initiated close rejects: reported, the popup stays open with its content${partName(part)}`, async () => {
          const user = setupUser();
          const errors = errorProbe();
          const action = vi.fn<Action>();
          render(<Harness mode={mode} action={action} errors={errors} />);
          await openThroughTrigger(user);
          const close = spyClose();
          const d = deferred();
          action.mockImplementation(() => d.promise);
          await part.close(user);
          expect(isOpen()).toBe(true);
          await act(async () => d.reject(new Error("save failed")));
          await flushTasks(2);
          expectReported(errors, expect.objectContaining({ message: "save failed" }));
          expect(close).not.toHaveBeenCalled();
          expect(isOpen()).toBe(true);
          expect(content()).toBeInTheDocument();
          expect(trigger()).toHaveAttribute("data-open", "");
          expectNotPending(trigger());
          expect(committedText()).toBe("true");
        });

      for (const part of partCloses)
        it(`part-initiated close rejects, caught inside: uncontrolled closes, controlled stays${partName(part)}`, async () => {
          const user = setupUser();
          const action = vi.fn<Action>();
          render(<Harness mode={mode} action={action} catchErrors />);
          await openThroughTrigger(user);
          action.mockImplementation(async () => {
            throw new Error("handled");
          });
          await part.close(user);
          await flushTasks(2);
          expect(isOpen()).toBe(mode === "controlled");
        });

      it("a promise returned for a fact rejects: reported as the action's, the UI untouched", async () => {
        const user = setupUser();
        silenceErrors();
        const reportError = vi.fn();
        vi.stubGlobal("reportError", reportError);
        const errors = errorProbe();
        const err = new Error("save failed");
        render(<Harness mode={mode} fact={() => Promise.reject(err)} errors={errors} />);
        await openThroughTrigger(user);
        await act(async () => dismiss());
        await flushTasks(2);
        expectReported(errors, err);
        expect(reportError).not.toHaveBeenCalled();
        expect(screen.getByTestId("popup")).toBeInTheDocument();
        expect(isOpen()).toBe(false);
        expect(committedText()).toBe("false");
      });

      it("a throw while told a fact: reported as the action's, and the fact still stands (committed false)", async () => {
        const user = setupUser();
        silenceErrors();
        const reportError = vi.fn();
        vi.stubGlobal("reportError", reportError);
        const errors = errorProbe();
        const err = new Error("handler bug");
        render(
          <Harness
            mode={mode}
            fact={() => {
              throw err;
            }}
            errors={errors}
          />,
        );
        await openThroughTrigger(user);
        await act(async () => dismiss());
        await flushTasks(2);
        expectReported(errors, err);
        expect(reportError).not.toHaveBeenCalled();
        // The library's bookkeeping ran before the call: committed `false`. The controlled
        // harness adopts after the body, so it never adopted: the popup re-opened.
        expect(isOpen()).toBe(mode === "controlled");
        if (mode === "uncontrolled") {
          expect(content()).toBeNull();
          expect(trigger()).not.toHaveAttribute("data-open");
        }
      });
    });

    describe("controlled refusal and veto", () => {
      for (const kind of triggerKinds)
        it(`a refused dismissal re-opens the popup; not a veto, nothing pending${kindName(kind)}`, async () => {
          const user = setupUser();
          const action = vi.fn<Action>();
          const fact = vi.fn<Action>();
          render(
            <Harness
              mode="controlled"
              {...triggerProps(kind)}
              action={action}
              fact={fact}
              refuseClose
            />,
          );
          await openThroughTrigger(user);
          const open = spyOpen();
          let hiddenByDismissal = true;
          await act(async () => {
            dismiss();
            hiddenByDismissal = !isOpen();
          });
          expect(hiddenByDismissal).toBe(true);
          // The fact's event: the parent was told `false`, kept `open={true}`; the commit that
          // follows re-applies it (no request, nothing to wait for).
          await flushTasks(1);
          expect(fact).toHaveBeenCalledTimes(1);
          expect(open).toHaveBeenCalledTimes(1);
          expect(isOpen()).toBe(true);
          expect(trigger()).toHaveAttribute("data-open", "");
          expectNotPending(trigger());
          expect(content()).toBeInTheDocument();
          // Expanded again with the re-show's `toggle`; no callback for the re-open.
          await flushTasks(2);
          expectShown(kind, true);
          expect(action).toHaveBeenCalledTimes(1);
          expect(fact).toHaveBeenCalledTimes(1);
        });

      it("a refused dismissal during a pending request re-opens once the request settled", async () => {
        const user = setupUser();
        const action = vi.fn<Action>();
        render(<Harness mode="controlled" action={action} fact={() => {}} refuseClose />);
        await openThroughTrigger(user);
        const d = deferred();
        action.mockImplementation(() => d.promise);
        await partCloses[0].close(user);
        const open = spyOpen();
        await act(async () => dismiss());
        await flushTasks(2);
        // The apply effect waits for the superseded request, as for every re-application.
        expect(isOpen()).toBe(false);
        expect(open).not.toHaveBeenCalled();
        await act(async () => d.resolve());
        await flushTasks(2);
        expect(open).toHaveBeenCalledTimes(1);
        expect(isOpen()).toBe(true);
        expectNotPending(trigger());
      });

      it("a controlled Root without openChangeAction warns once and re-opens after a dismissal", async () => {
        const errors = silenceErrors();
        render(<Harness mode="read-only" initialOpen />);
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        const warnings = () =>
          errors.mock.calls.filter(([m]) => String(m).includes(CONTROLLED_WARNING));
        expect(warnings()).toHaveLength(1);
        expect(String(warnings()[0]![0])).toContain("openChangeAction={setOpen}");
        const open = spyOpen();
        await act(async () => dismiss());
        await flushTasks(2);
        expect(open).toHaveBeenCalledTimes(1);
        expect(isOpen()).toBe(true);
        expect(warnings()).toHaveLength(1);
      });

      it("no warning with openChangeAction, nor in uncontrolled mode without it", async () => {
        const errors = silenceErrors();
        for (const props of [{ mode: "controlled" }, { mode: "urgent" }] as const) {
          const { unmount } = render(<Harness {...props} />);
          await flushTasks(1);
          unmount();
        }
        expect(
          errors.mock.calls.filter(([m]) => String(m).includes(CONTROLLED_WARNING)),
        ).toHaveLength(0);
      });

      it("a parent that adopts the fact late (in startTransition): closed from the dismissal on", async () => {
        const user = setupUser();
        render(<Harness mode="controlled" factAdoption="transition" />);
        await openThroughTrigger(user);
        const open = spyOpen();
        await act(async () => dismiss());
        expect(isOpen()).toBe(false);
        await flushTasks(2);
        // The popup waits for the parent's transition (conventions 3.9.4).
        expect(open).not.toHaveBeenCalled();
        expect(isOpen()).toBe(false);
        expect(committedText()).toBe("false");
      });

      for (const part of partCloses)
        for (const kind of triggerKinds)
          it(`a refused part-initiated close is a real veto: never closed, data-open snaps back (11.14)${kindName(kind)}${partName(part)}`, async () => {
            const user = setupUser();
            const action = vi.fn<Action>();
            const open = spyOpen();
            render(
              <Harness mode="controlled" {...triggerProps(kind)} action={action} refuseClose />,
            );
            await openThroughTrigger(user);
            open.mockClear();
            const close = spyClose();
            const d = deferred();
            action.mockImplementation(() => d.promise);
            await part.close(user);
            expect(trigger()).not.toHaveAttribute("data-open");
            expectShown(kind, true);
            await act(async () => d.resolve());
            await flushTasks(2);
            expect(close).not.toHaveBeenCalled();
            expect(open).not.toHaveBeenCalled(); // never blinked
            expect(isOpen()).toBe(true);
            expect(content()).toBeInTheDocument();
            expect(trigger()).toHaveAttribute("data-open", "");
            expectShown(kind, true);
            expectNotPending(trigger());
          });

      it("a vetoed open snaps back and the popup never opens", async () => {
        const user = setupUser();
        const open = spyOpen();
        const d = deferred();
        render(<Harness mode="controlled" action={() => d.promise} refuseOpen />);
        await user.click(trigger());
        expect(trigger()).toHaveAttribute("data-open", "");
        await act(async () => d.resolve());
        expect(trigger()).not.toHaveAttribute("data-open");
        expect(open).not.toHaveBeenCalled();
      });
    });

    describe("overlap", () => {
      renderBoth("a dismissal, then the user re-opens", (mode) => {
        it("the fact pends nothing; the re-open is a plain request", async () => {
          const user = setupUser();
          const action = vi.fn<Action>();
          const fact = vi.fn<Action>();
          render(<Harness mode={mode} action={action} fact={fact} />);
          await openThroughTrigger(user);
          const opening = deferred();
          action.mockImplementationOnce(() => opening.promise);
          const open = spyOpen();
          await act(async () => dismiss());
          await flushTasks(2);
          expect(trigger()).not.toHaveAttribute("data-open");
          expectNotPending(trigger());
          await user.click(trigger());
          expect(action.mock.calls.map(([next]) => next)).toEqual([true, true]);
          expect(fact).toHaveBeenCalledTimes(1);
          expect(trigger()).toHaveAttribute("data-open", "");
          expectPending(trigger());
          expect(isOpen()).toBe(false);
          await act(async () => opening.resolve());
          await flushTasks(2);
          expectNotPending(trigger());
          expect(trigger()).toHaveAttribute("data-open", "");
          expect(isOpen()).toBe(true);
          expect(open).toHaveBeenCalledTimes(1);
          expect(content()).toBeInTheDocument();
        });
      });

      if (config.triggerToggles) {
        renderBoth(
          "close then open requested while shown, then a dismissal (2.5 row 3)",
          (mode) => {
            it("the fact wins: the open that waits is dropped", async () => {
              const user = setupUser();
              const action = vi.fn<Action>();
              const fact = vi.fn<Action>();
              render(<Harness mode={mode} action={action} fact={fact} />);
              await openThroughTrigger(user);
              const closing = deferred();
              action.mockImplementationOnce(() => closing.promise);
              // Two clicks while shown: a close requested, then an open, which waits for its turn
              // (conventions 2.5); the popup never hid.
              await user.click(trigger());
              await user.click(trigger());
              expect(action.mock.calls.map(([next]) => next)).toEqual([true, false]);
              expect(isOpen()).toBe(true);
              expect(trigger()).toHaveAttribute("data-open", "");
              const open = spyOpen();
              await act(async () => dismiss());
              await flushTasks(2);
              // The stale optimistic `true` was dropped in the fact's commit.
              expect(isOpen()).toBe(false);
              expect(trigger()).not.toHaveAttribute("data-open");
              if (mode === "uncontrolled") expect(content()).toBeNull();
              await act(async () => closing.resolve());
              await flushTasks(2);
              // The close that ran was the last word: the dismissal is not told after it (3.9.1).
              expect(fact).not.toHaveBeenCalled();
              expect(content()).toBeNull();
              expect(action).toHaveBeenCalledTimes(2);
              expectNotPending(trigger());
              expect(isOpen()).toBe(false);
              expect(open).not.toHaveBeenCalled();
              expect(trigger()).not.toHaveAttribute("data-open");
              if (mode === "controlled") expect(committedText()).toBe("false");
            });
          },
        );
      }

      if (config.triggerToggles) {
        renderBoth("second click during a pending open (walkthrough 11.7)", (mode) => {
          for (const kind of triggerKinds)
            it(`the close waits for the open's call; the popup never opens${kindName(kind)}`, async () => {
              const user = setupUser();
              const open = spyOpen();
              const opening = deferred();
              const closing = deferred();
              const action = vi.fn<Action>();
              action.mockImplementationOnce(() => opening.promise);
              action.mockImplementationOnce(() => closing.promise);
              render(<Harness mode={mode} {...triggerProps(kind)} action={action} />);
              const calls = () => action.mock.calls.map(([next]) => next);
              await user.click(trigger());
              await user.click(trigger());
              expect(calls()).toEqual([true]);
              expectShown(kind, false);
              expect(trigger()).not.toHaveAttribute("data-open");
              expectPending(trigger());
              await act(async () => opening.resolve());
              await flushTasks(2);
              expect(calls()).toEqual([true, false]);
              expectPending(trigger());
              expect(trigger()).not.toHaveAttribute("data-open");
              await act(async () => closing.resolve());
              await flushTasks(2);
              expectNotPending(trigger());
              expectShown(kind, false);
              expect(trigger()).not.toHaveAttribute("data-open");
              expect(open).not.toHaveBeenCalled();
              expect(isOpen()).toBe(false);
              if (mode === "controlled") expect(committedText()).toBe("false");
            });

          it("a third click opens it: the action that is running is the only call", async () => {
            const user = setupUser();
            const open = spyOpen();
            const opening = deferred();
            const action = vi.fn<Action>(() => opening.promise);
            render(<Harness mode={mode} action={action} />);
            for (let i = 0; i < 3; i++) await user.click(trigger());
            expect(trigger()).toHaveAttribute("data-open", "");
            expectPending(trigger());
            await act(async () => opening.resolve());
            await flushTasks(2);
            expect(action).toHaveBeenCalledOnce();
            expectNotPending(trigger());
            expect(isOpen()).toBe(true);
            expect(open).toHaveBeenCalledOnce();
          });
        });
      }
    });

    describe("a request fails while a newer one waits", () => {
      async function settle(
        errors: ErrorProbe,
        action: Mock<Action>,
        older: Deferred<void>,
        newer: Deferred<void>,
      ) {
        const before = action.mock.calls.length;
        const err = new Error("older");
        await act(async () => older.reject(err));
        await flushTasks(2);
        expectReported(errors, err);
        expect(action).toHaveBeenCalledTimes(before + 1);
        expect(action.mock.lastCall![0]).toBe(true);
        await act(async () => newer.resolve());
        await flushTasks(2);
        expectReported(errors, err);
        expect(isOpen()).toBe(true);
        expectNotPending(trigger());
      }

      renderBoth("a part close, a dismissal, then a re-open", (mode) => {
        it("the failure is reported and the re-open is called", async () => {
          const user = setupUser();
          const errors = errorProbe();
          const action = vi.fn<Action>();
          const fact = vi.fn<Action>();
          render(<Harness mode={mode} action={action} fact={fact} errors={errors} />);
          await openThroughTrigger(user);
          const older = deferred();
          const newer = deferred();
          action.mockImplementationOnce(() => older.promise);
          action.mockImplementationOnce(() => newer.promise);
          await partCloses[0].close(user);
          await act(async () => dismiss());
          await flushTasks(2);
          await user.click(trigger());
          await settle(errors, action, older, newer);
          // The re-open replaced the telling (3.9.1), also of a close that failed.
          expect(fact).not.toHaveBeenCalled();
        });
      });

      if (config.triggerToggles) {
        renderBoth("an open, then a close click", (mode) => {
          it("the failure is reported; the close has nothing to close and is not called", async () => {
            const user = setupUser();
            const errors = errorProbe();
            const opening = deferred();
            const action = vi.fn<Action>(() => opening.promise);
            render(<Harness mode={mode} action={action} errors={errors} />);
            await user.click(trigger());
            await user.click(trigger());
            const err = new Error("not opened");
            await act(async () => opening.reject(err));
            await flushTasks(2);
            expectReported(errors, err);
            expect(action).toHaveBeenCalledOnce();
            expect(isOpen()).toBe(false);
            expectNotPending(trigger());
            expect(trigger()).not.toHaveAttribute("data-open");
          });
        });
      }
    });

    renderBoth("suspending content", (mode) => {
      for (const kind of triggerKinds)
        it(`keeps the popup closed and the Trigger pending until the content is ready${kindName(kind)}`, async () => {
          const user = setupUser();
          const open = spyOpen();
          const suspender = createSuspender();
          render(
            <Harness
              mode={mode}
              {...triggerProps(kind)}
              suspense
              content={<suspender.Suspender value="details" />}
            />,
          );
          await user.click(trigger());
          await flushTasks(2);
          expect(open).not.toHaveBeenCalled();
          expect(isOpen()).toBe(false);
          expectPending(trigger());
          expectShown(kind, false);
          expect(screen.queryByTestId("fallback")).toBeNull();
          await act(async () => suspender.resolve("details", "Order details"));
          expect(open).toHaveBeenCalledTimes(1);
          expect(isOpen()).toBe(true);
          expect(screen.getByTestId("suspender")).toHaveTextContent("Order details");
          await flushTasks(2);
          expectShown(kind, true);
          expectNotPending(trigger());
        });

      it("keepMounted: content is pre-rendered hidden inside <Activity>", async () => {
        const user = setupUser();
        const suspender = createSuspender();
        suspender.resolve("details", "Ready");
        render(
          <Harness
            mode={mode}
            popup={{ keepMounted: true }}
            content={<suspender.Suspender value="details" />}
          />,
        );
        await flushTasks(2);
        const hidden = screen.getByTestId("suspender");
        expect(hidden).not.toBeVisible();
        await openThroughTrigger(user);
        expect(screen.getByTestId("suspender")).toBe(hidden); // same DOM node: state preserved
        expect(hidden).toBeVisible();
      });
    });

    describe("platform path", () => {
      /**
       * Server-renders `ui`, opens the popup the way a click before hydration did, then hydrates
       * it inside `act`. `beforeHydrate` runs between the two (the spies of a row).
       */
      async function hydrate(ui: ReactNode, beforeHydrate?: () => void) {
        await hydrateFromServer(ui, {
          mutate: async (container) => {
            await config.openBeforeHydration(
              container.querySelector<HTMLElement>("[data-testid=popup]")!,
            );
            beforeHydrate?.();
          },
          inAct: true,
          flush: null,
        });
      }

      renderBoth("pre-hydration open", (mode) => {
        for (const kind of triggerKinds)
          it(`one dispatch with reason 'platform' and no event; accepted: content mounts${kindName(kind)}`, async () => {
            silenceErrors();
            let open!: MockInstance;
            const action = vi.fn<Action>();
            await hydrate(<Harness mode={mode} {...triggerProps(kind)} action={action} />, () => {
              open = spyOpen();
            });
            await flushTasks(2);
            expect(action).toHaveBeenCalledTimes(1);
            const [next, details] = action.mock.calls[0]!;
            expect(next).toBe(true);
            expect(details.reason).toBe("platform");
            expect(details.event).toBeUndefined();
            if (hasReturnValue) expect(returnValueOf(details)).toBeUndefined();
            expect(content()).toBeInTheDocument();
            expect(isOpen()).toBe(true);
            expect(open).not.toHaveBeenCalled();
            expectShown(kind, true);
          });

        it("StrictMode still dispatches once", async () => {
          silenceErrors();
          const action = vi.fn<Action>();
          await hydrate(
            <StrictMode>
              <Harness mode={mode} action={action} />
            </StrictMode>,
          );
          await flushTasks(2);
          expect(action).toHaveBeenCalledTimes(1);
        });

        it("rejected: the popup is closed again, no close dispatch and no fact follows", async () => {
          silenceErrors();
          let close!: MockInstance;
          const fact = vi.fn<Action>();
          const action = vi.fn<Action>(async (next) => {
            if (next) throw new Error("not now");
          });
          await hydrate(<Harness mode={mode} action={action} fact={fact} catchErrors />, () => {
            close = spyClose();
          });
          await flushTasks(2);
          if (mode === "controlled") {
            expect(close).toHaveBeenCalledTimes(1);
            expect(isOpen()).toBe(false);
            expect(action).toHaveBeenCalledTimes(1); // the echo did not dispatch
            expect(fact).not.toHaveBeenCalled(); // nor was it a fact
          } else {
            // Uncontrolled: a caught error is success, so it commits `true` and stays open.
            expect(isOpen()).toBe(true);
          }
        });
      });

      // Conventions 3.9.15: the open request is the latest intent; a commit that does not change
      // the rendered value (an unrelated re-render of the Root) writes no intent and hides nothing.
      it("a held pre-hydration open: an unrelated re-render of the Root hides nothing", async () => {
        silenceErrors();
        let close!: MockInstance;
        const d = deferred();
        const action = vi.fn<Action>(() => d.promise);
        function Bumping() {
          const [n, setN] = useState(0);
          return (
            <>
              <button type="button" data-testid="bump" onClick={() => setN(n + 1)}>
                {n}
              </button>
              <Harness mode="controlled" action={action} />
            </>
          );
        }
        await hydrate(<Bumping />, () => {
          close = spyClose();
        });
        await flushTasks(2);
        expect(action).toHaveBeenCalledTimes(1);
        expect(isOpen()).toBe(true);
        await act(async () => fireEvent.click(screen.getByTestId("bump")));
        await flushTasks(2);
        expect(screen.getByTestId("bump")).toHaveTextContent("1");
        expect(isOpen()).toBe(true);
        expect(close).not.toHaveBeenCalled();
        await act(async () => d.resolve());
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expect(close).not.toHaveBeenCalled();
      });

      it("a controlled parent refusing the pre-hydration open closes it, with no dispatch or fact", async () => {
        silenceErrors();
        let close!: MockInstance;
        const action = vi.fn<Action>();
        const fact = vi.fn<Action>();
        await hydrate(<Harness mode="controlled" action={action} fact={fact} refuseOpen />, () => {
          close = spyClose();
        });
        await flushTasks(2);
        expect(close).toHaveBeenCalledTimes(1);
        expect(isOpen()).toBe(false);
        expect(action).toHaveBeenCalledTimes(1);
        expect(fact).not.toHaveBeenCalled();
      });

      it("a controlled `open` flipped programmatically opens and closes, no echo dispatch or fact", async () => {
        const open = spyOpen();
        const close = spyClose();
        const action = vi.fn<Action>();
        const fact = vi.fn<Action>();
        let setOpen!: (open: boolean) => void;
        render(
          <Harness
            mode="controlled"
            action={action}
            fact={fact}
            trigger={false}
            outside={(set) => {
              setOpen = set;
              return null;
            }}
          />,
        );
        await act(async () => setOpen(true));
        expect(open).toHaveBeenCalledTimes(1);
        // No Trigger: no source (Popover's implicit anchor, design 2.7).
        expect(open).toHaveBeenCalledWith(...config.controlledOpenArgs);
        expect(isOpen()).toBe(true);
        await act(async () => setOpen(false));
        expect(close).toHaveBeenCalledTimes(1);
        // No part's value: a controlled close.
        expect(close).toHaveBeenCalledWith(...config.controlledCloseArgs);
        expect(isOpen()).toBe(false);
        await flushTasks(2);
        expect(action).not.toHaveBeenCalled();
        expect(fact).not.toHaveBeenCalled();
        expect(content()).toBeNull();
      });

      for (const kind of triggerKinds)
        it(`defaultOpen opens after mount${kindName(kind)}`, async () => {
          const open = spyOpen();
          render(<Harness mode="uncontrolled" {...triggerProps(kind)} initialOpen />);
          expect(open).toHaveBeenCalledTimes(1);
          expect(isOpen()).toBe(true);
          expect(content()).toBeInTheDocument();
          // Not expanded until the popup's `toggle` reports it shown (#118).
          expectShown(kind, false);
          await flushTasks(2);
          expectShown(kind, true);
        });
    });

    // The popup's children stay mounted through the close commit unless a `transition` animates
    // them out (design/components/popover.md 4.4): without one the content is released once the
    // close event found no exit animation; with one, the old snapshot carries it out.
    describe("held content (design 4.4)", () => {
      /**
       * Reads the DOM when the popup starts to close: its closing `beforetoggle`, which the shims
       * dispatch synchronously inside the library's close call in the close commit.
       */
      function atClose<T>(read: () => T): { readonly value: () => T | undefined } {
        let value: T | undefined;
        let seen = false;
        popup().addEventListener("beforetoggle", (event) => {
          if (seen || (event as ToggleEvent).newState !== "closed") return;
          seen = true;
          value = read();
        });
        return { value: () => value };
      }
      const committedAndContent = () => [committedText(), content() !== null] as const;

      for (const part of partCloses) {
        it(`without transition a part-initiated close keeps the children through the close commit${partName(part)}`, async () => {
          const user = setupUser();
          render(<Harness mode="uncontrolled" />);
          await openThroughTrigger(user);
          const seen = atClose(committedAndContent);
          await part.close(user);
          await flushTasks(2);
          expect(seen.value()).toEqual(["false", true]);
          expect(isOpen()).toBe(false);
          // Released after the close event found no exit animation.
          expect(content()).toBeNull();
        });

        it(`with transition the children are gone in the close commit${partName(part)}`, async () => {
          const user = setupUser();
          render(<Harness mode="uncontrolled" popup={{ transition: "pop" }} />);
          await openThroughTrigger(user);
          expect(content()).toBeInTheDocument();
          const seen = atClose(committedAndContent);
          await part.close(user);
          await flushTasks(2);
          expect(seen.value()).toEqual(["false", false]);
          expect(isOpen()).toBe(false);
        });

        it(`keepMounted: the Activity stays visible through the close commit, hidden after${partName(part)}`, async () => {
          const user = setupUser();
          render(<Harness mode="uncontrolled" popup={{ keepMounted: true }} />);
          await openThroughTrigger(user);
          const seen = atClose(() => content()!.style.display);
          await part.close(user);
          await flushTasks(2);
          expect(seen.value()).not.toBe("none");
          expect(content()!.style.display).toBe("none");
        });
      }

      it("without transition a controlled close keeps the children through the close commit, mounted once", async () => {
        let setOpen!: (open: boolean) => void;
        const mounts = vi.fn();
        function Content() {
          useEffect(() => mounts(), []);
          return <span data-testid="content" />;
        }
        render(
          <Harness
            mode="controlled"
            initialOpen
            content={<Content />}
            outside={(set) => {
              setOpen = set;
              return null;
            }}
          />,
        );
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        const seen = atClose(committedAndContent);
        await act(async () => setOpen(false));
        expect(seen.value()).toEqual(["false", true]);
        await flushTasks(2);
        expect(content()).toBeNull();
        expect(mounts).toHaveBeenCalledTimes(1);
      });

      it("a dismissal's fact commit unmounts the children (no exit animation); a re-open mounts them again", async () => {
        const user = setupUser();
        render(<Harness mode="uncontrolled" />);
        await openThroughTrigger(user);
        await act(async () => dismiss());
        await flushTasks(2);
        await flushTasks(2);
        expect(content()).toBeNull();
        await openThroughTrigger(user);
        expect(content()).toBeInTheDocument();
      });

      // Keyed by the type the component's open carries (conventions 5.3: `fsui-<component>-open`).
      it("renders with a `transition` type map", async () => {
        const user = setupUser();
        render(
          <Harness
            mode="uncontrolled"
            popup={{ transition: { [openType]: "pop-in", default: "none" } }}
          />,
        );
        await openThroughTrigger(user);
        expect(content()).toBeInTheDocument();
        await partCloses[0].close(user);
        await flushTasks(2);
        expect(isOpen()).toBe(false);
      });
    });

    describe("close intents", () => {
      renderBoth("a part-initiated close, then a dismissal", (mode) => {
        for (const part of partCloses)
          it(`the dismissal is reported as 'dismiss' (no stale intent from the part's close)${partName(part)}`, async () => {
            const user = setupUser();
            const action = vi.fn<Action>();
            const fact = vi.fn<Action>();
            render(<Harness mode={mode} action={action} fact={fact} />);
            await openThroughTrigger(user);
            await part.close(user);
            await flushTasks(2);
            expect(isOpen()).toBe(false);
            await openThroughTrigger(user);
            await act(async () => dismiss());
            await flushTasks(2);
            expect(action.mock.calls.map(([next, d]) => [next, d.reason])).toEqual([
              [true, "activate"],
              [false, "activate"],
              [true, "activate"],
            ]);
            expect(fact.mock.calls.map(([next, d]) => [next, d.reason])).toEqual([
              [false, "dismiss"],
            ]);
          });
      });

      const intents = config.closeIntents;
      if (intents) {
        // Close intents are recorded where nothing else reports the cause of a close (a native
        // close command, a Close with `action`): the clear (design/components/popover.md 2.3,
        // through the Root's `isShown`) is pinned on the context itself.
        it("an intent is dropped a task later while the popup stays open, kept once closed", async () => {
          let root: CloseIntents | null = null;
          function Probe() {
            root = intents!.useIntents();
            return null;
          }
          render(intents.render(<Probe />));
          const ctx = root! as CloseIntents;
          if (intents.open) act(() => intents.open!(popup()));
          expect(isOpen()).toBe(true);
          // A close that did not happen (a cancelled command): the popup is still open.
          ctx.recordCloseIntent({ reason: "activate", event: undefined });
          await flushTasks(1);
          expect(ctx.takeCloseIntent()).toBeUndefined();
          // A closed popup: the intent is not stale (it waits for the close event).
          act(() => dismiss());
          await flushTasks(1);
          expect(isOpen()).toBe(false);
          const intent = { reason: "activate", event: undefined } as const;
          ctx.recordCloseIntent(intent);
          await flushTasks(1);
          expect(ctx.takeCloseIntent()).toBe(intent);
        });
      }
    });

    // #157 safety net (memo/reviewer/refactor-test-safety.md 2.4, UOR6 / UOR9 / PT1): the
    // popover-like overlays share these rules through useOverlayRoot and usePopoverTrigger, and
    // only Popover had a row for them.
    if (config.popoverTarget) {
      renderBoth("the cause of a fact", (mode) => {
        // #125: the `command` listener records its intent before the close's `beforetoggle`,
        // which must not replace it with the `popovertarget` one.
        it("a commandfor toggle-popover close keeps the CommandEvent though its toggle names the button", async () => {
          const user = setupUser();
          const fact = vi.fn<Action>();
          render(<Harness mode={mode} fact={fact} />);
          await openThroughTrigger(user);
          const foreign = screen.getByTestId("elsewhere");
          foreign.setAttribute("popovertarget", popup().id);
          foreign.setAttribute("commandfor", popup().id);
          foreign.setAttribute("command", "toggle-popover");
          await user.click(foreign);
          await flushTasks(2);
          expect(isOpen()).toBe(false);
          expect(fact).toHaveBeenCalledTimes(1);
          const [next, details] = fact.mock.calls[0]!;
          expect(next).toBe(false);
          expect(details.reason).toBe("activate");
          expect(details.event!.type).toBe("command");
        });
      });

      // Conventions 3.9.2.2 (#295): light dismiss hid the popup at the press, its `toggle` is still
      // queued, and the click lands on a non-button Trigger. The press is the light dismiss it is:
      // a `"dismiss"` fact told at the `beforetoggle`; the click does nothing (no close request
      // for a hidden popup, no open either).
      it("a non-button Trigger pressed while open: a plain light dismiss, 'dismiss' with the beforetoggle; the click does nothing", async () => {
        silenceErrors();
        const user = setupUser();
        const action = vi.fn<Action>();
        const fact = vi.fn<Action>();
        render(
          <Harness
            mode="uncontrolled"
            action={action}
            fact={fact}
            trigger={{ render: <a href="#x" /> }}
          />,
        );
        await openThroughTrigger(user);
        await act(async () => {
          popup().hidePopover();
          trigger().click();
        });
        await flushTasks(2);
        expect(isOpen()).toBe(false);
        expect(action).toHaveBeenCalledTimes(1);
        expect(fact).toHaveBeenCalledTimes(1);
        const [next, details] = fact.mock.calls[0]!;
        expect(next).toBe(false);
        expect(details.reason).toBe("dismiss");
        expect(details.event!.type).toBe("beforetoggle");
        expect(committedText()).toBe("false");
        // No intent left behind by that click: the next dismissal is a plain one too.
        await user.click(trigger());
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expect(action.mock.calls.map(([n]) => n)).toEqual([true, true]);
        await act(async () => popup().hidePopover());
        await flushTasks(2);
        expect(fact).toHaveBeenCalledTimes(2);
        expect(fact.mock.calls[1]![1].reason).toBe("dismiss");
      });
    }
  });
  // #206, testing.md 10.1 "Not held": with an unrelated async action pending, an uncontrolled Root
  // with no `openChangeAction` (the urgent path, conventions 2.3) opens and closes at once; a Root
  // with an action, or a controlled one, waits for the unrelated action (the awaited path), except
  // an uncontrolled one while the library knows of a pending action: it opens at once.
  describe(`${config.name} open state: not held by an unrelated pending action (#206)`, () => {
    /** Renders the harness with the unrelated action next to it and starts that action. */
    async function renderBusy(
      user: User,
      props: Omit<OverlaySuiteHarnessProps<D>, "outside">,
    ): Promise<Deferred<void>> {
      const unrelated = deferred();
      render(<Harness {...props} outside={() => <Unrelated until={unrelated.promise} />} />);
      await user.click(screen.getByTestId("unrelated"));
      expect(screen.getByTestId("unrelated")).toHaveAttribute("data-busy", "");
      return unrelated;
    }

    it("urgent path (no openChangeAction): a Trigger click shows the popup before the unrelated action settles", async () => {
      const user = setupUser();
      const unrelated = await renderBusy(user, { mode: "urgent" });
      await user.click(trigger());
      await flushTasks(2);
      expect(screen.getByTestId("unrelated")).toHaveAttribute("data-busy", "");
      expect(isOpen()).toBe(true);
      expect(content()).not.toBeNull();
      expect(trigger()).toHaveAttribute("data-open", "");
      // No pending state for someone else's save once the content is shown (conventions 4.3).
      expectNotPending(trigger());
      await act(async () => unrelated.resolve());
      expect(isOpen()).toBe(true);
    });

    for (const part of partCloses)
      it(`urgent path: a part close closes before the unrelated action settles${partName(part)}`, async () => {
        const user = setupUser();
        // Started first: a click outside light-dismisses a popover-like popup.
        const unrelated = await renderBusy(user, { mode: "urgent" });
        await openThroughTrigger(user);
        await part.close(user);
        await flushTasks(2);
        expect(screen.getByTestId("unrelated")).toHaveAttribute("data-busy", "");
        expect(isOpen()).toBe(false);
        expect(trigger()).not.toHaveAttribute("data-open");
        expectNotPending(trigger());
        await act(async () => unrelated.resolve());
        expect(isOpen()).toBe(false);
      });

    for (const mode of ["uncontrolled", "controlled"] as const) {
      const atOnce = path === "event" && mode === "uncontrolled";
      it(`awaited path (${mode}, with openChangeAction): the open ${atOnce ? "does not wait" : "waits"} for the unrelated action`, async () => {
        const user = setupUser();
        const action = vi.fn<Action>();
        const unrelated = await renderBusy(user, { mode, action });
        await user.click(trigger());
        await flushTasks(2);
        expect(action).toHaveBeenCalledTimes(1);
        // Optimistic at once, and pending while the popup is not shown (conventions 2.3 item 5).
        expect(trigger()).toHaveAttribute("data-open", "");
        if (atOnce) expectNotPending(trigger());
        else expectPending(trigger());
        expect(isOpen()).toBe(atOnce);
        await act(async () => unrelated.resolve());
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expectNotPending(trigger());
      });
    }

    it("controlled, opened with a plain setState: content that suspends keeps the popup closed and the Trigger pending, with no fallback", async () => {
      const user = setupUser();
      const open = spyOpen();
      const suspender = createSuspender();
      render(
        <Harness
          mode="controlled"
          suspense
          content={<suspender.Suspender value="details" />}
          outsideUrgent={(setOpen) => (
            <button type="button" data-testid="shortcut" onClick={() => setOpen(true)}>
              Shortcut
            </button>
          )}
        />,
      );
      await user.click(screen.getByTestId("shortcut"));
      await flushTasks(2);
      // The content regions read the deferred value (conventions 3.2): no fallback.
      expect(screen.queryByTestId("fallback")).toBeNull();
      expect(open).not.toHaveBeenCalled();
      expect(isOpen()).toBe(false);
      expectPending(trigger());
      await act(async () => suspender.resolve("details", "Order details"));
      await flushTasks(2);
      expect(open).toHaveBeenCalledTimes(1);
      expect(isOpen()).toBe(true);
      expectNotPending(trigger());
    });

    it("urgent path: content that suspends keeps the popup closed and the Trigger pending, with no fallback", async () => {
      const user = setupUser();
      const open = spyOpen();
      const suspender = createSuspender();
      render(<Harness mode="urgent" suspense content={<suspender.Suspender value="details" />} />);
      await user.click(trigger());
      await flushTasks(2);
      expect(open).not.toHaveBeenCalled();
      expect(isOpen()).toBe(false);
      expect(trigger()).toHaveAttribute("data-open", "");
      expectPending(trigger());
      expect(screen.queryByTestId("fallback")).toBeNull();
      await act(async () => suspender.resolve("details", "Order details"));
      await flushTasks(2);
      expect(open).toHaveBeenCalledTimes(1);
      expect(isOpen()).toBe(true);
      expect(screen.getByTestId("suspender")).toHaveTextContent("Order details");
      expectNotPending(trigger());
    });
  });
  // Conventions 3.9.13: `open` without `openChangeAction` is React's `value` without `onChange`. A
  // part's open or close calls nothing and changes nothing; the browser's close is undone.
  describe(`${config.name} open state: a controlled Root without openChangeAction is read-only`, () => {
    type Entry = [kind: string, value: unknown, reason: string];
    const opensOf = (log: Mock<(entry: EventLogEntry) => void>): Entry[] =>
      log.mock.calls.filter(([e]) => e.state === "open").map(([e]) => [e.kind, e.value, e.reason]);

    for (const part of partCloses)
      it(`a part's close changes nothing, and the popup never hides${partName(part)}`, async () => {
        silenceErrors();
        const user = setupUser();
        const log = vi.fn<(entry: EventLogEntry) => void>();
        render(<Harness mode="read-only" initialOpen log={log} />);
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        const node = content();
        const [open, close] = [spyOpen(), spyClose()];
        for (const times of [1, 2]) {
          await part.close(user);
          await flushTasks(2);
          // Each is an attempt of its own.
          expect(opensOf(log)).toEqual(Array(times).fill(["request", false, "activate"]));
          expect(isOpen()).toBe(true);
          expect(content()).toBe(node);
          expect(trigger()).toHaveAttribute("data-open", "");
          expectNotPending(trigger());
        }
        expect(open).not.toHaveBeenCalled();
        expect(close).not.toHaveBeenCalled();
      });

    it("a Trigger click while closed changes nothing, each time", async () => {
      silenceErrors();
      const user = setupUser();
      const log = vi.fn<(entry: EventLogEntry) => void>();
      const open = spyOpen();
      render(<Harness mode="read-only" log={log} />);
      for (const times of [1, 2]) {
        await user.click(trigger());
        await flushTasks(2);
        expect(opensOf(log)).toEqual(Array(times).fill(["request", true, "activate"]));
        expect(trigger()).not.toHaveAttribute("data-open");
        expectNotPending(trigger());
        expect(content()).toBeNull();
      }
      expect(open).not.toHaveBeenCalled();
    });

    it("with another action pending, a part's close shows on the Trigger until that action ends; the popup stays", async () => {
      silenceErrors();
      const user = setupUser();
      const unrelated = deferred();
      render(
        <Harness
          mode="read-only"
          initialOpen
          outside={() => <Unrelated until={unrelated.promise} />}
        />,
      );
      await flushTasks(2);
      await act(async () => screen.getByTestId("unrelated").click());
      const close = spyClose();
      await partCloses[0].close(user);
      await flushTasks(2);
      // As every controlled component without its action: the Trigger shows the wish until React
      // ends the other transition (conventions 2.3); the popup follows `open`.
      const during = {
        shown: isOpen(),
        content: content() !== null,
        open: trigger().hasAttribute("data-open"),
        pending: trigger().hasAttribute("data-pending"),
      };
      await act(async () => unrelated.resolve());
      await flushTasks(2);
      expect(during).toEqual({ shown: true, content: true, open: false, pending: true });
      expect(close).not.toHaveBeenCalled();
      expect(isOpen()).toBe(true);
      expect(trigger()).toHaveAttribute("data-open", "");
      expectNotPending(trigger());
    });

    it("with another action pending, a Trigger click shows on the Trigger until that action ends; the popup stays closed", async () => {
      silenceErrors();
      const user = setupUser();
      const unrelated = deferred();
      const open = spyOpen();
      render(<Harness mode="read-only" outside={() => <Unrelated until={unrelated.promise} />} />);
      await act(async () => screen.getByTestId("unrelated").click());
      await user.click(trigger());
      await flushTasks(2);
      const during = {
        shown: isOpen(),
        open: trigger().hasAttribute("data-open"),
        pending: trigger().hasAttribute("data-pending"),
      };
      await act(async () => unrelated.resolve());
      await flushTasks(2);
      expect(during).toEqual({ shown: false, open: true, pending: true });
      expect(open).not.toHaveBeenCalled();
      expect(isOpen()).toBe(false);
      expect(trigger()).not.toHaveAttribute("data-open");
      expectNotPending(trigger());
    });

    it("the app's own open and close, after a part's close that changed nothing", async () => {
      silenceErrors();
      const user = setupUser();
      let set!: (open: boolean) => void;
      render(
        <Harness mode="read-only" initialOpen outsideUrgent={(setOpen) => void (set = setOpen)} />,
      );
      await flushTasks(2);
      await partCloses[0].close(user);
      await flushTasks(2);
      const close = spyClose();
      await act(async () => set(false));
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      // Not the `returnValue` of the part that changed nothing.
      expect(close).toHaveBeenCalledExactlyOnceWith(...config.controlledCloseArgs);
      await act(async () => set(true));
      await flushTasks(2);
      expect(isOpen()).toBe(true);
    });
  });

  // #256 (conventions 3.9.15): the apply effect follows the latest intent, so an urgent controlled
  // value wins over a request React still holds. The cases that must still wait are pinned by the
  // rows above: the pre-hydration open ("platform path"), the refused fact with a request in flight
  // ("controlled refusal and veto") and a plain awaited close (every awaited part-close row).
  describe(`${config.name} open state: the DOM follows the latest intent (#256)`, () => {
    async function renderHeld(user: User, initialOpen: boolean) {
      const unrelated = deferred();
      const action = vi.fn<Action>();
      render(
        <Harness
          mode="controlled"
          initialOpen={initialOpen}
          action={action}
          fact={() => {}}
          outside={() => <Unrelated until={unrelated.promise} />}
          outsideUrgent={(setOpen) => (
            <>
              <button type="button" data-testid="app-open" onClick={() => setOpen(true)}>
                Open
              </button>
              <button type="button" data-testid="app-close" onClick={() => setOpen(false)}>
                Close
              </button>
            </>
          )}
        />,
      );
      await flushTasks(2);
      expect(isOpen()).toBe(initialOpen);
      // A click outside would light-dismiss a popover-like popup: fired without a pointer.
      await act(async () => fireEvent.click(screen.getByTestId("unrelated")));
      expect(screen.getByTestId("unrelated")).toHaveAttribute("data-busy", "");
      return { unrelated, action };
    }

    for (const part of partCloses)
      it(`a part's close held behind an unrelated action, then an urgent open={false}: hidden at once${partName(part)}`, async () => {
        const user = setupUser();
        const { unrelated, action } = await renderHeld(user, true);
        const close = spyClose();
        await part.close(user);
        await flushTasks(2);
        expect(action).toHaveBeenCalledTimes(1);
        // The request is held: still shown (conventions 2.3 item 5).
        expect(isOpen()).toBe(true);
        await act(async () => fireEvent.click(screen.getByTestId("app-close")));
        await flushTasks(2);
        expect(screen.getByTestId("unrelated")).toHaveAttribute("data-busy", "");
        expect(isOpen()).toBe(false);
        expect(close).toHaveBeenCalledTimes(1);
        await act(async () => unrelated.resolve());
        await flushTasks(2);
        // The held request lands on a hidden popup: nothing more happens.
        expect(isOpen()).toBe(false);
        expect(close).toHaveBeenCalledTimes(1);
        expect(committedText()).toBe("false");
      });

    // Review S1 of dev/251 (conventions 3.9.15 amended): a change of the rendered value is an
    // intent, so the parent's second urgent value wins as its first did.
    it("a held open, urgent open={true}, then urgent open={false}: the DOM follows the prop at every step", async () => {
      const user = setupUser();
      const { unrelated, action } = await renderHeld(user, false);
      await user.click(trigger());
      await flushTasks(2);
      expect(action).toHaveBeenCalledTimes(1);
      expect(isOpen()).toBe(false);
      await act(async () => fireEvent.click(screen.getByTestId("app-open")));
      await flushTasks(2);
      expect(committedText()).toBe("true");
      expect(isOpen()).toBe(true);
      await act(async () => fireEvent.click(screen.getByTestId("app-close")));
      await flushTasks(2);
      expect(screen.getByTestId("unrelated")).toHaveAttribute("data-busy", "");
      expect(committedText()).toBe("false");
      expect(isOpen()).toBe(false);
      await act(async () => unrelated.resolve());
      await flushTasks(2);
      // The held request lands before the parent's later values: nothing changes.
      expect(isOpen()).toBe(committedText() === "true");
      expect(committedText()).toBe("false");
    });

    for (const part of partCloses)
      it(`a held close, urgent open={false}, then urgent open={true}: the DOM follows the prop at every step${partName(part)}`, async () => {
        const user = setupUser();
        const { unrelated, action } = await renderHeld(user, true);
        await part.close(user);
        await flushTasks(2);
        expect(action).toHaveBeenCalledTimes(1);
        expect(isOpen()).toBe(true);
        await act(async () => fireEvent.click(screen.getByTestId("app-close")));
        await flushTasks(2);
        expect(committedText()).toBe("false");
        expect(isOpen()).toBe(false);
        await act(async () => fireEvent.click(screen.getByTestId("app-open")));
        await flushTasks(2);
        expect(screen.getByTestId("unrelated")).toHaveAttribute("data-busy", "");
        expect(committedText()).toBe("true");
        expect(isOpen()).toBe(true);
        await act(async () => unrelated.resolve());
        await flushTasks(2);
        expect(committedText()).toBe("true");
        expect(isOpen()).toBe(true);
      });

    // #270: the library's own close sets `awaitingClose` until its `close` / `toggle` event, a task
    // later; a re-open committed in that window was skipped by the apply effect and nothing ran it
    // again after the echo, so the popup stayed hidden with `open={true}`. Without `transition`
    // the close hold's release re-rendered the Popup and hid the bug; with it nothing re-renders.
    for (const transition of [undefined, "pop"] as const)
      it(`a controlled close, then a re-open before the close's event: shown${transition === undefined ? "" : ` (transition="${transition}")`}`, async () => {
        render(
          <Harness
            mode="controlled"
            initialOpen
            fact={() => {}}
            popup={transition === undefined ? {} : { transition }}
            outsideUrgent={(setOpen) => (
              <>
                <button type="button" data-testid="app-open" onClick={() => setOpen(true)}>
                  Open
                </button>
                <button type="button" data-testid="app-close" onClick={() => setOpen(false)}>
                  Close
                </button>
              </>
            )}
          />,
        );
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        const open = spyOpen();
        const close = spyClose();
        // Both in one task: the close's event is still queued when the re-open commits.
        act(() => fireEvent.click(screen.getByTestId("app-close")));
        expect(close).toHaveBeenCalledTimes(1);
        expect(isOpen()).toBe(false);
        act(() => fireEvent.click(screen.getByTestId("app-open")));
        expect(committedText()).toBe("true");
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expect(open).toHaveBeenCalledTimes(1);
        expect(committedText()).toBe("true");
        // Shown once, and not closed again by anything that came late.
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expect(close).toHaveBeenCalledTimes(1);
      });

    it("an open held behind an unrelated action, then an urgent open={true}: shown at once", async () => {
      const user = setupUser();
      const { unrelated, action } = await renderHeld(user, false);
      const open = spyOpen();
      await user.click(trigger());
      await flushTasks(2);
      expect(action).toHaveBeenCalledTimes(1);
      expect(isOpen()).toBe(false);
      await act(async () => fireEvent.click(screen.getByTestId("app-open")));
      await flushTasks(2);
      expect(screen.getByTestId("unrelated")).toHaveAttribute("data-busy", "");
      expect(isOpen()).toBe(true);
      expect(open).toHaveBeenCalledTimes(1);
      await act(async () => unrelated.resolve());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(open).toHaveBeenCalledTimes(1);
    });
  });
  describeOverlayOneCallback(config, path);
  describeOverlayForeignOpen(config);
  describeOverlayEventLog(config, path);
}
