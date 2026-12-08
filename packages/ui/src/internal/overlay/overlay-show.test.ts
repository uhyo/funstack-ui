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
