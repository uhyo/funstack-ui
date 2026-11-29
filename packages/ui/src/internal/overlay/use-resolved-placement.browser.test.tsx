// The resolved-placement write's timing in a real engine (design/placement.md 13.2, "Write";
// #227). The write is not a `flushSync`: it renders in the sync lane, in the microtask after the
// observer callback, so the frame that first shows the popup paints the resolved `data-side`, and
// a view transition that is preparing is never skipped. The probe wraps `ResizeObserver` so a
// microtask queued right after each callback (behind React's) reads the attribute the coming
// paint shows. Runs in Chromium, Firefox and WebKit (every engine has same-document view
// transitions and `document.activeViewTransition`).
import { render } from "@testing-library/react";
import { startTransition, useState, useLayoutEffect, ViewTransition } from "react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  leaveActEnvironment,
  onCleanup,
  spyViewTransitions,
} from "../../__tests__/browser-helpers.js";
import { useResolvedPlacement } from "./use-resolved-placement.js";

const css = `
  [data-testid="anchor"] { anchor-name: --probe; width: 80px; height: 20px; margin: 40px; }
  [data-testid="popup"] { position-anchor: --probe; margin: 0; inset: auto; width: 60px; height: 20px; }
  ::view-transition-old(*), ::view-transition-new(*) { animation-duration: 60ms; }
`;

/** A logical side: the resolved physical side never equals it, so every show is a write. */
function Probe() {
  const { side, ref } = useResolvedPlacement({ side: "inline-end", align: "center" });
  return (
    <>
      <div data-testid="anchor" />
      <div
        data-testid="popup"
        popover="manual"
        ref={ref}
        data-side={side ?? undefined}
        style={{ positionArea: "inline-end" }}
      />
    </>
  );
}

const popup = () => document.querySelector<HTMLElement>("[data-testid=popup]");

/**
 * Shows the popup in a layout effect that runs after the hook's (a parent's layout effects run
 * after its children's): the hook's own mount read finds it hidden, and the observer is the first
 * to see it shown, before the hook's store is subscribed (a transition's passive effects run
 * after a paint).
 */
function ShowOnMount({ children }: { children: ReactNode }) {
  useLayoutEffect(() => {
    popup()!.showPopover();
  }, []);
  return children;
}

let mount: () => void;

/** Mounts the shown popup in a transition (`mount()`), inside a `<ViewTransition>` if asked. */
function Host({ viewTransition = false }: { viewTransition?: boolean }) {
  const [shown, setShown] = useState(false);
  mount = () => startTransition(() => setShown(true));
  if (!shown) return null;
  const content = (
    <ShowOnMount>
      <Probe />
    </ShowOnMount>
  );
  // Mounted with the content: an enter, which starts a view transition.
  return viewTransition ? <ViewTransition default="probe">{content}</ViewTransition> : content;
}

/**
 * Records each read of `document.activeViewTransition` (the fallback's guard, `flush-sync.ts`)
 * as whether a view transition was active, so a row can tell which branch ran.
 */
function watchGuard(): boolean[] {
  const reads: boolean[] = [];
  const real = Object.getOwnPropertyDescriptor(Document.prototype, "activeViewTransition")!.get!;
  Object.defineProperty(document, "activeViewTransition", {
    configurable: true,
    get() {
      const value: unknown = real.call(document);
      reads.push(value != null);
      return value;
    },
  });
  onCleanup(() => {
    delete (document as { activeViewTransition?: unknown }).activeViewTransition;
  });
  return reads;
}

/** What a paint right after each `ResizeObserver` callback shows, while the popup is open. */
let painted: (string | null)[];
let warnings: () => string[];

beforeEach(() => {
  painted = [];
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);
  const Original = window.ResizeObserver;
  class Wrapped extends Original {
    constructor(callback: ResizeObserverCallback) {
      super((entries, observer) => {
        callback(entries, observer);
        queueMicrotask(() => {
          const element = popup();
          if (element?.matches(":popover-open")) painted.push(element.getAttribute("data-side"));
        });
      });
    }
  }
  window.ResizeObserver = Wrapped;
  const warn = vi.spyOn(console, "warn");
  warnings = () =>
    warn.mock.calls.map(([message]) => String(message)).filter((m) => m.includes("flushSync"));
  onCleanup(() => {
    warn.mockRestore();
    window.ResizeObserver = Original;
    style.remove();
  });
  leaveActEnvironment();
});

describe("useResolvedPlacement write timing (browser)", () => {
  it("a show of a mounted popup: the first frame carries the resolved side", async () => {
    render(<Probe />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    popup()!.showPopover();
    await expect.poll(() => painted.length).toBeGreaterThan(0);
    expect(painted[0]).toBe("right");
    expect(popup()!.getAttribute("data-side")).toBe("right");
    // Hidden, and its box gone: back to the request.
    popup()!.hidePopover();
    await expect.poll(() => popup()!.getAttribute("data-side")).toBe("inline-end");
    expect(warnings()).toEqual([]);
  });

  it("mounted and shown in one transition commit: the first frame carries the resolved side", async () => {
    const guard = watchGuard();
    render(<Host />);
    mount();
    await expect.poll(() => painted.length).toBeGreaterThan(0);
    expect(painted[0]).toBe("right");
    // The fallback ran outside a view transition: its flushSync branch.
    expect(guard).toContain(false);
    expect(warnings()).toEqual([]);
  });

  it("mounted and shown inside a view transition: the transition runs, the side lands", async () => {
    const guard = watchGuard();
    const vt = spyViewTransitions();
    render(<Host viewTransition />);
    mount();
    await expect.poll(() => vt.calls()).toBe(1);
    // `ready` rejects when React skips the transition (a flushSync while it prepares).
    await expect(vt.transitions[0]!.ready).resolves.toBeUndefined();
    await vt.transitions[0]!.finished;
    await expect.poll(() => popup()?.getAttribute("data-side")).toBe("right");
    // The fallback ran while the transition was active: its plain-update branch, no flushSync.
    expect(guard).toContain(true);
    expect(warnings()).toEqual([]);
  });
});
