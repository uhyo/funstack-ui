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
//
// The other rows are split by topic, so the files run in parallel: popover-open-state,
// popover-close-part (the shared overlay suites), popover-invokers and popover-focus
// .test.tsx. The harness is src/__tests__/popover-harness.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { startTransition, use, useRef, useState } from "react";
import type { ComponentPropsWithRef, ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { stubComputedPlacement } from "../__tests__/placement-stub.js";
import { popoverSource } from "../__tests__/popover-shim.js";
import {
  deferred,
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
  PopoverCloseState,
  PopoverPopupState,
  PopoverRootState,
  PopoverTriggerState,
} from "./index.js";
import { spyHide } from "../__tests__/overlay-helpers.js";
import {
  controlModesWithStatic,
  Harness,
  trigger,
  popup,
  content,
  committedText,
  isOpen,
  openThroughTrigger,
} from "../__tests__/popover-harness.js";
import type { ActionFn } from "../__tests__/popover-harness.js";
import { byKind } from "../__tests__/by-kind.js";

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
      expect(warning).toContain("openChangeAction");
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

    // Conventions 3.9.2.2 (#295): the press is a plain light dismiss; its click does nothing.
    it("a non-button Trigger pressed while open: a plain light dismiss ('dismiss', the beforetoggle); the click does nothing", async () => {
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
      expect(details.reason).toBe("dismiss");
      expect(details.event!.type).toBe("beforetoggle");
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
      expect(error).toHaveBeenCalledWith(expect.stringContaining("`openChangeAction`"));
    });

    // #148, conventions 3.9.11
    it("openChangeAction alone selects library mode (uncontrolled), and hears a dismissal", async () => {
      const user = setupUser();
      const onFact = vi.fn();
      render(
        <Popover.Root openChangeAction={byKind(undefined, onFact)}>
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
      expect(onFact).toHaveBeenCalledExactlyOnceWith(false, expect.anything());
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
