import { describe, expect, it, vi } from "vitest";
import { createPopupFlags, showWithFocus } from "./overlay-show.js";

describe("createPopupFlags", () => {
  it("starts clear", () => {
    const flags = createPopupFlags();
    expect(flags.awaitingClose()).toBe(false);
    expect(flags.takeLibraryClose()).toBe(false);
    expect(flags.takeQuiet()).toBe(false);
  });

  it("awaitingClose follows beginClose / endClose", () => {
    const flags = createPopupFlags();
    flags.beginClose();
    expect(flags.awaitingClose()).toBe(true);
    // Reading does not clear it.
    expect(flags.awaitingClose()).toBe(true);
    flags.endClose();
    expect(flags.awaitingClose()).toBe(false);
  });

  it("the library echo is consumed by the first take", () => {
    const flags = createPopupFlags();
    flags.markLibraryClose();
    expect(flags.takeLibraryClose()).toBe(true);
    expect(flags.takeLibraryClose()).toBe(false);
  });

  // #295, conventions 3.9.2.1: a popover part's closing `beforetoggle` takes the echo into a
  // record of that hide, which its `toggle` reads.
  it("noteBefore moves the echo into the hide's record; takeBefore reads it once", () => {
    const flags = createPopupFlags();
    expect(flags.takeBefore()).toBeUndefined();
    flags.markLibraryClose();
    expect(flags.noteBefore()).toBe(true);
    expect(flags.takeLibraryClose()).toBe(false);
    expect(flags.takeBefore()).toEqual({ echo: true });
    expect(flags.takeBefore()).toBeUndefined();
    expect(flags.noteBefore()).toBe(false);
    expect(flags.takeBefore()).toEqual({ echo: false });
  });

  it("a remount after a heard fact's beforetoggle replays it as told; after an echo's, none (#159, #295)", () => {
    vi.useFakeTimers();
    try {
      const replay = vi.fn();
      const told = createPopupFlags();
      const first = document.createElement("div");
      told.attach(first, replay);
      told.noteBefore();
      told.beginClose();
      told.attach(document.createElement("div"), replay);
      expect(told.takeBefore()).toBeUndefined();
      vi.runAllTimers();
      expect(replay).toHaveBeenCalledExactlyOnceWith(first, true);
      replay.mockClear();
      const echo = createPopupFlags();
      echo.attach(first, replay);
      echo.markLibraryClose();
      echo.noteBefore();
      echo.beginClose();
      echo.attach(document.createElement("div"), replay);
      vi.runAllTimers();
      expect(replay).not.toHaveBeenCalled();
      expect(echo.awaitingClose()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("the refused fact is consumed by the next show, or cleared once adopted", () => {
    const flags = createPopupFlags();
    flags.markQuiet();
    expect(flags.takeQuiet()).toBe(true);
    expect(flags.takeQuiet()).toBe(false);

    flags.markQuiet();
    flags.clearQuiet();
    expect(flags.takeQuiet()).toBe(false);
  });

  it("a different element ends a library close and drops the echo; the same one keeps them (#159)", () => {
    const flags = createPopupFlags();
    const replay = vi.fn();
    const first = document.createElement("dialog");
    flags.attach(first, replay);
    flags.beginClose();
    flags.markLibraryClose();
    flags.markQuiet();
    // Re-attached: its event still comes.
    flags.attach(first, replay);
    expect(flags.awaitingClose()).toBe(true);
    // A new element: the old one's event never comes, and an echo has nothing to report.
    flags.attach(document.createElement("dialog"), replay);
    expect(flags.awaitingClose()).toBe(false);
    expect(flags.takeLibraryClose()).toBe(false);
    expect(replay).not.toHaveBeenCalled();
    // The refused fact is about state, not the element.
    expect(flags.takeQuiet()).toBe(true);
  });

  it("a different element during a fact's close queues one replay a task later; the wait stays until then (#159)", () => {
    vi.useFakeTimers();
    try {
      const flags = createPopupFlags();
      const replay = vi.fn(() => flags.endClose());
      const first = document.createElement("div");
      flags.attach(first, replay);
      flags.beginClose();
      flags.attach(document.createElement("div"), replay);
      // A second remount before the replay queues no second one.
      flags.attach(document.createElement("div"), replay);
      expect(flags.awaitingClose()).toBe(true);
      expect(replay).not.toHaveBeenCalled();
      vi.runAllTimers();
      expect(replay).toHaveBeenCalledTimes(1);
      // No `beforetoggle` heard (`noteBefore`): the replay tells the fact.
      expect(replay).toHaveBeenCalledWith(first, false);
      expect(flags.awaitingClose()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  describe("watchClose: the end of a hide that gets no toggle (conventions 3.9.2.1, #308)", () => {
    function setup(hidden = true) {
      vi.useFakeTimers();
      const flags = createPopupFlags();
      const element = document.createElement("div");
      const end = vi.fn<(element: Element, told: boolean, echo: boolean) => void>();
      const state = { hidden };
      const ended = { hidden: () => state.hidden, end };
      flags.attach(element, () => {});
      // What the closing `beforetoggle` listener does.
      const before = () => {
        const echo = flags.noteBefore();
        flags.beginClose();
        flags.watchClose(ended);
        return echo;
      };
      return { flags, element, end, ended, state, before };
    }

    it("a fact told at its beforetoggle: ended two timer tasks later as told, the wait cleared, marked replayed", () => {
      try {
        const { flags, element, end, before } = setup();
        expect(before()).toBe(false);
        vi.advanceTimersToNextTimer();
        // One timer task: not yet (the real `toggle` usually comes in between).
        expect(end).not.toHaveBeenCalled();
        expect(flags.awaitingClose()).toBe(true);
        vi.advanceTimersToNextTimer();
        expect(end).toHaveBeenCalledExactlyOnceWith(element, true, false);
        expect(flags.awaitingClose()).toBe(false);
        // A late `toggle` reads the mark once and finds no record of the hide.
        expect(flags.takeBefore()).toBeUndefined();
        expect(flags.takeReplayed()).toBe(true);
        expect(flags.takeReplayed()).toBe(false);
      } finally {
        vi.useRealTimers();
      }
    });

    it("the library's own hide: ended as an echo; an unheard one too, from the marker", () => {
      try {
        const { flags, element, end, ended, before } = setup();
        flags.markLibraryClose();
        expect(before()).toBe(true);
        vi.runAllTimers();
        expect(end).toHaveBeenLastCalledWith(element, true, true);
        // A hide whose `beforetoggle` record is gone (`takeBefore`), the marker still set.
        flags.markLibraryClose();
        flags.beginClose();
        flags.watchClose(ended);
        vi.runAllTimers();
        expect(end).toHaveBeenLastCalledWith(element, false, true);
        expect(flags.takeLibraryClose()).toBe(false);
      } finally {
        vi.useRealTimers();
      }
    });

    it("nothing when the toggle came first, another hide began, the element changed, a replay is queued, or the popup is shown", () => {
      try {
        const { flags, end, before } = setup();
        // The `toggle` came between the timers.
        before();
        vi.advanceTimersToNextTimer();
        flags.endClose();
        flags.takeBefore();
        vi.runAllTimers();
        expect(end).not.toHaveBeenCalled();
        // Another hide began before the timers: it waits for its own `toggle` (its own check
        // ends it two tasks after its `beforetoggle`).
        before();
        flags.endClose();
        flags.beginClose();
        vi.runAllTimers();
        expect(end).not.toHaveBeenCalled();
        expect(flags.awaitingClose()).toBe(true);
        flags.endClose();

        // The element was replaced (a remount mid-hide): its own replay tells the fact.
        const replaced = setup();
        replaced.before();
        const replay = vi.fn();
        replaced.flags.attach(document.createElement("div"), replay);
        vi.runAllTimers();
        expect(replaced.end).not.toHaveBeenCalled();
        expect(replay).toHaveBeenCalledTimes(1);

        // The popup is shown again.
        const shown = setup(false);
        shown.before();
        vi.runAllTimers();
        expect(shown.end).not.toHaveBeenCalled();
        expect(shown.flags.awaitingClose()).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });

    it("the same element attached again mid-hide (an <Activity> reveal) is ended by the check, once", () => {
      try {
        const { flags, element, end, before } = setup();
        before();
        flags.attach(element, () => {});
        vi.runAllTimers();
        expect(end).toHaveBeenCalledExactlyOnceWith(element, true, false);
      } finally {
        vi.useRealTimers();
      }
    });

    it("nothing before an element is attached", () => {
      try {
        vi.useFakeTimers();
        const flags = createPopupFlags();
        const end = vi.fn();
        flags.beginClose();
        flags.watchClose({ hidden: () => true, end });
        vi.runAllTimers();
        expect(end).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });

    it("the next beginClose clears the replayed mark", () => {
      try {
        const { flags, before } = setup();
        before();
        vi.runAllTimers();
        flags.beginClose();
        expect(flags.takeReplayed()).toBe(false);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  it("keeps each instance's flags apart", () => {
    const a = createPopupFlags();
    const b = createPopupFlags();
    a.beginClose();
    a.markLibraryClose();
    a.markQuiet();
    expect(b.awaitingClose()).toBe(false);
    expect(b.takeLibraryClose()).toBe(false);
    expect(b.takeQuiet()).toBe(false);
  });
});

describe("showWithFocus", () => {
  function setup() {
    const popup = document.createElement("div");
    const target = document.createElement("button");
    popup.append(target);
    document.body.append(popup);
    return { popup, target };
  }

  it("writes autofocus on the target during the show only", () => {
    const { popup, target } = setup();
    let during: boolean | undefined;
    let inertDuring: boolean | undefined;
    showWithFocus(popup, {
      quiet: false,
      autofocus: target,
      show: () => {
        during = target.hasAttribute("autofocus");
        inertDuring = popup.hasAttribute("inert");
      },
    });
    expect(during).toBe(true);
    expect(inertDuring).toBe(false);
    expect(target.hasAttribute("autofocus")).toBe(false);
  });

  it("keeps a consumer's own autofocus", () => {
    const { popup, target } = setup();
    target.setAttribute("autofocus", "");
    showWithFocus(popup, { quiet: false, autofocus: target, show: () => {} });
    expect(target.hasAttribute("autofocus")).toBe(true);
  });

  it("makes a refused re-open inert during the show only", () => {
    const { popup } = setup();
    let during: boolean | undefined;
    showWithFocus(popup, {
      quiet: true,
      autofocus: null,
      show: () => {
        during = popup.hasAttribute("inert");
      },
    });
    expect(during).toBe(true);
    expect(popup.hasAttribute("inert")).toBe(false);
  });

  it("leaves a consumer's own inert alone", () => {
    const { popup } = setup();
    popup.setAttribute("inert", "");
    showWithFocus(popup, { quiet: true, autofocus: null, show: () => {} });
    expect(popup.hasAttribute("inert")).toBe(true);
  });

  it("undoes both attributes when the show throws", () => {
    const { popup, target } = setup();
    expect(() =>
      showWithFocus(popup, {
        quiet: true,
        autofocus: target,
        show: () => {
          throw new Error("show failed");
        },
      }),
    ).toThrow("show failed");
    expect(popup.hasAttribute("inert")).toBe(false);
    expect(target.hasAttribute("autofocus")).toBe(false);
  });

  it("a show that moves no focus puts back focus a blurring show took away (#259, Chromium's show() of an inert dialog)", () => {
    const { popup } = setup();
    const outside = document.createElement("input");
    document.body.append(outside);
    outside.focus();
    const focusOptions: (FocusOptions | undefined)[] = [];
    const focus = outside.focus.bind(outside);
    outside.focus = (options) => {
      focusOptions.push(options);
      focus(options);
    };
    // What Chromium does: the dialog focusing steps find nothing focusable and blur.
    showWithFocus(popup, { quiet: true, autofocus: null, show: () => outside.blur() });
    expect(document.activeElement).toBe(outside);
    expect(focusOptions).toEqual([{ preventScroll: true }]);
    // A show with focus (not refused) leaves focus to the platform.
    showWithFocus(popup, { quiet: false, autofocus: null, show: () => outside.blur() });
    expect(document.activeElement).toBe(document.body);
    outside.remove();
    popup.remove();
  });
});
