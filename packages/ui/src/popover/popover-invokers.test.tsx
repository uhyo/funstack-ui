// Popover tests (jsdom), mapped to design/components/popover.md section 13.2: foreign
// invokers and `interestfor`.
// Split by topic from popover.test.tsx, whose header lists what only the browser tests cover and
// the N/A rows; the harness is src/__tests__/popover-harness.tsx.
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  dispatchInterest,
  dispatchLoseInterest,
  gainInterest,
} from "../__tests__/interest-shim.js";
import { dispatchCommand } from "../__tests__/invoker-shim.js";
import { popoverSource } from "../__tests__/popover-shim.js";
import {
  deferred,
  expectNotPending,
  expectPending,
  renderBoth,
  setupUser,
  flushTasks,
} from "../__tests__/helpers.js";
import {
  Harness,
  trigger,
  popup,
  committedText,
  isOpen,
  openThroughTrigger,
} from "../__tests__/popover-harness.js";
import type { ActionFn } from "../__tests__/popover-harness.js";

describe("Popover", () => {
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
      // A fact although the user acted on a button (conventions 3.9.2).
      expect(fact.mock.calls[0]![1]).toMatchObject({ kind: "fact", reason: "activate" });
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
      expect(fact.mock.calls[0]![1].event!.type).toBe("beforetoggle");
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
      expect(fact.mock.calls[0]![1].event!.type).toBe("beforetoggle");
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
      expect(details.event!.type).toBe("beforetoggle");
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
      // Anchored to the element with interest, as the platform's interest show is (2.9).
      expect(popoverSource(popup())).toBe(foreign);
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
      expectPending(trigger());
      await act(async () => opening.resolve());
      await flushTasks(3);
      expect(action).toHaveBeenCalledTimes(2);
      const [next, details] = action.mock.calls[1]!;
      expect(next).toBe(false);
      expect(details.reason).toBe("dismiss");
      expect(details.event!.type).toBe("loseinterest");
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
      expect(fact.mock.calls[0]![1].event!.type).toBe("beforetoggle");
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
      // Anchored to the element with interest, not centred (2.9).
      expect(popoverSource(popup())).toBe(foreign);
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
});
