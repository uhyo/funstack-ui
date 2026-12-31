// Custom browser commands registered in vitest.config.ts (browser tests only).
import { cdp, commands } from "vitest/browser";
import { sleep } from "./browser-helpers.js";

declare module "vitest" {
  interface ProvidedContext {
    /** CI: a row that needs fast real input fails when the engine never delivered it. */
    strictInputTiming: boolean;
  }
}

declare module "vitest/browser" {
  interface BrowserCommands {
    emulateReducedMotion: (reduce: boolean) => Promise<void>;
    key: (action: "down" | "up", key: string) => Promise<void>;
    mouse: (
      action: "move" | "down" | "up" | "click" | "dblclick",
      x: number,
      y: number,
      button?: "left" | "right" | "middle",
      steps?: number,
    ) => Promise<void>;
    mouseFlick: (
      fromX: number,
      fromY: number,
      toX: number,
      toY: number,
      steps: number,
    ) => Promise<void>;
    wheel: (x: number, y: number, deltaX: number, deltaY: number) => Promise<void>;
  }
}

/**
 * Maps a point in this test frame's viewport (client coordinates) to the top-level page's
 * viewport, which Playwright's `page.mouse` uses: the test runs in an iframe, so each frame's
 * offset and scale are applied.
 */
export function toPagePoint(x: number, y: number): { x: number; y: number } {
  let px = x;
  let py = y;
  let win: Window = window;
  while (win.frameElement !== null) {
    const frame = win.frameElement as HTMLElement;
    const box = frame.getBoundingClientRect();
    const scale = (box.width - frame.clientLeft * 2) / win.innerWidth || 1;
    px = box.left + frame.clientLeft + px * scale;
    py = box.top + frame.clientTop + py * scale;
    win = win.parent;
  }
  return { x: px, y: py };
}

/** The key that `holdKey` left down. */
let heldKey: string | null = null;

/** Presses `key` and keeps it down; again, `times` repeats of it (`event.repeat`). */
export async function holdKey(key: string, times = 1): Promise<void> {
  if (heldKey !== null && heldKey !== key) await releaseKey();
  heldKey = key;
  for (let i = 0; i < times; i++) await commands.key("down", key);
}

/** Releases the key that `holdKey` left down, if there is one. */
export async function releaseKey(): Promise<void> {
  if (heldKey === null) return;
  const key = heldKey;
  heldKey = null;
  await commands.key("up", key);
}

type Button = "left" | "right" | "middle";

interface Point {
  readonly x: number;
  readonly y: number;
}

/**
 * The client point of `element` at `at` (relative to its top-left corner), by default its centre,
 * rounded to whole pixels: where the real-mouse rows press.
 */
export function centre(element: Element, at?: Point): Point {
  const r = element.getBoundingClientRect();
  return {
    x: Math.round(r.left + (at?.x ?? r.width / 2)),
    y: Math.round(r.top + (at?.y ?? r.height / 2)),
  };
}

/** Options of `mouse.pressOn`. */
interface PressOptions<T> {
  /** Where to press, relative to the target's top-left corner; its centre by default. */
  readonly at?: Point;
  /** Park the pointer on the point first (and wait 20 ms), so hover rules run before the press. */
  readonly moveFirst?: boolean;
  /** Runs while the button is down (20 ms after the press); `pressOn` returns its result. */
  readonly atPress?: () => T;
}

/**
 * A real press and release on `target` with real timing: down, 20 ms, `atPress`, up, 20 ms. A row
 * failing in `atPress` leaves the button down for vitest.browser.setup.ts to release.
 */
async function pressOn<T = void>(target: Element, options: PressOptions<T> = {}): Promise<T> {
  const { x, y } = centre(target, options.at);
  if (options.moveFirst) {
    await mouse.move(x, y);
    await sleep(20);
  }
  await mouse.down(x, y);
  await sleep(20);
  const atPress = options.atPress?.() as T;
  await mouse.up(x, y);
  await sleep(20);
  return atPress;
}

/**
 * Resolves once `type` reached this window (capture phase) and the rest of that input task ran
 * (one macrotask later: `mousedown` / `contextmenu` follow `pointerdown`, `click` / `auxclick`
 * follow `pointerup`, in the same task). The command's reply can arrive before the page handled
 * the input, so a caller inside `act` awaits this to keep the handlers' updates in its scope.
 * The fallback only bounds a press that produced no event (a release with no button down).
 */
function inputHandled(type: string): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      window.removeEventListener(type, done, true);
      clearTimeout(fallback);
      setTimeout(resolve, 0);
    };
    const fallback = setTimeout(done, 5000);
    window.addEventListener(type, done, true);
  });
}

/**
 * Resolves once a `pointermove` at client point (x, y) of this frame (within 1 px) reached this
 * window and its task ran, or after `timeout` ms when none comes (a move the engine turned into a
 * scroll, or one that moved nothing). Chromium delivers touch moves aligned to animation frames,
 * so the CDP reply can come before the page saw the move; on a loaded main thread the frame, and
 * the move with it, is late (the #232 Drawer row then read the offset of the move before).
 */
function pointerMovedTo(x: number, y: number, timeout = 1000): Promise<void> {
  return new Promise((resolve) => {
    const finish = () => {
      window.removeEventListener("pointermove", onMove, true);
      clearTimeout(fallback);
      setTimeout(resolve, 0);
    };
    const onMove = (event: PointerEvent) => {
      if (Math.abs(event.clientX - x) <= 1 && Math.abs(event.clientY - y) <= 1) finish();
    };
    const fallback = setTimeout(finish, timeout);
    window.addEventListener("pointermove", onMove, true);
  });
}

/** Buttons `mouse.down` pressed and no `mouse.up` released yet. */
const held = new Set<Button>();

/**
 * Real mouse input at client coordinates of this frame (see `toPagePoint`). `down`, `up`,
 * `click` and `dblclick` resolve after the page handled the input (`inputHandled`).
 */
export const mouse = {
  /**
   * Releases every button a row left down (an afterEach: in Firefox the files share one mouse,
   * #62, so a row failing between `down` and `up` would cascade). Bounded: no event wait.
   */
  releaseHeld: async () => {
    for (const button of [...held]) {
      held.delete(button);
      await commands.mouse("up", 1, 1, button);
    }
  },
  move: (x: number, y: number) => {
    const p = toPagePoint(x, y);
    return commands.mouse("move", p.x, p.y);
  },
  /** Moves to (x, y) and presses `button`. */
  down: async (x: number, y: number, button: Button = "left") => {
    const p = toPagePoint(x, y);
    const handled = inputHandled("pointerdown");
    held.add(button);
    await commands.mouse("down", p.x, p.y, button);
    await handled;
  },
  /**
   * Moves to (x, y) and releases `button`; with `steps`, moves there through that many moves
   * (about one per frame) and releases right after the last one, in one command (a flick).
   */
  up: async (x: number, y: number, button: Button = "left", steps?: number) => {
    const p = toPagePoint(x, y);
    const handled = inputHandled("pointerup");
    held.delete(button);
    await commands.mouse("up", p.x, p.y, button, steps);
    await handled;
  },
  click: async (x: number, y: number, button: Button = "left") => {
    const p = toPagePoint(x, y);
    const handled = inputHandled("pointerup");
    await commands.mouse("click", p.x, p.y, button);
    await handled;
  },
  pressOn,
  /**
   * A press at `from`, `steps` moves to `to` and the release, in one command (no pause between
   * them: a flick); resolves after the `pointerup` was handled.
   */
  flick: async (from: Point, to: Point, steps: number) => {
    const a = toPagePoint(from.x, from.y);
    const b = toPagePoint(to.x, to.y);
    const handled = inputHandled("pointerup");
    await commands.mouseFlick(a.x, a.y, b.x, b.y, steps);
    await handled;
  },
  /** Two presses and releases, the second with `detail === 2`; resolves after the `dblclick`. */
  dblclick: async (x: number, y: number, button: Button = "left") => {
    const p = toPagePoint(x, y);
    const handled = inputHandled("dblclick");
    await commands.mouse("dblclick", p.x, p.y, button);
    await handled;
  },
};

type TouchPhase = "touchStart" | "touchMove" | "touchEnd";

/** A `touch.start` with no `touch.end` yet. */
let touching = false;

function dispatchTouch(phase: TouchPhase, x: number, y: number): Promise<unknown> {
  const p = toPagePoint(x, y);
  return cdp().send("Input.dispatchTouchEvent", {
    type: phase,
    touchPoints: phase === "touchEnd" ? [] : [{ x: p.x, y: p.y, id: 1 }],
  });
}

/**
 * Real touch input, one finger, at client coordinates of this frame (see `toPagePoint`), through
 * CDP's `Input.dispatchTouchEvent`: **Chromium only** (Playwright has no touch drag, and the
 * other engines no protocol for one; branch on `browserName`). The engine turns it into Pointer
 * Events with `pointerType: "touch"`, implicit pointer capture included. `start`, `move` and
 * `end` resolve after the page handled their `pointerdown`, `pointermove` and `pointerup`.
 */
export const touch = {
  start: async (x: number, y: number) => {
    const handled = inputHandled("pointerdown");
    touching = true;
    await dispatchTouch("touchStart", x, y);
    await handled;
  },
  /** Moves the finger; resolves after the page handled the `pointermove` there. */
  move: async (x: number, y: number) => {
    const moved = pointerMovedTo(x, y);
    await dispatchTouch("touchMove", x, y);
    await moved;
  },
  /**
   * Moves the finger far enough for the engine to take the touch over as a pan: resolves after
   * the page handled the `pointercancel` (no `pointermove` reaches it). Follow with `lift`.
   */
  pan: async (x: number, y: number) => {
    const cancelled = inputHandled("pointercancel");
    await dispatchTouch("touchMove", x, y);
    await cancelled;
  },
  /** Lifts the finger after a `pan` (no `pointerup` reaches the page then); no event wait. */
  lift: async () => {
    touching = false;
    await dispatchTouch("touchEnd", 0, 0);
  },
  /** Lifts the finger (where the last move left it). */
  end: async () => {
    const handled = inputHandled("pointerup");
    touching = false;
    await dispatchTouch("touchEnd", 0, 0);
    await handled;
  },
  /**
   * Lifts a finger a row left down (an afterEach, so a failing row does not turn the next row's
   * touch into a second finger). Bounded: no event wait.
   */
  releaseHeld: async () => {
    if (!touching) return;
    touching = false;
    await dispatchTouch("touchEnd", 0, 0);
  },
};

/**
 * A real wheel turn at client coordinates of this frame (see `toPagePoint`). Resolves once the
 * `wheel` event reached this window and its task ran; the scroll it causes may come later.
 */
export async function wheel(x: number, y: number, deltaX: number, deltaY: number): Promise<void> {
  const p = toPagePoint(x, y);
  const handled = inputHandled("wheel");
  await commands.wheel(p.x, p.y, deltaX, deltaY);
  await handled;
}

/** Runs `body` with `prefers-reduced-motion: reduce` emulated, and restores it afterwards. */
export async function withReducedMotion(body: () => Promise<void>): Promise<void> {
  await commands.emulateReducedMotion(true);
  try {
    await body();
  } finally {
    await commands.emulateReducedMotion(false);
  }
}
