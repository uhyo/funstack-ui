// Conventions 5.1 "A closed Popup mounts in two steps" and testing.md 10.1 (#257): a closed overlay
// Popup with `transition` that a transition, the first reveal of a Suspense boundary or a
// suspending navigation places starts no document view transition; what still starts one is
// pinned. Every row renders into a root made with `createRoot` and runs outside React's act
// environment: under Testing Library's `render` a Suspense retry is not a retry-lane commit and the
// reveal rows would pass with any code (memo/architect/257-notes.md, "A harness trap").
import { screen } from "@testing-library/react";
import { addTransitionType, startTransition, Suspense, use, useState, ViewTransition } from "react";
import type { ReactNode, ViewTransitionClass } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { centre, mouse } from "../../__tests__/browser-commands.js";
import { browserName } from "../../__tests__/engine.js";
import {
  addStyle,
  imageGenerated,
  leaveActEnvironment,
  onCleanup,
  quietPeriod,
  sleep,
  spyViewTransitions,
  viewTransitionFinished,
} from "../../__tests__/browser-helpers.js";
import { TWO_STEP_POPUPS } from "../../__tests__/two-step-popups.js";
import type { TwoStepPopupProps } from "../../__tests__/two-step-popups.js";
import { AlertDialog } from "../../alert-dialog/index.js";
import { Dialog } from "../../dialog/index.js";
import { Menu } from "../../menu/index.js";
import { Popover } from "../../popover/index.js";

type Part = (props: TwoStepPopupProps) => ReactNode;

const popup = () => screen.queryByTestId("popup");
const isShown = (element: HTMLElement) =>
  element.hasAttribute("popover")
    ? element.matches(":popover-open")
    : (element as HTMLDialogElement).open;

/** A `createRoot` root in a fresh container, unmounted after the test; act environment left. */
function mountRoot(): Root {
  return mountRootIn().root;
}

function mountRootIn(): { readonly root: Root; readonly container: HTMLElement } {
  leaveActEnvironment();
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  onCleanup(() => {
    root.unmount();
    container.remove();
  });
  return { root, container };
}

/** Reads a promise with `use` (the data of a page or a table). */
function Data({ promise, children }: { promise: Promise<void>; children: ReactNode }) {
  use(promise);
  return children;
}

/** Shows its children from a transition; no DOM element of its own. */
let show: () => void = () => {};
function Later({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(false);
  show = () => startTransition(() => setShown(true));
  return (
    <>
      <span data-testid="ready" />
      {shown && children}
    </>
  );
}

type Scene = "transition" | "first reveal" | "suspending navigation";
const SCENES: readonly Scene[] = ["transition", "first reveal", "suspending navigation"];

/**
 * Places `ui` the way `scene` says, waits for the popup element and whatever view transition the
 * placement started, and returns how many view transitions started.
 */
async function countPlacement(scene: Scene, ui: ReactNode): Promise<number> {
  const root = mountRoot();
  const vt = spyViewTransitions();
  try {
    if (scene === "transition") {
      root.render(<Later>{ui}</Later>);
      await expect.poll(() => screen.queryByTestId("ready")).not.toBeNull();
      show();
    } else {
      const promise = sleep(50);
      const page = (
        <Suspense fallback={<i data-testid="fallback">loading</i>}>
          <Data promise={promise}>{ui}</Data>
        </Suspense>
      );
      if (scene === "first reveal") {
        root.render(page);
      } else {
        root.render(<Later>{page}</Later>);
        await expect.poll(() => screen.queryByTestId("ready")).not.toBeNull();
        show();
      }
    }
    await expect.poll(popup).not.toBeNull();
    await viewTransitionFinished();
    await quietPeriod(50, "a view transition after the popup was placed");
    return vt.calls();
  } finally {
    vt.restore();
  }
}

const TRANSITIONS: readonly [string, ViewTransitionClass][] = [
  ['"fade"', "fade"],
  ['"none"', "none"],
  ["a type map", { "fsui-two-step": "fade", default: "none" }],
];

describe.each(TWO_STEP_POPUPS.map((entry) => [entry.name, entry.render] as const))(
  "%s.Popup",
  (_name, part: Part) => {
    describe.each(TRANSITIONS)("transition=%s", (_label, transition) => {
      it.each(SCENES)("closed, placed by a %s: no view transition", async (scene) => {
        expect(await countPlacement(scene, part({ transition }))).toBe(0);
      });
    });

    it.each(SCENES)(
      'closed with keepMounted, placed by a %s: no view transition (transition="fade")',
      async (scene) => {
        expect(await countPlacement(scene, part({ transition: "fade", keepMounted: true }))).toBe(
          0,
        );
      },
    );

    it('open at mount (defaultOpen), placed by a transition: one view transition, the popup\'s ::view-transition-new runs the class (its enter, transition="fade")', async () => {
      addStyle(`
        ::view-transition-new(.fade) { animation: 80ms both two-step-in; }
        @keyframes two-step-in { from { opacity: 0; } }
      `);
      const root = mountRoot();
      const vt = spyViewTransitions();
      onCleanup(vt.restore);
      root.render(<Later>{part({ transition: "fade", defaultOpen: true })}</Later>);
      await expect.poll(() => screen.queryByTestId("ready")).not.toBeNull();
      show();
      await expect.poll(() => vt.calls()).toBe(1);
      const transition = vt.transitions[0]!;
      await transition.ready;
      const kinds = document
        .getAnimations()
        .filter((animation) => (animation as CSSAnimation).animationName === "two-step-in")
        .map((animation) => (animation.effect as KeyframeEffect).pseudoElement ?? "")
        .filter(imageGenerated)
        .map((pseudo) => pseudo.replace(/\(.*\)$/, ""));
      expect(new Set(kinds)).toEqual(new Set(["::view-transition-new"]));
      await transition.finished;
      await expect.poll(() => isShown(popup()!)).toBe(true);
    });

    it('closed inside an outer Dialog\'s content (outer without transition), the outer opened: no view transition (transition="fade")', async () => {
      const root = mountRoot();
      root.render(
        <Dialog.Root defaultOpen={false}>
          <Dialog.Trigger data-testid="outer-trigger">Outer</Dialog.Trigger>
          <Dialog.Popup aria-label="outer">{part({ transition: "fade" })}</Dialog.Popup>
        </Dialog.Root>,
      );
      await expect.poll(() => screen.queryByTestId("outer-trigger")).not.toBeNull();
      const vt = spyViewTransitions();
      onCleanup(vt.restore);
      screen.getByTestId("outer-trigger").click();
      await expect.poll(popup).not.toBeNull();
      await viewTransitionFinished();
      await quietPeriod(50, "a view transition after the nested popup was placed");
      expect(vt.calls()).toBe(0);
    });
  },
);

describe("a submenu", () => {
  it.each(TRANSITIONS)(
    "closed, transition=%s, mounting with its parent's content: the parent's open starts no view transition",
    async (_label, transition) => {
      const root = mountRoot();
      root.render(
        <Menu.Root>
          <Menu.Trigger data-testid="trigger">Actions</Menu.Trigger>
          <Menu.Popup data-testid="parent">
            <Menu.Item>Rename</Menu.Item>
            <Menu.Root>
              <Menu.SubmenuTrigger>Move to</Menu.SubmenuTrigger>
              <Menu.Popup data-testid="popup" transition={transition}>
                <Menu.Item>Inbox</Menu.Item>
              </Menu.Popup>
            </Menu.Root>
          </Menu.Popup>
        </Menu.Root>,
      );
      await expect.poll(() => screen.queryByTestId("trigger")).not.toBeNull();
      const vt = spyViewTransitions();
      onCleanup(vt.restore);
      screen.getByTestId("trigger").click();
      await expect.poll(popup).not.toBeNull();
      await expect.poll(() => screen.getByTestId("parent").matches(":popover-open")).toBe(true);
      await viewTransitionFinished();
      await quietPeriod(50, "a view transition after the submenu was placed");
      expect(vt.calls()).toBe(0);
    },
  );
});

// Pinned, not covered (conventions 5.1, "Mounts that still start a view transition"): the
// boundary exists once the Popup is mounted, and react-dom tracks a reveal like a placement. If a
// React release changes it, these fail and the rule can be revisited.
describe("a mounted, closed Popup that a Suspense boundary hides and reveals again", () => {
  it.each([
    [false, 1],
    [true, 0],
  ] as const)(
    "inside a <div> that mounts with it: %s: %i view transition(s)",
    async (wrapped, n) => {
      const root = mountRoot();
      const dialog = (
        <Dialog.Root defaultOpen={false}>
          <Dialog.Popup data-testid="popup" aria-label="d" transition="fade">
            content
          </Dialog.Popup>
        </Dialog.Root>
      );
      let refetch: () => void = () => {};
      function Page() {
        const [promise, setPromise] = useState<Promise<void>>(() => Promise.resolve());
        refetch = () => setPromise(sleep(50));
        return (
          <Suspense fallback={<i data-testid="fallback">loading</i>}>
            <Data promise={promise}>{wrapped ? <div>{dialog}</div> : dialog}</Data>
          </Suspense>
        );
      }
      root.render(<Page />);
      await expect.poll(popup).not.toBeNull();
      await viewTransitionFinished();
      await quietPeriod(50, "the first reveal's commits");
      const vt = spyViewTransitions();
      onCleanup(vt.restore);
      // An urgent update that suspends shows the fallback again.
      refetch();
      await expect.poll(() => screen.queryByTestId("fallback")).not.toBeNull();
      await expect.poll(() => screen.queryByTestId("fallback")).toBeNull();
      await viewTransitionFinished();
      await quietPeriod(50, "a view transition after the reveal");
      expect(vt.calls()).toBe(n);
    },
  );
});

describe("the first open and close after a two-step mount animate as the second", () => {
  // WebKit's per-image animation bookkeeping differs (memo/developer/cross-engine.md, "View
  // transition images"; overlay-browser-suite.tsx `namesReliable`): it listed no animation of the
  // class on the second open's new image at `ready`. There the rows compare the types only.
  const imagesReliable = browserName !== "webkit";

  /** The types and the animating pseudo-element kinds of one view transition. */
  async function describeTransition(
    transition: ViewTransition,
    types: readonly string[],
  ): Promise<string> {
    await transition.ready;
    const kinds = [
      ...new Set(
        document
          .getAnimations()
          .filter((animation) => (animation as CSSAnimation).animationName?.startsWith("ts-"))
          .map((animation) => (animation.effect as KeyframeEffect).pseudoElement ?? "")
          .filter(imageGenerated)
          .map((pseudo) => pseudo.replace(/\(.*\)$/, "")),
      ),
    ].sort();
    await transition.finished;
    const named = types.map((type) => (type.startsWith("fsui-i-") ? "<instance>" : type)).sort();
    return imagesReliable ? `${named.join(" ")} | ${kinds.join(" ")}` : named.join(" ");
  }

  it.each([
    [
      "Dialog",
      <Dialog.Root defaultOpen={false}>
        <Dialog.Trigger data-testid="trigger">Edit</Dialog.Trigger>
        <Dialog.Popup data-testid="popup" aria-label="Edit" transition="fade">
          <Dialog.Close data-testid="close">Close</Dialog.Close>
        </Dialog.Popup>
      </Dialog.Root>,
    ],
    [
      "Popover",
      <Popover.Root defaultOpen={false}>
        <Popover.Trigger data-testid="trigger">Edit</Popover.Trigger>
        <Popover.Popup data-testid="popup" aria-label="Edit" transition="fade">
          <Popover.Close data-testid="close">Close</Popover.Close>
        </Popover.Popup>
      </Popover.Root>,
    ],
  ])("%s", async (_name, ui) => {
    addStyle(`
      ::view-transition-new(.fade) { animation: 60ms both ts-in; }
      ::view-transition-old(.fade) { animation: 60ms both ts-out; }
      @keyframes ts-in { from { opacity: 0; } }
      @keyframes ts-out { to { opacity: 0; } }
    `);
    const types: string[][] = [];
    const vt = spyViewTransitions((arg) => {
      const set = typeof arg === "object" && arg !== null ? arg.types : undefined;
      types.push(set === undefined || set === null ? [] : [...set]);
    });
    onCleanup(vt.restore);
    const root = mountRoot();
    startTransition(() => root.render(ui));
    await expect.poll(popup).not.toBeNull();
    expect(vt.calls()).toBe(0);
    const rounds: string[] = [];
    for (let round = 0; round < 2; round++) {
      screen.getByTestId("trigger").click();
      await expect.poll(() => vt.calls()).toBe(round * 2 + 1);
      rounds.push(await describeTransition(vt.transitions.at(-1)!, types.at(-1)!));
      await expect.poll(() => isShown(popup()!)).toBe(true);
      screen.getByTestId("close").click();
      await expect.poll(() => vt.calls()).toBe(round * 2 + 2);
      rounds.push(await describeTransition(vt.transitions.at(-1)!, types.at(-1)!));
      await expect.poll(() => isShown(popup()!)).toBe(false);
    }
    expect(rounds[2]).toBe(rounds[0]);
    expect(rounds[3]).toBe(rounds[1]);
    expect(rounds[0]).toContain("-open");
    expect(rounds[1]).toContain("-close");
    if (imagesReliable) {
      expect(rounds[0]).toContain("::view-transition-new");
      expect(rounds[1]).toContain("::view-transition-old");
    }
  });
});

describe("a mount commit that runs a view transition of its own", () => {
  // The consumer's boundary enters with the page: React runs that commit as a view transition,
  // and step two's sync render waits for its update callback. A click made as soon as the
  // Trigger exists lands in that window; the row checks that it opens the popup and logs
  // nothing, whatever ends step one. (In practice the click's flush renders the pending step-two
  // update in the same batch; the render-time switch of `useTwoStepMount` is pinned by the jsdom
  // row "a controlled open under a hidden <Activity>".)
  it.each([
    ["Dialog", TWO_STEP_POPUPS.find((entry) => entry.name === "Dialog")!.render],
    ["Popover", TWO_STEP_POPUPS.find((entry) => entry.name === "Popover")!.render],
    ["Menu", TWO_STEP_POPUPS.find((entry) => entry.name === "Menu")!.render],
  ])(
    "%s: one view transition, the popup within a frame, a click as soon as the Trigger exists opens it, no console output",
    async (_name, part) => {
      const error = vi.spyOn(console, "error");
      const warn = vi.spyOn(console, "warn");
      const { root, container } = mountRootIn();
      const vt = spyViewTransitions();
      onCleanup(vt.restore);
      let clicked = false;
      const observer = new MutationObserver(() => {
        const trigger = screen.queryByTestId("trigger");
        if (trigger === null || clicked) return;
        clicked = true;
        trigger.click();
      });
      observer.observe(container, { childList: true, subtree: true });
      onCleanup(() => observer.disconnect());
      startTransition(() =>
        root.render(
          <>
            <ViewTransition enter="none">
              <p>page</p>
            </ViewTransition>
            {part({ transition: "fade" })}
          </>,
        ),
      );
      await expect.poll(() => vt.calls()).toBe(1);
      await vt.transitions[0]!.updateCallbackDone;
      await new Promise((resolve) => requestAnimationFrame(resolve));
      expect(popup()).not.toBeNull();
      expect(clicked).toBe(true);
      await expect.poll(() => isShown(popup()!)).toBe(true);
      expect(error).not.toHaveBeenCalled();
      expect(warn).not.toHaveBeenCalled();
    },
  );
});

// #245: a Suspense reveal that places a closed `AlertDialog.Popup transition="fade"` started a view
// transition, and react-dom drops every event between `startViewTransition()` and its update
// callback; Firefox delivered real clicks there (5 to 16% of tries lost). With the two-step mount
// the reveal starts none, so every click a real pointer makes around it is handled.
//
// The row's own timeout (#270, #275): React throttles every reveal to about 300 ms after its
// fallback, so 40 tries take at least 12 s with no load (13.4 s measured in Chromium and Firefox
// alone), close to vitest's default 15 s; a loaded machine timed it out. Each try is bounded by
// its 3 s click loop, so 40 tries can never need more than 120 s. A lost click is not a timeout:
// it fails the `handled` / `delivered` count below.
const TRIES = 40;
const TRY_BOUND_MS = 3000;
describe("#245: real clicks around a Suspense reveal that places a closed AlertDialog.Popup", () => {
  it(
    `${TRIES} tries: every trusted click on the page reaches its React handler`,
    { timeout: TRIES * TRY_BOUND_MS + 10_000 },
    async () => {
      const root = mountRoot();
      let handled = 0;
      let delivered = 0;
      const count = (event: Event) => {
        if (event.isTrusted && (event.target as Element | null)?.id === "hit") delivered++;
      };
      document.addEventListener("click", count, true);
      onCleanup(() => document.removeEventListener("click", count, true));
      const vt = spyViewTransitions();
      onCleanup(vt.restore);
      for (let attempt = 0; attempt < TRIES; attempt++) {
        const promise = sleep(30);
        root.render(
          <div key={attempt}>
            <button type="button" id="hit" onClick={() => handled++}>
              Developer
            </button>
            <Suspense fallback={<i>loading</i>}>
              <Data promise={promise}>
                <p>users</p>
                <AlertDialog.Root defaultOpen={false}>
                  <AlertDialog.Popup data-testid="popup" transition="fade">
                    <AlertDialog.Title>Delete?</AlertDialog.Title>
                    <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
                  </AlertDialog.Popup>
                </AlertDialog.Root>
              </Data>
            </Suspense>
          </div>,
        );
        await expect.poll(() => document.getElementById("hit")).not.toBeNull();
        const at = centre(document.getElementById("hit")!);
        // Click until the reveal has placed the popup, and twice more after it. Time-bound, not
        // count-bound: React throttles a Suspense reveal (about 300 ms after the fallback), and
        // WebKit's clicks are quicker than that.
        let after = 0;
        const start = performance.now();
        while (after < 2 && performance.now() - start < TRY_BOUND_MS) {
          await mouse.click(at.x, at.y);
          if (popup() !== null) after++;
        }
        expect(popup()).not.toBeNull();
      }
      await viewTransitionFinished();
      expect(delivered).toBeGreaterThanOrEqual(2 * TRIES);
      expect(handled).toBe(delivered);
      expect(vt.calls()).toBe(0);
    },
  );
});
