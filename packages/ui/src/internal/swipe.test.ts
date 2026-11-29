// The swipe tracker (design/components/drawer.md 4.1, 9) on a plain element, with synthetic
// pointer events: what starts a drag, what drops a press, the release decision and the aborts.
// jsdom's `Event.timeStamp` is `Date.now()`, so fake timers drive the velocity. Real pointer
// input in three engines is drawer.browser.test.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { onCleanup } from "../__tests__/cleanups.js";
import { capturedPointers } from "../__tests__/pointer-capture-shim.js";
import { trackSwipe } from "./swipe.js";
import type { SwipeEnd, SwipeTrackerOptions } from "./swipe.js";

let element: HTMLDivElement;
let inner: HTMLButtonElement;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  element = document.createElement("div");
  inner = document.createElement("button");
  element.append(inner);
  document.body.append(element);
});

afterEach(() => {
  vi.useRealTimers();
  element.remove();
});

interface PointerInit {
  pointerId?: number;
  pointerType?: string;
  isPrimary?: boolean;
  button?: number;
}

function fire(
  type: string,
  target: EventTarget,
  x: number,
  y: number,
  init: PointerInit = {},
): PointerEvent {
  const event = new PointerEvent(type, {
    pointerId: init.pointerId ?? 1,
    pointerType: init.pointerType ?? "mouse",
    isPrimary: init.isPrimary ?? true,
    button: init.button ?? 0,
    clientX: x,
    clientY: y,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  return event;
}

function setup(overrides: Partial<SwipeTrackerOptions> = {}) {
  const calls = {
    start: vi.fn(),
    move: vi.fn<(offset: number, progress: number) => void>(),
    end: vi.fn<(end: SwipeEnd) => void>(),
  };
  const tracker = trackSwipe(element, {
    press: () => "down",
    extent: () => 200,
    start: calls.start,
    move: calls.move,
    end: calls.end,
    ...overrides,
  });
  // Its document listeners would outlive the row.
  onCleanup(() => tracker.dispose());
  return { tracker, ...calls };
}

/** Press at (0, 0) on `inner`, then move down to each y, `step` ms apart. */
function drag(ys: readonly number[], step = 10, init?: PointerInit): void {
  fire("pointerdown", inner, 0, 0, init);
  for (const y of ys) {
    vi.advanceTimersByTime(step);
    fire("pointermove", document, 0, y, init);
  }
}

describe("trackSwipe", () => {
  it("a press alone is only recorded: no capture, no start, the pointerdown is not prevented", () => {
    const { start } = setup();
    const down = fire("pointerdown", inner, 0, 0);
    expect(down.defaultPrevented).toBe(false);
    expect(capturedPointers.size).toBe(0);
    fire("pointermove", document, 0, 5);
    expect(start).not.toHaveBeenCalled();
  });

  it("starts after 6 px toward the edge, captures the pointer on the element and reports offsets", () => {
    const { tracker, start, move } = setup();
    drag([3, 8]);
    expect(start).toHaveBeenCalledTimes(1);
    expect(capturedPointers.get(1)).toBe(element);
    expect(tracker.dragging()).toBe(true);
    expect(move).toHaveBeenLastCalledWith(8, 0.04, expect.any(PointerEvent));
    vi.advanceTimersByTime(10);
    fire("pointermove", document, 0, -30);
    // Never below 0.
    expect(move).toHaveBeenLastCalledWith(0, 0, expect.any(PointerEvent));
  });

  it("a first move across the axis or away from the edge drops the press for good", () => {
    const { start } = setup();
    drag([0, 0]);
    fire("pointermove", document, 10, 0);
    fire("pointermove", document, 10, 60);
    fire("pointermove", document, 10, 100);
    expect(start).not.toHaveBeenCalled();
    fire("pointerup", document, 10, 100);
    fire("pointerdown", inner, 0, 0);
    fire("pointermove", document, 0, -10);
    fire("pointermove", document, 0, 50);
    expect(start).not.toHaveBeenCalled();
  });

  it("ignores a non-primary pointer, another button, and a press the caller rejects", () => {
    const { start } = setup({ press: (event) => (event.target === inner ? "down" : null) });
    drag([20], 10, { isPrimary: false });
    fire("pointerup", document, 0, 20, { isPrimary: false });
    drag([20], 10, { button: 2 });
    fire("pointerup", document, 0, 20, { button: 2 });
    fire("pointerdown", element, 0, 0);
    fire("pointermove", document, 0, 20);
    expect(start).not.toHaveBeenCalled();
  });

  it("a pointerdown prevented after the capture-phase listener (a consumer's opt-out) never starts", () => {
    const { start } = setup();
    inner.addEventListener("pointerdown", (event) => event.preventDefault(), { once: true });
    drag([20]);
    expect(start).not.toHaveBeenCalled();
  });

  it("another element taking the capture never starts; a touch press's implicit capture does not count", () => {
    const { start } = setup();
    fire("pointerdown", inner, 0, 0);
    const other = document.createElement("span");
    element.append(other);
    other.dispatchEvent(new PointerEvent("gotpointercapture", { pointerId: 1, bubbles: true }));
    fire("pointermove", document, 0, 20);
    expect(start).not.toHaveBeenCalled();
    fire("pointerup", document, 0, 20);

    fire("pointerdown", inner, 0, 0, { pointerType: "touch" });
    inner.dispatchEvent(new PointerEvent("gotpointercapture", { pointerId: 1, bubbles: true }));
    fire("pointermove", document, 0, 20, { pointerType: "touch" });
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("a mouse press that made a text selection never starts; a selection it found does not count", () => {
    const { start } = setup();
    const text = document.createElement("p");
    text.textContent = "Some text to select";
    element.append(text);
    const select = () => {
      const range = document.createRange();
      range.setStart(text.firstChild!, 0);
      range.setEnd(text.firstChild!, 4);
      document.getSelection()!.removeAllRanges();
      document.getSelection()!.addRange(range);
    };
    fire("pointerdown", inner, 0, 0);
    select();
    fire("pointermove", document, 0, 20);
    expect(start).not.toHaveBeenCalled();
    fire("pointerup", document, 0, 20);

    // Found at the press and unchanged (a press on a `user-select: none` grabber).
    drag([20]);
    expect(start).toHaveBeenCalledTimes(1);
    document.getSelection()!.removeAllRanges();
  });

  it("dismisses at a quarter of the extent, after a slow drag", () => {
    const { end } = setup();
    drag([10, 30, 50]);
    vi.advanceTimersByTime(200);
    fire("pointerup", document, 0, 50);
    expect(end).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: "dismiss", offset: 50, extent: 200 }),
    );
    expect(end.mock.calls[0]![0].event.type).toBe("pointerup");
  });

  it("returns short of it, and dismisses a short flick", () => {
    const { end } = setup();
    drag([10, 30]);
    vi.advanceTimersByTime(200);
    fire("pointerup", document, 0, 30);
    expect(end).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: "return" }));

    drag([10, 20, 30], 5);
    fire("pointerup", document, 0, 30);
    expect(end).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: "dismiss" }));
  });

  it("returns when the pointer was moving back at the release, however far it went", () => {
    const { end } = setup();
    drag([20, 80, 150, 180]);
    // The velocity is over the last 100 ms: here from the move at 170 to the release at 160.
    vi.advanceTimersByTime(60);
    fire("pointermove", document, 0, 170);
    vi.advanceTimersByTime(50);
    fire("pointerup", document, 0, 160);
    expect(end).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: "return" }));
  });

  it("pointercancel, a lost capture and a second primary press cancel", () => {
    const { end } = setup();
    drag([20]);
    fire("pointercancel", document, 0, 20);
    expect(end).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: "cancel" }));

    drag([20]);
    element.dispatchEvent(new PointerEvent("lostpointercapture", { pointerId: 1 }));
    expect(end).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: "cancel" }));

    drag([20]);
    fire("pointerdown", inner, 0, 0, { pointerId: 2, pointerType: "pen" });
    expect(end).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: "cancel" }));
    expect(end).toHaveBeenCalledTimes(3);
  });

  it("a touch drag survives the implicit capture's loss on the pressed descendant (#232)", () => {
    const { start, move, end } = setup();
    fire("pointerdown", inner, 0, 0, { pointerType: "touch" });
    inner.dispatchEvent(new PointerEvent("gotpointercapture", { pointerId: 1, bubbles: true }));
    fire("pointermove", document, 0, 20, { pointerType: "touch" });
    expect(start).toHaveBeenCalledTimes(1);
    // The drag's capture on the element takes the pointer from `inner`: that loss bubbles.
    inner.dispatchEvent(new PointerEvent("lostpointercapture", { pointerId: 1, bubbles: true }));
    vi.advanceTimersByTime(10);
    fire("pointermove", document, 0, 40, { pointerType: "touch" });
    expect(end).not.toHaveBeenCalled();
    expect(move).toHaveBeenLastCalledWith(40, 0.2, expect.any(PointerEvent));
    // The element's own loss still cancels.
    element.dispatchEvent(new PointerEvent("lostpointercapture", { pointerId: 1, bubbles: true }));
    expect(end).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: "cancel" }));
  });

  describe("native drag (#232)", () => {
    const SVG = "http://www.w3.org/2000/svg";

    /** A link with an `href`, draggable by default (jsdom has no default draggability). */
    function makeLink(): HTMLAnchorElement {
      const link = document.createElement("a");
      link.href = "#x";
      Object.defineProperty(link, "draggable", { value: true });
      inner.append(link);
      return link;
    }

    function dragStart(target: Element): boolean {
      const event = new Event("dragstart", { bubbles: true, cancelable: true });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    }

    /** A click on `target` after the release; whether something swallowed it. */
    function click(target: Element, detail = 1): { prevented: boolean; heard: boolean } {
      let heard = false;
      const listener = () => {
        heard = true;
      };
      target.addEventListener("click", listener);
      const event = new MouseEvent("click", { bubbles: true, cancelable: true, detail });
      target.dispatchEvent(event);
      target.removeEventListener("click", listener);
      return { prevented: event.defaultPrevented, heard };
    }

    it("from a candidate press to its release, default draggability is prevented, an author's is not", () => {
      setup();
      const link = makeLink();
      const author = document.createElement("div");
      author.draggable = true;
      const explicitLink = document.createElement("a");
      explicitLink.href = "#y";
      explicitLink.setAttribute("draggable", "TRUE");
      const autoLink = document.createElement("a");
      autoLink.href = "#z";
      autoLink.setAttribute("draggable", "auto");
      Object.defineProperty(autoLink, "draggable", { value: true });
      const svg = document.createElementNS(SVG, "svg");
      const svgLink = document.createElementNS(SVG, "a");
      svgLink.setAttribute("href", "#s");
      const svgImage = document.createElementNS(SVG, "image");
      const svgPlainLink = document.createElementNS(SVG, "a");
      svg.append(svgLink, svgImage, svgPlainLink);
      inner.append(author, explicitLink, autoLink, svg);
      // No press: untouched.
      expect(dragStart(link)).toBe(false);
      fire("pointerdown", link, 0, 0);
      expect(dragStart(link)).toBe(true);
      expect(dragStart(autoLink)).toBe(true);
      expect(dragStart(svgLink)).toBe(true);
      expect(dragStart(svgImage)).toBe(true);
      expect(dragStart(svgPlainLink)).toBe(false);
      expect(dragStart(author)).toBe(false);
      expect(dragStart(explicitLink)).toBe(false);
      // Still prevented once the press is dropped (a first move across the axis).
      fire("pointermove", document, 20, 0);
      expect(dragStart(link)).toBe(true);
      fire("pointerup", document, 20, 0);
      expect(dragStart(link)).toBe(false);
    });

    it("a press not accepted as a candidate keeps the native drag", () => {
      setup({ press: () => null });
      const link = makeLink();
      fire("pointerdown", link, 0, 0);
      expect(dragStart(link)).toBe(false);
    });

    it("a prevented drag that moved past the slop and did not swipe clicks nothing; a shorter one clicks", () => {
      setup();
      const link = makeLink();
      // Sideways 40 px: dropped, released on the link.
      fire("pointerdown", link, 0, 0);
      dragStart(link);
      fire("pointermove", document, 40, 0);
      fire("pointerup", link, 40, 0);
      expect(click(link)).toEqual({ prevented: true, heard: false });
      // Only that click: the next one goes through.
      expect(click(link)).toEqual({ prevented: false, heard: true });

      // 5 px toward the edge: within the slop, a click.
      fire("pointerdown", link, 0, 0);
      dragStart(link);
      fire("pointermove", document, 0, 5);
      fire("pointerup", link, 0, 5);
      expect(click(link)).toEqual({ prevented: false, heard: true });

      // Moved past the slop, but no `dragstart` was prevented: the platform's click.
      fire("pointerdown", link, 0, 0);
      fire("pointermove", document, 40, 0);
      fire("pointerup", link, 40, 0);
      expect(click(link)).toEqual({ prevented: false, heard: true });

      // A cancelled pointer gets no click to swallow, and leaves nothing behind.
      fire("pointerdown", link, 0, 0);
      dragStart(link);
      fire("pointermove", document, 40, 0);
      fire("pointercancel", document, 40, 0);
      expect(click(link)).toEqual({ prevented: false, heard: true });
    });

    it("a swipe from a link leaves the click alone (it lands on the element under capture)", () => {
      const { end } = setup();
      const link = makeLink();
      fire("pointerdown", link, 0, 0);
      dragStart(link);
      fire("pointermove", document, 0, 20);
      fire("pointerup", document, 0, 20);
      expect(end).toHaveBeenCalledTimes(1);
      expect(click(link)).toEqual({ prevented: false, heard: true });
    });

    it("the click guard lasts one task and lets a keyboard activation through", () => {
      vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
      setup();
      const link = makeLink();
      const other = document.createElement("span");
      inner.append(other);
      // Dragged 40 px across the axis and released off the link: its click goes elsewhere, so
      // nothing consumes the guard.
      fire("pointerdown", link, 0, 0);
      dragStart(link);
      fire("pointermove", document, 40, 0);
      fire("pointerup", other, 40, 0);
      // Within the task: Enter on the link (`detail` 0) is not the pointer's click.
      expect(click(link, 0)).toEqual({ prevented: false, heard: true });
      vi.advanceTimersByTime(0);
      // A task later the guard is gone: even a pointer click goes through.
      expect(click(link)).toEqual({ prevented: false, heard: true });
    });

    it("dispose() removes a pending click guard", () => {
      const { tracker } = setup();
      const link = makeLink();
      fire("pointerdown", link, 0, 0);
      dragStart(link);
      fire("pointermove", document, 40, 0);
      fire("pointerup", link, 40, 0);
      tracker.dispose();
      expect(click(link)).toEqual({ prevented: false, heard: true });
    });
  });

  it("cancel() and dispose() end without calling end and release the capture", () => {
    const { tracker, end, start } = setup();
    drag([20]);
    tracker.cancel();
    expect(tracker.dragging()).toBe(false);
    expect(capturedPointers.size).toBe(0);
    fire("pointerup", document, 0, 20);
    drag([20]);
    tracker.dispose();
    fire("pointerup", document, 0, 20);
    drag([20]);
    expect(end).not.toHaveBeenCalled();
    expect(start).toHaveBeenCalledTimes(2);
  });
});
