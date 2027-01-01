// A popover part's fact is told at its closing `beforetoggle` (#295, conventions 3.9.2.1, 3.9.3,
// 3.9.4; popover.md 2.5, 4.4): synchronously inside the hide, once, with the `toggle` only as the
// fallback; the library leaves the popup alone between the two events, and the end of the hide
// (the `toggle`) releases the content and re-opens a refused fact. The browser rows
// (`fact-order.browser.test.tsx`) cover the order across Roots in real engines.
import { act, render, screen } from "@testing-library/react";
import { Activity, useState } from "react";
import { flushSync } from "react-dom";
import { describe, expect, it, vi } from "vitest";
import { flushTasks, setupUser } from "../../__tests__/helpers.js";
import {
  Harness,
  committedText,
  content,
  isOpen,
  openThroughTrigger,
  popup,
  trigger,
} from "../../__tests__/popover-harness.js";
import type { ActionFn } from "../../__tests__/popover-harness.js";
import { spyHide, spyShow } from "../../__tests__/overlay-helpers.js";
import { Popover } from "../../popover/index.js";
import { byKind } from "../../__tests__/by-kind.js";

const transitions = [
  ["without transition", {}],
  ["with transition", { transition: { default: "none" } }],
] as const;

describe("a popover part's fact at its closing beforetoggle (#295)", () => {
  it("a dismissal is told inside hidePopover(), with the beforetoggle, once", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    render(<Harness mode="uncontrolled" fact={fact} />);
    await openThroughTrigger(user);
    await act(async () => {
      popup().hidePopover();
      // Synchronously, inside the hide: no await in between.
      expect(fact).toHaveBeenCalledTimes(1);
    });
    const details = fact.mock.calls[0]![1];
    expect(fact.mock.calls[0]![0]).toBe(false);
    expect(details.reason).toBe("dismiss");
    expect(details.event!.type).toBe("beforetoggle");
    expect((details.event as ToggleEvent).newState).toBe("closed");
    await flushTasks(2);
    // The `toggle` ends the hide and tells nothing again.
    expect(fact).toHaveBeenCalledTimes(1);
    expect(committedText()).toBe("false");
  });

  it("the fallback: a toggle whose beforetoggle the Popup did not hear tells the fact, with the toggle", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    render(<Harness mode="uncontrolled" fact={fact} />);
    await openThroughTrigger(user);
    // A capturing listener above stops the event before it reaches the popup's own listener.
    const swallow = (event: Event) => {
      if (event.target === popup()) event.stopImmediatePropagation();
    };
    document.addEventListener("beforetoggle", swallow, true);
    try {
      // A sync act: an async one may already run the shim's `toggle` (a timer task).
      act(() => popup().hidePopover());
    } finally {
      document.removeEventListener("beforetoggle", swallow, true);
    }
    expect(fact).not.toHaveBeenCalled();
    await flushTasks(2);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
    expect(fact.mock.calls[0]![1].event!.type).toBe("toggle");
    expect(committedText()).toBe("false");
    expect(content()).toBeNull();
  });

  it("the library's own hide (a part's close) is an echo at both events: no fact", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    const action = vi.fn<ActionFn>();
    render(<Harness mode="uncontrolled" fact={fact} action={action} />);
    await openThroughTrigger(user);
    await user.click(screen.getByTestId("close"));
    await flushTasks(3);
    expect(isOpen()).toBe(false);
    expect(action.mock.calls.map(([n]) => n)).toEqual([true, false]);
    expect(fact).not.toHaveBeenCalled();
  });

  for (const [name, popupProps] of transitions) {
    it(`committed false and no data-open before the toggle; the content stays until it (${name})`, async () => {
      const user = setupUser();
      render(<Harness mode="uncontrolled" popup={popupProps} />);
      await openThroughTrigger(user);
      // Synchronous `act`: the fact's commit lands, the `toggle` (a timer task) does not run.
      act(() => popup().hidePopover());
      expect(committedText()).toBe("false");
      expect(trigger()).not.toHaveAttribute("data-open");
      expect(content()).not.toBeNull();
      await flushTasks(2);
      expect(content()).toBeNull();
    });
  }

  it("a controlled parent that refuses: told at the beforetoggle, shown again at the toggle, quietly", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    render(<Harness mode="controlled" refuseClose fact={fact} />);
    await openThroughTrigger(user);
    const outside = document.createElement("button");
    document.body.append(outside);
    try {
      const show = spyShow();
      act(() => {
        popup().hidePopover();
        expect(fact).toHaveBeenCalledTimes(1);
        // Where the dismissal put focus.
        outside.focus();
      });
      expect(isOpen()).toBe(false);
      expect(show).not.toHaveBeenCalled();
      await flushTasks(2);
      expect(show).toHaveBeenCalledTimes(1);
      expect(isOpen()).toBe(true);
      expect(committedText()).toBe("true");
      expect(content()).not.toBeNull();
      expect(outside).toHaveFocus();
      expect(fact).toHaveBeenCalledTimes(1);
    } finally {
      outside.remove();
    }
  });

  it("a commit in the middle of the hide leaves the popup alone: the toggle still comes, the wait ends, one fact", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    render(<Harness mode="uncontrolled" fact={fact} />);
    await openThroughTrigger(user);
    const element = popup();
    // Added after the library's: the fact's update is queued; flush it while the popup still
    // reads as shown (a browser's microtask checkpoint after the listener does the same).
    const midHide = (event: Event) => {
      if ((event as ToggleEvent).newState === "closed") flushSync(() => {});
    };
    element.addEventListener("beforetoggle", midHide);
    const hide = spyHide();
    try {
      await act(async () => element.hidePopover());
    } finally {
      element.removeEventListener("beforetoggle", midHide);
    }
    // Only the script's own call: the apply effect of the mid-hide commit did not hide again.
    expect(hide).toHaveBeenCalledTimes(1);
    await flushTasks(2);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(false);
    expect(content()).toBeNull();
    // Not stuck waiting: the Trigger opens it again.
    await openThroughTrigger(user);
  });

  it("an echo marker left by a hide no listener heard is dropped by the next show", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    function Boundary() {
      const [visible, setVisible] = useState(true);
      return (
        <>
          <button type="button" data-testid="boundary" onClick={() => setVisible((v) => !v)}>
            Boundary
          </button>
          <Activity mode={visible ? "visible" : "hidden"}>
            <Popover.Root openChangeAction={byKind(undefined, fact)}>
              <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
              <Popover.Popup data-testid="popup" aria-label="Filters">
                <span data-testid="content">content</span>
              </Popover.Popup>
            </Popover.Root>
          </Activity>
        </>
      );
    }
    render(<Boundary />);
    await openThroughTrigger(user);
    // The boundary hides it: the library's step out, its `beforetoggle` heard by no listener.
    await user.click(screen.getByTestId("boundary"));
    await flushTasks(2);
    expect(isOpen()).toBe(false);
    // Revealed: it comes back (a show), which drops that marker at its `beforetoggle`. A
    // dismissal before the show's `toggle` (which would also drop it) is a fact, not the step
    // out's echo.
    act(() => screen.getByTestId("boundary").click());
    expect(isOpen()).toBe(true);
    expect(fact).not.toHaveBeenCalled();
    act(() => popup().hidePopover());
    expect(fact).toHaveBeenCalledTimes(1);
    await flushTasks(2);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
  });

  // #295 review M1: the fact's commit hides an `<Activity>` around the Popup before its `toggle`;
  // the same element attached again ends the hide (told), once, also when a late `toggle` comes.
  describe("an action told a dismissal that hides an Activity around the Popup, before the toggle", () => {
    function Hiding({ fact, reveal }: { fact: ActionFn; reveal: { current: () => void } }) {
      const [visible, setVisible] = useState(true);
      reveal.current = () => setVisible(true);
      return (
        <Activity mode={visible ? "visible" : "hidden"}>
          <Popover.Root
            openChangeAction={byKind(undefined, (open, details) => {
              fact(open, details);
              if (!open) setVisible(false);
            })}
          >
            <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
            <Popover.Popup data-testid="popup" aria-label="Filters">
              <span data-testid="content">content</span>
            </Popover.Popup>
          </Popover.Root>
        </Activity>
      );
    }

    for (const late of [false, true]) {
      it(`the toggle reaches nobody${late ? ", then comes late" : ""}: told once, the hide ends, it opens again`, async () => {
        const user = setupUser();
        const fact = vi.fn<ActionFn>();
        const reveal = { current: () => {} };
        render(<Hiding fact={fact} reveal={reveal} />);
        await openThroughTrigger(user);
        const element = popup();
        // The hide's `toggle` is lost, as in an engine that fires it while the listeners are
        // detached.
        const swallow = (event: Event) => {
          if (event.target === element) event.stopImmediatePropagation();
        };
        document.addEventListener("toggle", swallow, true);
        try {
          act(() => element.hidePopover());
          expect(fact).toHaveBeenCalledTimes(1);
          await flushTasks(2);
        } finally {
          document.removeEventListener("toggle", swallow, true);
        }
        // The reveal attaches the same element; the hide ends a task later.
        act(() => reveal.current());
        await flushTasks(2);
        if (late) {
          const toggle = new Event("toggle");
          Object.assign(toggle, { oldState: "open", newState: "closed" });
          act(() => element.dispatchEvent(toggle));
          await flushTasks(2);
        }
        expect(fact).toHaveBeenCalledTimes(1);
        expect(trigger()).not.toHaveAttribute("data-open");
        await user.click(trigger());
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expect(content()).not.toBeNull();
        expect(fact).toHaveBeenCalledTimes(1);
      });
    }
  });
});
