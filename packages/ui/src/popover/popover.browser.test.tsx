// Popover rows that need a real engine (design/components/popover.md 13.3): real Invoker Commands
// and `:popover-open`, the implicit anchor placing the popup, Escape and light dismiss, the
// platform's focusing steps and focus return, nested auto popovers (and the library's focus return
// the platform leaves out), `position-try-fallbacks`, exit animations and the deferred unmount,
// ViewTransition around the top-layer element, and stacking with Tooltip, Dialog and unrelated
// popovers. Real keyboard and pointer input comes from Playwright through `user` (`userEvent`
// from `vitest/browser` inside `act`); the ViewTransition rows click in-page outside `act`, as
// `transition-boundary.browser.test.tsx` does, because `act` would flush React's queue itself.
// Escape with its focus return, the exit rows and the ViewTransition rows Popover shares with
// Dialog and Menu are in __tests__/overlay-browser-suite.tsx.
//
// Engine branches (src/__tests__/engine.ts, memo/developer/cross-engine.md):
// - WebKit 302008 (`position-try-fallbacks` on a nested popover hangs / spins): it did not bite
//   Menu submenus or the nested Combobox listbox on WebKit CI, so the nested rows, the flip row
//   included, use an inline placement with its `flip-inline` fallback on all three engines
//   (issue #56). A hang fails the row under the test timeout.
// - `popover="hint"` is missing in Safari 27.0 (`supportsPopoverHint`); the Tooltip row expects
//   the same either way.
import { act, render, screen } from "@testing-library/react";
import { startTransition, useState } from "react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { expectInvokerExpanded } from "../__tests__/ax-tree.js";
import { centre, mouse } from "../__tests__/browser-commands.js";
import { user } from "../__tests__/browser-user.js";
import {
  browserName,
  pressFocusesButtons,
  supportsInterestFor,
  supportsPopoverHint,
} from "../__tests__/engine.js";
import {
  actPoll,
  expectInlineEdges,
  frames,
  near,
  placedSide,
  scrollContainerTo,
  withPageDirection,
} from "../__tests__/placement-browser.js";
import { deferred, silenceErrors } from "../__tests__/helpers.js";
import { Dialog } from "../dialog/index.js";
import { Tooltip } from "../tooltip/index.js";
import {
  addExitStyle,
  describeOverlayInBrowser,
  setUpViewTransitionRows,
  watchExit,
} from "../__tests__/overlay-browser-suite.js";
import type {
  OverlayBrowserHarnessProps,
  OverlayViewTransitionProps,
} from "../__tests__/overlay-browser-suite.js";
import { Popover } from "./index.js";
import type { PopoverOpenChangeDetails, PopoverPopupProps } from "./index.js";
import {
  addStyle,
  animationsFinished,
  flushFor,
  leaveActEnvironment,
  quietPeriod,
  settle,
  sleep,
  unrelatedUpdateRows,
} from "../__tests__/browser-helpers.js";
import type { UnrelatedUpdateHarnessProps } from "../__tests__/browser-helpers.js";

type ActionFn = (next: boolean, details: PopoverOpenChangeDetails) => unknown;

const trigger = () => screen.getByTestId("trigger");
const popup = () => screen.getByTestId("popup");
const isOpen = (element: Element = popup()) => element.matches(":popover-open");

/** Box styles that make positions predictable (the popover and dialog UA styles reset). */
const box = (width: number, height: number) => ({
  margin: 0,
  inset: "auto",
  padding: 0,
  border: 0,
  width,
  height,
});

function Library({
  action,
  fact,
  request,
  popup: popupProps,
  children,
  before,
  after,
}: {
  action?: ActionFn;
  /** The Root's `onOpenChange` (facts). */
  fact?: ActionFn;
  /** The Root's `onOpenChangeRequest` (#282). */
  request?: ActionFn;
  popup?: Partial<PopoverPopupProps>;
  children?: ReactNode;
  /** Rendered before the Root (an outside button). */
  before?: ReactNode;
  /** Rendered after the Root. */
  after?: ReactNode;
}) {
  return (
    <div style={{ padding: "40px 160px" }}>
      {/* Above the Trigger, so the popup (placed below it) never covers it. */}
      <button type="button" data-testid="outside" style={{ display: "block" }}>
        Outside
      </button>
      {before}
      <Popover.Root
        defaultOpen={false}
        openChangeAction={action}
        onOpenChange={fact}
        onOpenChangeRequest={request}
      >
        <Popover.Trigger data-testid="trigger" style={{ width: 100, height: 30 }}>
          Filters
        </Popover.Trigger>
        <Popover.Popup data-testid="popup" style={box(200, 120)} {...popupProps}>
          <Popover.Title>Filters</Popover.Title>
          {children ?? (
            <>
              <input name="query" />
              <Popover.Close data-testid="close">Done</Popover.Close>
            </>
          )}
        </Popover.Popup>
      </Popover.Root>
      {after}
    </div>
  );
}

/** No wrapper element: inserted by a transition, the Popup's boundary is the subtree's top. */
function Plain({
  transition,
  className,
  keepMounted,
  controlled,
}: OverlayViewTransitionProps & { keepMounted?: boolean }) {
  if (controlled) throw new Error("Popover's Plain has no controlled variant");
  return (
    <Popover.Root defaultOpen={false}>
      <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
      <Popover.Popup
        data-testid="popup"
        aria-label="Filters"
        transition={transition}
        className={className}
        keepMounted={keepMounted}
        style={box(200, 100)}
      >
        <span data-testid="content">content</span>
        <Popover.Close data-testid="close">Rename</Popover.Close>
      </Popover.Popup>
    </Popover.Root>
  );
}

/** The shared suite's JS-free harness (its "JS-free data-open" rows). */
function StaticHarness({ withTrigger = true }: { withTrigger?: boolean }) {
  return (
    <Popover.Root>
      {withTrigger && (
        <Popover.Trigger
          data-testid="trigger"
          className={({ open }) => (open ? "state-open" : "state-closed")}
        >
          Filters
        </Popover.Trigger>
      )}
      <Popover.Popup data-testid="popup" aria-label="Filters" style={box(200, 100)}>
        <Popover.Close data-testid="close">Done</Popover.Close>
      </Popover.Popup>
    </Popover.Root>
  );
}

/** The shared suite's harness: the content, then `inside`, then a Close part. */
function SuiteHarness({
  action,
  fact,
  className,
  inside,
}: OverlayBrowserHarnessProps<PopoverOpenChangeDetails>) {
  return (
    <Library action={action} fact={fact} popup={{ className }}>
      <span data-testid="content">content</span>
      {inside}
      <Popover.Close data-testid="close">Done</Popover.Close>
    </Library>
  );
}

describe("Popover (browser)", () => {
  // The part-initiated close is a Trigger click while open; a dismissal in the ViewTransition rows
  // is a `hidePopover()` (what Escape or a light dismiss does).
  describeOverlayInBrowser<PopoverOpenChangeDetails>({
    name: "Popover",
    Harness: SuiteHarness,
    isOpen: (element) => element.matches(":popover-open"),
    openPseudo: ":popover-open",
    open: async () => {
      await user.click(trigger());
      await settle(() => expect(isOpen()).toBe(true));
    },
    partClose: () => user.click(trigger()),
    dismissEvent: "toggle",
    popoverTarget: true,
    // Design 2.3 and 7. The non-button Trigger (#115) is its own row below.
    pressesWhileOpen: [
      {
        name: "the Trigger: awaited close ('activate'), an invoker is no light dismiss",
        target: trigger,
        outcome: "awaited",
        focusAtPress: "target",
        focusAfter: () => trigger(),
      },
      {
        name: "a Close part: awaited close ('activate'), focus returns to the Trigger",
        target: () => screen.getByTestId("close"),
        outcome: "awaited",
        focusAtPress: "target",
        focusAfter: () => trigger(),
      },
      {
        name: "a button outside: light dismiss ('dismiss') at the release",
        target: () => screen.getByTestId("outside"),
        outcome: "dismissed",
        focusAtPress: "target",
        focusAfter: ({ pressFocused }) =>
          pressFocused ? screen.getByTestId("outside") : trigger(),
      },
      {
        name: "the popup's own content: nothing closes; the engine focuses the <dialog>",
        target: () => screen.getByTestId("content"),
        outcome: "stays-open",
        focusAtPress: popup,
      },
    ],
    viewTransition: {
      Plain,
      partCloses: [{ name: "a Trigger click", close: () => trigger().click() }],
      dismiss: () => popup().hidePopover(),
    },
    jsFree: { Harness: StaticHarness },
  });

  describe("JS-free mode", () => {
    // #121 review F1
    it("a render element's commandfor / command are dropped: a real click opens the Trigger's own popup", async () => {
      render(
        <>
          <div id="other" popover="auto" data-testid="other" style={box(100, 50)} />
          <Popover.Root>
            <Popover.Trigger
              data-testid="trigger"
              render={<button type="button" commandfor="other" command="show-popover" />}
            >
              Filters
            </Popover.Trigger>
            <Popover.Popup data-testid="popup" style={box(200, 100)}>
              <Popover.Title>Filters</Popover.Title>
            </Popover.Popup>
          </Popover.Root>
        </>,
      );
      expect(trigger()).not.toHaveAttribute("commandfor");
      expect(trigger()).not.toHaveAttribute("command");
      await user.click(trigger());
      await expect.poll(() => isOpen()).toBe(true);
      expect(screen.getByTestId("other").matches(":popover-open")).toBe(false);
    });

    it("a real popovertarget click opens and closes; data-open and the exposed state follow; Close hides", async () => {
      render(
        <Popover.Root>
          <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
          <Popover.Popup data-testid="popup" style={box(200, 100)}>
            <Popover.Title>Filters</Popover.Title>
            <Popover.Close data-testid="close">Done</Popover.Close>
          </Popover.Popup>
        </Popover.Root>,
      );
      // The `toggle` listener writes `data-open` (#121); the browser exposes the state.
      expect(trigger()).not.toHaveAttribute("data-open");
      await expectInvokerExpanded(trigger(), popup(), false);
      await user.click(trigger());
      expect(isOpen()).toBe(true);
      await expect.poll(() => trigger().hasAttribute("data-open")).toBe(true);
      await expectInvokerExpanded(trigger(), popup(), true);
      await user.click(trigger());
      expect(isOpen()).toBe(false);
      await expect.poll(() => trigger().hasAttribute("data-open")).toBe(false);
      await expectInvokerExpanded(trigger(), popup(), false);
      await user.click(trigger());
      expect(isOpen()).toBe(true);
      await user.click(screen.getByTestId("close"));
      expect(isOpen()).toBe(false);
      await expect.poll(() => trigger().hasAttribute("data-open")).toBe(false);
      await expectInvokerExpanded(trigger(), popup(), false);
      // The platform returned focus to the invoker (first popover in a stack).
      expect(trigger()).toHaveFocus();
    });
  });

  describe("library mode", () => {
    // The Trigger is a `popovertarget` invoker with no `aria-expanded` in every pending phase; on
    // Chromium the computed AX state is the shown popup (#121, the state #118 rendered). CDP is
    // Chromium-only; Firefox and WebKit run the DOM assertions.
    const expectExpanded = (expanded: boolean) =>
      expectInvokerExpanded(trigger(), popup(), expanded);

    // #118, #121
    it("the exposed state is the shown popup during a deferred open and a deferred Trigger close", async () => {
      let work = deferred();
      const action = vi.fn<ActionFn>(() => work.promise);
      render(<Library action={action} />);
      await user.click(trigger());
      expect(isOpen()).toBe(false);
      expect(trigger()).toHaveAttribute("data-open", "");
      await expectExpanded(false);
      await act(async () => work.resolve());
      expect(isOpen()).toBe(true);
      await expectExpanded(true);
      work = deferred();
      await user.click(trigger());
      expect(isOpen()).toBe(true);
      expect(trigger()).toHaveAttribute("data-pending", "");
      expect(trigger()).not.toHaveAttribute("data-open");
      await expectExpanded(true);
      await act(async () => work.resolve());
      await expect.poll(() => isOpen()).toBe(false);
      await expectExpanded(false);
    });

    // #118, #121
    it("the exposed state is collapsed right after an Escape; the fact pends nothing, though its handler's promise is slow", async () => {
      const work = deferred();
      const fact = vi.fn<ActionFn>(() => work.promise);
      render(<Library fact={fact} />);
      await user.click(trigger());
      await expect.poll(() => isOpen()).toBe(true);
      await expectExpanded(true);
      await user.keyboard("{Escape}");
      await new Promise((resolve) => setTimeout(resolve, 60));
      expect(isOpen()).toBe(false);
      expect(fact.mock.calls.at(-1)![1].reason).toBe("dismiss");
      // Not awaited: nothing pending while the handler's promise runs.
      expect(trigger()).not.toHaveAttribute("data-pending");
      expect(trigger()).not.toHaveAttribute("data-open");
      await expectExpanded(false);
      await act(async () => work.resolve());
      await expectExpanded(false);
    });

    it("the Trigger's click goes through the library; the popup is anchored below it", async () => {
      let release!: () => void;
      const action = vi.fn<ActionFn>(
        () =>
          new Promise<void>((resolve) => {
            release = resolve;
          }),
      );
      render(<Library action={action} />);
      await user.click(trigger());
      expect(action).toHaveBeenCalledTimes(1);
      const details = action.mock.calls[0]![1];
      expect(details.event).toBeInstanceOf(MouseEvent);
      expect(details.reason).toBe("activate");
      // The command was cancelled: the popup is still hidden while the action runs.
      expect(isOpen()).toBe(false);
      expect(trigger()).toHaveAttribute("data-pending", "");
      // Optimistically open (`data-open`), not shown: exposed collapsed (#118, #121).
      expect(trigger()).toHaveAttribute("data-open", "");
      await expectInvokerExpanded(trigger(), popup(), false);
      await act(async () => release());
      expect(isOpen()).toBe(true);
      await expectInvokerExpanded(trigger(), popup(), true);
      expect(trigger()).not.toHaveAttribute("data-pending");
      // `showPopover({ source: trigger })`: the implicit anchor; `position-area: bottom`.
      const t = trigger().getBoundingClientRect();
      const p = popup().getBoundingClientRect();
      expect(p.top).toBeCloseTo(t.bottom, 0);
      expect(p.left + p.width / 2).toBeCloseTo(t.left + t.width / 2, 0);
    });

    it("a foreign show-popover invoker is cancelled at beforetoggle; the ToggleEvent names it", async () => {
      const action = vi.fn<ActionFn>();
      render(
        <Library
          action={action}
          before={
            <button type="button" data-testid="foreign">
              Foreign
            </button>
          }
        />,
      );
      const foreign = screen.getByTestId("foreign");
      foreign.setAttribute("commandfor", popup().id);
      foreign.setAttribute("command", "show-popover");
      await user.click(foreign);
      expect(action).toHaveBeenCalledTimes(1);
      const event = action.mock.calls[0]![1].event!;
      expect(event).toBeInstanceOf(ToggleEvent);
      expect(event.type).toBe("beforetoggle");
      expect((event as ToggleEvent & { source?: Element | null }).source).toBe(foreign);
      await settle(() => expect(isOpen()).toBe(true));
    });

    // #125
    it("a foreign popovertarget invoker's close is an 'activate' fact with the ToggleEvent; Escape and light dismiss stay 'dismiss'", async () => {
      const action = vi.fn<ActionFn>();
      const fact = vi.fn<ActionFn>();
      render(
        <Library
          action={action}
          fact={fact}
          before={
            <button type="button" data-testid="foreign">
              Foreign
            </button>
          }
        />,
      );
      const foreign = screen.getByTestId("foreign");
      foreign.setAttribute("popovertarget", popup().id);
      await user.click(trigger());
      await settle(() => expect(isOpen()).toBe(true));
      await user.click(foreign);
      await settle(() => expect(isOpen()).toBe(false));
      expect(action).toHaveBeenCalledTimes(1);
      await settle(() => expect(fact).toHaveBeenCalledTimes(1));
      const [next, details] = fact.mock.calls[0]!;
      expect(next).toBe(false);
      expect(details.reason).toBe("activate");
      expect(details.event).toBeInstanceOf(ToggleEvent);
      expect(details.event!.type).toBe("beforetoggle");
      expect((details.event as ToggleEvent & { source?: Element | null }).source).toBe(foreign);
      // The platform's dismissals carry no source.
      await user.click(trigger());
      await settle(() => expect(isOpen()).toBe(true));
      await user.keyboard("{Escape}");
      await settle(() => expect(isOpen()).toBe(false));
      await settle(() => expect(fact).toHaveBeenCalledTimes(2));
      expect(fact.mock.calls[1]![1].reason).toBe("dismiss");
      expect(fact.mock.calls[1]![1].event!.type).toBe("toggle");
      await user.click(trigger());
      await settle(() => expect(isOpen()).toBe(true));
      await user.click(screen.getByTestId("outside"));
      await settle(() => expect(isOpen()).toBe(false));
      await settle(() => expect(fact).toHaveBeenCalledTimes(3));
      expect(action).toHaveBeenCalledTimes(3);
      expect(fact.mock.calls[2]![1].reason).toBe("dismiss");
      expect(fact.mock.calls[2]![1].event!.type).toBe("toggle");
    });

    // #125
    it("a foreign commandfor hide-popover close keeps the CommandEvent though its beforetoggle names the button", async () => {
      const action = vi.fn<ActionFn>();
      const fact = vi.fn<ActionFn>();
      const request = vi.fn<ActionFn>();
      render(
        <Library
          action={action}
          fact={fact}
          request={request}
          before={
            <button type="button" data-testid="foreign">
              Foreign
            </button>
          }
        />,
      );
      const foreign = screen.getByTestId("foreign");
      // `popovertarget` as well: the command takes precedence, and its intent stays.
      foreign.setAttribute("popovertarget", popup().id);
      foreign.setAttribute("commandfor", popup().id);
      foreign.setAttribute("command", "hide-popover");
      await user.click(trigger());
      await settle(() => expect(isOpen()).toBe(true));
      await user.click(foreign);
      await settle(() => expect(isOpen()).toBe(false));
      await settle(() => expect(fact).toHaveBeenCalledTimes(1));
      expect(action).toHaveBeenCalledTimes(1);
      expect(fact.mock.calls[0]![1].reason).toBe("activate");
      expect(fact.mock.calls[0]![1].event!.type).toBe("command");
      // #282 (3.9.17): a fact with "activate" is no request; only the Trigger's open was one.
      expect(request.mock.calls.map(([next]) => next)).toEqual([true]);
    });

    // #125 review F2
    it("a foreign hide-popover command while closed leaves no intent: a later Escape is 'dismiss'", async () => {
      const action = vi.fn<ActionFn>();
      const fact = vi.fn<ActionFn>();
      render(
        <Library
          action={action}
          fact={fact}
          before={
            <button type="button" data-testid="foreign">
              Foreign
            </button>
          }
        />,
      );
      const foreign = screen.getByTestId("foreign");
      foreign.setAttribute("commandfor", popup().id);
      foreign.setAttribute("command", "hide-popover");
      const commands: Event[] = [];
      popup().addEventListener("command", (event) => commands.push(event));
      // Every engine fires `command` at the hidden popover (HTML: the state is not considered).
      await user.click(foreign);
      await flushFor();
      expect(commands).toHaveLength(1);
      expect(action).not.toHaveBeenCalled();
      await user.click(trigger());
      await settle(() => expect(isOpen()).toBe(true));
      await user.keyboard("{Escape}");
      await settle(() => expect(isOpen()).toBe(false));
      await settle(() => expect(fact).toHaveBeenCalledTimes(1));
      expect(action).toHaveBeenCalledTimes(1);
      expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
      expect(fact.mock.calls[0]![1].event!.type).toBe("toggle");
    });

    // #125 review F1
    it.runIf(supportsInterestFor)(
      "an interestfor button's hide stays 'dismiss' though its ToggleEvent names the button",
      async () => {
        const action = vi.fn<ActionFn>();
        const fact = vi.fn<ActionFn>();
        render(
          <Library
            action={action}
            fact={fact}
            before={
              <button type="button" data-testid="foreign" style={{ display: "block" }}>
                Foreign
              </button>
            }
          />,
        );
        const foreign = screen.getByTestId("foreign");
        foreign.setAttribute("interestfor", popup().id);
        foreign.style.setProperty("interest-delay", "0s");
        // Interest opens through the library (cancelled at `beforetoggle`, shown with the Trigger
        // as `source`).
        await user.hover(foreign);
        await settle(() => expect(isOpen()).toBe(true));
        expect(action.mock.calls[0]![1].reason).toBe("activate");
        // Chromium 156 hides a plain popover on lost interest with the button as `source`; the
        // library hides the one it re-showed itself (#127): either way a dismissal.
        await user.hover(screen.getByTestId("outside"));
        await settle(() => expect(isOpen()).toBe(false), 500);
        await settle(() => expect(fact).toHaveBeenCalledTimes(1));
        expect(action).toHaveBeenCalledTimes(1);
        expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
      },
    );

    it("a click outside light-dismisses (a 'dismiss' fact); focus stays on the clicked element", async () => {
      const fact = vi.fn<ActionFn>();
      render(<Library fact={fact} />);
      await user.click(trigger());
      await settle(() => expect(isOpen()).toBe(true));
      await user.click(screen.getByTestId("outside"));
      expect(isOpen()).toBe(false);
      await settle(() => expect(screen.getByTestId("outside")).toHaveFocus());
      await settle(() => expect(fact).toHaveBeenCalledTimes(1));
      expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
    });

    it("a Trigger click while open closes through the library and does not reopen", async () => {
      const action = vi.fn<ActionFn>();
      render(<Library action={action} />);
      await user.click(trigger());
      await flushFor();
      await user.click(trigger());
      await settle(() => expect(isOpen()).toBe(false));
      expect(action).toHaveBeenCalledTimes(2);
      expect(action.mock.calls[1]![0]).toBe(false);
      expect(action.mock.calls[1]![1].reason).toBe("activate");
      expect(action.mock.calls[1]![1].event).toBeInstanceOf(MouseEvent);
    });

    it("a Close part closes through the library ('activate')", async () => {
      const action = vi.fn<ActionFn>();
      render(<Library action={action} />);
      await user.click(trigger());
      await flushFor();
      await user.click(screen.getByTestId("close"));
      await settle(() => expect(isOpen()).toBe(false));
      expect(action.mock.calls[1]![1].reason).toBe("activate");
      expect(trigger()).toHaveFocus();
    });

    it("aria-modal='false' and role='dialog' are on the <dialog>", () => {
      render(<Library />);
      expect(popup().tagName).toBe("DIALOG");
      expect(popup()).toHaveAttribute("aria-modal", "false");
      expect(popup()).toHaveAttribute("role", "dialog");
      expect(popup()).toHaveAttribute("popover", "auto");
      expect((popup() as HTMLElement).popover).toBe("auto");
    });
  });

  describe("focus", () => {
    // #155, #156: a parent that keeps `open={true}` after a dismissal gets the popup re-shown in
    // the fact's commit, without `initialFocus`: a refused re-open never moves focus. Focus stays
    // where the dismissal put it (the Trigger, after Escape). The default `<dialog>` would run the
    // platform's dialog focusing steps on the show; the library shows it `inert` for the call, so
    // they focus nothing.
    it.each([
      ["a <div> popup", true],
      ["the default <dialog> popup", false],
    ] as const)(
      "a refused Escape re-opens %s without moving focus: it stays on the Trigger (#155, #156)",
      async (_, div) => {
        const fact = vi.fn<ActionFn>();
        render(
          <div style={{ padding: "40px 160px" }}>
            <Popover.Root open openChangeAction={() => {}} onOpenChange={fact}>
              <Popover.Trigger data-testid="trigger" style={{ width: 100, height: 30 }}>
                Filters
              </Popover.Trigger>
              <Popover.Popup
                data-testid="popup"
                aria-label="Filters"
                style={box(200, 120)}
                initialFocus="[data-testid=target]"
                render={div ? <div /> : undefined}
              >
                <button type="button">First</button>
                <input data-testid="target" />
              </Popover.Popup>
            </Popover.Root>
          </div>,
        );
        await expect.poll(() => isOpen()).toBe(true);
        screen.getByTestId("target").focus();
        await user.keyboard("{Escape}");
        await settle(() => expect(fact).toHaveBeenCalledTimes(1));
        await expect.poll(() => isOpen()).toBe(true);
        await quietPeriod(50, "the re-show's focus settles");
        expect(trigger()).toHaveFocus();
        expect(popup()).not.toHaveAttribute("inert");
      },
    );

    // #156: a click on an outside field light-dismisses the default `<dialog>` popup; the parent
    // refuses and the library re-shows it. The clicked field keeps focus (no blur, no second
    // focus) and its selection; the popup is not left inert.
    it("a refused light dismiss re-opens the default <dialog> popup; the clicked outside field keeps focus (#156)", async () => {
      const fact = vi.fn<ActionFn>();
      render(
        <div style={{ padding: "40px 160px" }}>
          <Popover.Root open openChangeAction={() => {}} onOpenChange={fact}>
            <Popover.Trigger data-testid="trigger" style={{ width: 100, height: 30 }}>
              Filters
            </Popover.Trigger>
            <Popover.Popup data-testid="popup" aria-label="Filters" style={box(200, 120)}>
              <input data-testid="inner" />
            </Popover.Popup>
          </Popover.Root>
          <input
            data-testid="outside"
            defaultValue="hello"
            style={{ display: "block", marginTop: 300 }}
          />
        </div>,
      );
      await expect.poll(() => isOpen()).toBe(true);
      const inner = screen.getByTestId<HTMLInputElement>("inner");
      const outside = screen.getByTestId<HTMLInputElement>("outside");
      // The open's dialog focusing steps put focus inside.
      await settle(() => expect(inner).toHaveFocus());
      const events: string[] = [];
      for (const type of ["focus", "blur"]) {
        outside.addEventListener(type, () => events.push(`outside:${type}`));
        inner.addEventListener(type, () => events.push(`inner:${type}`));
      }
      // A selection made at the click, before the popup's `toggle` and the re-show.
      outside.addEventListener("click", () => outside.setSelectionRange(2, 4), { once: true });
      await user.click(outside);
      await settle(() => expect(fact).toHaveBeenCalledTimes(1));
      expect(fact.mock.calls[0]![0]).toBe(false);
      await expect.poll(() => isOpen()).toBe(true);
      await quietPeriod(50, "the re-show's focus settles");
      expect(outside).toHaveFocus();
      expect(events).toEqual(["inner:blur", "outside:focus"]);
      expect([outside.selectionStart, outside.selectionEnd]).toEqual([2, 4]);
      expect(popup()).not.toHaveAttribute("inert");
      await user.keyboard("X");
      expect(outside.value).toBe("heXo");
      expect(inner.value).toBe("");
      // The popup's content is focusable again.
      inner.focus();
      expect(inner).toHaveFocus();
    });

    it("platform probe: what showPopover() on a <dialog> does with focus", async () => {
      // Raw platform, no library: records the engine's popover focusing steps for a <dialog>.
      render(
        <>
          <button type="button" data-testid="opener">
            Opener
          </button>
          <dialog popover="auto" data-testid="raw" aria-label="raw">
            <button type="button" data-testid="inside">
              Inside
            </button>
          </dialog>
        </>,
      );
      const opener = screen.getByTestId("opener");
      opener.focus();
      const raw = screen.getByTestId("raw");
      act(() => raw.showPopover({ source: opener }));
      const inside = raw.contains(document.activeElement);
      console.info(`[${browserName}] <dialog popover> focusing steps move focus inside: ${inside}`);
      // Chromium 156, Firefox 157 (research) and WebKit (CI): the dialog focusing steps run, so the
      // library needs no focus fallback of its own (design 6.1).
      expect(inside).toBe(true);
      expect(screen.getByTestId("inside")).toHaveFocus();
    });

    it("<dialog> default: focus moves to the first focusable descendant after a library open", async () => {
      render(<Library />);
      await user.click(trigger());
      await settle(() => expect(document.activeElement).toHaveAttribute("name", "query"));
      await user.keyboard("{Escape}");
      expect(trigger()).toHaveFocus();
    });

    it("initialFocus: the target gets focus through the deferred showPopover()", async () => {
      render(
        <Library popup={{ initialFocus: "[data-initial]" }}>
          <button type="button">First</button>
          <h3 tabIndex={-1} data-initial="">
            Heading
          </h3>
        </Library>,
      );
      await user.click(trigger());
      await settle(() => expect(document.activeElement).toHaveAttribute("data-initial"));
      expect(document.activeElement).not.toHaveAttribute("autofocus");
    });

    it("nothing focusable: the popup itself gets focus", async () => {
      render(
        <Library>
          <p>Read only</p>
        </Library>,
      );
      await user.click(trigger());
      await settle(() => expect(popup().contains(document.activeElement)).toBe(true));
    });

    it("render={<div />}: focus stays on the Trigger and Tab enters the adjacent popup", async () => {
      render(
        <Library popup={{ render: <div />, role: "region", "aria-label": "Help" }}>
          <a href="#more" data-testid="link">
            Learn more
          </a>
        </Library>,
      );
      await user.click(trigger());
      await settle(() => expect(isOpen()).toBe(true));
      expect(trigger()).toHaveFocus();
      // The Popup is rendered right after the Trigger: Tab enters it in every engine.
      await user.tab();
      expect(screen.getByTestId("link")).toHaveFocus();
      expect(isOpen()).toBe(true);
    });
  });

  describe("nested popovers", () => {
    function Nested({
      action,
      innerAction,
      fact,
      innerFact,
    }: {
      action?: ActionFn;
      innerAction?: ActionFn;
      fact?: ActionFn;
      innerFact?: ActionFn;
    }) {
      return (
        <Library action={action} fact={fact}>
          <Popover.Root defaultOpen={false} openChangeAction={innerAction} onOpenChange={innerFact}>
            <Popover.Trigger data-testid="inner-trigger">Permissions</Popover.Trigger>
            <Popover.Popup
              data-testid="inner"
              aria-label="Permissions"
              side="right"
              align="start"
              style={box(120, 60)}
            >
              <button type="button" data-testid="inner-button">
                Can edit
              </button>
            </Popover.Popup>
          </Popover.Root>
        </Library>
      );
    }

    const inner = () => screen.getByTestId("inner");

    async function openBoth() {
      await user.click(trigger());
      await flushFor();
      await user.click(screen.getByTestId("inner-trigger"));
      await flushFor();
      await expect.poll(() => isOpen(inner())).toBe(true);
      expect(isOpen()).toBe(true);
    }

    it("Escape closes the inner only and the library focuses the inner Trigger; a second Escape closes the outer", async () => {
      const innerAction = vi.fn<ActionFn>();
      render(<Nested innerFact={innerAction} />);
      await openBoth();
      expect(inner().contains(document.activeElement)).toBe(true);
      await user.keyboard("{Escape}");
      expect(isOpen(inner())).toBe(false);
      expect(isOpen()).toBe(true);
      // The platform restores nothing for a nested popover; the library does, from `toggle`.
      await expect.poll(() => document.activeElement).toBe(screen.getByTestId("inner-trigger"));
      await settle(() => expect(innerAction.mock.calls.at(-1)).toEqual([false, expect.anything()]));
      expect(innerAction.mock.calls.at(-1)![1].reason).toBe("dismiss");
      await user.keyboard("{Escape}");
      expect(isOpen()).toBe(false);
      expect(trigger()).toHaveFocus();
    });

    it("a click outside closes both and leaves focus alone; each Root gets its own fact", async () => {
      const fact = vi.fn<ActionFn>();
      const innerFact = vi.fn<ActionFn>();
      render(<Nested fact={fact} innerFact={innerFact} />);
      await openBoth();
      const innerElement = inner();
      await user.click(screen.getByTestId("outside"));
      expect(isOpen(innerElement)).toBe(false);
      expect(isOpen()).toBe(false);
      await settle(() => expect(screen.getByTestId("outside")).toHaveFocus());
      await settle(() => expect(fact).toHaveBeenCalledTimes(1));
      await settle(() => expect(innerFact).toHaveBeenCalledTimes(1));
      expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
      expect(innerFact.mock.calls[0]![1].reason).toBe("dismiss");
    });

    it("a click in the outer popup closes the inner only", async () => {
      render(<Nested />);
      await openBoth();
      await user.click(screen.getByRole("heading", { name: "Filters" }));
      expect(isOpen(inner())).toBe(false);
      expect(isOpen()).toBe(true);
    });

    // #117: real presses with real timing while both are open (design 7: a press inside the outer
    // popup is outside the inner one; the inner Trigger is the inner popup's invoker).
    describe("a real press while both are open", () => {
      it("the inner Trigger: the inner popup's close is awaited ('activate'); the outer stays", async () => {
        const work = deferred();
        const action = vi.fn<ActionFn>();
        const innerAction = vi.fn<ActionFn>((next) => (next ? undefined : work.promise));
        render(<Nested action={action} innerAction={innerAction} />);
        await openBoth();
        const outerCalls = action.mock.calls.length;
        const innerCalls = innerAction.mock.calls.length;
        leaveActEnvironment();
        await mouse.pressOn(screen.getByTestId("inner-trigger"));
        expect(isOpen(inner())).toBe(true);
        const innerTrigger = screen.getByTestId("inner-trigger");
        expect(innerTrigger).toHaveAttribute("data-pending", "");
        expect(innerTrigger).not.toHaveAttribute("data-open");
        await expectInvokerExpanded(innerTrigger, inner(), true);
        expect(innerAction).toHaveBeenCalledTimes(innerCalls + 1);
        const [next, details] = innerAction.mock.calls.at(-1)!;
        expect(next).toBe(false);
        expect(details.reason).toBe("activate");
        expect(details.event?.type).toBe("click");
        await quietPeriod(50, "the inner popup must stay shown until the action settles");
        expect(isOpen(inner())).toBe(true);
        work.resolve();
        await expect.poll(() => isOpen(inner())).toBe(false);
        await expectInvokerExpanded(innerTrigger, inner(), false);
        expect(isOpen()).toBe(true);
        expect(action).toHaveBeenCalledTimes(outerCalls);
        expect(popup().contains(document.activeElement)).toBe(true);
      });

      it("the outer popup's heading: the inner popup is light-dismissed (a 'dismiss' fact); the outer stays", async () => {
        const action = vi.fn<ActionFn>();
        const innerAction = vi.fn<ActionFn>();
        const innerFact = vi.fn<ActionFn>();
        render(<Nested action={action} innerAction={innerAction} innerFact={innerFact} />);
        await openBoth();
        const outerCalls = action.mock.calls.length;
        const innerCalls = innerAction.mock.calls.length;
        leaveActEnvironment();
        await mouse.pressOn(screen.getByRole("heading", { name: "Filters" }));
        await expect.poll(() => isOpen(inner())).toBe(false);
        await expect.poll(() => innerFact.mock.calls.length).toBe(1);
        expect(innerAction).toHaveBeenCalledTimes(innerCalls);
        const [next, details] = innerFact.mock.calls.at(-1)!;
        expect(next).toBe(false);
        expect(details.reason).toBe("dismiss");
        expect(details.event?.type).toBe("toggle");
        await quietPeriod(50, "the outer popup must stay open");
        expect(isOpen()).toBe(true);
        expect(action).toHaveBeenCalledTimes(outerCalls);
        // The press focused the outer popup (a <dialog>; nothing focusable under the heading).
        expect(document.activeElement).toBe(popup());
      });
    });

    it("the inner popup flips to the other side near the viewport edge", async () => {
      render(
        <Popover.Root defaultOpen={false}>
          <Popover.Trigger data-testid="trigger">Share</Popover.Trigger>
          <Popover.Popup
            data-testid="popup"
            aria-label="Share"
            side={null}
            style={{ ...box(160, 80), position: "fixed", inset: "100px 0 auto auto" }}
          >
            <Popover.Root defaultOpen={false}>
              <Popover.Trigger data-testid="inner-trigger" style={{ marginLeft: 100 }}>
                More
              </Popover.Trigger>
              <Popover.Popup
                data-testid="inner"
                aria-label="More"
                side="right"
                style={box(300, 40)}
              >
                content
              </Popover.Popup>
            </Popover.Root>
          </Popover.Popup>
        </Popover.Root>,
      );
      await user.click(trigger());
      await flushFor();
      await user.click(screen.getByTestId("inner-trigger"));
      await expect.poll(() => isOpen(inner())).toBe(true);
      const t = screen.getByTestId("inner-trigger").getBoundingClientRect();
      const p = inner().getBoundingClientRect();
      // No room on the right: `flip-inline` places it on the left of its Trigger.
      expect(p.right).toBeCloseTo(t.left, 0);
    });
  });

  describe("ViewTransition", () => {
    const vt = setUpViewTransitionRows((element) => element.matches(":popover-open"));

    // #147, review M1: the cut is gated on a running view transition, not on the prop alone. A
    // library close in an urgent commit (a controlled `open={false}` set outside a transition)
    // starts no view transition, so the CSS exit is its only animation and must run.
    it('transition="pop", a library close with no view transition: the CSS exit runs (the cut is gated)', async () => {
      addExitStyle("gate-fade", "300ms", { openPseudo: ":popover-open", instantEnter: true });
      function Urgent() {
        const [open, setOpen] = useState(true);
        return (
          <Popover.Root open={open} openChangeAction={setOpen} onOpenChange={setOpen}>
            <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
            <Popover.Popup
              data-testid="popup"
              aria-label="Filters"
              transition="pop"
              className="gate-fade"
              style={box(200, 100)}
            >
              {/* A plain handler: an urgent update, not a transition. */}
              <button type="button" data-testid="urgent" onClick={() => setOpen(false)}>
                Close now
              </button>
            </Popover.Popup>
          </Popover.Root>
        );
      }
      render(<Urgent />);
      await expect.poll(() => isOpen()).toBe(true);
      await animationsFinished(popup());
      const opens = vt.calls.length;
      const exit = watchExit(popup(), "toggle");
      screen.getByTestId("urgent").click();
      const animations = await exit;
      expect(isOpen()).toBe(false);
      // Chromium animates the exit; Firefox animates none (bug 1834877), WebKit as Chromium.
      if (browserName === "chromium") expect(animations.length).toBeGreaterThan(0);
      if (animations.length > 0) {
        expect(getComputedStyle(popup()).display).not.toBe("none");
        expect(popup().style.getPropertyValue("transition")).toBe("");
      }
      await quietPeriod(50, "an urgent close starts no view transition");
      expect(vt.calls.length).toBe(opens);
    });

    // #147: the library's cut of the CSS transition around its own show / hide also overrides a
    // consumer's inline `style={{ transition }}` (it is `!important`), and puts it back as React
    // wrote it, so React's next `style` diff finds what it left.
    it('transition="pop" with an inline style transition: the cut applies and the inline value is restored', async () => {
      const fade = "opacity 200ms, display 200ms allow-discrete, overlay 200ms allow-discrete";
      addStyle(`
        .inline-fade { opacity: 0; }
        .inline-fade:popover-open { opacity: 1; }
        @starting-style { .inline-fade:popover-open { opacity: 0; } }
      `);
      render(
        <Popover.Root defaultOpen={false}>
          <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
          <Popover.Popup
            data-testid="popup"
            aria-label="Filters"
            transition="pop"
            className="inline-fade"
            style={{ ...box(200, 100), transition: fade }}
          >
            <span data-testid="content">content</span>
            <Popover.Close data-testid="close">Rename</Popover.Close>
          </Popover.Popup>
        </Popover.Root>,
      );
      const before = popup().getAttribute("style");
      const inline = popup().style.getPropertyValue("transition");
      expect(inline).not.toBe("");
      trigger().click();
      await expect.poll(() => vt.calls.length).toBe(1);
      await vt.transitions[0]!.ready;
      // No CSS enter under the view transition's enter.
      expect(getComputedStyle(popup()).opacity).toBe("1");
      await vt.transitions[0]!.finished;
      expect(popup().getAttribute("style")).toBe(before);

      screen.getByTestId("close").click();
      await expect.poll(() => vt.calls.length).toBe(2);
      await vt.transitions[1]!.ready;
      // No double image: the closed box is gone from the new snapshot in every engine.
      expect(getComputedStyle(popup()).display).toBe("none");
      expect(popup().style.getPropertyValue("transition")).toBe(inline);
      await vt.transitions[1]!.finished;
      expect(isOpen()).toBe(false);
      expect(popup().getAttribute("style")).toBe(before);
    });

    // H1: with `transition` the close commit unmounts the focused Close before `hidePopover()`
    // runs, so the platform (which restores focus only from inside the popover) restores nothing.
    describe.each([
      ["pop", false],
      ["none", false],
      ["pop", true],
    ] as const)("transition=%s keepMounted=%s", (transition, keepMounted) => {
      it("a Close activated from the keyboard returns focus to the Trigger", async () => {
        render(<Plain transition={transition} keepMounted={keepMounted} />);
        await vt.open();
        const close = screen.getByTestId("close");
        close.focus();
        expect(close).toHaveFocus();
        await userEvent.keyboard("{Enter}");
        await expect.poll(() => isOpen()).toBe(false);
        await Promise.allSettled(vt.transitions.map((t) => t.finished));
        await expect.poll(() => document.activeElement).toBe(trigger());
      });
    });

    // The Root inserted closed mounts its Popup in two steps (conventions 5.1, #257): none either.
    it('transition="none": a plain open runs none (shielded); a Root inserted by a transition runs none (two-step mount)', async () => {
      function Inserted() {
        const [shown, setShown] = useState(false);
        return (
          <>
            <button
              type="button"
              data-testid="insert"
              onClick={() => startTransition(() => setShown(true))}
            >
              Insert
            </button>
            {shown && <Plain transition="none" />}
          </>
        );
      }
      render(<Inserted />);
      screen.getByTestId("insert").click();
      await expect.poll(() => screen.queryByTestId("popup")).not.toBeNull();
      await quietPeriod(50, "the inserted Root must not start a view transition");
      expect(vt.calls).toHaveLength(0);
      trigger().click();
      await expect.poll(() => isOpen()).toBe(true);
      await quietPeriod(50, "the shielded open must not start a view transition");
      expect(vt.calls).toHaveLength(0);
    });
  });

  describe("stack interactions", () => {
    it.each([false, true])(
      "a Tooltip (hint=%s) opened inside the popup does not close it",
      async (hint) => {
        render(
          <Library>
            <Tooltip.Root delay={0}>
              <Tooltip.Trigger data-testid="tip-trigger">Help</Tooltip.Trigger>
              <Tooltip.Popup data-testid="tip" experimental_hint={hint}>
                Explains
              </Tooltip.Popup>
            </Tooltip.Root>
          </Library>,
        );
        await user.click(trigger());
        await flushFor();
        const tip = screen.getByTestId("tip");
        expect(tip.popover).toBe(hint && supportsPopoverHint ? "hint" : "manual");
        await user.hover(screen.getByTestId("tip-trigger"));
        await expect.poll(() => isOpen(tip)).toBe(true);
        expect(isOpen()).toBe(true);
        await userEvent.unhover(document.body);
      },
    );

    it("a modal Dialog opened from inside keeps the popup open; Escape closes the Dialog first", async () => {
      const action = vi.fn<ActionFn>();
      render(
        <Library fact={action}>
          <Dialog.Root>
            <Dialog.Trigger data-testid="dialog-trigger">Advanced…</Dialog.Trigger>
            <Dialog.Popup data-testid="dialog" aria-label="Advanced">
              <button type="button">OK</button>
            </Dialog.Popup>
          </Dialog.Root>
        </Library>,
      );
      await user.click(trigger());
      await flushFor();
      await user.click(screen.getByTestId("dialog-trigger"));
      const dialog = screen.getByTestId("dialog") as HTMLDialogElement;
      expect(dialog.open).toBe(true);
      expect(dialog.matches(":modal")).toBe(true);
      expect(isOpen()).toBe(true);
      await user.keyboard("{Escape}");
      expect(dialog.open).toBe(false);
      expect(isOpen()).toBe(true);
      await flushFor();
      await user.keyboard("{Escape}");
      expect(isOpen()).toBe(false);
      await settle(() => expect(action.mock.calls.at(-1)![1].reason).toBe("dismiss"));
    });

    it("an unrelated auto popover opening closes the popup (a 'dismiss' fact)", async () => {
      const opens = vi.fn<ActionFn>();
      const action = vi.fn<ActionFn>();
      render(
        <>
          <Library action={opens} fact={action} />
          <div popover="auto" data-testid="other">
            Other
          </div>
        </>,
      );
      await user.click(trigger());
      await settle(() => expect(isOpen()).toBe(true));
      act(() => screen.getByTestId("other").showPopover());
      expect(isOpen()).toBe(false);
      await settle(() => expect(action).toHaveBeenCalledTimes(1));
      expect(opens).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]![0]).toBe(false);
      expect(action.mock.calls[0]![1].reason).toBe("dismiss");
    });
  });

  // --- Wave 11: resolved side and direction (design 8, 13.3; conventions 13) -------------------

  /**
   * The docs' gap rule (section 10), symmetric along the side's axis. A one-sided margin keyed on
   * the resolved `data-side` would end up on the far side after a flip: `flip-block` swaps the
   * popup's own block margins too, so `[data-side="top"] { margin-block-end }` is applied as
   * `margin-block-start` (measured in Chromium and Firefox; memo/developer/positioning-wave11.md).
   */
  const GAP_CSS = `
.w11-pop { margin: 0; }
.w11-pop[data-side="top"], .w11-pop[data-side="bottom"] { margin-block: 6px; }
`;

  /** A Trigger at a fixed spot and its Popup, inside an optional `dir` wrapper (the Popup's parent). */
  function Placed({
    top = 300,
    left = 150,
    dir,
    jsFree = false,
    gap = false,
    popup: popupProps,
  }: {
    top?: number;
    left?: number;
    dir?: "ltr" | "rtl";
    jsFree?: boolean;
    gap?: boolean;
    popup?: Partial<PopoverPopupProps>;
  }) {
    return (
      <div dir={dir}>
        <style>{GAP_CSS}</style>
        <Popover.Root {...(jsFree ? {} : { defaultOpen: false })}>
          <Popover.Trigger
            data-testid="trigger"
            style={{ position: "fixed", top, left, width: 100, height: 30, margin: 0 }}
          >
            Filters
          </Popover.Trigger>
          <Popover.Popup
            data-testid="popup"
            className={gap ? "w11-pop" : undefined}
            {...popupProps}
            style={{
              inset: "auto",
              padding: 0,
              border: 0,
              width: 160,
              height: 120,
              ...(gap ? {} : { margin: 0 }),
            }}
          >
            <Popover.Title>Filters</Popover.Title>
          </Popover.Popup>
        </Popover.Root>
      </div>
    );
  }

  const side = () => popup().getAttribute("data-side");

  async function openPlaced(): Promise<void> {
    await user.click(trigger());
    await actPoll(() => isOpen(), true);
  }

  async function closePlaced(): Promise<void> {
    await act(async () => popup().hidePopover());
    await actPoll(() => isOpen(), false);
    await flushFor();
  }

  // wave 11, #20
  describe("resolved side", () => {
    it("near the viewport bottom the popup flips above: data-side top, the gap faces the Trigger", async () => {
      render(<Placed top={window.innerHeight - 40} gap />);
      expect(side()).toBe("bottom");
      await openPlaced();
      await actPoll(side, "top");
      const t = trigger().getBoundingClientRect();
      const p = popup().getBoundingClientRect();
      // The `[data-side="top"]` gap rule now sits between the popup's bottom edge and the Trigger.
      expect(t.top - p.bottom).toBeCloseTo(6, 0);
      // The inline style is still the request.
      expect(popup().style.getPropertyValue("position-area")).toBe("bottom");
      await closePlaced();
      expect(side()).toBe("bottom");
    });

    it("in the middle it stays below: data-side bottom, gap below the Trigger", async () => {
      render(<Placed gap />);
      await openPlaced();
      await frames();
      expect(side()).toBe("bottom");
      const t = trigger().getBoundingClientRect();
      const p = popup().getBoundingClientRect();
      expect(p.top - t.bottom).toBeCloseTo(6, 0);
      await closePlaced();
    });

    it("JS-free mode (a popovertarget click) reports the resolved side the same way", async () => {
      render(<Placed top={window.innerHeight - 40} jsFree />);
      expect(trigger()).toHaveAttribute("popovertarget", popup().id);
      await user.click(trigger());
      await actPoll(() => isOpen(), true);
      await actPoll(side, "top");
      expect(placedSide(popup(), trigger())).toBe("top");
      await closePlaced();
      expect(side()).toBe("bottom");
    });

    it("after a scroll that leaves no room below, data-side is the side the popup is on", async () => {
      // As Tooltip's row: both engines apply a scroll's option one frame after the event, and
      // Chromium 156 may keep an overflowing option of a top-layer popover (#92); the attribute must
      // match the geometry either way. Not pinned on `topLayerAnchorReChoosesOnScroll`: here, with
      // the scroll soon after the show, Chromium re-chose in every run (locally and on CI) although
      // the probe reports that it does not, so the probe does not predict this row.
      render(
        <div
          data-testid="scroller"
          style={{
            position: "fixed",
            bottom: 0,
            left: 0,
            width: 400,
            height: 300,
            overflow: "auto",
          }}
        >
          <div style={{ height: 500 }} />
          <Popover.Root defaultOpen={false}>
            <Popover.Trigger
              data-testid="trigger"
              style={{ display: "block", width: 100, height: 30, margin: 0 }}
            >
              Filters
            </Popover.Trigger>
            <Popover.Popup
              data-testid="popup"
              style={{ inset: "auto", margin: 0, padding: 0, border: 0, width: 160, height: 120 }}
            >
              <Popover.Title>Filters</Popover.Title>
            </Popover.Popup>
          </Popover.Root>
          <div style={{ height: 1000 }} />
        </div>,
      );
      const scroller = screen.getByTestId("scroller");
      const placedOn = () => placedSide(popup(), trigger());
      const scrollTo = (top: number) => scrollContainerTo(scroller, top);
      // The Trigger 100 px into the scroller (300 px tall, at the viewport's bottom): room below.
      await scrollTo(400);
      await openPlaced();
      await frames();
      expect(side()).toBe("bottom");
      expect(placedOn()).toBe("bottom");
      // The Trigger moves to the scroller's bottom edge, which is the viewport's: no room below.
      await scrollTo(500 + 30 - scroller.clientHeight);
      await expect
        .poll(() => near(trigger().getBoundingClientRect().bottom, innerHeight))
        .toBe(true);
      expect(isOpen()).toBe(true);
      const afterScroll = placedOn();
      expect(["top", "bottom"]).toContain(afterScroll);
      await actPoll(side, afterScroll);
      console.info(
        `[popover resolved side after scroll] the engine placed the popup on ${afterScroll}`,
      );
      // Escape, back to the middle, open again: below.
      await user.keyboard("{Escape}");
      await actPoll(() => isOpen(), false);
      await actPoll(side, "bottom");
      await scrollTo(400);
      await openPlaced();
      await frames();
      expect(placedOn()).toBe("bottom");
      expect(side()).toBe("bottom");
      await closePlaced();
    });
  });

  // wave 11, #53
  describe("direction", () => {
    async function expectMirrored(): Promise<void> {
      const t = trigger().getBoundingClientRect();
      const p = popup().getBoundingClientRect();
      expect(near(p.top, t.bottom)).toBe(true);
      expect(near(p.right, t.right)).toBe(true);
    }

    it('align="start" and side="inline-end" mirror under <html dir="rtl">', async () => {
      await withPageDirection("rtl", async () => {
        const { unmount } = render(<Placed left={300} popup={{ align: "start" }} />);
        await openPlaced();
        await frames();
        expect(side()).toBe("bottom");
        expect(popup()).toHaveAttribute("data-align", "start");
        await expectMirrored();
        await closePlaced();
        unmount();

        render(<Placed left={300} popup={{ side: "inline-end" }} />);
        expect(side()).toBe("inline-end");
        await openPlaced();
        await actPoll(side, "left");
        expect(placedSide(popup(), trigger())).toBe("left");
        await closePlaced();
        expect(side()).toBe("inline-end");
      });
    });

    it('the same inside a dir="rtl" container (Firefox: Mozilla 2019601, asserted)', async () => {
      const { unmount } = render(<Placed dir="rtl" left={300} popup={{ align: "start" }} />);
      await openPlaced();
      await frames();
      expect(popup()).toHaveAttribute("data-align", "start");
      const t = trigger().getBoundingClientRect();
      const p = popup().getBoundingClientRect();
      expect(near(p.top, t.bottom)).toBe(true);
      expectInlineEdges(popup(), trigger(), ["right", "right"]);
      await closePlaced();
      unmount();

      render(<Placed dir="rtl" left={300} popup={{ side: "inline-end" }} />);
      await openPlaced();
      // The side comes from the keywords and the popup's direction: right in every engine.
      await actPoll(side, "left");
      expectInlineEdges(popup(), trigger(), ["right", "left"]);
      await closePlaced();
    });
  });

  // #115: only an invoker <button> is spared by the popover's light dismiss, so a Trigger rendered
  // as a link is light-dismissed at `pointerup`, before its click. The click still dispatches the
  // right direction, but the close is browser-shaped: not awaited (hidden while the action is still
  // pending), no veto, no exit transition. The degraded shape is the same on every engine; the
  // `<button>` Trigger's awaited close is Menu's #110 rows and "a Trigger click while open" above.
  describe("non-button Trigger click while open", () => {
    it("a link Trigger's press while open: light dismiss hides the popup before the click; one 'activate' fact naming the click", async () => {
      silenceErrors();
      const action = vi.fn<ActionFn>();
      const fact = vi.fn<ActionFn>();
      const request = vi.fn<ActionFn>();
      render(
        <div style={{ padding: "40px 160px" }}>
          <Popover.Root
            defaultOpen={false}
            openChangeAction={action}
            onOpenChange={fact}
            onOpenChangeRequest={request}
          >
            <Popover.Trigger
              data-testid="trigger"
              render={<a href="#x" />}
              style={{ display: "inline-block", width: 100, height: 30 }}
            >
              Filters
            </Popover.Trigger>
            <Popover.Popup data-testid="popup" style={box(200, 120)}>
              <Popover.Title>Filters</Popover.Title>
            </Popover.Popup>
          </Popover.Root>
        </div>,
      );
      expect(trigger().tagName).toBe("A");
      // No invoker attribute: only a button is an invoker; it exposes the mirror itself (#121).
      expect(trigger()).not.toHaveAttribute("popovertarget");
      expect(trigger()).not.toHaveAttribute("commandfor");
      expect(trigger()).toHaveAttribute("aria-expanded", "false");
      await user.click(trigger());
      await settle(() => expect(isOpen()).toBe(true));
      expect(action).toHaveBeenCalledTimes(1);

      const clicks: boolean[] = [];
      // Whether the popup was still shown when the click arrived.
      trigger().addEventListener("click", () => clicks.push(isOpen()));
      const { x, y } = centre(trigger());
      await act(async () => {
        await mouse.down(x, y);
      });
      await flushFor();
      // The press alone dismisses nothing: light dismiss runs at `pointerup`.
      expect(isOpen()).toBe(true);
      expect(action).toHaveBeenCalledTimes(1);
      await act(async () => {
        await mouse.up(x, y);
      });
      await flushFor();
      // Hidden by the light dismiss before the click: a fact (popover.md 2.8), its
      // cause named by the click; no request for an already hidden popup.
      expect(clicks).toEqual([false]);
      expect(isOpen()).toBe(false);
      await settle(() => expect(fact).toHaveBeenCalledTimes(1));
      expect(action).toHaveBeenCalledTimes(1);
      const [next, details] = fact.mock.calls[0]!;
      expect(next).toBe(false);
      expect(details.reason).toBe("activate");
      expect(details.event).toBeInstanceOf(MouseEvent);
      expect(details.event!.type).toBe("click");
      expect(trigger()).not.toHaveAttribute("data-pending");
      await flushFor();
      expect(isOpen()).toBe(false);
      expect(action).toHaveBeenCalledTimes(1);
      expect(fact).toHaveBeenCalledTimes(1);
      // #282 (3.9.17): the browser performed the close; only the open was a request.
      expect(request.mock.calls.map(([next]) => next)).toEqual([true]);
    });
  });

  // #117: a foreign invoker naming the open popup (design 2.3: a foreign `hide-popover` /
  // `toggle-popover` invoker is a browser-owned close the Popup records as `"activate"` and
  // notifies with the `CommandEvent`). The invoker is exempt from light dismiss, so the command is
  // the single source of the close. Real press, real timing.
  describe("a real press on a foreign invoker while open", () => {
    it.each(["hide-popover", "toggle-popover"])(
      "command=%s hides it at the click: one 'activate' fact carrying the CommandEvent",
      async (command) => {
        const focusesButtons = await pressFocusesButtons();
        const work = deferred();
        const opens = vi.fn<ActionFn>();
        const action = vi.fn<ActionFn>(() => work.promise);
        render(
          <Library
            action={opens}
            fact={action}
            before={
              <button type="button" data-testid="foreign">
                Foreign
              </button>
            }
          />,
        );
        const foreign = screen.getByTestId("foreign");
        foreign.setAttribute("commandfor", popup().id);
        foreign.setAttribute("command", command);
        await user.click(trigger());
        await settle(() => expect(isOpen()).toBe(true));
        const calls = action.mock.calls.length;
        expect(calls).toBe(0);
        leaveActEnvironment();
        await mouse.pressOn(foreign, {
          atPress: () => {
            expect(isOpen()).toBe(true);
            expect(action).toHaveBeenCalledTimes(calls);
          },
        });
        await expect.poll(() => isOpen()).toBe(false);
        await expect.poll(() => action.mock.calls.length).toBe(calls + 1);
        const [next, details] = action.mock.calls.at(-1)!;
        expect(next).toBe(false);
        expect(details.reason).toBe("activate");
        expect(details.event?.type).toBe("command");
        // The handler's promise is not awaited: nothing pending.
        expect(trigger()).not.toHaveAttribute("data-pending");
        expect(opens).toHaveBeenCalledTimes(1);
        work.resolve();
        await expectInvokerExpanded(trigger(), popup(), false);
        // Focus moved to the invoker at the press (outside the popup): the hide returns nothing.
        expect(document.activeElement).toBe(focusesButtons ? foreign : trigger());
        await quietPeriod(50, "no re-open and no second dispatch");
        expect(isOpen()).toBe(false);
        expect(action).toHaveBeenCalledTimes(calls + 1);
      },
    );
  });

  // #117: Popover.Close with `action` (design 2.3 row 2): the press runs the Close's own action in
  // its transition (`data-pending` on the Close) with the popup shown; the close dispatch follows it.
  describe("a real press on a Close with action", () => {
    it("the action runs with the popup shown; then one (false, 'activate') and focus back on the Trigger", async () => {
      const focusesButtons = await pressFocusesButtons();
      const save = deferred();
      const action = vi.fn<ActionFn>();
      render(
        <Library action={action}>
          <Popover.Close data-testid="save" action={() => save.promise}>
            Save
          </Popover.Close>
        </Library>,
      );
      await user.click(trigger());
      await settle(() => expect(isOpen()).toBe(true));
      const close = screen.getByTestId("save");
      const before = document.activeElement;
      const calls = action.mock.calls.length;
      leaveActEnvironment();
      await mouse.pressOn(close, {
        atPress: () => {
          expect(isOpen()).toBe(true);
          expect(document.activeElement).toBe(focusesButtons ? close : before);
        },
      });
      expect(close).toHaveAttribute("data-pending", "");
      await quietPeriod(50, "the popup must stay shown while the Close's action runs");
      expect(isOpen()).toBe(true);
      await expectInvokerExpanded(trigger(), popup(), true);
      expect(action).toHaveBeenCalledTimes(calls);
      save.resolve();
      await expect.poll(() => isOpen()).toBe(false);
      expect(action).toHaveBeenCalledTimes(calls + 1);
      const [next, details] = action.mock.calls.at(-1)!;
      expect(next).toBe(false);
      expect(details.reason).toBe("activate");
      expect(details.event?.type).toBe("click");
      await expect.poll(() => document.activeElement).toBe(trigger());
      await quietPeriod(50, "no re-open and no second dispatch");
      expect(isOpen()).toBe(false);
      expect(action).toHaveBeenCalledTimes(calls + 1);
    });
  });

  // #127
  describe("interestfor naming a library Popover", () => {
    /**
     * Renders `Library` with a foreign button before the Root; `interestfor` on `on`. `fact` is
     * the Root's `onOpenChange` (the lost-interest hide of a shown popup is a fact).
     */
    function setUp(action: ActionFn, on: "foreign" | "trigger" = "foreign", fact?: ActionFn) {
      render(
        <Library
          action={action}
          fact={fact}
          before={
            <button type="button" data-testid="foreign" style={{ display: "block" }}>
              Foreign
            </button>
          }
        />,
      );
      const button = screen.getByTestId(on === "foreign" ? "foreign" : "trigger");
      button.setAttribute("interestfor", popup().id);
      button.style.setProperty("interest-delay", "0s");
      return button;
    }

    it.runIf(supportsInterestFor)(
      "hover opens through the library, anchored to the button; hover-out hides it (a 'dismiss' fact, the loseinterest event)",
      async () => {
        const action = vi.fn<ActionFn>();
        const fact = vi.fn<ActionFn>();
        const foreign = setUp(action, "foreign", fact);
        await user.hover(foreign);
        await settle(() => expect(isOpen()).toBe(true));
        expect(action).toHaveBeenCalledTimes(1);
        expect(action.mock.calls[0]![1].reason).toBe("activate");
        // Shown with the button that has interest as `source` (2.9): placed below it, not below
        // the Trigger, which comes after it.
        const f = foreign.getBoundingClientRect();
        const t = trigger().getBoundingClientRect();
        const p = popup().getBoundingClientRect();
        expect(p.top).toBeGreaterThanOrEqual(f.bottom - 1);
        expect(p.top).toBeLessThan(t.bottom - 1);
        // The dialog focusing steps focused the input (nothing was focused before the hover).
        expect(screen.getByRole("textbox")).toHaveFocus();
        await user.hover(screen.getByTestId("outside"));
        await settle(() => expect(isOpen()).toBe(false), 500);
        // As the platform's lost-interest hide: no focus return to the Trigger.
        expect(document.activeElement).toBe(document.body);
        await settle(() => expect(fact).toHaveBeenCalledTimes(1));
        expect(action).toHaveBeenCalledTimes(1);
        const [next, details] = fact.mock.calls[0]!;
        expect(next).toBe(false);
        expect(details.reason).toBe("dismiss");
        expect(details.event!.type).toBe("loseinterest");
        expect((details.event as Event & { source?: unknown }).source).toBe(foreign);
        await quietPeriod(100, "no re-open and no second dispatch");
        expect(isOpen()).toBe(false);
        expect(action).toHaveBeenCalledTimes(1);
        expect(fact).toHaveBeenCalledTimes(1);
      },
    );

    it.runIf(supportsInterestFor)(
      "Tab to the button opens; Tab away hides, focus on the element after the button",
      async () => {
        const action = vi.fn<ActionFn>();
        const fact = vi.fn<ActionFn>();
        // Nothing focusable inside: the dialog focusing steps would move focus into the popup.
        render(
          <Library
            action={action}
            fact={fact}
            before={
              <button type="button" data-testid="foreign" style={{ display: "block" }}>
                Foreign
              </button>
            }
            after={
              <button type="button" data-testid="next">
                Next
              </button>
            }
          >
            <p>Preview</p>
          </Library>,
        );
        const foreign = screen.getByTestId("foreign");
        foreign.setAttribute("interestfor", popup().id);
        foreign.style.setProperty("interest-delay", "0s");
        screen.getByTestId("outside").focus();
        await user.tab();
        await settle(() => expect(isOpen()).toBe(true));
        // The dialog focusing steps moved focus into the popup (6.1); interest stays.
        expect(popup()).toHaveFocus();
        // Tab leaves the popup for the element after the button: the popup was shown with the
        // button as `source` (2.9), which puts it right after the button in the Tab order, as the
        // platform's own interest show does. Here that is the Trigger.
        await user.tab();
        await settle(() => expect(isOpen()).toBe(false), 500);
        expect(trigger()).toHaveFocus();
        await settle(() => expect(fact).toHaveBeenCalledTimes(1));
        expect(action).toHaveBeenCalledTimes(1);
        expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
        expect(fact.mock.calls[0]![1].event!.type).toBe("loseinterest");
      },
    );

    // #271: an inline callback ref gives the Popup a new merged ref every render, so React
    // detaches and re-attaches the same element; the interest invoker must survive that.
    it.runIf(supportsInterestFor)(
      "an inline ref and a re-render while shown: lost interest still hides it",
      async () => {
        const action = vi.fn<ActionFn>();
        const fact = vi.fn<ActionFn>();
        const refCalls: (HTMLElement | null)[] = [];
        const host = { bump: () => {} };
        function Host() {
          const [count, setCount] = useState(0);
          host.bump = () => setCount((c) => c + 1);
          return (
            <Library
              action={action}
              fact={fact}
              popup={{ ref: (element: HTMLElement | null) => void refCalls.push(element) }}
              before={
                <button type="button" data-testid="foreign" style={{ display: "block" }}>
                  Foreign {count}
                </button>
              }
            >
              <p>Preview {count}</p>
            </Library>
          );
        }
        render(<Host />);
        const foreign = screen.getByTestId("foreign");
        foreign.setAttribute("interestfor", popup().id);
        foreign.style.setProperty("interest-delay", "0s");
        await user.hover(foreign);
        await settle(() => expect(isOpen()).toBe(true));
        const attachedBefore = refCalls.length;
        await act(async () => host.bump());
        // The inline ref did detach and re-attach the element.
        expect(refCalls.length).toBeGreaterThan(attachedBefore);
        expect(refCalls.at(-1)).toBe(popup());
        expect(isOpen()).toBe(true);
        await user.hover(screen.getByTestId("outside"));
        await settle(() => expect(isOpen()).toBe(false), 1000);
        await settle(() => expect(fact).toHaveBeenCalledTimes(1));
        expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
        expect(fact.mock.calls[0]![1].event!.type).toBe("loseinterest");
      },
    );

    // Only the interest button's own open is hidden on lost interest; an open the library routed
    // for anyone else stays (design/components/popover.md 2.3, amendment #127). The platform hides only what its interest show
    // opened, so it leaves this popup alone too.
    it.runIf(supportsInterestFor).each([
      [
        "a script's showPopover()",
        async () => {
          await act(async () => popup().showPopover());
        },
      ],
      [
        "a foreign show-popover invoker",
        async () => {
          const opener = screen.getByTestId("opener");
          opener.setAttribute("commandfor", popup().id);
          opener.setAttribute("command", "show-popover");
          await user.click(opener);
        },
      ],
    ])(
      "an open by %s stays through interest and lost interest from an interestfor button",
      async (_, open) => {
        const action = vi.fn<ActionFn>();
        render(
          <Library
            action={action}
            before={
              <>
                <button type="button" data-testid="foreign" style={{ display: "block" }}>
                  Foreign
                </button>
                <button type="button" data-testid="opener" style={{ display: "block" }}>
                  Opener
                </button>
              </>
            }
          />,
        );
        const foreign = screen.getByTestId("foreign");
        foreign.setAttribute("interestfor", popup().id);
        foreign.style.setProperty("interest-delay", "0s");
        const interest: string[] = [];
        for (const type of ["interest", "loseinterest"]) {
          popup().addEventListener(type, () => interest.push(type));
        }
        await open();
        await settle(() => expect(isOpen()).toBe(true));
        expect(action).toHaveBeenCalledTimes(1);
        await user.hover(foreign);
        await settle(() => expect(interest).toEqual(["interest"]));
        await user.hover(screen.getByTestId("outside"));
        await settle(() => expect(interest).toEqual(["interest", "loseinterest"]), 500);
        await quietPeriod(100, "the lost interest must not hide a popup it did not open");
        expect(isOpen()).toBe(true);
        expect(action).toHaveBeenCalledTimes(1);
      },
    );

    it.runIf(supportsInterestFor)(
      "lost interest during a 600 ms open action cancels it: the popup never shows",
      async () => {
        const action = vi.fn<ActionFn>((next) => (next ? sleep(600) : undefined));
        const foreign = setUp(action);
        const states: string[] = [];
        popup().addEventListener("toggle", (event) => states.push((event as ToggleEvent).newState));
        await user.hover(foreign);
        await flushFor(300);
        expect(action).toHaveBeenCalledTimes(1);
        expect(isOpen()).toBe(false);
        await user.hover(screen.getByTestId("outside"));
        await settle(() => expect(action).toHaveBeenCalledTimes(2), 500);
        expect(action.mock.calls[1]![0]).toBe(false);
        expect(action.mock.calls[1]![1].reason).toBe("dismiss");
        expect(action.mock.calls[1]![1].event!.type).toBe("loseinterest");
        await settle(() => expect(trigger()).not.toHaveAttribute("data-pending"), 1500);
        await quietPeriod(100, "the superseded open must not show the popup");
        expect(isOpen()).toBe(false);
        expect(states).toEqual([]);
      },
    );

    it.runIf(supportsInterestFor)(
      "Escape while hovered is reported once; a later hover-out does nothing",
      async () => {
        const action = vi.fn<ActionFn>();
        const fact = vi.fn<ActionFn>();
        const foreign = setUp(action, "foreign", fact);
        const toggles: string[] = [];
        popup().addEventListener("toggle", (event) =>
          toggles.push((event as ToggleEvent).newState),
        );
        await user.hover(foreign);
        await settle(() => expect(isOpen()).toBe(true));
        await user.keyboard("{Escape}");
        await settle(() => expect(isOpen()).toBe(false));
        // The hide's `toggle` arrives (a hide re-entered from `loseinterest` loses it).
        await settle(() => expect(toggles).toEqual(["open", "closed"]));
        await settle(() => expect(fact).toHaveBeenCalledTimes(1));
        expect(action).toHaveBeenCalledTimes(1);
        expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
        expect(fact.mock.calls[0]![1].event!.type).toBe("toggle");
        await user.hover(screen.getByTestId("outside"));
        await quietPeriod(200, "no second close report and no re-open");
        expect(isOpen()).toBe(false);
        expect(action).toHaveBeenCalledTimes(1);
        expect(fact).toHaveBeenCalledTimes(1);
      },
    );

    it.runIf(supportsInterestFor)(
      "the Trigger with interestfor: hover opens, hover-out hides (a fact), a click while open is an 'activate' request",
      async () => {
        const action = vi.fn<ActionFn>();
        const fact = vi.fn<ActionFn>();
        setUp(action, "trigger", fact);
        await user.hover(trigger());
        await settle(() => expect(isOpen()).toBe(true));
        expect(screen.getByRole("textbox")).toHaveFocus();
        await user.hover(screen.getByTestId("outside"));
        await settle(() => expect(isOpen()).toBe(false), 500);
        // Focus is not returned to the Trigger, whose focus would grant it interest and re-open.
        expect(document.activeElement).toBe(document.body);
        await quietPeriod(100, "no re-open after the lost-interest hide");
        expect(isOpen()).toBe(false);
        expect(action).toHaveBeenCalledTimes(1);
        expect(fact).toHaveBeenCalledTimes(1);
        expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
        expect(fact.mock.calls[0]![1].event!.type).toBe("loseinterest");
        await user.hover(trigger());
        await settle(() => expect(isOpen()).toBe(true));
        expect(action).toHaveBeenCalledTimes(2);
        await user.click(trigger());
        await settle(() => expect(isOpen()).toBe(false));
        expect(action).toHaveBeenCalledTimes(3);
        expect(action.mock.calls[2]![0]).toBe(false);
        expect(action.mock.calls[2]![1].reason).toBe("activate");
        await quietPeriod(200, "no re-open while the pointer stays on the Trigger");
        expect(isOpen()).toBe(false);
        expect(action).toHaveBeenCalledTimes(3);
        expect(fact).toHaveBeenCalledTimes(1);
      },
    );

    it.runIf(!supportsInterestFor)(
      "without Interest Invokers (Firefox, WebKit) the attribute is inert: hover and Tab open nothing",
      async () => {
        const action = vi.fn<ActionFn>();
        const foreign = setUp(action);
        await user.hover(foreign);
        screen.getByTestId("outside").focus();
        await user.tab();
        await quietPeriod(200, "nothing may open the popup");
        expect(isOpen()).toBe(false);
        expect(action).not.toHaveBeenCalled();
      },
    );
  });
});

// #283: the part that opens the Popover by interest only (design/components/popover.md 2.9).
describe("Popover.experimental_InterestTrigger", () => {
  /** A link-like InterestTrigger above the Popover; the Trigger far to the right of it. */
  function InterestUi({
    action,
    fact,
    library = true,
    delay = "0s",
  }: {
    action?: ActionFn;
    fact?: ActionFn;
    library?: boolean;
    delay?: string;
  }) {
    const rootProps = library ? { openChangeAction: action ?? (() => {}), onOpenChange: fact } : {};
    return (
      <div style={{ padding: "40px 160px" }}>
        <button type="button" data-testid="outside" style={{ display: "block" }}>
          Outside
        </button>
        <Popover.Root {...rootProps}>
          <Popover.experimental_InterestTrigger
            data-testid="interest"
            style={{ display: "block", width: 100, height: 30, interestDelay: delay }}
          >
            @ada
          </Popover.experimental_InterestTrigger>
          <Popover.Trigger data-testid="trigger" style={{ marginLeft: 400 }}>
            Profile
          </Popover.Trigger>
          <Popover.Popup data-testid="popup" aria-label="Ada" style={box(200, 120)}>
            <p>Ada Lovelace</p>
          </Popover.Popup>
        </Popover.Root>
      </div>
    );
  }
  const interest = () => screen.getByTestId("interest");

  it("writes interestfor in every engine", () => {
    render(<InterestUi />);
    expect(interest()).toHaveAttribute("interestfor", popup().id);
    expect(interest()).not.toHaveAttribute("popovertarget");
  });

  it.runIf(supportsInterestFor)(
    "hover opens through the library, anchored to the part; hover-out hides it (a 'dismiss' fact)",
    async () => {
      const action = vi.fn<ActionFn>();
      const fact = vi.fn<ActionFn>();
      render(<InterestUi action={action} fact={fact} />);
      await user.hover(interest());
      await settle(() => expect(isOpen()).toBe(true));
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]![0]).toBe(true);
      expect(action.mock.calls[0]![1].reason).toBe("activate");
      // Below the part, horizontally centred on it, not on the Trigger far to the right.
      const i = interest().getBoundingClientRect();
      const p = popup().getBoundingClientRect();
      expect(p.top).toBeGreaterThanOrEqual(i.bottom - 1);
      expect(Math.abs(p.left + p.width / 2 - (i.left + i.width / 2))).toBeLessThanOrEqual(2);
      await user.hover(screen.getByTestId("outside"));
      await settle(() => expect(isOpen()).toBe(false), 500);
      await settle(() => expect(fact).toHaveBeenCalledTimes(1));
      expect(fact.mock.calls[0]![0]).toBe(false);
      expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
      expect(fact.mock.calls[0]![1].event!.type).toBe("loseinterest");
      await quietPeriod(100, "no re-open and no second dispatch");
      expect(isOpen()).toBe(false);
      expect(action).toHaveBeenCalledTimes(1);
    },
  );

  it.runIf(supportsInterestFor)(
    "a pending open shows data-pending on the part; the popup shows when the action settles",
    async () => {
      const opening = deferred();
      render(<InterestUi action={() => opening.promise} />);
      await user.hover(interest());
      await settle(() => expect(interest()).toHaveAttribute("data-pending", ""));
      expect(interest()).toHaveAttribute("data-open", "");
      expect(isOpen()).toBe(false);
      await act(async () => opening.resolve());
      await settle(() => expect(isOpen()).toBe(true));
      expect(interest()).not.toHaveAttribute("data-pending");
    },
  );

  it.runIf(supportsInterestFor)("JS-free mode: the platform opens and hides it", async () => {
    render(<InterestUi library={false} />);
    await user.hover(interest());
    await settle(() => expect(isOpen()).toBe(true));
    await user.hover(screen.getByTestId("outside"));
    await settle(() => expect(isOpen()).toBe(false), 500);
  });

  it.runIf(supportsInterestFor)("a click opens nothing (before interest starts)", async () => {
    const action = vi.fn<ActionFn>();
    render(<InterestUi action={action} delay="10s" />);
    await user.click(interest());
    await quietPeriod(200, "a click must not open the popup");
    expect(isOpen()).toBe(false);
    expect(action).not.toHaveBeenCalled();
  });

  it.runIf(!supportsInterestFor)(
    "without Interest Invokers (Firefox, WebKit) the part does nothing: hover, Tab and click open nothing",
    async () => {
      const action = vi.fn<ActionFn>();
      render(<InterestUi action={action} />);
      await user.hover(interest());
      screen.getByTestId("outside").focus();
      await user.tab();
      await user.click(interest());
      await quietPeriod(200, "nothing may open the popup");
      expect(isOpen()).toBe(false);
      expect(action).not.toHaveBeenCalled();
    },
  );
});

/** The unrelated-update rows' harness (testing.md 10.1, #242). */
function UnrelatedHarness({ transition, inside, shown }: UnrelatedUpdateHarnessProps) {
  const rootProps =
    shown === undefined
      ? { defaultOpen: false }
      : { open: shown, openChangeAction: () => {}, onOpenChange: () => {} };
  return (
    <Popover.Root {...rootProps}>
      <Popover.Trigger data-testid="vt-trigger">Open</Popover.Trigger>
      <Popover.Popup data-testid="vt-popup" aria-label="Details" transition={transition}>
        {inside}
      </Popover.Popup>
    </Popover.Root>
  );
}

const vtShown = () => screen.getByTestId("vt-popup").matches(":popover-open");
async function openVtPopover(): Promise<void> {
  screen.getByTestId("vt-trigger").click();
  await expect.poll(vtShown).toBe(true);
}

unrelatedUpdateRows("Popover.Popup", {
  Harness: UnrelatedHarness,
  rests: [{ name: "closed and mounted" }, { name: "open", reach: openVtPopover }],
  show: openVtPopover,
  dispatch: { name: "the Trigger's open", run: openVtPopover },
  isShown: vtShown,
  kind: "fsui-popover-open",
});
