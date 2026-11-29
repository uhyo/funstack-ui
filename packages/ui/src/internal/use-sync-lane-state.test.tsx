// useSyncLaneState and flushSyncOutsideViewTransition (design/placement.md 13.2 "Write",
// conventions 5.5; #227). Run outside React's act environment, as a native callback in a page
// is: a write must commit in the microtask after it (the sync lane), before any task, without
// `flushSync`; the fresh-mount fallback and the helper flush synchronously unless a view
// transition runs. jsdom has no `activeViewTransition`; the rows that need one define it.
import { render, screen } from "@testing-library/react";
import { useEffect, useLayoutEffect, useState } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { onCleanup } from "../__tests__/cleanups.js";
import { flushSyncOutsideViewTransition } from "./flush-sync.js";
import { useSyncLaneState } from "./use-sync-lane-state.js";
import type { SyncLaneSetter } from "./use-sync-lane-state.js";

type ActGlobal = typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };

let setter: SyncLaneSetter<string>;
let subscribed = false;

function Probe({ onLayout }: { onLayout?: (set: SyncLaneSetter<string>) => void }) {
  const [value, set] = useSyncLaneState("initial");
  setter = set;
  useLayoutEffect(() => onLayout?.(set), [onLayout, set]);
  // Declared after the store's subscription, so it runs after it.
  useEffect(() => {
    subscribed = true;
  }, []);
  return <output data-testid="value">{value}</output>;
}

const value = () => screen.getByTestId("value").textContent;
const task = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Defines `document.activeViewTransition` for the rest of the test. */
function inViewTransition(): void {
  Object.defineProperty(document, "activeViewTransition", {
    configurable: true,
    get: () => ({}),
  });
  onCleanup(() => {
    delete (document as { activeViewTransition?: unknown }).activeViewTransition;
  });
}

beforeEach(() => {
  subscribed = false;
  const global = globalThis as ActGlobal;
  const previous = global.IS_REACT_ACT_ENVIRONMENT;
  global.IS_REACT_ACT_ENVIRONMENT = false;
  onCleanup(() => {
    global.IS_REACT_ACT_ENVIRONMENT = previous;
  });
});

describe("useSyncLaneState", () => {
  it("a write from a native callback commits in a microtask, before the next task", async () => {
    render(<Probe />);
    await task();
    expect(subscribed).toBe(true);
    await new Promise<void>((resolve) => {
      setTimeout(() => {
        setter("next", document);
        // Not flushSync: nothing has rendered yet.
        expect(value()).toBe("initial");
        queueMicrotask(() => {
          // React's microtask was queued first: the commit is in.
          expect(value()).toBe("next");
          resolve();
        });
      });
    });
  });

  // The subscribed path never takes the view-transition guard: neither a flushSync (committed
  // before the call returns) nor a plain update (committed in a later task).
  it("in a view transition, a subscribed write still commits in the microtask after it", async () => {
    inViewTransition();
    render(<Probe />);
    await task();
    expect(subscribed).toBe(true);
    await new Promise<void>((resolve) => {
      setTimeout(() => {
        setter("next", document);
        expect(value()).toBe("initial");
        queueMicrotask(() => {
          expect(value()).toBe("next");
          resolve();
        });
      });
    });
  });

  it("an unchanged value schedules nothing", async () => {
    let renders = 0;
    function Counting() {
      const [current, set] = useSyncLaneState("same");
      setter = set;
      renders++;
      return <output data-testid="value">{current}</output>;
    }
    render(<Counting />);
    await task();
    const before = renders;
    setter("same", document);
    await task();
    expect(renders).toBe(before);
  });

  it("before the subscription: a write in a layout effect still commits before paint", async () => {
    render(<Probe onLayout={(set) => set("from layout")} />);
    // The layout effect's re-render is synchronous in the commit.
    expect(value()).toBe("from layout");
  });

  // A native write before the subscription (the flushSync fallback, and its view-transition
  // guard) needs a transition's passive effects to wait for a paint, which jsdom does not show:
  // use-resolved-placement.browser.test.tsx covers it in the engines.
});

describe("flushSyncOutsideViewTransition", () => {
  let write: (next: string) => void;
  function Plain() {
    const [current, set] = useState("a");
    write = set;
    return <output data-testid="value">{current}</output>;
  }

  it("outside a view transition: flushSync, committed when it returns", async () => {
    render(<Plain />);
    let seen: string | null = null;
    setTimeout(() => {
      flushSyncOutsideViewTransition(() => write("b"), document);
      seen = value();
    });
    await task();
    expect(seen).toBe("b");
  });

  it("in a view transition: the update runs as is, committed later (no flushSync)", async () => {
    inViewTransition();
    render(<Plain />);
    let seen: string | null = null;
    setTimeout(() => {
      flushSyncOutsideViewTransition(() => write("b"), document);
      seen = value();
    });
    await task();
    expect(seen).toBe("a");
    await expect.poll(value).toBe("b");
  });

  it("no document given: the global document decides", async () => {
    inViewTransition();
    render(<Plain />);
    let seen: string | null = null;
    setTimeout(() => {
      flushSyncOutsideViewTransition(() => write("b"), null);
      seen = value();
    });
    await task();
    expect(seen).toBe("a");
    await expect.poll(value).toBe("b");
  });
});
