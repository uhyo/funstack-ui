// Combobox tests (jsdom), mapped to design/components/combobox.md section 12.1: closing the
// listbox (the Trigger, presses on the Input and on a foreign invoker, a remount during a
// hide) and the Escape rows.
// Split by topic from combobox.test.tsx, whose header lists what only the browser tests cover;
// the harness is src/__tests__/combobox-harness.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { startTransition, useState } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, expectTypeOf, it, onTestFinished, vi } from "vitest";
import { capturedPointers } from "../__tests__/pointer-capture-shim.js";
import { popoverSource } from "../__tests__/popover-shim.js";
import {
  deferred,
  expectNotPending,
  expectPending,
  setupUser,
  flushTasks,
  PlainButton,
  silenceErrors,
} from "../__tests__/helpers.js";
import { Field } from "../field/index.js";
import { Combobox } from "./index.js";
import type {
  ComboboxInputProps,
  ComboboxInputState,
  ComboboxRootBaseProps,
  ComboboxRootMultipleProps,
  ComboboxRootProps,
  ComboboxRootSingleProps,
  ComboboxTriggerProps,
} from "./index.js";
import type { ComboboxRootDeprecatedMultipleProps } from "./combobox-root-types.js";
import { spyHide } from "../__tests__/overlay-helpers.js";
import {
  Options,
  Harness,
  input,
  popup,
  trigger,
  isOpen,
  hidden,
  typeText,
} from "../__tests__/combobox-harness.js";
import type { ValueAction, TextAction, OpenAction } from "../__tests__/combobox-harness.js";
import { byKind } from "../__tests__/by-kind.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("Combobox", () => {
  // Design 12.1 Trigger row (#112). The popover shim never light-dismisses, so the browser rows
  // ("Trigger close") are the ones that prove a press is not a light dismiss.
  describe("Trigger close", () => {
    it("a <button> Trigger names the Popup as its invoker after mount, never in the server HTML", () => {
      const html = renderToString(<Harness />);
      const server = document.createElement("div");
      server.innerHTML = html;
      const serverTrigger = server.querySelector('[data-testid="trigger"]')!;
      expect(serverTrigger.tagName).toBe("BUTTON");
      expect(serverTrigger).not.toHaveAttribute("popovertarget");
      expect(serverTrigger).not.toHaveAttribute("commandfor");
      expect(serverTrigger).not.toHaveAttribute("command");
      // No state before hydration either (#121): the Input carries it.
      expect(serverTrigger).not.toHaveAttribute("aria-expanded");
      render(<Harness />);
      expect(trigger()).toHaveAttribute("popovertarget", popup().id);
      expect(trigger()).not.toHaveAttribute("commandfor");
      expect(trigger()).not.toHaveAttribute("command");
      expect(trigger()).not.toHaveAttribute("aria-expanded");
    });

    it("a non-button render gets no popovertarget, renders aria-expanded from shown and warns", async () => {
      const error = silenceErrors();
      render(
        <Combobox.Root>
          <Combobox.Input aria-label="Country" />
          <Combobox.Trigger data-testid="trigger" aria-label="Show all" render={<span />} />
          <Combobox.Popup data-testid="popup">
            <Combobox.List aria-label="Countries">
              {({ query }) => <Options query={query} />}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Root>,
      );
      expect(trigger().tagName).toBe("SPAN");
      expect(trigger()).not.toHaveAttribute("popovertarget");
      expect(trigger()).not.toHaveAttribute("commandfor");
      expect(trigger()).not.toHaveAttribute("command");
      // No invoker, so the Trigger exposes the shown listbox itself (#118, #121).
      expect(trigger()).toHaveAttribute("aria-expanded", "false");
      act(() => trigger().click());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      // The `toggle` that reports it shown is a task after `showPopover()`.
      await flushTasks(2);
      expect(trigger()).toHaveAttribute("aria-expanded", "true");
      act(() => popup().hidePopover());
      await flushTasks(2);
      expect(trigger()).toHaveAttribute("aria-expanded", "false");
      const messages = error.mock.calls.map(([message]) => String(message));
      expect(
        messages.filter((m) => m.includes("Combobox.Trigger: rendered a <span>. Only a <button>")),
      ).toHaveLength(1);
    });

    it("removes popovertarget when the Trigger's element goes away (a render swap)", () => {
      const error = silenceErrors();
      function Swap({ span }: { span: boolean }) {
        return (
          <Combobox.Root>
            <Combobox.Input aria-label="Country" />
            <Combobox.Trigger
              data-testid="trigger"
              aria-label="Show all"
              render={span ? <span /> : undefined}
            />
            <Combobox.Popup data-testid="popup">
              <Combobox.List aria-label="Countries">
                {({ query }) => <Options query={query} />}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Root>
        );
      }
      const { rerender } = render(<Swap span={false} />);
      const button = trigger();
      expect(button).toHaveAttribute("popovertarget", popup().id);
      rerender(<Swap span />);
      expect(trigger()).not.toBe(button);
      expect(button).not.toHaveAttribute("popovertarget");
      expect(trigger()).not.toHaveAttribute("popovertarget");
      expect(error).toHaveBeenCalled();
    });

    // #132
    it("a disabled component render is no invoker: aria-disabled, no popovertarget, aria-expanded from shown", async () => {
      const openAction = vi.fn<OpenAction>();
      const user = setupUser();
      const { rerender } = render(
        <Harness
          root={{ openChangeAction: openAction }}
          trigger={{ disabled: true, render: <PlainButton /> }}
        />,
      );
      expect(trigger().tagName).toBe("BUTTON");
      expect(trigger()).toHaveAttribute("aria-disabled", "true");
      expect(trigger()).not.toHaveAttribute("disabled");
      expect(trigger()).not.toHaveAttribute("popovertarget");
      expect(trigger()).toHaveAttribute("aria-expanded", "false");
      // A cancelled click that opens nothing.
      expect(fireEvent.click(trigger())).toBe(false);
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(openAction).not.toHaveBeenCalled();
      // Shown through typing: the Trigger exposes it itself.
      await typeText(user, "j");
      expect(isOpen()).toBe(true);
      await flushTasks(2);
      expect(trigger()).toHaveAttribute("aria-expanded", "true");
      // Enabled: an invoker again, the browser exposes the state.
      rerender(
        <Harness
          root={{ openChangeAction: openAction }}
          trigger={{ disabled: false, render: <PlainButton /> }}
        />,
      );
      expect(trigger()).toHaveAttribute("popovertarget", popup().id);
      expect(trigger()).not.toHaveAttribute("aria-expanded");
      expect(trigger()).not.toHaveAttribute("aria-disabled");
      // And back.
      rerender(
        <Harness
          root={{ openChangeAction: openAction }}
          trigger={{ disabled: true, render: <PlainButton /> }}
        />,
      );
      expect(trigger()).not.toHaveAttribute("popovertarget");
      expect(trigger()).toHaveAttribute("aria-expanded", "true");
    });

    it("a natively disabled host button keeps popovertarget (an invoker; the browser's own disabled check applies)", () => {
      render(<Harness trigger={{ disabled: true }} />);
      expect(trigger()).toBeDisabled();
      expect(trigger()).toHaveAttribute("popovertarget", popup().id);
      expect(trigger()).not.toHaveAttribute("aria-expanded");
    });

    it("popoverTarget, popoverTargetAction, commandfor and command are owned keys", () => {
      // @ts-expect-error -- owned key, omitted from ComboboxTriggerProps
      const popoverTarget: ComboboxTriggerProps = { popoverTarget: "elsewhere" };
      // @ts-expect-error -- owned key, omitted from ComboboxTriggerProps
      const popoverTargetAction: ComboboxTriggerProps = { popoverTargetAction: "show" };
      // @ts-expect-error -- reserved key, omitted from ComboboxTriggerProps
      const commandfor: ComboboxTriggerProps = { commandfor: "elsewhere" };
      // @ts-expect-error -- reserved key, omitted from ComboboxTriggerProps
      const command: ComboboxTriggerProps = { command: "show-popover" };
      expect([popoverTarget, popoverTargetAction, commandfor, command]).toHaveLength(4);
      // A render element cannot set them either: the ref writes the Popup's id.
      render(
        <Harness
          trigger={{
            render: (
              <button
                type="button"
                popoverTarget="elsewhere"
                popoverTargetAction="show"
                commandfor="elsewhere"
                command="show-popover"
              />
            ),
          }}
        />,
      );
      expect(trigger()).toHaveAttribute("popovertarget", popup().id);
      expect(trigger()).not.toHaveAttribute("popovertargetaction");
      expect(trigger()).not.toHaveAttribute("commandfor");
      expect(trigger()).not.toHaveAttribute("command");
    });

    it("every click is cancelled, closed and open (the command never runs)", async () => {
      render(<Harness />);
      expect(fireEvent.click(trigger())).toBe(false);
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(popoverSource(popup())).toBe(input());
      expect(fireEvent.click(trigger())).toBe(false);
      await flushTasks(2);
      expect(isOpen()).toBe(false);
    });

    it("toggles against the intended state: a click while open closes with one (false, activate)", async () => {
      const openAction = vi.fn<OpenAction>();
      render(<Harness root={{ openChangeAction: openAction }} />);
      act(() => trigger().click());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      openAction.mockClear();
      const click = new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 });
      act(() => {
        trigger().dispatchEvent(click);
      });
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(openAction).toHaveBeenCalledTimes(1);
      expect(openAction.mock.calls[0]![0]).toBe(false);
      expect(openAction.mock.calls[0]![1].reason).toBe("activate");
      expect(openAction.mock.calls[0]![1].event).toBe(click);
      // Closed some other way (a dismissal): the next click opens.
      act(() => trigger().click());
      await flushTasks(2);
      act(() => popup().hidePopover());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      openAction.mockClear();
      act(() => trigger().click());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(openAction.mock.calls.map(([n, d]) => [n, d.reason])).toEqual([[true, "activate"]]);
    });

    // #118, #148
    it("a dismissal: a fact, not expanded and not pending once the listbox is hidden", async () => {
      const openAction = vi.fn<OpenAction>();
      const fact = vi.fn<OpenAction>();
      render(<Harness root={{ openChangeAction: byKind(openAction, fact) }} />);
      act(() => trigger().click());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      // The `toggle` that reports it shown is a task after `showPopover()`.
      await flushTasks(2);
      expect(input()).toHaveAttribute("aria-expanded", "true");
      // What Escape or a light dismiss does: the browser hides the listbox at once.
      act(() => popup().hidePopover());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(fact.mock.calls.map(([n, d]) => [n, d.reason])).toEqual([[false, "dismiss"]]);
      expect(openAction.mock.calls.map(([n]) => n)).toEqual([true]);
      expectNotPending(input());
      expect(input()).not.toHaveAttribute("data-open");
      expect(input()).toHaveAttribute("aria-expanded", "false");
      expect(trigger()).not.toHaveAttribute("aria-expanded");
    });

    // #118, #148: the fact's commit is urgent, so an unrelated pending action does not hold it.
    it("a dismissal while an unrelated action is pending: committed closed at once, not expanded", async () => {
      const save = deferred();
      const fact = vi.fn<OpenAction>();
      render(<Harness root={{ openChangeAction: byKind(undefined, fact) }} />);
      act(() => trigger().click());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      // An unrelated async action holds every transition, but not an urgent update.
      act(() => startTransition(() => save.promise));
      act(() => popup().hidePopover());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(fact).toHaveBeenCalledTimes(1);
      expectNotPending(input());
      expect(input()).not.toHaveAttribute("data-open");
      expect(input()).toHaveAttribute("aria-expanded", "false");
      expect(trigger()).not.toHaveAttribute("aria-expanded");
      await act(async () => save.resolve());
      await flushTasks(2);
      expectNotPending(input());
      expect(input()).toHaveAttribute("aria-expanded", "false");
    });

    // #148, combobox.md 5.6
    it("a controlled parent that keeps open={true} re-opens the listbox at once after Escape", async () => {
      const fact = vi.fn<OpenAction>();
      render(<Harness root={{ open: true, openChangeAction: fact }} />);
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      act(() => popup().hidePopover());
      await flushTasks(2);
      expect(fact).toHaveBeenCalledTimes(1);
      expect(isOpen()).toBe(true);
      expectNotPending(input());
    });

    it("a controlled open={true} parent that refuses the close keeps the listbox shown", async () => {
      const close = deferred();
      const openAction = vi.fn<OpenAction>(() => close.promise);
      const hide = spyHide();
      render(<Harness root={{ open: true, openChangeAction: openAction }} />);
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      act(() => trigger().click());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expectPending(trigger());
      // Optimistically closed, but the listbox is still shown: the input's `aria-expanded` is the
      // shown state (#118); the Trigger renders none, the browser exposes it (#121).
      expect(trigger()).not.toHaveAttribute("data-open");
      expect(trigger()).toHaveAttribute("popovertarget", popup().id);
      expect(trigger()).not.toHaveAttribute("aria-expanded");
      expect(input()).toHaveAttribute("aria-expanded", "true");
      await act(async () => close.resolve());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expectNotPending(trigger());
      expect(input()).toHaveAttribute("aria-expanded", "true");
      expect(trigger()).not.toHaveAttribute("aria-expanded");
      expect(hide).not.toHaveBeenCalled();
      expect(openAction.mock.calls.map(([n, d]) => [n, d.reason])).toEqual([[false, "activate"]]);
    });
  });

  // #126
  describe("a press on a foreign invoker of the shown listbox", () => {
    // The Popup's document capture `mousedown` guard: the input keeps focus, so its focusout never
    // pre-empts the click's own toggle and the text is left alone (design 5.4, conventions 3.5).
    // Which buttons are invokers is internal/overlay/invokers.test.ts; the real press is the browser suite.
    it("a popovertarget or commandfor button: prevented while shown, the input keeps focus", async () => {
      const user = setupUser();
      render(<Harness />);
      const foreign = screen.getByTestId("elsewhere");
      foreign.setAttribute("popovertarget", popup().id);
      // Closed: an ordinary press.
      expect(fireEvent.mouseDown(foreign, { button: 0 })).toBe(true);
      await typeText(user, "j");
      expect(isOpen()).toBe(true);
      expect(fireEvent.mouseDown(foreign, { button: 2 })).toBe(true);
      expect(fireEvent.mouseDown(foreign, { button: 0 })).toBe(false);
      foreign.removeAttribute("popovertarget");
      foreign.setAttribute("commandfor", popup().id);
      foreign.setAttribute("command", "hide-popover");
      expect(fireEvent.mouseDown(foreign, { button: 0 })).toBe(false);
      expect(input()).toHaveFocus();
      expect(input().value).toBe("j");
      expect(isOpen()).toBe(true);
      // Closed again (a dismissal: `hidePopover()` in jsdom): the guard is gone.
      act(() => popup().hidePopover());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(fireEvent.mouseDown(foreign, { button: 0 })).toBe(true);
    });

    // HTML's invoker relationship: a submit button with a form owner invokes nothing, so its press
    // is an outside press (#126 review F1).
    it("a submit button in a form naming the popup: focus leaves, a 'dismiss' fact, the text reverts", async () => {
      const openAction = vi.fn<OpenAction>();
      const user = setupUser();
      render(<Harness root={{ openChangeAction: byKind(undefined, openAction) }} />);
      const form = document.createElement("form");
      form.addEventListener("submit", (event) => event.preventDefault());
      const foreign = document.createElement("button");
      foreign.textContent = "Submit";
      foreign.setAttribute("popovertarget", popup().id);
      form.append(foreign);
      document.body.append(form);
      onTestFinished(() => form.remove());
      await typeText(user, "Jamaicax");
      expect(isOpen()).toBe(true);
      openAction.mockClear();
      expect(fireEvent.mouseDown(foreign, { button: 0 })).toBe(true);
      await user.click(foreign);
      await flushTasks(2);
      expect(foreign).toHaveFocus();
      expect(isOpen()).toBe(false);
      expect(input().value).toBe("");
      expect(openAction.mock.calls.map(([n, d]) => [n, d.reason])).toEqual([[false, "dismiss"]]);
    });

    it("unmounting while shown removes the listener", async () => {
      const added: EventListenerOrEventListenerObject[] = [];
      const user = setupUser();
      const { unmount } = render(<Harness />);
      const add = vi.spyOn(document, "addEventListener").mockImplementation(function (
        this: Document,
        ...args: Parameters<Document["addEventListener"]>
      ) {
        if (args[0] === "mousedown" && args[2] === true) added.push(args[1]!);
        return EventTarget.prototype.addEventListener.apply(this, args);
      });
      await typeText(user, "j");
      expect(isOpen()).toBe(true);
      add.mockRestore();
      expect(added).toHaveLength(1);
      const remove = vi.spyOn(document, "removeEventListener");
      unmount();
      expect(remove).toHaveBeenCalledWith("mousedown", added[0], true);
    });
  });

  // #123
  describe("Input press", () => {
    // `source` is no light-dismiss exemption: a primary press on the field while the listbox is
    // shown captures the pointer to the Popup, so the release is not a light dismiss (design 5.4).
    // The real-pointer outcome is in combobox.browser.test.tsx; these rows pin the call.
    const press = (init: PointerEventInit = {}) =>
      act(() => {
        input().dispatchEvent(
          new PointerEvent("pointerdown", {
            bubbles: true,
            cancelable: true,
            composed: true,
            button: 0,
            buttons: 1,
            pointerId: 7,
            pointerType: "mouse",
            isPrimary: true,
            ...init,
          }),
        );
      });
    const spyCapture = () => vi.spyOn(Element.prototype, "setPointerCapture");

    it("while shown: captures the pointer to the Popup once, with the press's pointer id", async () => {
      const openAction = vi.fn<OpenAction>();
      render(<Harness root={{ openChangeAction: openAction }} />);
      act(() => trigger().click());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      openAction.mockClear();
      const capture = spyCapture();
      press();
      expect(capture).toHaveBeenCalledTimes(1);
      expect(capture).toHaveBeenCalledWith(7);
      expect(capture.mock.contexts[0]).toBe(popup());
      expect(capturedPointers.get(7)).toBe(popup());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(openAction).not.toHaveBeenCalled();
    });

    it("a touch press is captured too (capture at pointerdown, not the compat mousedown)", async () => {
      render(<Harness />);
      act(() => trigger().click());
      await flushTasks(2);
      const capture = spyCapture();
      press({ pointerType: "touch", pointerId: 3 });
      expect(capture).toHaveBeenCalledWith(3);
      expect(capture.mock.contexts[0]).toBe(popup());
    });

    it("while closed: nothing is captured", async () => {
      render(<Harness />);
      const capture = spyCapture();
      press();
      expect(isOpen()).toBe(false);
      expect(capture).not.toHaveBeenCalled();
    });

    it("a secondary-button press is not captured (the field's own context menu)", async () => {
      render(<Harness />);
      act(() => trigger().click());
      await flushTasks(2);
      const capture = spyCapture();
      press({ button: 2, buttons: 2 });
      press({ button: 1, buttons: 4 });
      expect(capture).not.toHaveBeenCalled();
    });

    it("disabled while shown: nothing is captured", async () => {
      function Toggle() {
        const [disabled, setDisabled] = useState(false);
        return (
          <>
            <button type="button" data-testid="disable" onClick={() => setDisabled(true)}>
              Disable
            </button>
            <Harness root={{ disabled, open: true }} />
          </>
        );
      }
      render(<Toggle />);
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      act(() => screen.getByTestId("disable").click());
      await flushTasks(2);
      // A controlled open={true} parent keeps it shown; the disabled Root still captures nothing.
      expect(isOpen()).toBe(true);
      expect(input()).toBeDisabled();
      const capture = spyCapture();
      press();
      expect(capture).not.toHaveBeenCalled();
    });

    it("judged on :popover-open: a press during a pending close is still captured", async () => {
      const close = deferred();
      const openAction = vi.fn<OpenAction>(() => close.promise);
      render(<Harness root={{ open: true, openChangeAction: openAction }} />);
      await flushTasks(2);
      act(() => trigger().click());
      await flushTasks(2);
      // Optimistically closed, still shown.
      expect(input()).not.toHaveAttribute("data-open");
      expect(isOpen()).toBe(true);
      const capture = spyCapture();
      press();
      expect(capture).toHaveBeenCalledTimes(1);
      expect(capture.mock.contexts[0]).toBe(popup());
      await act(async () => close.resolve());
    });

    it("a throwing setPointerCapture is swallowed", async () => {
      render(<Harness />);
      act(() => trigger().click());
      await flushTasks(2);
      vi.spyOn(Element.prototype, "setPointerCapture").mockImplementation(() => {
        throw new DOMException("No active pointer", "NotFoundError");
      });
      expect(() => press()).not.toThrow();
      expect(isOpen()).toBe(true);
    });

    it("openOnClick still opens from a press and click while closed", async () => {
      const capture = spyCapture();
      const user = setupUser();
      render(<Harness root={{ openOnClick: true }} />);
      await user.click(input());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(capture).not.toHaveBeenCalled();
    });

    it("onPointerDown is an owned key", () => {
      // @ts-expect-error -- owned key, omitted from ComboboxInputProps
      const props: ComboboxInputProps = { onPointerDown: () => {} };
      expect(props).toBeDefined();
    });

    it("onFocus is an owned key; onFocusCapture passes through", () => {
      // @ts-expect-error -- owned key, omitted from ComboboxInputProps
      const props: ComboboxInputProps = { onFocus: () => {} };
      const capture: ComboboxInputProps = { onFocusCapture: () => {} };
      expect(props).toBeDefined();
      expect(capture).toBeDefined();
    });
  });
});

// #159 (usePopoverPopup, as Popover's): a dismissal whose popup element remounts before its
// `toggle` (a change of `transition`) is replayed a task later and reported.
describe("Combobox: a remount during a hide (#159)", () => {
  it("a dismissal is reported, and the listbox stays closed", async () => {
    const user = setupUser();
    const onFact = vi.fn();
    const { rerender } = render(<Harness root={{ openChangeAction: byKind(undefined, onFact) }} />);
    await user.click(screen.getByTestId("trigger"));
    await flushTasks(2);
    const first = screen.getByTestId("popup");
    expect(first.matches(":popover-open")).toBe(true);
    first.hidePopover();
    rerender(
      <Harness
        root={{ openChangeAction: byKind(undefined, onFact) }}
        popup={{ transition: { default: "none" } }}
      />,
    );
    await flushTasks(2);
    const second = screen.getByTestId("popup");
    expect(second).not.toBe(first);
    expect(onFact).toHaveBeenCalledTimes(1);
    expect(onFact).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "dismiss" }));
    expect(second.matches(":popover-open")).toBe(false);
  });
});

// #200, the consistency alignment (conventions 3.1, 3.6, 4.1, 15; testing.md 10.1 "Draft revert",
// "Disabled submission", "Mode warnings", "Types", "Function props"). The Escape rows with an open
// listbox and inside a Dialog need a close watcher: combobox.browser.test.tsx.
describe("Combobox alignment rows", () => {
  /** A closed listbox (controlled `open={false}`) with the selection Japan and its text. */
  function ClosedHarness(props: {
    root?: Partial<ComboboxRootSingleProps>;
    onText?: TextAction;
    onValue?: ValueAction;
  }) {
    return (
      <Harness
        root={{
          open: false,
          openChangeAction: () => {},
          defaultValue: "jp",
          defaultInputValue: "Japan",
          onInputValueChange: props.onText,
          valueChangeAction: props.onValue,
          ...props.root,
        }}
      />
    );
  }

  describe("Escape with the listbox closed (draft revert)", () => {
    it("reverts edited text to the selection's label, dispatches no value, is consumed", async () => {
      const onText = vi.fn<TextAction>();
      const onValue = vi.fn<ValueAction>();
      render(<ClosedHarness onText={onText} onValue={onValue} />);
      const user = setupUser();
      await user.click(input());
      await user.keyboard("x");
      expect(input().value).toBe("Japanx");
      onText.mockClear();
      const seen: KeyboardEvent[] = [];
      document.addEventListener("keydown", (e) => seen.push(e), { once: true });
      await user.keyboard("{Escape}");
      expect(input().value).toBe("Japan");
      expect(onText).toHaveBeenCalledTimes(1);
      const [next, details] = onText.mock.calls[0]!;
      expect(next).toBe("Japan");
      expect(details.reason).toBe("dismiss");
      expect(details.event?.type).toBe("keydown");
      expect(seen[0]?.defaultPrevented).toBe(true);
      expect(onValue).not.toHaveBeenCalled();
      expect(input()).not.toHaveAttribute("data-empty");
    });

    it('with no selection the text reverts to ""', async () => {
      const onText = vi.fn<TextAction>();
      render(
        <ClosedHarness onText={onText} root={{ defaultValue: null, defaultInputValue: "" }} />,
      );
      const user = setupUser();
      await user.click(input());
      await user.keyboard("ja");
      // The keystroke's open settles first (an open on its way takes the Escape).
      await flushTasks(2);
      await user.keyboard("{Escape}");
      expect(input().value).toBe("");
      expect(onText.mock.lastCall?.[1].reason).toBe("dismiss");
    });

    it("with allowCustomValue the committed custom value is the target", async () => {
      render(
        <ClosedHarness
          root={{ allowCustomValue: true, defaultValue: null, defaultInputValue: "" }}
        />,
      );
      const user = setupUser();
      await user.click(input());
      await user.keyboard("Atlantis{Enter}");
      await flushTasks(2);
      await user.keyboard("x");
      // The keystroke's open settles first (an open on its way takes the Escape).
      await flushTasks(2);
      await user.keyboard("{Escape}");
      expect(input().value).toBe("Atlantis");
    });

    it("text that a blur would leave as it is: the key is untouched", async () => {
      const onText = vi.fn<TextAction>();
      render(<ClosedHarness onText={onText} />);
      const user = setupUser();
      await user.click(input());
      const seen: KeyboardEvent[] = [];
      document.addEventListener("keydown", (e) => seen.push(e), { once: true });
      await user.keyboard("{Escape}");
      expect(seen[0]?.defaultPrevented).toBe(false);
      expect(onText).not.toHaveBeenCalled();
    });

    it("while composing, or already prevented, the key is untouched", async () => {
      render(
        <div onKeyDownCapture={(e) => e.key === "Escape" && e.shiftKey && e.preventDefault()}>
          <ClosedHarness />
        </div>,
      );
      const user = setupUser();
      await user.click(input());
      await user.keyboard("x");
      fireEvent.keyDown(input(), { key: "Escape", isComposing: true });
      expect(input().value).toBe("Japanx");
      fireEvent.keyDown(input(), { key: "Escape", keyCode: 229 });
      expect(input().value).toBe("Japanx");
      fireEvent.keyDown(input(), { key: "Escape", shiftKey: true });
      expect(input().value).toBe("Japanx");
    });

    it("with multiple: leftover search text is cleared and the chips stay", async () => {
      const onText = vi.fn<TextAction>();
      const onValue = vi.fn();
      render(
        <Combobox.Root
          selectionMode="multiple"
          open={false}
          openChangeAction={() => {}}
          defaultValue={["jp"]}
          onInputValueChange={onText}
          valueChangeAction={onValue}
        >
          <Combobox.Label>Country</Combobox.Label>
          <Combobox.Chips data-testid="chips">
            {({ value }) => value.map((v) => <Combobox.Chip key={v} value={v} label={v} />)}
          </Combobox.Chips>
          <Combobox.Input data-testid="input" />
          <Combobox.Popup>
            <Combobox.List />
          </Combobox.Popup>
        </Combobox.Root>,
      );
      const user = setupUser();
      await user.click(input());
      await user.keyboard("fr");
      // The keystroke's open settles first (an open on its way takes the Escape).
      await flushTasks(2);
      await user.keyboard("{Escape}");
      expect(input().value).toBe("");
      expect(onText.mock.lastCall).toEqual(["", expect.objectContaining({ reason: "dismiss" })]);
      expect(onValue).not.toHaveBeenCalled();
      expect(screen.getAllByRole("listitem")).toHaveLength(1);
    });
  });

  it.each(["own", "field"] as const)(
    "disabled submission (%s): the hidden input is disabled and posts nothing; a reset still dispatches",
    async (source) => {
      const onValue = vi.fn<ValueAction>();
      const root = (defaultValue: string | null) => (
        <Combobox.Root
          name="country"
          defaultValue={defaultValue}
          defaultInputValue=""
          disabled={source === "own"}
          valueChangeAction={onValue}
        >
          <Combobox.Label>Country</Combobox.Label>
          <Combobox.Input />
        </Combobox.Root>
      );
      const ui = (defaultValue: string | null) => (
        <form data-testid="form">
          {source === "field" ? (
            <Field.Root name="country" disabled>
              {root(defaultValue)}
            </Field.Root>
          ) : (
            root(defaultValue)
          )}
        </form>
      );
      silenceErrors();
      const { rerender } = render(ui("jp"));
      const form = screen.getByTestId("form") as HTMLFormElement;
      expect(hidden()).toBeDisabled();
      expect([...new FormData(form)]).toEqual([]);
      rerender(ui("fr"));
      await act(async () => form.reset());
      await flushTasks(2);
      expect(onValue.mock.calls.map(([next, d]) => [next, d.reason])).toEqual([["fr", "platform"]]);
      expect([...new FormData(form)]).toEqual([]);
    },
  );

  it("disabled submission with multiple: every hidden input, the unnamed one included, is disabled", () => {
    render(
      <form data-testid="form">
        <Combobox.Root selectionMode="multiple" name="c" defaultValue={["jp", "fr"]} disabled>
          <Combobox.Input aria-label="c" />
        </Combobox.Root>
      </form>,
    );
    const inputs = () => [...document.querySelectorAll<HTMLInputElement>('input[type="hidden"]')];
    expect(inputs()).toHaveLength(2);
    expect(inputs().every((i) => i.disabled)).toBe(true);
    expect([...new FormData(screen.getByTestId("form") as HTMLFormElement)]).toEqual([]);
    render(
      <Combobox.Root selectionMode="multiple" name="e" defaultValue={[]} disabled>
        <Combobox.Input aria-label="e" />
      </Combobox.Root>,
    );
    const unnamed = inputs().filter((i) => i.name === "");
    expect(unnamed).toHaveLength(1);
    expect(unnamed[0]).toBeDisabled();
  });

  it("mode warnings for inputValue: both set warns once; a switch after mount warns once", () => {
    const error = silenceErrors();
    const { rerender } = render(
      <Combobox.Root inputValue="a" defaultInputValue="b">
        <Combobox.Input aria-label="c" />
      </Combobox.Root>,
    );
    rerender(
      <Combobox.Root inputValue="a" defaultInputValue="b">
        <Combobox.Input aria-label="c" />
      </Combobox.Root>,
    );
    const both = error.mock.calls.filter(([m]) =>
      String(m).includes("both `inputValue` and `defaultInputValue`"),
    );
    expect(both).toHaveLength(1);
    expect(String(both[0]?.[0])).toMatch(/^Combobox\.Root: /);
    error.mockClear();
    const switching = (inputValue: string | undefined) => (
      <Combobox.Root inputValue={inputValue} key="s">
        <Combobox.Input aria-label="c" />
      </Combobox.Root>
    );
    const second = render(switching(undefined));
    second.rerender(switching("x"));
    second.rerender(switching(undefined));
    expect(
      error.mock.calls.filter(([m]) => String(m).includes("`inputValue` changed from")),
    ).toHaveLength(1);
  });

  it("the Label carries the Root's data-disabled and data-pending, with the state fields", async () => {
    const d = deferred();
    const labelClass = vi.fn(
      (s: { disabled: boolean; pending: boolean }) =>
        `${s.disabled ? "off" : "on"}${s.pending ? " busy" : ""}`,
    );
    render(
      <Combobox.Root valueChangeAction={() => d.promise}>
        <Combobox.Label data-testid="label" className={labelClass}>
          Country
        </Combobox.Label>
        <Combobox.Input data-testid="input" />
        <Combobox.Popup data-testid="popup">
          <Combobox.List>
            <Options query="" />
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>,
    );
    const label = screen.getByTestId("label");
    expect(label).not.toHaveAttribute("data-pending");
    expect(label).not.toHaveAttribute("data-disabled");
    const user = setupUser();
    await typeText(user, "ja");
    await user.keyboard("{ArrowDown}{Enter}");
    expect(label).toHaveAttribute("data-pending", "");
    expect(label).toHaveClass("on", "busy");
    await act(async () => d.resolve());
    expect(label).not.toHaveAttribute("data-pending");
    render(
      <Combobox.Root disabled>
        <Combobox.Label data-testid="label-off" className={labelClass}>
          Off
        </Combobox.Label>
        <Combobox.Input />
      </Combobox.Root>,
    );
    expect(screen.getByTestId("label-off")).toHaveAttribute("data-disabled", "");
    expect(screen.getByTestId("label-off")).toHaveClass("off");
  });

  it("Input: data-empty and state.empty while nothing is selected; state.required and state.invalid", async () => {
    let seen: ComboboxInputState | undefined;
    render(
      <form>
        <Field.Root name="country" required>
          <Field.Label>Country</Field.Label>
          <Combobox.Root>
            <Combobox.Input
              data-testid="input"
              className={(s: ComboboxInputState) => {
                seen = s;
                return "";
              }}
            />
          </Combobox.Root>
          <Field.Error />
        </Field.Root>
        <button type="submit">Save</button>
      </form>,
    );
    await act(async () => {});
    expect(input()).toHaveAttribute("data-empty", "");
    expect(seen).toMatchObject({ empty: true, required: true, invalid: false });
    await setupUser().click(screen.getByRole("button", { name: "Save" }));
    await act(async () => {});
    expect(input()).toHaveAttribute("data-invalid", "");
    expect(seen?.invalid).toBe(true);
  });

  it("Chips: state.empty equals data-empty", () => {
    let seen: { empty: boolean } | undefined;
    render(
      <Combobox.Root selectionMode="multiple" defaultValue={[]}>
        <Combobox.Label>Country</Combobox.Label>
        <Combobox.Chips
          data-testid="chips"
          className={(s) => {
            seen = s;
            return "";
          }}
        />
        <Combobox.Input />
      </Combobox.Root>,
    );
    expect(screen.getByTestId("chips")).toHaveAttribute("data-empty", "");
    expect(seen?.empty).toBe(true);
  });

  it("types: readOnly is not an Input prop; the multiple value is a readonly string[]", () => {
    // @ts-expect-error The attribute would block typing while the options still change the value.
    const readOnly: ComboboxInputProps = { readOnly: true };
    const list = ["jp", "fr"] as const;
    const multiple: ComboboxRootMultipleProps = {
      selectionMode: "multiple",
      value: list,
      defaultValue: list,
    };
    expectTypeOf<ComboboxRootProps>().toEqualTypeOf<
      ComboboxRootSingleProps | ComboboxRootMultipleProps | ComboboxRootDeprecatedMultipleProps
    >();
    expectTypeOf<ComboboxRootSingleProps>().toMatchTypeOf<ComboboxRootBaseProps>();
    expect([readOnly, multiple]).toHaveLength(2);
  });
});

// Design 8, the Escape row "open requested, not shown": an open on its way is the listbox's as
// if it were shown. The browser rows (the keystroke's own open, a modal Dialog) are in
// combobox.browser.test.tsx.
describe("Combobox: Escape while an open is on its way", () => {
  it("cancels the open by a close request, keeps the text and consumes the key; the next Escape reverts", async () => {
    const opening = deferred();
    const openAction = vi.fn<OpenAction>((next) => (next ? opening.promise : undefined));
    const onText = vi.fn<TextAction>();
    render(
      <Harness
        root={{
          defaultValue: "jp",
          defaultInputValue: "Japan",
          openChangeAction: openAction,
          onInputValueChange: onText,
        }}
      />,
    );
    const user = setupUser();
    await user.click(input());
    await user.keyboard("x");
    expect(openAction).toHaveBeenLastCalledWith(true, expect.anything());
    expect(isOpen()).toBe(false);
    onText.mockClear();
    const seen: KeyboardEvent[] = [];
    document.addEventListener("keydown", (e) => seen.push(e), { once: true });
    await user.keyboard("{Escape}");
    expect(seen[0]?.defaultPrevented).toBe(true);
    expect(input().value).toBe("Japanx");
    expect(onText).not.toHaveBeenCalled();
    // The close waits for the open's call (conventions 2.5).
    expect(openAction).toHaveBeenCalledOnce();
    await act(async () => opening.resolve());
    await flushTasks(2);
    expect(openAction).toHaveBeenCalledTimes(2);
    const [next, details] = openAction.mock.lastCall!;
    expect(next).toBe(false);
    expect(details.reason).toBe("activate");
    expect(details.event?.type).toBe("keydown");
    expect(isOpen()).toBe(false);
    await user.keyboard("{Escape}");
    expect(input().value).toBe("Japan");
    expect(onText.mock.lastCall?.[1].reason).toBe("dismiss");
  });
});

// Design 5.4: with nothing shown there is nothing to hide, but the open must not land behind the
// user. The keystroke's own open, with the real Tab, is in combobox-auto-highlight.browser.test.tsx.
it.each<[string, object]>([
  ["single", {}],
  ["single, no highlight", { autoHighlight: false }],
  ["single, free text", { allowCustomValue: true }],
  ["single, free text, highlight", { allowCustomValue: true, autoHighlight: true }],
  ["tags", { selectionMode: "multiple" }],
  ["tags, free text", { selectionMode: "multiple", allowCustomValue: true }],
  ["tags, no highlight", { selectionMode: "multiple", autoHighlight: false }],
])("Combobox (%s): focus leaving while an open is on its way cancels the open", async (_, root) => {
  const opening = deferred();
  const openAction = vi.fn<OpenAction>((next) => (next ? opening.promise : undefined));
  const onOpen = vi.fn();
  render(<Harness root={{ openChangeAction: byKind(openAction, onOpen), ...root }} />);
  const user = setupUser();
  act(() => input().focus());
  await user.keyboard("ja");
  act(() => screen.getByTestId("next").focus());
  await flushTasks(2);
  await act(async () => opening.resolve());
  await flushTasks(2);
  expect(isOpen()).toBe(false);
  expect(input()).toHaveAttribute("aria-expanded", "false");
  const [next, details] = openAction.mock.lastCall!;
  expect(next).toBe(false);
  expect(details.reason).toBe("activate");
  expect(details.event?.type).toBe("focusout");
  expect(onOpen).not.toHaveBeenCalled();
});
