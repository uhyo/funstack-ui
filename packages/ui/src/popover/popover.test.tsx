// Popover tests (jsdom), mapped to design/components/popover.md section 13.2. jsdom has no Popover
// API and no Invoker Commands; `src/__tests__/popover-shim.ts` and `invoker-shim.ts` provide them
// (13.1): a synchronous `beforetoggle` (cancelable for an open), a task-queued `toggle`,
// `:popover-open`, the recorded `source`, and invoker clicks for `show-popover` / `hide-popover` /
// `toggle-popover` and for `popovertarget` (#121).
//
// Not testable here, covered by `popover.browser.test.tsx` (conventions 10.1):
// - Escape and light dismiss (no close watcher in jsdom): the dismiss path is driven with
//   `hidePopover()`, which is what the platform does for them.
// - Top layer, anchoring and `position-try-fallbacks`, the platform's focusing steps and focus
//   return, nesting and stacking, exit animations (`getAnimations()` is `[]`, so the hold for a
//   CSS fade is a browser test) and ViewTransition (`transition` is smoke-tested only).
//
// N/A rows: none of conventions 10.1 is N/A in library mode. JS-free mode has no action state, so
// its sync/async/rejection/overlap/parity rows do not apply (it is covered by the ARIA, platform
// path, function props and Close rows). For the Close part's own `action`, Overlap and Superseded
// rejection are N/A under its default `whilePending="ignore"`: a Close never has two of its own
// runs in flight (#79, #81); the Close rows P1-P4 (design/components/button.md 16.4) pin it. With
// `whilePending="run"` they are required and are the shared suite's "whilePending" rows (P5, #146).
import { act, fireEvent, render, screen } from "@testing-library/react";
import { startTransition, use, useRef, useState } from "react";
import type { ComponentPropsWithRef, ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  dispatchInterest,
  dispatchLoseInterest,
  gainInterest,
} from "../__tests__/interest-shim.js";
import { onCleanup } from "../__tests__/cleanups.js";
import { dispatchCommand } from "../__tests__/invoker-shim.js";
import { stubComputedPlacement } from "../__tests__/placement-stub.js";
import { hasLentTabIndex, popoverSource } from "../__tests__/popover-shim.js";
import {
  deferred,
  expectNotPending,
  expectPending,
  renderBoth,
  setupUser,
  flushTasks,
  hydrateFromServer,
  silenceErrors,
  silenceWarnings,
  serializedStyle,
} from "../__tests__/helpers.js";
import { PopoverContext } from "./popover-context.js";
import { Popover } from "./index.js";
import { describeStrictStyle } from "../__tests__/strict-style-suite.js";
import type {
  PopoverCloseProps,
  PopoverCloseState,
  PopoverOpenChangeDetails,
  PopoverPopupProps,
  PopoverPopupState,
  PopoverRootState,
  PopoverTriggerProps,
  PopoverTriggerState,
} from "./index.js";
import { spyHide, spyShow } from "../__tests__/overlay-helpers.js";
import { describeOverlayDisabledRenders } from "../__tests__/overlay-disabled-render-suite.js";
import type { DisabledPartProps } from "../__tests__/overlay-disabled-render-suite.js";
import {
  createOverlayHarness,
  describeOverlayOpenState,
  popoverLikeDriver,
} from "../__tests__/overlay-open-state-suite.js";
import { describeOverlayClosePart } from "../__tests__/overlay-close-part-suite.js";
import type { OverlayHarnessMode } from "../__tests__/overlay-open-state-suite.js";

type ActionFn = (next: boolean, details: PopoverOpenChangeDetails) => unknown;
const controlModesWithStatic: readonly OverlayHarnessMode[] = [
  "uncontrolled",
  "controlled",
  "static",
];

interface PopoverHarnessProps {
  trigger?: Partial<PopoverTriggerProps> | false;
  popup?: Partial<PopoverPopupProps>;
  close?: Partial<PopoverCloseProps>;
  /** Popup content; default: a span and a Close button. */
  content?: ReactNode;
}

/** Controlled/uncontrolled parity harness (`createOverlayHarness`). */
const Harness = createOverlayHarness<PopoverOpenChangeDetails, PopoverHarnessProps>(
  (rootProps, { trigger, popup, close, content }) => (
    <Popover.Root {...rootProps}>
      {trigger !== false && (
        <Popover.Trigger data-testid="trigger" {...trigger}>
          Filters
        </Popover.Trigger>
      )}
      <Popover.Popup data-testid="popup" {...popup}>
        <Popover.Title data-testid="title">Filters</Popover.Title>
        <Popover.Description data-testid="description">Narrow the list.</Popover.Description>
        {content ?? (
          <>
            <span data-testid="content">content</span>
            <Popover.Close data-testid="close" {...close}>
              Done
            </Popover.Close>
          </>
        )}
      </Popover.Popup>
    </Popover.Root>
  ),
);

const trigger = () => screen.getByTestId("trigger");
const popup = () => screen.getByTestId("popup");
const content = () => screen.queryByTestId("content");
const committedText = () => screen.getByTestId("committed").textContent;
const isOpen = (element: Element = popup()) => element.matches(":popover-open");

/** Opens a library-mode popover through the Trigger and waits for it to be shown. */
async function openThroughTrigger(user: ReturnType<typeof setupUser>) {
  await user.click(trigger());
  await flushTasks(2);
  expect(isOpen()).toBe(true);
}

describeOverlayOpenState<PopoverOpenChangeDetails>({
  ...popoverLikeDriver(),
  name: "Popover",
  Harness,
  partCloses: [
    {
      name: "the Trigger",
      close: (user) => user.click(trigger()),
      cancelsClick: true,
      closeArgs: [],
      returnsFocus: false,
    },
  ],
  closeIntents: {
    render: (probe) => (
      <Popover.Root>
        <Popover.Popup data-testid="popup" aria-label="Probe">
          {probe}
        </Popover.Popup>
      </Popover.Root>
    ),
    useIntents: () => use(PopoverContext)!,
    open: (element) => element.showPopover(),
  },
});

describeOverlayClosePart<PopoverOpenChangeDetails>({
  name: "Popover",
  Harness,
  isOpen,
  Close: (props) => <Popover.Close {...props} />,
  spyClose: spyHide,
  closeArgs: [],
  dismiss: () => popup().hidePopover(),
  // The Trigger's native `popovertarget` toggle.
  openStatic: async () => {
    await setupUser().click(trigger());
  },
});

describeOverlayDisabledRenders<PopoverOpenChangeDetails, { close?: DisabledPartProps }>({
  name: "Popover",
  Harness,
  isOpen: () => isOpen(),
  spyOpen: spyShow,
  popoverTarget: true,
  toolbar: true,
  close: {
    props: (props) => ({ close: props }),
    spyClose: spyHide,
    // JS-free: the Trigger's `popovertarget` activation opens it.
    openStatic: (user) => user.click(trigger()),
  },
});

describe("Popover", () => {
  describe("roles and ARIA", () => {
    it("renders the documented elements and wires the ids (JS-free mode)", () => {
      render(<Harness mode="static" />);
      const t = trigger();
      expect(t.tagName).toBe("BUTTON");
      expect(t).toHaveAttribute("type", "button");
      // A `popovertarget` invoker: the browser exposes the popover's state, no `aria-expanded`
      // (#121).
      expect(t).not.toHaveAttribute("commandfor");
      expect(t).not.toHaveAttribute("command");
      expect(t).not.toHaveAttribute("aria-expanded");
      expect(t).not.toHaveAttribute("data-open");
      expect(t).not.toHaveAttribute("aria-haspopup");
      expect(t).not.toHaveAttribute("aria-controls");
      const id = t.getAttribute("popovertarget");
      expect(id).toBeTruthy();
      const p = popup();
      expect(p.tagName).toBe("DIALOG");
      expect(p.id).toBe(id);
      expect(p).toHaveAttribute("popover", "auto");
      expect(p).toHaveAttribute("role", "dialog");
      expect(p).toHaveAttribute("aria-modal", "false");
      expect(p).toHaveAttribute("data-side", "bottom");
      expect(p).toHaveAttribute("data-align", "center");
      expect(p).not.toHaveAttribute("open");
      expect(p).not.toHaveAttribute("data-open");
      expect(p.style.getPropertyValue("position-area")).toBe(
        serializedStyle("position-area", "bottom"),
      );
      expect(p.style.getPropertyValue("position-try-fallbacks")).toBe(
        "flip-block, flip-inline, flip-block flip-inline",
      );
      const title = screen.getByTestId("title");
      const description = screen.getByTestId("description");
      expect(title.tagName).toBe("H2");
      expect(description.tagName).toBe("P");
      expect(p.getAttribute("aria-labelledby")).toBe(title.id);
      expect(p.getAttribute("aria-describedby")).toBe(description.id);
      const close = screen.getByTestId("close");
      expect(close).toHaveAttribute("type", "button");
      expect(close).toHaveAttribute("commandfor", id);
      expect(close).toHaveAttribute("command", "hide-popover");
      // The content is always mounted in JS-free mode.
      expect(content()).toBeInTheDocument();
    });

    it("renders the same markup in library mode, minus the content", () => {
      render(<Harness mode="uncontrolled" />);
      expect(trigger()).toHaveAttribute("popovertarget", popup().id);
      expect(trigger()).not.toHaveAttribute("commandfor");
      expect(trigger()).not.toHaveAttribute("command");
      expect(trigger()).not.toHaveAttribute("aria-expanded");
      expect(popup()).toHaveAttribute("popover", "auto");
      expect(popup()).toHaveAttribute("aria-modal", "false");
      expect(content()).toBeNull();
    });

    it("names and describes the popup by its Title and Description", async () => {
      const user = setupUser();
      render(<Harness mode="uncontrolled" />);
      await openThroughTrigger(user);
      expect(screen.getByRole("dialog", { name: "Filters" })).toBe(popup());
      expect(popup()).toHaveAccessibleDescription("Narrow the list.");
    });

    it("token-merges the consumer's aria-describedby / aria-labelledby", () => {
      render(
        <Harness
          mode="static"
          popup={{ "aria-describedby": "extra", "aria-labelledby": "label" }}
        />,
      );
      expect(popup().getAttribute("aria-describedby")).toBe(
        `extra ${screen.getByTestId("description").id}`,
      );
      expect(popup().getAttribute("aria-labelledby")).toBe(
        `label ${screen.getByTestId("title").id}`,
      );
    });

    it("a consumer role wins over the default; aria-haspopup and aria-controls pass through", () => {
      render(
        <Harness
          mode="static"
          popup={{ role: "region" }}
          trigger={{ "aria-haspopup": "dialog", "aria-controls": "x" }}
        />,
      );
      expect(popup()).toHaveAttribute("role", "region");
      expect(trigger()).toHaveAttribute("aria-haspopup", "dialog");
      expect(trigger()).toHaveAttribute("aria-controls", "x");
    });

    it("render={<div />} keeps role, aria-modal, popover and the ids", () => {
      render(<Harness mode="static" popup={{ render: <div /> }} />);
      const p = popup();
      expect(p.tagName).toBe("DIV");
      expect(p).toHaveAttribute("role", "dialog");
      expect(p).toHaveAttribute("aria-modal", "false");
      expect(p).toHaveAttribute("popover", "auto");
      expect(p.id).toBe(trigger().getAttribute("popovertarget"));
      expect(p.getAttribute("aria-labelledby")).toBe(screen.getByTestId("title").id);
    });

    it("never renders `open`, also with defaultOpen (server HTML) or a render element", () => {
      const html = renderToString(
        <Popover.Root defaultOpen>
          <Popover.Trigger>Open</Popover.Trigger>
          <Popover.Popup render={<dialog open />} aria-label="x">
            content
          </Popover.Popup>
        </Popover.Root>,
      );
      expect(html).not.toMatch(/<dialog[^>]*\sopen[\s=>]/);
      expect(html).toContain('popover="auto"');
      // Library mode, closed: the content is not in the server HTML.
      const closed = renderToString(
        <Popover.Root defaultOpen={false}>
          <Popover.Trigger>Open</Popover.Trigger>
          <Popover.Popup aria-label="x">secret content</Popover.Popup>
        </Popover.Root>,
      );
      expect(closed).not.toContain("secret content");
    });

    // #121
    it.each([
      ["JS-free", "static"],
      ["library mode", "uncontrolled"],
      ["library mode, defaultOpen", "uncontrolled"],
    ] as const)(
      "%s: the server HTML's Trigger names the popup with popoverTarget, no aria-expanded; hydrates cleanly",
      async (label, mode) => {
        const error = silenceErrors();
        const ui = <Harness mode={mode} initialOpen={label.endsWith("defaultOpen")} />;
        const html = renderToString(ui);
        const button = /<button[^>]*data-testid="trigger"[^>]*>/.exec(html)![0];
        // React serialises the camelCase name; HTML attribute names are case-insensitive.
        expect(button).toMatch(/\spopoverTarget="[^"]+"/);
        expect(button).not.toContain("aria-expanded");
        expect(button).not.toContain("commandfor");
        await hydrateFromServer(ui);
        await flushTasks(2);
        expect(trigger()).toHaveAttribute("popovertarget", popup().id);
        expect(trigger()).not.toHaveAttribute("aria-expanded");
        expect(error).not.toHaveBeenCalled();
      },
    );

    // #118
    it("library mode: a link Trigger's aria-expanded is the shown popup, data-open the intent", async () => {
      // A non-button Trigger is no invoker, so it renders the mirror (#121). `defaultOpen`: not
      // shown before hydration, so not expanded in the server HTML nor on hydration; expanded
      // with the `toggle` of the apply effect's `showPopover()`.
      silenceErrors(); // the non-button warning
      const link = { render: <a href="#" /> };
      const ui = (
        <Harness mode="uncontrolled" initialOpen action={vi.fn<ActionFn>()} trigger={link} />
      );
      expect(renderToString(ui)).toMatch(/<a[^>]*aria-expanded="false"[^>]*data-open=""/);
      const user = setupUser();
      const action = vi.fn<ActionFn>();
      await hydrateFromServer(
        <Harness mode="uncontrolled" initialOpen action={action} trigger={link} />,
        { flush: null },
      );
      expect(trigger().tagName).toBe("A");
      expect(trigger()).not.toHaveAttribute("popovertarget");
      expect(isOpen()).toBe(true);
      expect(trigger()).toHaveAttribute("data-open", "");
      expect(trigger()).toHaveAttribute("aria-expanded", "false");
      await flushTasks(2);
      expect(trigger()).toHaveAttribute("aria-expanded", "true");
      // A deferred part close: optimistically closed, still shown.
      const closing = deferred();
      action.mockImplementation(() => closing.promise);
      await user.click(screen.getByTestId("close"));
      expect(isOpen()).toBe(true);
      expect(trigger()).not.toHaveAttribute("data-open");
      expect(trigger()).toHaveAttribute("aria-expanded", "true");
      await act(async () => closing.resolve());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(trigger()).toHaveAttribute("aria-expanded", "false");
      // A deferred open: optimistically open, not shown yet.
      const opening = deferred();
      action.mockImplementation(() => opening.promise);
      await user.click(trigger());
      expect(isOpen()).toBe(false);
      expect(trigger()).toHaveAttribute("data-open", "");
      expect(trigger()).toHaveAttribute("aria-expanded", "false");
      await act(async () => opening.resolve());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(trigger()).toHaveAttribute("aria-expanded", "true");
    });

    // #118
    it("library mode: a refused controlled close keeps a link Trigger's aria-expanded true throughout", async () => {
      silenceErrors(); // the non-button warning
      const user = setupUser();
      const action = vi.fn<ActionFn>();
      render(
        <Harness
          mode="controlled"
          action={action}
          refuseClose
          trigger={{ render: <a href="#" /> }}
        />,
      );
      await openThroughTrigger(user);
      const closing = deferred();
      action.mockImplementation(() => closing.promise);
      await user.click(trigger());
      expect(trigger()).not.toHaveAttribute("data-open");
      expect(trigger()).toHaveAttribute("aria-expanded", "true");
      await act(async () => closing.resolve());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(trigger()).toHaveAttribute("data-open", "");
      expect(trigger()).toHaveAttribute("aria-expanded", "true");
    });

    // #118
    it("library mode: a Popup unmounted while open leaves a link Trigger not expanded", async () => {
      silenceErrors(); // the non-button warning
      function Removable() {
        const [mounted, setMounted] = useState(true);
        return (
          <>
            <button type="button" data-testid="remove" onClick={() => setMounted(false)} />
            <Popover.Root defaultOpen>
              <Popover.Trigger data-testid="trigger" render={<a href="#" />}>
                Filters
              </Popover.Trigger>
              {mounted && (
                <Popover.Popup data-testid="popup" aria-label="x">
                  content
                </Popover.Popup>
              )}
            </Popover.Root>
          </>
        );
      }
      render(<Removable />);
      await flushTasks(2);
      expect(trigger()).toHaveAttribute("aria-expanded", "true");
      fireEvent.click(screen.getByTestId("remove"));
      await flushTasks(2);
      expect(trigger()).toHaveAttribute("aria-expanded", "false");
      // Still optimistically and committed open: only the mirror follows the removal.
      expect(trigger()).toHaveAttribute("data-open", "");
    });

    // #118
    it("library mode: the mirror costs one render per show and per hide, none otherwise", async () => {
      const user = setupUser();
      // [committed, pending, shown] per render of a Root context consumer.
      const seen: [boolean, boolean, boolean][] = [];
      function Probe() {
        const ctx = use(PopoverContext)!;
        seen.push([ctx.deferred, ctx.pending, ctx.shown]);
        return null;
      }
      render(
        <Popover.Root defaultOpen={false}>
          <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
          <Popover.Popup data-testid="popup" aria-label="x">
            content
          </Popover.Popup>
          <Probe />
        </Popover.Root>,
      );
      await flushTasks(2);
      // The attach wrote `false` over `false`: no render for an unchanged value. The second
      // render is the Root settling that no Title or Description is mounted (#218).
      expect(seen).toEqual([
        [false, false, false],
        [false, false, false],
      ]);
      await user.click(trigger());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      // The open's commit, then exactly one render for the `toggle` that reports it shown.
      expect(seen.slice(-2)).toEqual([
        [true, false, false],
        [true, false, true],
      ]);
      expect(seen.filter(([, , shown]) => shown)).toHaveLength(1);
      const settled = seen.length;
      await flushTasks(2);
      expect(seen).toHaveLength(settled);
      await user.click(trigger());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(seen.slice(-2)).toEqual([
        [false, false, true],
        [false, false, false],
      ]);
      expect(seen.slice(settled).filter(([, , shown]) => !shown)).toHaveLength(1);
      // A button Trigger renders no `aria-expanded` from the mirror (#121).
      expect(trigger()).not.toHaveAttribute("aria-expanded");
    });

    it("never lets a render element override the owned keys", () => {
      render(
        <Harness
          mode="uncontrolled"
          trigger={{
            render: (
              <button
                type="submit"
                popoverTarget="other"
                popoverTargetAction="show"
                commandfor="other"
                command="show-popover"
                aria-expanded="true"
                data-open=""
              />
            ),
          }}
          popup={{
            render: <dialog id="other" popover="manual" aria-modal="true" />,
          }}
        />,
      );
      expect(trigger()).toHaveAttribute("type", "button");
      expect(trigger().getAttribute("popovertarget")).toBe(popup().id);
      // Owned, never written: the platform's default `toggle` (#121).
      expect(trigger()).not.toHaveAttribute("popovertargetaction");
      // Reserved: an Invoker Command would take precedence over `popovertarget` (#121 review F1).
      expect(trigger()).not.toHaveAttribute("commandfor");
      expect(trigger()).not.toHaveAttribute("command");
      // The render element's `aria-expanded` is dropped, not passed through (#121).
      expect(trigger()).not.toHaveAttribute("aria-expanded");
      expect(trigger()).not.toHaveAttribute("data-open");
      expect(popup().id).not.toBe("other");
      expect(popup()).toHaveAttribute("popover", "auto");
      expect(popup()).toHaveAttribute("aria-modal", "false");
    });
  });

  describe("JS-free mode", () => {
    it("the Trigger's popovertarget activation opens and closes the popup; Close hides it", async () => {
      const user = setupUser();
      render(<Harness mode="static" />);
      await user.click(trigger());
      expect(isOpen()).toBe(true);
      await user.click(trigger());
      expect(isOpen()).toBe(false);
      await user.click(trigger());
      expect(isOpen()).toBe(true);
      await user.click(screen.getByTestId("close"));
      expect(isOpen()).toBe(false);
    });

    it("a non-button Trigger warns that only a <button> is a popovertarget invoker", () => {
      const error = silenceErrors();
      render(<Harness mode="static" trigger={{ render: <a href="#x" /> }} />);
      const messages = error.mock.calls.map(([message]) => String(message));
      expect(
        messages.filter((m) =>
          m.includes(
            "Popover.Trigger: rendered a <a> in JS-free mode. Only a <button> is a `popovertarget` invoker",
          ),
        ),
      ).toHaveLength(1);
      expect(trigger()).not.toHaveAttribute("popovertarget");
    });

    // #121 review F1
    it("a render element's commandfor / command are dropped: the Trigger opens its own popup", async () => {
      const user = setupUser();
      render(
        <>
          <div id="other" popover="auto" data-testid="other" />
          <Harness
            mode="static"
            trigger={{ render: <button type="button" commandfor="other" command="show-popover" /> }}
          />
        </>,
      );
      expect(trigger()).not.toHaveAttribute("commandfor");
      expect(trigger()).not.toHaveAttribute("command");
      await user.click(trigger());
      expect(isOpen()).toBe(true);
      expect(isOpen(screen.getByTestId("other"))).toBe(false);
    });

    it("the activation runs with the Trigger as source (the implicit anchor)", async () => {
      const user = setupUser();
      render(<Harness mode="static" />);
      await user.click(trigger());
      expect(popoverSource(popup())).toBe(trigger());
    });

    it("a disabled Trigger never opens", async () => {
      const user = setupUser();
      render(<Harness mode="static" trigger={{ disabled: true }} />);
      await user.click(trigger());
      fireEvent.click(trigger());
      expect(isOpen()).toBe(false);
      expect(trigger()).toBeDisabled();
      // Every mode: the styling hook agrees with native `disabled` (fold W8).
      expect(trigger()).toHaveAttribute("data-disabled", "");
    });

    // #121
    it("keeps data-open current on the Trigger element without a React render", async () => {
      const user = setupUser();
      let renders = 0;
      render(
        <Popover.Root>
          {() => {
            renders++;
            return (
              <>
                <Popover.Trigger data-testid="trigger">Open</Popover.Trigger>
                <Popover.Popup data-testid="popup" aria-label="x">
                  <button type="button">Inside</button>
                </Popover.Popup>
              </>
            );
          }}
        </Popover.Root>,
      );
      await flushTasks(2);
      const before = renders;
      // The shim's `popovertarget` activation toggles the popover natively.
      await user.click(trigger());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(trigger()).toHaveAttribute("data-open", "");
      // The browser exposes the state: no `aria-expanded` is written (#121).
      expect(trigger()).not.toHaveAttribute("aria-expanded");
      await act(async () => popup().hidePopover());
      await flushTasks(2);
      expect(trigger()).not.toHaveAttribute("data-open");
      // A foreign open (script) is followed too.
      await act(async () => popup().showPopover());
      await flushTasks(2);
      expect(trigger()).toHaveAttribute("data-open", "");
      expect(trigger()).not.toHaveAttribute("aria-expanded");
      expect(renders).toBe(before);
    });

    // #121
    it("a Trigger that mounts while the popup is shown picks up data-open", async () => {
      function Late() {
        const [mounted, setMounted] = useState(false);
        return (
          <>
            <button type="button" data-testid="mount" onClick={() => setMounted(true)} />
            <Popover.Root>
              {mounted && <Popover.Trigger data-testid="trigger">Open</Popover.Trigger>}
              <Popover.Popup data-testid="popup" aria-label="x">
                content
              </Popover.Popup>
            </Popover.Root>
          </>
        );
      }
      render(<Late />);
      await act(async () => popup().showPopover());
      await flushTasks(2);
      fireEvent.click(screen.getByTestId("mount"));
      expect(trigger()).toHaveAttribute("data-open", "");
      expect(trigger()).not.toHaveAttribute("aria-expanded");
      await act(async () => popup().hidePopover());
      await flushTasks(2);
      expect(trigger()).not.toHaveAttribute("data-open");
    });
  });

  describe("keyboard", () => {
    it("Enter and Space on the Trigger toggle through the library", async () => {
      const user = setupUser();
      const action = vi.fn<ActionFn>();
      render(<Harness mode="uncontrolled" action={action} />);
      trigger().focus();
      await user.keyboard("{Enter}");
      await flushTasks(2);
      expect(action).toHaveBeenLastCalledWith(true, expect.anything());
      expect(isOpen()).toBe(true);
      // Focus moved into the popup on open; back to the Trigger for the next key.
      trigger().focus();
      await user.keyboard(" ");
      await flushTasks(2);
      expect(action).toHaveBeenLastCalledWith(false, expect.anything());
      expect(isOpen()).toBe(false);
    });

    it("Enter on the Trigger runs the native popovertarget activation in JS-free mode", async () => {
      const user = setupUser();
      render(<Harness mode="static" />);
      trigger().focus();
      await user.keyboard("{Enter}");
      expect(isOpen()).toBe(true);
    });
  });

  renderBoth("foreign invokers", (mode) => {
    it("a foreign show-popover invoker is routed through the library", async () => {
      const user = setupUser();
      const action = vi.fn<ActionFn>();
      render(<Harness mode={mode} action={action} />);
      const foreign = screen.getByTestId("elsewhere");
      foreign.setAttribute("commandfor", popup().id);
      foreign.setAttribute("command", "show-popover");
      await user.click(foreign);
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]![1].event!.type).toBe("beforetoggle");
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(popoverSource(popup())).toBe(trigger());
    });

    it("a foreign hide-popover invoker's close is a fact: 'activate' with the CommandEvent", async () => {
      const user = setupUser();
      const action = vi.fn<ActionFn>();
      const fact = vi.fn<ActionFn>();
      render(<Harness mode={mode} action={action} fact={fact} />);
      await openThroughTrigger(user);
      const foreign = screen.getByTestId("elsewhere");
      foreign.setAttribute("commandfor", popup().id);
      foreign.setAttribute("command", "hide-popover");
      await user.click(foreign);
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(action).toHaveBeenCalledTimes(1);
      expect(fact).toHaveBeenCalledTimes(1);
      const [next, details] = fact.mock.calls[0]!;
      expect(next).toBe(false);
      expect(details.reason).toBe("activate");
      expect(details.event!.type).toBe("command");
    });

    it("a foreign command name is matched case-insensitively (as the platform's)", async () => {
      const fact = vi.fn<ActionFn>();
      const user = setupUser();
      render(<Harness mode={mode} fact={fact} />);
      await openThroughTrigger(user);
      await act(async () => {
        dispatchCommand(popup(), "Hide-Popover", screen.getByTestId("elsewhere"));
        popup().hidePopover();
      });
      await flushTasks(2);
      expect(fact.mock.calls[0]![1].reason).toBe("activate");
    });

    // #125
    it("a foreign popovertarget invoker's close is a fact: 'activate' with the ToggleEvent", async () => {
      const user = setupUser();
      const action = vi.fn<ActionFn>();
      const fact = vi.fn<ActionFn>();
      render(<Harness mode={mode} action={action} fact={fact} />);
      await openThroughTrigger(user);
      const foreign = screen.getByTestId("elsewhere");
      foreign.setAttribute("popovertarget", popup().id);
      await user.click(foreign);
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(action).toHaveBeenCalledTimes(1);
      expect(fact).toHaveBeenCalledTimes(1);
      const [next, details] = fact.mock.calls[0]!;
      expect(next).toBe(false);
      expect(details.reason).toBe("activate");
      expect(details.event!.type).toBe("beforetoggle");
      expect((details.event as ToggleEvent & { source?: unknown }).source).toBe(foreign);
    });

    // #125 review F1
    it("a close whose source is no popovertarget invoker of the popup stays 'dismiss'", async () => {
      const user = setupUser();
      const fact = vi.fn<ActionFn>();
      render(<Harness mode={mode} fact={fact} />);
      const foreign = screen.getByTestId("elsewhere");
      // An `interestfor` button (Chromium's lost-interest hide names it), or a `popovertarget`
      // naming another popover.
      for (const [name, value] of [
        ["interestfor", () => popup().id],
        ["popovertarget", () => "another"],
      ] as const) {
        await openThroughTrigger(user);
        foreign.setAttribute(name, value());
        await act(async () => {
          popup().dispatchEvent(
            Object.assign(new Event("beforetoggle"), {
              oldState: "open",
              newState: "closed",
              source: foreign,
            }),
          );
          popup().hidePopover();
        });
        await flushTasks(2);
        foreign.removeAttribute(name);
        expect(isOpen()).toBe(false);
        const [next, details] = fact.mock.calls.at(-1)!;
        expect(next).toBe(false);
        expect(details.reason).toBe("dismiss");
      }
    });

    // #125
    it("a commandfor toggle-popover close keeps the CommandEvent though its toggle names the button", async () => {
      const user = setupUser();
      const fact = vi.fn<ActionFn>();
      render(<Harness mode={mode} fact={fact} />);
      await openThroughTrigger(user);
      const foreign = screen.getByTestId("elsewhere");
      // `popovertarget` as well: the command takes precedence, and its intent stays.
      foreign.setAttribute("popovertarget", popup().id);
      foreign.setAttribute("commandfor", popup().id);
      foreign.setAttribute("command", "toggle-popover");
      await user.click(foreign);
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      const [next, details] = fact.mock.calls[0]!;
      expect(next).toBe(false);
      expect(details.reason).toBe("activate");
      expect(details.event!.type).toBe("command");
    });

    // #125
    it("the Trigger's and Close's closes keep their click (requests); a script hide is a 'dismiss' fact", async () => {
      const user = setupUser();
      const action = vi.fn<ActionFn>();
      const fact = vi.fn<ActionFn>();
      render(<Harness mode={mode} action={action} fact={fact} />);
      await openThroughTrigger(user);
      await user.click(trigger());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(action.mock.calls[1]![1].reason).toBe("activate");
      expect(action.mock.calls[1]![1].event!.type).toBe("click");
      await openThroughTrigger(user);
      await user.click(screen.getByTestId("close"));
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(action.mock.calls[3]![1].reason).toBe("activate");
      expect(action.mock.calls[3]![1].event!.type).toBe("click");
      await openThroughTrigger(user);
      // Escape and light dismiss in jsdom: `hidePopover()`, no source.
      await act(async () => popup().hidePopover());
      await flushTasks(2);
      expect(action).toHaveBeenCalledTimes(5);
      expect(fact).toHaveBeenCalledTimes(1);
      expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
      expect(fact.mock.calls[0]![1].event!.type).toBe("toggle");
    });

    // #125 review F2
    it("a hide-popover command at a closed popup leaves no intent for a later close", async () => {
      const user = setupUser();
      const action = vi.fn<ActionFn>();
      const fact = vi.fn<ActionFn>();
      render(<Harness mode={mode} action={action} fact={fact} />);
      const foreign = screen.getByTestId("elsewhere");
      foreign.setAttribute("commandfor", popup().id);
      foreign.setAttribute("command", "hide-popover");
      // The platform fires `command` at a hidden popover too (HTML); nothing hides.
      await user.click(foreign);
      await flushTasks(2);
      expect(action).not.toHaveBeenCalled();
      await openThroughTrigger(user);
      // Escape in jsdom: `hidePopover()`.
      await act(async () => popup().hidePopover());
      await flushTasks(2);
      expect(action).toHaveBeenCalledTimes(1);
      expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
      expect(fact.mock.calls[0]![1].event!.type).toBe("toggle");
    });

    it("a hide-popover command that does not close leaves no intent: a later dismissal is 'dismiss'", async () => {
      const user = setupUser();
      const action = vi.fn<ActionFn>();
      const fact = vi.fn<ActionFn>();
      render(<Harness mode={mode} action={action} fact={fact} />);
      await openThroughTrigger(user);
      // A foreign close command whose hide never happens (a later listener cancelled it): the
      // recorded intent is stale and is dropped a task later (design 2.3).
      act(() => {
        dispatchCommand(popup(), "hide-popover", screen.getByTestId("elsewhere"));
      });
      await flushTasks(1);
      expect(isOpen()).toBe(true);
      await act(async () => popup().hidePopover());
      await flushTasks(2);
      expect(action).toHaveBeenCalledTimes(1);
      const [next, details] = fact.mock.calls[0]!;
      expect(next).toBe(false);
      expect(details.reason).toBe("dismiss");
      expect(details.event!.type).toBe("toggle");
    });
  });

  // #127
  renderBoth("interestfor", (mode) => {
    // Chromium's interest show and lost interest, emulated (`__tests__/interest-shim.ts`).
    const foreignButton = () => {
      const foreign = screen.getByTestId("elsewhere");
      foreign.setAttribute("interestfor", popup().id);
      return foreign;
    };
    const interestOpen = async (foreign: HTMLElement) => {
      await act(async () => gainInterest(popup(), foreign));
      await flushTasks(2);
      expect(isOpen()).toBe(true);
    };

    it("lost interest after an interest open hides the popup: one 'dismiss' fact with the loseinterest event", async () => {
      const action = vi.fn<ActionFn>();
      const fact = vi.fn<ActionFn>();
      render(<Harness mode={mode} action={action} fact={fact} />);
      const foreign = foreignButton();
      await interestOpen(foreign);
      expect(screen.getByTestId("close")).toHaveFocus();
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]![1].reason).toBe("activate");
      expect(popoverSource(popup())).toBe(trigger());
      act(() => {
        dispatchLoseInterest(popup(), foreign);
      });
      // The hide waits one task (a hide inside `loseinterest` re-enters Chromium's hide).
      expect(isOpen()).toBe(true);
      await flushTasks(3);
      expect(isOpen()).toBe(false);
      // The open's focusing steps moved focus inside; no Trigger fallback after this hide (the
      // platform never focuses the invoker; a Trigger with `interestfor` would re-open).
      expect(trigger()).not.toHaveFocus();
      // The library hides on the interest's behalf, but cannot hold it: a fact (2.2).
      expect(action).toHaveBeenCalledTimes(1);
      expect(fact).toHaveBeenCalledTimes(1);
      const [next, details] = fact.mock.calls[0]!;
      expect(next).toBe(false);
      expect(details.reason).toBe("dismiss");
      expect(details.event!.type).toBe("loseinterest");
      expect((details.event as Event & { source?: unknown }).source).toBe(foreign);
      expect(committedText()).toBe("false");
    });

    it("lost interest during a pending interest open cancels it: the popup never shows", async () => {
      const opening = deferred();
      const closing = deferred();
      const action = vi.fn<ActionFn>();
      action.mockImplementationOnce(() => opening.promise);
      action.mockImplementationOnce(() => closing.promise);
      render(<Harness mode={mode} action={action} />);
      const foreign = foreignButton();
      const shows: string[] = [];
      popup().addEventListener("toggle", (event) => shows.push((event as ToggleEvent).newState));
      await act(async () => gainInterest(popup(), foreign));
      expect(isOpen()).toBe(false);
      expectPending(trigger());
      await act(async () => {
        dispatchLoseInterest(popup(), foreign);
      });
      expect(action).toHaveBeenCalledTimes(2);
      const [next, details] = action.mock.calls[1]!;
      expect(next).toBe(false);
      expect(details.reason).toBe("dismiss");
      expect(details.event!.type).toBe("loseinterest");
      expectPending(trigger());
      // In order, so a controlled parent adopting each resolution ends with `false` too.
      await act(async () => opening.resolve());
      await flushTasks(3);
      expectPending(trigger());
      expect(isOpen()).toBe(false);
      await act(async () => closing.resolve());
      await flushTasks(3);
      expectNotPending(trigger());
      expect(isOpen()).toBe(false);
      expect(shows).toEqual([]);
      expect(action).toHaveBeenCalledTimes(2);
      expect(committedText()).toBe("false");
    });

    it("lost interest after a Trigger-click open does nothing", async () => {
      const user = setupUser();
      const action = vi.fn<ActionFn>();
      render(<Harness mode={mode} action={action} />);
      await openThroughTrigger(user);
      const foreign = foreignButton();
      // The popup is shown: the interest show is a no-op, as in Chromium.
      await act(async () => gainInterest(popup(), foreign));
      act(() => {
        dispatchLoseInterest(popup(), foreign);
      });
      await flushTasks(3);
      expect(isOpen()).toBe(true);
      expect(action).toHaveBeenCalledTimes(1);
    });

    // The library hides on lost interest only after the interest invoker's own open; an open it
    // routed for anyone else stays (design/components/popover.md 2.3, amendment #127).
    it.each([
      [
        "a script's showPopover()",
        async () => {
          await act(async () => popup().showPopover());
        },
      ],
      [
        "a foreign show-popover invoker",
        async () => {
          const opener = document.createElement("button");
          opener.setAttribute("commandfor", popup().id);
          opener.setAttribute("command", "show-popover");
          document.body.append(opener);
          await setupUser().click(opener);
        },
      ],
    ])("lost interest after an open by %s does nothing", async (_, open) => {
      const action = vi.fn<ActionFn>();
      render(<Harness mode={mode} action={action} />);
      await open();
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(action).toHaveBeenCalledTimes(1);
      const foreign = foreignButton();
      // The popup is shown: the interest show is a no-op, as in Chromium.
      await act(async () => gainInterest(popup(), foreign));
      act(() => {
        dispatchLoseInterest(popup(), foreign);
      });
      await flushTasks(3);
      expect(isOpen()).toBe(true);
      expect(action).toHaveBeenCalledTimes(1);
    });

    it("lost interest with nothing pending or shown does nothing", async () => {
      const action = vi.fn<ActionFn>();
      render(<Harness mode={mode} action={action} />);
      const foreign = foreignButton();
      act(() => {
        dispatchInterest(popup(), foreign);
        dispatchLoseInterest(popup(), foreign);
      });
      await flushTasks(3);
      expect(isOpen()).toBe(false);
      expect(action).not.toHaveBeenCalled();
    });

    it("loseinterest fired from inside another hide (Escape) reports that hide once", async () => {
      const action = vi.fn<ActionFn>();
      const fact = vi.fn<ActionFn>();
      render(<Harness mode={mode} action={action} fact={fact} />);
      const foreign = foreignButton();
      await interestOpen(foreign);
      // Chromium's Escape while the button has interest: `loseinterest` from inside the hide,
      // before the state flips.
      await act(async () => {
        dispatchLoseInterest(popup(), foreign);
        popup().hidePopover();
      });
      await flushTasks(3);
      expect(isOpen()).toBe(false);
      expect(action).toHaveBeenCalledTimes(1);
      expect(fact).toHaveBeenCalledTimes(1);
      expect(fact.mock.calls[0]![0]).toBe(false);
      expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
      expect(fact.mock.calls[0]![1].event!.type).toBe("toggle");
    });

    it("interest regained before the hide task runs keeps the popup shown", async () => {
      const action = vi.fn<ActionFn>();
      render(<Harness mode={mode} action={action} />);
      const foreign = foreignButton();
      await interestOpen(foreign);
      act(() => {
        dispatchLoseInterest(popup(), foreign);
        // The pointer comes back before the task (an `interest-delay-start` of about 0).
        dispatchInterest(popup(), foreign);
      });
      await flushTasks(3);
      expect(isOpen()).toBe(true);
      expect(action).toHaveBeenCalledTimes(1);
    });

    it("after a lost-interest hide, a later dismissal returns focus to the Trigger again", async () => {
      const user = setupUser();
      const action = vi.fn<ActionFn>();
      render(<Harness mode={mode} action={action} />);
      const foreign = foreignButton();
      await interestOpen(foreign);
      act(() => {
        dispatchLoseInterest(popup(), foreign);
      });
      await flushTasks(3);
      expect(isOpen()).toBe(false);
      expect(trigger()).not.toHaveFocus();
      await openThroughTrigger(user);
      expect(screen.getByTestId("close")).toHaveFocus();
      // A dismissal with focus inside (jsdom's `hidePopover()` leaves it there): the 6.2
      // fallback applies, the skip was for the lost-interest hide only.
      await act(async () => popup().hidePopover());
      await flushTasks(3);
      expect(isOpen()).toBe(false);
      expect(trigger()).toHaveFocus();
    });

    it("an interest open closed otherwise does not make a later Trigger-click open interest-closable", async () => {
      const user = setupUser();
      const action = vi.fn<ActionFn>();
      render(<Harness mode={mode} action={action} />);
      const foreign = foreignButton();
      await interestOpen(foreign);
      await act(async () => popup().hidePopover());
      await flushTasks(3);
      expect(isOpen()).toBe(false);
      await openThroughTrigger(user);
      expect(action).toHaveBeenCalledTimes(2);
      await act(async () => gainInterest(popup(), foreign));
      act(() => {
        dispatchLoseInterest(popup(), foreign);
      });
      await flushTasks(3);
      expect(isOpen()).toBe(true);
      expect(action).toHaveBeenCalledTimes(2);
    });

    it("a cancelled pending interest open does not make a later Trigger-click open interest-closable", async () => {
      const user = setupUser();
      const opening = deferred();
      const closing = deferred();
      const action = vi.fn<ActionFn>();
      action.mockImplementationOnce(() => opening.promise);
      action.mockImplementationOnce(() => closing.promise);
      render(<Harness mode={mode} action={action} />);
      const foreign = foreignButton();
      await act(async () => gainInterest(popup(), foreign));
      await act(async () => {
        dispatchLoseInterest(popup(), foreign);
      });
      await act(async () => opening.resolve());
      await act(async () => closing.resolve());
      await flushTasks(3);
      expect(isOpen()).toBe(false);
      await openThroughTrigger(user);
      expect(action).toHaveBeenCalledTimes(3);
      await act(async () => gainInterest(popup(), foreign));
      act(() => {
        dispatchLoseInterest(popup(), foreign);
      });
      await flushTasks(3);
      expect(isOpen()).toBe(true);
      expect(action).toHaveBeenCalledTimes(3);
    });

    it("lost interest after the library's own close began does not hide again", async () => {
      const user = setupUser();
      const closing = deferred();
      const action = vi.fn<ActionFn>((next) => (next ? undefined : closing.promise));
      render(<Harness mode={mode} action={action} />);
      const foreign = foreignButton();
      await interestOpen(foreign);
      // The Trigger's close is pending (the popup stays shown until it settles).
      await user.click(trigger());
      expect(isOpen()).toBe(true);
      act(() => {
        dispatchLoseInterest(popup(), foreign);
      });
      await flushTasks(3);
      expect(isOpen()).toBe(true);
      await act(async () => closing.resolve());
      await flushTasks(3);
      expect(isOpen()).toBe(false);
      expect(action).toHaveBeenCalledTimes(2);
      expect(action.mock.calls[1]![1].reason).toBe("activate");
    });
  });

  // #127
  describe("interestfor without a Trigger", () => {
    it("a controlled Trigger-less Popup hides on lost interest and cancels a pending open", async () => {
      const opening = deferred();
      const closing = deferred();
      let slow = false;
      const action = vi.fn<ActionFn>((next) =>
        slow ? (next ? opening.promise : closing.promise) : undefined,
      );
      const fact = vi.fn<ActionFn>();
      render(<Harness mode="controlled" action={action} fact={fact} trigger={false} />);
      const foreign = screen.getByTestId("elsewhere");
      foreign.setAttribute("interestfor", popup().id);
      await act(async () => gainInterest(popup(), foreign));
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(popoverSource(popup())).toBe(null);
      act(() => {
        dispatchLoseInterest(popup(), foreign);
      });
      await flushTasks(3);
      expect(isOpen()).toBe(false);
      // Shown, then hidden on lost interest: a fact.
      expect(action).toHaveBeenCalledTimes(1);
      expect(fact).toHaveBeenCalledTimes(1);
      expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
      expect(fact.mock.calls[0]![1].event!.type).toBe("loseinterest");

      slow = true;
      await act(async () => gainInterest(popup(), foreign));
      await act(async () => {
        dispatchLoseInterest(popup(), foreign);
      });
      await act(async () => opening.resolve());
      await act(async () => closing.resolve());
      await flushTasks(3);
      expect(isOpen()).toBe(false);
      // Lost interest while the interest open is still pending (nothing shown): a request that
      // supersedes the open, with `reason: "dismiss"` (conventions 3.9.2, crossover).
      expect(action).toHaveBeenCalledTimes(3);
      expect(action.mock.calls[2]![0]).toBe(false);
      expect(action.mock.calls[2]![1].reason).toBe("dismiss");
      expect(fact).toHaveBeenCalledTimes(1);
      expect(committedText()).toBe("false");
    });
  });

  describe("function props", () => {
    it("Root, Trigger, Popup, Title and Description receive their state (library mode)", async () => {
      const user = setupUser();
      const rootStates: PopoverRootState[] = [];
      const triggerStates: PopoverTriggerState[] = [];
      const popupStates: PopoverPopupState[] = [];
      const titleStates: PopoverPopupState[] = [];
      const d = deferred();
      render(
        <Popover.Root defaultOpen={false} openChangeAction={() => d.promise}>
          {(state) => {
            rootStates.push(state);
            return (
              <>
                <Popover.Trigger
                  data-testid="trigger"
                  className={(s) => {
                    triggerStates.push(s);
                    return s.open ? "trigger-open" : "trigger-closed";
                  }}
                  style={(s) => ({ opacity: s.pending ? 0.5 : 1 })}
                >
                  {(s) => (s.pending ? "Loading" : "Filters")}
                </Popover.Trigger>
                <Popover.Popup
                  data-testid="popup"
                  side="top"
                  align="end"
                  className={(s) => {
                    popupStates.push(s);
                    return `popup-${s.side}-${s.align}`;
                  }}
                >
                  {(s) => (
                    <Popover.Title
                      className={(t) => {
                        titleStates.push(t);
                        return t.open ? "title-open" : "title-closed";
                      }}
                    >
                      {`Filters ${String(s.open)}`}
                    </Popover.Title>
                  )}
                </Popover.Popup>
              </>
            );
          }}
        </Popover.Root>,
      );
      expect(rootStates.at(-1)).toEqual({ open: false, pending: false });
      expect(trigger()).toHaveClass("trigger-closed");
      expect(popup()).toHaveClass("popup-top-end");
      await user.click(trigger());
      expect(rootStates.at(-1)).toEqual({ open: true, pending: true });
      expect(triggerStates.at(-1)).toEqual({ open: true, pending: true, disabled: false });
      expect(trigger()).toHaveTextContent("Loading");
      expect(trigger()).toHaveStyle({ opacity: "0.5" });
      expect(popupStates.at(-1)).toEqual({ open: false, side: "top", align: "end" });
      await act(async () => d.resolve());
      expect(rootStates.at(-1)).toEqual({ open: true, pending: false });
      expect(popupStates.at(-1)).toEqual({ open: true, side: "top", align: "end" });
      expect(titleStates.at(-1)).toEqual({ open: true, side: "top", align: "end" });
      expect(screen.getByRole("heading")).toHaveTextContent("Filters true");
      expect(screen.getByRole("heading")).toHaveClass("title-open");
      expect(popup().style.getPropertyValue("position-area")).toBe(
        serializedStyle("position-area", "top span-self-x-start"),
      );
    });

    it("JS-free mode passes open: false and pending: false", () => {
      const rootStates: PopoverRootState[] = [];
      const triggerStates: PopoverTriggerState[] = [];
      const popupStates: PopoverPopupState[] = [];
      render(
        <Popover.Root>
          {(state) => {
            rootStates.push(state);
            return (
              <>
                <Popover.Trigger
                  className={(s) => {
                    triggerStates.push(s);
                    return undefined;
                  }}
                >
                  Open
                </Popover.Trigger>
                <Popover.Popup
                  aria-label="x"
                  className={(s) => {
                    popupStates.push(s);
                    return undefined;
                  }}
                />
              </>
            );
          }}
        </Popover.Root>,
      );
      expect(rootStates.at(-1)).toEqual({ open: false, pending: false });
      expect(triggerStates.at(-1)).toEqual({ open: false, pending: false, disabled: false });
      expect(popupStates.at(-1)).toEqual({ open: false, side: "bottom", align: "center" });
    });

    it("Close receives its state; render functions get the merged props", async () => {
      const user = setupUser();
      const closeStates: PopoverCloseState[] = [];
      const d = deferred();
      render(
        <Harness
          mode="uncontrolled"
          close={{
            action: () => d.promise,
            className: (s) => {
              closeStates.push(s);
              return s.pending ? "closing" : "idle";
            },
            render: (props, state) => (
              <button {...props} data-state={state.pending ? "pending" : "idle"} />
            ),
          }}
        />,
      );
      await openThroughTrigger(user);
      const close = screen.getByTestId("close");
      // With `action` the merged props carry no native command (#182).
      expect(close).not.toHaveAttribute("command");
      expect(close).toHaveAttribute("data-state", "idle");
      await user.click(close);
      expect(closeStates.at(-1)).toEqual({ pending: true, disabled: false });
      expect(close).toHaveClass("closing");
      expect(close).toHaveAttribute("data-state", "pending");
      await act(async () => d.resolve());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
    });
  });

  describe("render element", () => {
    it("render={<div className />} keeps the library attributes and listeners", async () => {
      const user = setupUser();
      const fact = vi.fn<ActionFn>();
      render(
        <Harness
          mode="uncontrolled"
          fact={fact}
          popup={{ render: <div className="card" />, className: "popover" }}
        />,
      );
      expect(popup().tagName).toBe("DIV");
      expect(popup()).toHaveClass("card", "popover");
      await openThroughTrigger(user);
      await act(async () => popup().hidePopover());
      await flushTasks(2);
      expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
    });

    it("a link Trigger in library mode dispatches through the click and gets no type", async () => {
      const user = setupUser();
      const action = vi.fn<ActionFn>();
      render(<Harness mode="uncontrolled" action={action} trigger={{ render: <a href="#x" /> }} />);
      expect(trigger().tagName).toBe("A");
      expect(trigger()).not.toHaveAttribute("type");
      await user.click(trigger());
      await flushTasks(2);
      expect(action).toHaveBeenCalledTimes(1);
      expect(isOpen()).toBe(true);
      // A non-button is still passed as the source (anchoring and focus order).
      expect(popoverSource(popup())).toBe(trigger());
    });

    it("forwards refs", () => {
      let triggerElement: HTMLElement | null = null;
      let popupElement: HTMLElement | null = null;
      function App() {
        const triggerRef = useRef<HTMLButtonElement>(null);
        const popupRef = useRef<HTMLDialogElement>(null);
        return (
          <Popover.Root>
            <Popover.Trigger
              ref={(element) => {
                triggerRef.current = element;
                triggerElement = element;
              }}
            >
              Open
            </Popover.Trigger>
            <Popover.Popup
              aria-label="x"
              ref={(element) => {
                popupRef.current = element;
                popupElement = element;
              }}
            />
          </Popover.Root>
        );
      }
      render(<App />);
      expect(triggerElement).toBeInstanceOf(HTMLButtonElement);
      expect(popupElement).toBeInstanceOf(HTMLDialogElement);
    });

    it("warns for a non-button Trigger or Close without action in JS-free mode", () => {
      const error = silenceErrors();
      render(<Harness mode="static" trigger={{ render: <span /> }} close={{ render: <span /> }} />);
      const messages = error.mock.calls.map(([message]) => String(message));
      expect(messages.some((m) => m.includes("Popover.Trigger: rendered a <span>"))).toBe(true);
      expect(messages.some((m) => m.includes("Popover.Close: rendered a <span>"))).toBe(true);
    });

    // #115
    it("warns for a non-button Trigger in library mode: its close while open is a light dismiss", () => {
      const error = silenceErrors();
      render(<Harness mode="uncontrolled" trigger={{ render: <a href="#x" /> }} />);
      const messages = error.mock.calls.map(([message]) => String(message));
      const warning = messages.find((m) => m.includes("Popover.Trigger: rendered a <a>"));
      expect(warning).toBeDefined();
      expect(warning).not.toContain("JS-free mode");
      expect(warning).toContain("closes it through light dismiss before the click");
      expect(warning).toContain("onOpenChange");
      expect(warning).toContain("cannot veto");
      expect(warning).toContain("no view transition");
    });

    // #115, popover.md 2.8: light dismiss hides the popup at `pointerup`, before the
    // click; the click names the cause of the fact the `toggle` reports.
    // #148 review L2: the marker of the library's own hide is consumed by every `toggle`. A hide
    // the platform coalesced with a show (one `open` -> `open` toggle) must not leave it set, or
    // a later dismissal would pass for the library's echo: no fact, `data-open` kept, and the
    // apply effect re-showing the popup.
    it("a library hide coalesced with a show leaves no echo marker: a later dismissal is a fact", async () => {
      const user = setupUser();
      const action = vi.fn<ActionFn>();
      const fact = vi.fn<ActionFn>();
      render(<Harness mode="uncontrolled" action={action} fact={fact} />);
      await openThroughTrigger(user);
      const toggles: string[] = [];
      popup().addEventListener("toggle", (event) =>
        toggles.push(`${(event as ToggleEvent).oldState}->${(event as ToggleEvent).newState}`),
      );
      // A part's close: the library hides in the commit (its marker set); the `toggle` is queued.
      // A microtask after that hide, before the task runs, the popup is shown again behind the
      // library's back (its routing `beforetoggle` listener is skipped), so the two toggles
      // coalesce into one `open -> open`.
      const showAgain = (event: Event) => {
        if ((event as ToggleEvent).newState !== "closed") return;
        popup().removeEventListener("beforetoggle", showAgain);
        queueMicrotask(() => {
          const skip = (e: Event) => e.stopPropagation();
          document.addEventListener("beforetoggle", skip, { capture: true, once: true });
          popup().showPopover();
        });
      };
      popup().addEventListener("beforetoggle", showAgain);
      const hide = spyHide();
      await act(async () => {
        fireEvent.click(trigger());
      });
      await flushTasks(2);
      expect(hide).toHaveBeenCalledTimes(1);
      expect(toggles).toEqual(["open->open"]);
      // Re-open through the library, then a real dismissal.
      await user.click(trigger());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(trigger()).toHaveAttribute("data-open", "");
      await act(async () => popup().hidePopover());
      await flushTasks(2);
      expect(fact.mock.calls.map(([next, d]) => [next, d.reason])).toEqual([[false, "dismiss"]]);
      expect(trigger()).not.toHaveAttribute("data-open");
      expect(isOpen()).toBe(false);
    });

    it("a non-button Trigger pressed while open: the light dismiss is a fact, 'activate' with the click", async () => {
      silenceErrors();
      const user = setupUser();
      const action = vi.fn<ActionFn>();
      const fact = vi.fn<ActionFn>();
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
        // What the press does: light dismiss hides the popup (its `toggle` is queued), then the
        // click lands on the Trigger.
        popup().hidePopover();
        trigger().click();
      });
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      // No request for an already hidden popup: the action heard the open only.
      expect(action).toHaveBeenCalledTimes(1);
      expect(fact).toHaveBeenCalledTimes(1);
      const [next, details] = fact.mock.calls[0]!;
      expect(next).toBe(false);
      expect(details.reason).toBe("activate");
      expect(details.event!.type).toBe("click");
      expect(committedText()).toBe("false");
      // The next click opens again.
      await user.click(trigger());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(action.mock.calls.map(([n]) => n)).toEqual([true, true]);
    });

    it("does not warn for a <button> Trigger in either mode", () => {
      const error = silenceErrors();
      render(<Harness mode="uncontrolled" />);
      render(<Harness mode="static" />);
      expect(error.mock.calls.some(([m]) => String(m).includes("Popover.Trigger:"))).toBe(false);
    });

    it("warns when the Popup renders something other than a <dialog> or a <div>", () => {
      const error = silenceErrors();
      render(<Harness mode="static" popup={{ render: <section /> }} />);
      expect(error).toHaveBeenCalledWith(
        expect.stringContaining("Popover.Popup: expected to render a <dialog> or a <div>"),
      );
    });
  });

  describe("post-await rule", () => {
    it("a controlled parent that adopts after its own await works for an open and a close", async () => {
      const user = setupUser();
      const saved = vi.fn();
      function App() {
        const [open, setOpen] = useState(false);
        return (
          <Popover.Root
            open={open}
            openChangeAction={async (next) => {
              await Promise.resolve();
              saved(next);
              startTransition(() => setOpen(next));
            }}
          >
            <Popover.Trigger data-testid="trigger">Rename</Popover.Trigger>
            <Popover.Popup data-testid="popup" aria-label="Rename">
              <span data-testid="content">content</span>
            </Popover.Popup>
          </Popover.Root>
        );
      }
      render(<App />);
      await openThroughTrigger(user);
      expect(content()).toBeInTheDocument();
      await user.click(trigger());
      await flushTasks(2);
      expect(saved.mock.calls).toEqual([[true], [false]]);
      expect(isOpen()).toBe(false);
      expect(content()).toBeNull();
    });
  });

  describe("platform path", () => {
    const hydrate = (ui: ReactNode) =>
      hydrateFromServer(ui, {
        mutate: async (container) => {
          // A click before hydration ran the `popovertarget` toggle natively; its `toggle` task
          // ran too.
          container.querySelector<HTMLElement>("[popover]")!.showPopover();
          await new Promise((resolve) => setTimeout(resolve, 0));
        },
        flush: null,
      });

    // #121
    it("JS-free mode syncs data-open for a pre-hydration open", async () => {
      await act(async () => {
        await hydrate(<Harness mode="static" />);
      });
      expect(trigger()).toHaveAttribute("data-open", "");
      expect(trigger()).not.toHaveAttribute("aria-expanded");
    });

    // #118
    it("library mode: a link Trigger is expanded from the first commit while the 'platform' dispatch is pending", async () => {
      silenceErrors(); // the non-button warning
      const d = deferred();
      const action = vi.fn<ActionFn>(() => d.promise);
      await hydrate(
        <Harness
          mode="uncontrolled"
          initialOpen={false}
          action={action}
          trigger={{ render: <a href="#" /> }}
        />,
      );
      expect(isOpen()).toBe(true);
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]![1].reason).toBe("platform");
      expect(trigger()).toHaveAttribute("aria-expanded", "true");
      await act(async () => d.resolve());
      expect(trigger()).toHaveAttribute("aria-expanded", "true");
    });
  });

  describe("Close part", () => {
    it("JS-free mode without action: a native hide-popover invoker, no handler", async () => {
      const user = setupUser();
      render(<Harness mode="static" />);
      await user.click(trigger());
      const close = screen.getByTestId("close");
      let event!: MouseEvent;
      close.addEventListener("click", (e) => (event = e));
      await user.click(close);
      expect(event.defaultPrevented).toBe(false);
      expect(isOpen()).toBe(false);
    });

    it("library mode: the click is cancelled and dispatched as (false, 'activate')", async () => {
      const user = setupUser();
      const action = vi.fn<ActionFn>();
      render(<Harness mode="uncontrolled" action={action} />);
      await openThroughTrigger(user);
      await user.click(screen.getByTestId("close"));
      expect(action).toHaveBeenCalledTimes(2);
      const [next, details] = action.mock.calls[1]!;
      expect(next).toBe(false);
      expect(details.reason).toBe("activate");
      expect(details.event!.type).toBe("click");
      expect(details.event!.defaultPrevented).toBe(true);
      await flushTasks(2);
      expect(isOpen()).toBe(false);
    });

    it("disabled is owned: a render element cannot re-enable Trigger or Close", () => {
      render(
        <Harness
          mode="static"
          trigger={{ disabled: true, render: <button disabled={false} /> }}
          close={{ disabled: true, render: <button disabled={false} /> }}
        />,
      );
      expect(trigger()).toBeDisabled();
      expect(screen.getByTestId("close")).toBeDisabled();
    });
  });

  describe("disabled on link and component renders (design/components/button.md 17.3)", () => {
    it("Trigger: a host <button> render keeps its own aria-disabled (not owned there)", () => {
      render(<Harness mode="uncontrolled" trigger={{ render: <button aria-disabled="true" /> }} />);
      expect(trigger()).toHaveAttribute("aria-disabled", "true");
    });

    it("Trigger, library mode: a component render gets `disabled` as an own undefined key", () => {
      const received: ComponentPropsWithRef<"button">[] = [];
      function Spy(props: ComponentPropsWithRef<"button">) {
        received.push(props);
        return <button {...props} />;
      }
      render(
        <Harness mode="uncontrolled" trigger={{ disabled: true, render: <Spy disabled /> }} />,
      );
      const props = received.at(-1)!;
      expect(Object.hasOwn(props, "disabled")).toBe(true);
      expect(props.disabled).toBeUndefined();
      expect(props["aria-disabled"]).toBe(true);
    });
  });

  describe("focus", () => {
    // #156: a refused re-open is shown `inert`, so the popover focusing steps focus nothing (the
    // dialog focusing steps of the default <dialog>, a consumer's `autofocus` in a <div>); a
    // consumer's own `inert` is not touched.
    function Refusing({ inert, div }: { inert?: boolean; div?: boolean }) {
      return (
        <>
          <Popover.Root open openChangeAction={() => {}} onOpenChange={() => {}}>
            <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
            <Popover.Popup
              data-testid="popup"
              aria-label="Filters"
              inert={inert}
              render={div ? <div /> : undefined}
            >
              {/* The consumer's `autofocus` (React drops `autoFocus` on client renders). */}
              <input
                data-testid="inner"
                ref={div ? (el) => el?.setAttribute("autofocus", "") : undefined}
              />
            </Popover.Popup>
          </Popover.Root>
          <input data-testid="outside" />
        </>
      );
    }

    it("a <div> popup with a consumer's autofocus child: the open focuses it (shim check)", async () => {
      render(<Refusing div />);
      await flushTasks(2);
      expect(screen.getByTestId("popup").tagName).toBe("DIV");
      expect(screen.getByTestId("inner")).toHaveFocus();
    });

    it.each([
      ["the default <dialog>", undefined, false],
      ["the default <dialog> with the consumer's inert", true, false],
      ["a <div> with a consumer's autofocus child", undefined, true],
    ] as const)(
      "a refused dismissal re-shows %s without moving focus (#156)",
      async (_, inert, div) => {
        render(<Refusing inert={inert} div={div} />);
        await flushTasks(2);
        const popupEl = screen.getByTestId("popup");
        expect(popupEl.matches(":popover-open")).toBe(true);
        const outside = screen.getByTestId("outside");
        outside.focus();
        const blur = vi.fn();
        outside.addEventListener("blur", blur);
        const inertDuringShow: boolean[] = [];
        const show = HTMLElement.prototype.showPopover;
        vi.spyOn(HTMLElement.prototype, "showPopover").mockImplementation(function (
          this: HTMLElement,
          options,
        ) {
          inertDuringShow.push(this.hasAttribute("inert"));
          show.call(this, options);
        });
        await act(async () => popupEl.hidePopover());
        await flushTasks(2);
        expect(popupEl.matches(":popover-open")).toBe(true);
        expect(inertDuringShow).toEqual([true]);
        expect(outside).toHaveFocus();
        expect(blur).not.toHaveBeenCalled();
        if (inert === true) {
          expect(popupEl).toHaveAttribute("inert");
        } else {
          // The library removed its `inert` after the call (the assertion above), so the content
          // is focusable again. jsdom ignores `inert` for focus: the browser row checks that.
          expect(popupEl).not.toHaveAttribute("inert");
          screen.getByTestId("inner").focus();
          expect(screen.getByTestId("inner")).toHaveFocus();
        }
      },
    );

    it("initialFocus (ref): autofocus is on the target while showPopover runs, removed after", async () => {
      const user = setupUser();
      let autofocusDuringShow: boolean | undefined;
      const show = HTMLElement.prototype.showPopover;
      vi.spyOn(HTMLElement.prototype, "showPopover").mockImplementation(function (
        this: HTMLElement,
        options,
      ) {
        autofocusDuringShow = screen.getByTestId("target").hasAttribute("autofocus");
        show.call(this, options);
      });
      function App() {
        const ref = useRef<HTMLInputElement>(null);
        return (
          <Harness
            mode="uncontrolled"
            popup={{ initialFocus: ref }}
            content={
              <>
                <button type="button">First</button>
                <input ref={ref} data-testid="target" />
              </>
            }
          />
        );
      }
      render(<App />);
      await openThroughTrigger(user);
      expect(autofocusDuringShow).toBe(true);
      expect(screen.getByTestId("target")).not.toHaveAttribute("autofocus");
    });

    it("initialFocus (selector) resolves inside the popup", async () => {
      const user = setupUser();
      let target: Element | null = null;
      const show = HTMLElement.prototype.showPopover;
      vi.spyOn(HTMLElement.prototype, "showPopover").mockImplementation(function (
        this: HTMLElement,
        options,
      ) {
        target = this.querySelector("[autofocus]");
        show.call(this, options);
      });
      render(
        <Harness
          mode="uncontrolled"
          popup={{ initialFocus: "[name=query]" }}
          content={
            <>
              <button type="button">First</button>
              <input name="query" />
            </>
          }
        />,
      );
      await openThroughTrigger(user);
      expect(target).toHaveAttribute("name", "query");
    });

    it("initialFocus in JS-free mode: autofocus is written after mount for the native open", async () => {
      render(
        <Harness
          mode="static"
          popup={{ initialFocus: "[name=query]" }}
          content={<input name="query" />}
        />,
      );
      await flushTasks(2);
      expect(screen.getByRole("textbox", { hidden: true })).toHaveAttribute("autofocus");
    });

    describe("focus on open (the platform's focusing steps, emulated by the shim)", () => {
      it("a <dialog> popup: the first sequentially focusable descendant", async () => {
        const user = setupUser();
        render(
          <Harness
            mode="uncontrolled"
            content={
              <>
                <h3 tabIndex={-1}>Heading</h3>
                <button type="button" disabled>
                  Disabled
                </button>
                <input data-testid="first" />
              </>
            }
          />,
        );
        await openThroughTrigger(user);
        expect(screen.getByTestId("first")).toHaveFocus();
      });

      it("the initialFocus target", async () => {
        const user = setupUser();
        render(
          <Harness
            mode="uncontrolled"
            popup={{ initialFocus: "[data-initial]" }}
            content={
              <>
                <button type="button">First</button>
                <h3 tabIndex={-1} data-initial="">
                  Heading
                </h3>
              </>
            }
          />,
        );
        await openThroughTrigger(user);
        expect(screen.getByRole("heading", { level: 3 })).toHaveFocus();
      });

      it("the popup itself when nothing inside is focusable", async () => {
        const user = setupUser();
        render(<Harness mode="uncontrolled" content={<p>Read only</p>} />);
        await openThroughTrigger(user);
        expect(popup()).toHaveFocus();
        // Nothing written by the library (the old 6.1 fallback left `tabindex="-1"` behind): the
        // only one is the shim's, lent for the focus (popover-shim.ts) and returned on hide.
        expect(hasLentTabIndex(popup())).toBe(true);
        await act(async () => popup().hidePopover());
        expect(popup()).not.toHaveAttribute("tabindex");
      });

      it("a <div> popup leaves focus on the Trigger", async () => {
        const user = setupUser();
        render(<Harness mode="uncontrolled" popup={{ render: <div /> }} />);
        await openThroughTrigger(user);
        expect(trigger()).toHaveFocus();
      });
    });

    it("initialFocus that resolves to nothing warns", async () => {
      const user = setupUser();
      const error = silenceErrors();
      render(<Harness mode="uncontrolled" popup={{ initialFocus: "[name=missing]" }} />);
      await openThroughTrigger(user);
      expect(error).toHaveBeenCalledWith(
        expect.stringContaining("Popover.Popup: `initialFocus` resolved to no element"),
      );
    });

    it("initialFocus outside the popup warns once and is not autofocused", async () => {
      const user = setupUser();
      const error = silenceErrors();
      let autofocused = false;
      const show = HTMLElement.prototype.showPopover;
      vi.spyOn(HTMLElement.prototype, "showPopover").mockImplementation(function (
        this: HTMLElement,
        options,
      ) {
        autofocused = screen.getByTestId("outside").hasAttribute("autofocus");
        show.call(this, options);
      });
      function App() {
        const ref = useRef<HTMLInputElement>(null);
        return (
          <>
            <input ref={ref} data-testid="outside" />
            <Harness mode="uncontrolled" popup={{ initialFocus: ref }} />
          </>
        );
      }
      render(<App />);
      await openThroughTrigger(user);
      expect(autofocused).toBe(false);
      await user.click(trigger());
      await flushTasks(2);
      await openThroughTrigger(user);
      const outside = error.mock.calls.filter(([message]) =>
        String(message).includes("Popover.Popup: `initialFocus` is outside the popup"),
      );
      expect(outside).toHaveLength(1);
    });

    renderBoth("focus return (design 6.2)", (mode) => {
      it("focus inside the hidden popup goes back to the Trigger (nested: the platform does not)", async () => {
        const user = setupUser();
        render(<Harness mode={mode} />);
        await openThroughTrigger(user);
        screen.getByTestId("close").focus();
        // The shim leaves focus where it is, like the platform for a nested popover.
        await act(async () => popup().hidePopover());
        await flushTasks(2);
        expect(trigger()).toHaveFocus();
      });

      it("focus outside the popup before the hide is left alone", async () => {
        const user = setupUser();
        render(<Harness mode={mode} />);
        await openThroughTrigger(user);
        screen.getByTestId("elsewhere").focus();
        await act(async () => popup().hidePopover());
        await flushTasks(2);
        expect(screen.getByTestId("elsewhere")).toHaveFocus();
      });
    });

    describe("a library-driven close from inside the popup with transition", () => {
      // With `transition` the close commit unmounts the content (no hold), which drops focus on
      // <body> before `hidePopover()` runs; the platform then restores nothing.
      renderBoth("Close part", (mode) => {
        it.each([["pop"], ["none"]] as const)(
          'transition="%s": focus returns to the Trigger',
          async (transition) => {
            const user = setupUser();
            render(<Harness mode={mode} popup={{ transition }} />);
            await openThroughTrigger(user);
            screen.getByTestId("close").focus();
            await user.keyboard("{Enter}");
            await flushTasks(2);
            expect(isOpen()).toBe(false);
            expect(content()).toBeNull();
            expect(trigger()).toHaveFocus();
          },
        );
      });

      it("a controlled open={false} from a submit inside the popup", async () => {
        const user = setupUser();
        let setOpen!: (open: boolean) => void;
        render(
          <Harness
            mode="controlled"
            popup={{ transition: "pop" }}
            content={<input data-testid="field" />}
            outside={(set) => {
              setOpen = set;
              return null;
            }}
          />,
        );
        await openThroughTrigger(user);
        screen.getByTestId("field").focus();
        await act(async () => setOpen(false));
        await flushTasks(2);
        expect(isOpen()).toBe(false);
        expect(trigger()).toHaveFocus();
      });

      it("focus outside the popup at close time is left alone", async () => {
        const user = setupUser();
        let setOpen!: (open: boolean) => void;
        render(
          <Harness
            mode="controlled"
            popup={{ transition: "pop" }}
            outside={(set) => {
              setOpen = set;
              return null;
            }}
          />,
        );
        await openThroughTrigger(user);
        screen.getByTestId("elsewhere").focus();
        await act(async () => setOpen(false));
        await flushTasks(2);
        expect(isOpen()).toBe(false);
        expect(screen.getByTestId("elsewhere")).toHaveFocus();
      });

      it("keepMounted: focus returns to the Trigger as well", async () => {
        const user = setupUser();
        render(<Harness mode="uncontrolled" popup={{ transition: "pop", keepMounted: true }} />);
        await openThroughTrigger(user);
        screen.getByTestId("close").focus();
        await user.keyboard("{Enter}");
        await flushTasks(2);
        expect(isOpen()).toBe(false);
        expect(trigger()).toHaveFocus();
      });
    });

    it("JS-free mode: the same fallback applies", async () => {
      const user = setupUser();
      render(<Harness mode="static" />);
      await user.click(trigger());
      screen.getByTestId("close").focus();
      await act(async () => popup().hidePopover());
      await flushTasks(2);
      expect(trigger()).toHaveFocus();
    });

    it("without a Trigger the focused element inside is blurred", async () => {
      let setOpen!: (open: boolean) => void;
      render(
        <Harness
          mode="controlled"
          trigger={false}
          outside={(set) => {
            setOpen = set;
            return null;
          }}
        />,
      );
      await act(async () => setOpen(true));
      screen.getByTestId("close").focus();
      expect(screen.getByTestId("close")).toHaveFocus();
      await act(async () => popup().hidePopover());
      await flushTasks(2);
      expect(document.activeElement).toBe(document.body);
    });

    // The Popup inside a shown manual popover, opened by its Trigger, with focus on its Close.
    // Both popovers stay rendered once hidden (#272): otherwise jsdom 31's focus fixup, which runs
    // on its own 16 ms rendering timer, may move focus off the hidden Close before the `toggle`
    // task, and a row would depend on which timer comes first. Rendered, the Trigger stays
    // focusable, so a wrong `focus()` would show. A row that wants the fixup first runs it itself
    // (a `blur()` inside the `act` of the hides).
    async function openInsideOuterStack() {
      const user = setupUser();
      render(
        <div popover="manual" data-testid="outer">
          <Harness mode="static" />
        </div>,
      );
      const style = document.createElement("style");
      style.textContent =
        '[data-testid="outer"], [data-testid="popup"] { display: block !important; }';
      document.head.append(style);
      onCleanup(() => style.remove());
      const outer = screen.getByTestId("outer");
      act(() => outer.showPopover());
      await user.click(trigger());
      const close = screen.getByTestId("close");
      close.focus();
      expect(close).toHaveFocus();
      return { outer, close };
    }

    it("a Trigger inside a hidden popover is not focused (the outer stack closed)", async () => {
      const { outer, close } = await openInsideOuterStack();
      const blur = vi.spyOn(HTMLElement.prototype, "blur");
      await act(async () => {
        outer.hidePopover();
        popup().hidePopover();
      });
      await flushTasks(2);
      expect(trigger()).not.toHaveFocus();
      // The library blurs the focused element instead.
      expect(blur.mock.contexts).toContain(close);
      expect(document.body).toHaveFocus();
    });

    it("a Trigger inside a hidden popover is not focused when focus fixup ran before the toggle (#272)", async () => {
      const { outer, close } = await openInsideOuterStack();
      await act(async () => {
        outer.hidePopover();
        popup().hidePopover();
        // The fixup's move, before the queued `toggle`.
        close.blur();
        expect(document.body).toHaveFocus();
      });
      const focus = vi.spyOn(HTMLElement.prototype, "focus");
      await flushTasks(2);
      // Focus was inside when the close began, but the Trigger is no target for the rule.
      expect(focus.mock.contexts).not.toContain(trigger());
      expect(trigger()).not.toHaveFocus();
      expect(document.body).toHaveFocus();
    });
  });

  describe("positioning", () => {
    // The shared matrix of conventions 13.1 (wave 11): inline-relative `align`, `self-x-*` sides.
    const matrix = [
      ["bottom", "center", "bottom"],
      ["bottom", "start", "bottom span-self-x-end"],
      ["bottom", "end", "bottom span-self-x-start"],
      ["top", "start", "top span-self-x-end"],
      ["left", "center", "left"],
      ["right", "start", "right span-bottom"],
      ["right", "end", "right span-top"],
      ["inline-start", "center", "self-x-start"],
      ["inline-end", "start", "self-x-end span-bottom"],
      ["inline-end", "end", "self-x-end span-top"],
    ] as const;

    it.each(matrix)("side=%s align=%s sets position-area: %s", (side, align, area) => {
      render(<Harness mode="static" popup={{ side, align }} />);
      expect(popup().style.getPropertyValue("position-area")).toBe(
        serializedStyle("position-area", area),
      );
      expect(popup()).toHaveAttribute("data-side", side);
      expect(popup()).toHaveAttribute("data-align", align);
    });

    it("side={null} emits no inline placement and no data-side / data-align", () => {
      render(<Harness mode="static" popup={{ side: null, style: { top: 10 } }} />);
      expect(popup().style.getPropertyValue("position-area")).toBe("");
      expect(popup().style.getPropertyValue("position-try-fallbacks")).toBe("");
      expect(popup().style.top).toBe("10px");
      expect(popup()).not.toHaveAttribute("data-side");
      expect(popup()).not.toHaveAttribute("data-align");
    });

    it("the consumer's style wins over the inline placement", () => {
      render(<Harness mode="static" popup={{ style: { positionArea: "block-end" } }} />);
      expect(popup().style.getPropertyValue("position-area")).toBe(
        serializedStyle("position-area", "block-end"),
      );
    });
  });

  // wave 11
  describe("resolved placement", () => {
    // Conventions 13.2: `getComputedStyle` is stubbed for the popup (jsdom has no layout); the
    // shim's `toggle` drives the hook (no ResizeObserver in jsdom).
    const stub = (positionArea: string, direction = "ltr") =>
      stubComputedPlacement(() => screen.queryByTestId("popup"), { positionArea, direction });

    it("jsdom (no computed position-area): the requested values while open", async () => {
      const user = setupUser();
      render(<Harness mode="uncontrolled" popup={{ side: "top", align: "end" }} />);
      await openThroughTrigger(user);
      expect(popup()).toHaveAttribute("data-side", "top");
      expect(popup()).toHaveAttribute("data-align", "end");
    });

    it.each(controlModesWithStatic)(
      "%s mode: a flipped position-area is the data-side and the state while shown",
      async (mode) => {
        const user = setupUser();
        stub("span-self-x-end top");
        const states: PopoverPopupState[] = [];
        render(
          <Harness
            mode={mode}
            popup={{
              align: "start",
              className: (s) => {
                states.push(s);
                return `pop-${s.side}`;
              },
            }}
          />,
        );
        expect(popup()).toHaveAttribute("data-side", "bottom");
        if (mode === "static") {
          await user.click(trigger());
          await flushTasks(2);
        } else {
          await openThroughTrigger(user);
        }
        expect(isOpen()).toBe(true);
        expect(popup()).toHaveAttribute("data-side", "top");
        expect(popup()).toHaveAttribute("data-align", "start");
        expect(popup()).toHaveClass("pop-top");
        expect(states.at(-1)).toMatchObject({ side: "top", align: "start" });
        // The inline style keeps the requested keywords.
        expect(popup().style.getPropertyValue("position-area")).toBe(
          serializedStyle("position-area", "bottom span-self-x-end"),
        );

        await act(async () => popup().hidePopover());
        await flushTasks(2);
        expect(popup()).toHaveAttribute("data-side", "bottom");
        expect(states.at(-1)).toMatchObject({ side: "bottom", align: "start" });
      },
    );

    it("an open where it was asked costs no Popup render beyond the open itself", async () => {
      const user = setupUser();
      stub("bottom");
      let renders = 0;
      render(
        <Harness
          mode="static"
          popup={{
            className: () => {
              renders++;
              return undefined;
            },
          }}
        />,
      );
      const before = renders;
      await user.click(trigger());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(renders).toBe(before);
    });

    it('side="inline-end" renders self-x-end inline and data-side="inline-end" while closed', async () => {
      const user = setupUser();
      stub("self-x-end span-bottom", "rtl");
      render(<Harness mode="uncontrolled" popup={{ side: "inline-end", align: "start" }} />);
      expect(popup().style.getPropertyValue("position-area")).toBe(
        serializedStyle("position-area", "self-x-end span-bottom"),
      );
      expect(popup()).toHaveAttribute("data-side", "inline-end");
      await openThroughTrigger(user);
      expect(popup()).toHaveAttribute("data-side", "left");
      expect(popup()).toHaveAttribute("data-align", "start");
    });

    it("side={null} never reads the computed style", async () => {
      const user = setupUser();
      const s = stub("bottom");
      render(<Harness mode="uncontrolled" popup={{ side: null }} />);
      await openThroughTrigger(user);
      expect(s.calls()).toBe(0);
      expect(popup()).not.toHaveAttribute("data-side");
    });
  });

  describe("mode guard and dev warnings", () => {
    it("warns when the Root switches from JS-free to library mode, naming the four props", () => {
      const error = silenceErrors();
      const { rerender } = render(<Harness mode="static" />);
      rerender(<Harness mode="uncontrolled" />);
      expect(error).toHaveBeenCalledWith(
        expect.stringContaining("Popover.Root: the mode changed after mount"),
      );
      expect(error).toHaveBeenCalledWith(expect.stringContaining("`onOpenChange`"));
    });

    // #148, conventions 3.9.11
    it("onOpenChange alone selects library mode (uncontrolled), and hears a dismissal", async () => {
      const user = setupUser();
      const onOpenChange = vi.fn();
      render(
        <Popover.Root onOpenChange={onOpenChange}>
          <Popover.Trigger data-testid="trigger">Open</Popover.Trigger>
          <Popover.Popup data-testid="popup" aria-label="p">
            <span data-testid="content">content</span>
          </Popover.Popup>
        </Popover.Root>,
      );
      // Library mode: no native `popovertarget` before the click... the Trigger's click is the
      // library's (cancelled), and the content renders from committed state.
      expect(content()).toBeNull();
      await openThroughTrigger(user);
      expect(content()).toBeInTheDocument();
      await act(async () => popup().hidePopover());
      await flushTasks(2);
      expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false, expect.anything());
      expect(content()).toBeNull();
    });

    it("warns for transition and keepMounted={false} in JS-free mode", () => {
      const warn = silenceWarnings();
      render(<Harness mode="static" popup={{ transition: "pop", keepMounted: false }} />);
      const messages = warn.mock.calls.map(([message]) => String(message));
      expect(messages.some((m) => m.includes("`transition` has no effect in JS-free mode"))).toBe(
        true,
      );
      expect(messages.some((m) => m.includes("`keepMounted={false}` cannot be honoured"))).toBe(
        true,
      );
      // Both say how to select library mode (#244).
      const hints = messages.filter((m) =>
        m.includes("To select library mode, pass `defaultOpen={false}`"),
      );
      expect(hints).toHaveLength(2);
    });

    it("warns once shown when the popup has no accessible name", async () => {
      const user = setupUser();
      const error = silenceErrors();
      render(
        <Popover.Root defaultOpen={false}>
          <Popover.Trigger data-testid="trigger">Open</Popover.Trigger>
          <Popover.Popup data-testid="popup">nameless</Popover.Popup>
        </Popover.Root>,
      );
      expect(error).not.toHaveBeenCalled();
      await openThroughTrigger(user);
      expect(error).toHaveBeenCalledWith(
        expect.stringContaining("Popover.Popup: the popup has no accessible name"),
      );
    });

    it("does not warn for a nameless popup with a non-dialog role", () => {
      const error = silenceErrors();
      render(
        <Popover.Root>
          <Popover.Trigger>Open</Popover.Trigger>
          <Popover.Popup role="group">card</Popover.Popup>
        </Popover.Root>,
      );
      expect(error).not.toHaveBeenCalled();
    });

    it("throws for a part outside a Root", () => {
      silenceErrors();
      expect(() => render(<Popover.Trigger>x</Popover.Trigger>)).toThrow(
        "Popover.Trigger must be rendered inside a Popover.Root.",
      );
    });
  });
});

// #159 (as Dialog's): the popover element remounts between a hide's `beforetoggle` and its queued
// `toggle` (setting `transition` does, through the ViewTransition wrapper). The old element's
// `toggle` reaches no listener. A library hide (the echo) has nothing to report: the wait and the
// echo end with the old element. A fact is replayed a task later, where its `toggle` would have
// run: reported to `onOpenChange` (no `event`: none fired), and the wait ends then.
describe("Popover: a remount during a hide (#159)", () => {
  const withTransition = { transition: { default: "none" } } as const;

  it("a dismissal: reported a task later, the uncontrolled popup stays closed and opens again", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    const { rerender } = render(<Harness mode="uncontrolled" fact={fact} />);
    await openThroughTrigger(user);
    const first = popup();
    const show = vi.spyOn(HTMLElement.prototype, "showPopover");
    // One task: a script hide (`beforetoggle` now, `toggle` queued) and a render that remounts
    // the element before the `toggle` runs.
    first.hidePopover();
    rerender(<Harness mode="uncontrolled" fact={fact} popup={withTransition} />);
    expect(popup()).not.toBe(first);
    // Still waiting for the lost event: the new element is not shown, nothing reported yet.
    expect(isOpen()).toBe(false);
    expect(fact).not.toHaveBeenCalled();
    await flushTasks(2);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact).toHaveBeenCalledWith(false, { reason: "dismiss" });
    expect(committedText()).toBe("false");
    expect(isOpen()).toBe(false);
    expect(content()).toBeNull();
    expect(show).not.toHaveBeenCalled();
    show.mockRestore();
    // A dismissal of the new element is reported once more (no echo left over).
    await openThroughTrigger(user);
    act(() => popup().hidePopover());
    await flushTasks(2);
    expect(isOpen()).toBe(false);
    expect(committedText()).toBe("false");
    expect(fact).toHaveBeenCalledTimes(2);
  });

  it("a dismissal a controlled parent refuses: reported, then the new element re-opens", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    const { rerender } = render(<Harness mode="controlled" refuseClose fact={fact} />);
    await openThroughTrigger(user);
    const first = popup();
    first.hidePopover();
    rerender(<Harness mode="controlled" refuseClose fact={fact} popup={withTransition} />);
    expect(isOpen()).toBe(false);
    await flushTasks(2);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "dismiss" }));
    // The parent kept `open={true}`: the refused fact's re-open (conventions 3.9.4).
    expect(committedText()).toBe("true");
    expect(popup()).not.toBe(first);
    expect(isOpen()).toBe(true);
    expect(content()).not.toBeNull();
  });

  it("a dismissal, then the Popup unmounts before the replay: nothing is reported", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    const { rerender } = render(<Harness mode="uncontrolled" fact={fact} />);
    await openThroughTrigger(user);
    popup().hidePopover();
    rerender(<Harness mode="uncontrolled" fact={fact} popup={withTransition} />);
    rerender(<></>);
    await flushTasks(2);
    expect(fact).not.toHaveBeenCalled();
  });

  it("a dismissal, then a Suspense hide before the replay: still reported, not stuck after the reveal", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    let resolve!: () => void;
    const pending = new Promise<void>((r) => {
      resolve = r;
    });
    function Suspend(): null {
      use(pending);
      return null;
    }
    const ui = (props: { popup?: typeof withTransition; suspend?: boolean }) => (
      <Harness
        mode="uncontrolled"
        suspense
        fact={fact}
        popup={props.popup}
        outside={props.suspend ? () => <Suspend /> : undefined}
      />
    );
    const { rerender } = render(ui({}));
    await openThroughTrigger(user);
    const first = popup();
    // One task: a script hide, a remount, then a sync update that suspends the boundary above the
    // Root (the Popup stays mounted, its element's ref detaches).
    first.hidePopover();
    rerender(ui({ popup: withTransition }));
    rerender(ui({ popup: withTransition, suspend: true }));
    expect(screen.getByTestId("fallback")).toBeInTheDocument();
    await flushTasks(2);
    // The replay ran while hidden: the fact is reported.
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "dismiss" }));
    await act(async () => resolve());
    await flushTasks(2);
    expect(screen.queryByTestId("fallback")).toBeNull();
    expect(popup()).not.toBe(first);
    expect(committedText()).toBe("false");
    expect(isOpen()).toBe(false);
    // Not stuck: the Trigger opens it.
    await openThroughTrigger(user);
    expect(content()).not.toBeNull();
  });

  it("a controlled close: the hold is released, and the popup re-opens and reports a dismissal", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    let setOpen!: (open: boolean) => void;
    const outside = (set: (open: boolean) => void) => {
      setOpen = set;
      return null;
    };
    const { rerender } = render(<Harness mode="controlled" outside={outside} fact={fact} />);
    await openThroughTrigger(user);
    const first = popup();
    // A controlled close: the close commit holds the content (no `transition`, design 4.4) and
    // its apply effect calls `hidePopover()` (the library echo).
    act(() => setOpen(false));
    expect(isOpen(first)).toBe(false);
    expect(content()).not.toBeNull();
    // Still the same task: the remount drops the old element (and its queued `toggle`).
    rerender(<Harness mode="controlled" outside={outside} fact={fact} popup={withTransition} />);
    await flushTasks(2);
    expect(popup()).not.toBe(first);
    expect(isOpen()).toBe(false);
    expect(committedText()).toBe("false");
    expect(content()).toBeNull();
    // A controlled open shows the new element.
    act(() => setOpen(true));
    await flushTasks(2);
    expect(isOpen()).toBe(true);
    expect(content()).not.toBeNull();
    // Its dismissal is a fact, not the lost hide's echo.
    act(() => popup().hidePopover());
    await flushTasks(2);
    expect(isOpen()).toBe(false);
    expect(committedText()).toBe("false");
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "dismiss" }));
  });

  it("the same element re-attached (an inline ref) keeps the wait: no re-show before the toggle", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    const { rerender } = render(
      <Harness mode="uncontrolled" fact={fact} popup={{ ref: () => {} }} />,
    );
    await openThroughTrigger(user);
    const first = popup();
    const show = vi.spyOn(first, "showPopover");
    // One task: a script hide, then a render whose new inline ref detaches and re-attaches the
    // same element; that commit's apply sees committed `true` and a hidden popup.
    first.hidePopover();
    rerender(<Harness mode="uncontrolled" fact={fact} popup={{ ref: () => {} }} />);
    expect(popup()).toBe(first);
    expect(isOpen(first)).toBe(false);
    expect(show).not.toHaveBeenCalled();
    await flushTasks(2);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(committedText()).toBe("false");
    expect(isOpen(first)).toBe(false);
    expect(show).not.toHaveBeenCalled();
  });
});

describeStrictStyle([
  {
    name: "Popover.Popup",
    ui: (
      <Popover.Root>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup data-testid="popup" side="inline-end" align="center" aria-label="Details">
          Body
        </Popover.Popup>
      </Popover.Root>
    ),
    select: (r) => r.querySelector("[data-testid=popup]"),
    tokens: "area-inline-end flip",
  },
]);
