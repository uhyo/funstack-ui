// Helpers shared by the `*.browser.test.tsx` files (vitest browser mode, Chromium / Firefox /
// WebKit). The jsdom-compatible ones (`flushMicrotasks`, `flushTasks`, `silenceErrors`) live in
// helpers.tsx; these wait on real time or touch real-browser state.
import { act, render } from "@testing-library/react";
import { addTransitionType, createElement, startTransition, useState } from "react";
import type { ComponentType, ReactNode, ViewTransitionClass } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MockInstance } from "vitest";
import { onCleanup } from "./cleanups.js";

export const sleep = (ms: number): Promise<void> =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Waits `ms` of real time inside one async `act()`: queued `toggle` / `close` tasks and React's
 * follow-up work run. Prefer `settle(check)` when a condition follows.
 */
export function flushFor(ms = 20): Promise<void> {
  return act(async () => {
    await sleep(ms);
  });
}

/**
 * Runs `step` (by default one `flushFor()`) until `check` passes, rethrowing its last failure
 * after `timeout` ms. The first round is one step; more rounds only absorb a slow task under load
 * (issue #49). Unlike `expect.poll`, every round runs inside `act`, so an update landing late does
 * not log React's act() warning.
 */
export async function settle(
  check: () => void,
  timeout = 2000,
  step: () => Promise<void> = () => flushFor(),
): Promise<void> {
  const start = performance.now();
  for (;;) {
    await step();
    try {
      check();
      return;
    } catch (error) {
      if (performance.now() - start > timeout) throw error;
    }
  }
}

/**
 * Resolves once the animations and transitions running now on `element`, its descendants and
 * their pseudo-elements (`::backdrop` included) have finished or were cancelled, ignoring the
 * ones in `except` (an infinite or long animation the row keeps running). Reading
 * `getAnimations()` flushes style, so a transition the last change starts is included.
 */
export async function animationsFinished(
  element: Element,
  except: readonly (Animation | undefined)[] = [],
): Promise<void> {
  const running = element
    .getAnimations({ subtree: true })
    .filter((animation) => !except.includes(animation));
  await Promise.allSettled(running.map((animation) => animation.finished));
}

/**
 * A deliberate wait during which nothing may happen: the row asserts afterwards that a close, an
 * open or a view transition did not come. A negative check has no event to wait for, so these
 * waits stay, but under a name that is greppable and says what the engine gets a chance to do.
 * Never use it where a condition can be awaited instead (`settle`, `expect.poll`).
 */
export function quietPeriod(ms: number, _whatMustNotHappen: string): Promise<void> {
  return sleep(ms);
}

export { onCleanup } from "./cleanups.js";

/** Appends a `<style>` to <head>, removed after the test (`onCleanup`); returns the remover. */
export function addStyle(css: string): () => void {
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);
  const remove = () => style.remove();
  onCleanup(remove);
  return remove;
}

type ActGlobal = typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };

/** The act environment before the current test's first `leaveActEnvironment()`, if it left. */
let actEnvironmentBeforeTest: { readonly value: boolean | undefined } | undefined;

/**
 * Switches React's act environment off (for rows whose updates land outside any `act` scope:
 * a view transition commits in its callback, a hover timer fires on its own) and returns the
 * function that restores the previous value, for a row that re-enters it mid-test. The value the
 * test started with is restored after the test in any case (`onCleanup`), so a caller needs no
 * `afterEach` of its own.
 */
export function leaveActEnvironment(): () => void {
  const previous = (globalThis as ActGlobal).IS_REACT_ACT_ENVIRONMENT;
  if (actEnvironmentBeforeTest === undefined) {
    actEnvironmentBeforeTest = { value: previous };
    onCleanup(() => {
      (globalThis as ActGlobal).IS_REACT_ACT_ENVIRONMENT = actEnvironmentBeforeTest!.value;
      actEnvironmentBeforeTest = undefined;
    });
  }
  (globalThis as ActGlobal).IS_REACT_ACT_ENVIRONMENT = false;
  return () => {
    (globalThis as ActGlobal).IS_REACT_ACT_ENVIRONMENT = previous;
  };
}

/** Resolves once React's running view transition, if any, has finished (or was skipped). */
export async function viewTransitionFinished(): Promise<void> {
  await (
    document as Document & { __reactViewTransition?: ViewTransition | null }
  ).__reactViewTransition?.finished.catch(() => {});
}

/**
 * Runs `body` outside React's act environment, then waits for the view transition it started: a
 * view transition commits in its callback, after any `act` scope (issue #49).
 */
export async function outsideAct(body: () => Promise<void>): Promise<void> {
  const restore = leaveActEnvironment();
  try {
    await body();
    await viewTransitionFinished();
  } finally {
    restore();
  }
}

type StartArg = StartViewTransitionOptions | ViewTransitionUpdateCallback | undefined;

/** What `spyViewTransitions` recorded; the real `startViewTransition` still runs. */
export interface ViewTransitionSpy {
  /** The transitions the real method returned. */
  readonly transitions: ViewTransition[];
  /** How many view transitions were started. */
  readonly calls: () => number;
  /** Restores the real method now (rows that spy twice in one test). */
  readonly restore: () => void;
}

/**
 * Counts and records `document.startViewTransition` calls and lets each one run. `onCall` runs
 * at the call, before the real method (to snapshot the DOM then). Throws where the engine has
 * no `startViewTransition`, so a "no view transition" row cannot pass vacuously; a row whose
 * claim also holds without the API opts in with `allowMissing` (then nothing is recorded).
 */
export function spyViewTransitions(
  onCall?: (arg: StartArg) => void,
  { allowMissing = false }: { allowMissing?: boolean } = {},
): ViewTransitionSpy {
  const transitions: ViewTransition[] = [];
  let calls = 0;
  if (typeof document.startViewTransition !== "function") {
    if (!allowMissing) {
      throw new Error("spyViewTransitions: this engine has no document.startViewTransition");
    }
    return { transitions, calls: () => calls, restore: () => {} };
  }
  const original = document.startViewTransition.bind(document);
  const spy: MockInstance<Document["startViewTransition"]> = vi
    .spyOn(document, "startViewTransition")
    .mockImplementation(((arg?: StartArg) => {
      calls++;
      onCall?.(arg);
      const transition = original(arg);
      transitions.push(transition);
      return transition;
    }) as typeof document.startViewTransition);
  return { transitions, calls: () => calls, restore: () => spy.mockRestore() };
}

/**
 * Whether the browser generated the view-transition image pseudo-element `pseudo`
 * (`::view-transition-old(name)` / `-new(name)`) for the running view transition. A side with no
 * capture (the old image of an entering element, the new one of an exiting element) is not
 * generated, and its computed size stays at the UA defaults (`height: auto`). WebKit (Playwright
 * 27.2, CI) still lists an animation for such a side in `getAnimations()` and reports its
 * `animation-name` (memo/developer/cross-engine.md, "View transition images"), so a row that
 * asks which images animate filters with this.
 */
export function imageGenerated(pseudo: string): boolean {
  return getComputedStyle(document.documentElement, pseudo).height !== "auto";
}

/** What `unrelatedUpdateRows` passes to a part's harness. */
export interface UnrelatedUpdateHarnessProps {
  /** The part's `transition`: `"fade"` in the rows, `{ default: "fade" }` in the contrast row. */
  readonly transition: ViewTransitionClass;
  /**
   * Rendered inside the part's shown content: a text whose own state changes in a transition of
   * its own (the "content inside" row).
   */
  readonly inside: ReactNode;
  /**
   * The controlled rows only: the part shows (open, expanded, the second tab selected) exactly
   * when this is `true`, and the parent changes it in its own transition. Absent: uncontrolled.
   */
  readonly shown?: boolean;
  /**
   * With `besideBoundary`: the unrelated sibling, which the harness renders inside its Root's
   * element next to the part's boundary (see `secondWraps` for why). Otherwise absent.
   */
  readonly beside?: ReactNode;
}

/** One part's configuration of `unrelatedUpdateRows`. */
export interface UnrelatedUpdateConfig {
  readonly Harness: ComponentType<UnrelatedUpdateHarnessProps>;
  /**
   * The states the part rests in, each reached from the first render (uncontrolled): a Popup
   * closed and mounted (no `reach`) and open, a Panel selected, an Item expanded, a Button idle.
   */
  readonly rests: readonly { readonly name: string; readonly reach?: () => Promise<void> }[];
  /** Brings the uncontrolled part to the state that shows `inside`. */
  readonly show: () => Promise<void>;
  /** The library's own dispatch from the first render; resolves once it committed. */
  readonly dispatch: { readonly name: string; readonly run: () => Promise<void> };
  /** Whether the part shows (the controlled rows wait for it). */
  readonly isShown: () => boolean;
  /**
   * The public kind the dispatch carries (`fsui-dialog-open`, `fsui-tabs`, `fsui-button`): what a
   * controlled parent adds with `addTransitionType`, and the key of the rows' kind maps.
   */
  readonly kind: string;
  /** The part has a controlled state the parent changes (`shown`). Default `true`; Button: `false`. */
  readonly controlled?: boolean;
  /**
   * A second instance of the component, rendered after the first and already shown, whose
   * boundary's element has `data-testid="vt-second"` (the instance row). Absent where two
   * instances cannot be shown together (auto popovers close each other).
   */
  readonly Second?: ComponentType<{
    readonly transition: ViewTransitionClass;
    readonly children?: ReactNode;
  }>;
  /**
   * `Second` renders the first instance as its `children`, inside its own boundary (Tabs: the
   * outer Panel; Accordion: the outer Item's Panel), and the first one's change alters the
   * outer boundary's size. react-dom 19.3.1 never reaches a Tabs or Accordion placed beside
   * another one (conventions 5.1, "what a commit reaches": its boundary sits under its Root's
   * element), but it always names a boundary that is an ancestor of the change, so the nested
   * layout is the one where the instance keying matters: the instance row fails with the
   * pre-#242 code and with kind keying, and its contrast (a kind map) passes.
   */
  readonly secondWraps?: boolean;
  /**
   * The harness renders the unrelated sibling (`beside`) next to the part's boundary inside its
   * Root's element, where react-dom reaches the boundary in an unrelated commit (Tabs,
   * Accordion), so the unrelated rows fail on master. Otherwise it sits outside the harness.
   */
  readonly besideBoundary?: boolean;
  /**
   * The change of the contrast row, which pins React's meaning of a map's `default`: an
   * unrelated transition (default), or content changing inside the shown part. react-dom 19.3.1
   * names the boundaries of an unchanged sibling subtree only as deep as its walk reaches: in
   * the probes a boundary right under the sibling's first element was named and one two
   * elements down was not (memo/developer/issue-242.md). Parts whose boundary sits below their
   * Root's own element (Tabs, Accordion, NavigationMenu, the HoverCard harness) pin it with the
   * inside change.
   */
  readonly contrast?: "unrelated" | "inside";
  /**
   * The part's boundary mounts when it shows and unmounts when it hides (or is revealed and
   * hidden by an `<Activity>`): `Tree.Group`, which has no mounted closed state. A controlled
   * change by the parent's own transition then runs one view transition through `enter` /
   * `exit`, whatever its types (testing.md 10.1, the `Tabs.Panel` exception), so the controlled
   * string row asserts one call per show and per hide instead of none.
   */
  readonly mountsOnShow?: boolean;
}

/** The keyframes of the rows' `fade` class, told apart from any other animation by name. */
const UNRELATED_FADE_CSS = `
  ::view-transition-old(.fade) { animation: 80ms ease-in both fsui-test-fade-out; }
  ::view-transition-new(.fade) { animation: 80ms ease-out both fsui-test-fade-in; }
  @keyframes fsui-test-fade-out { to { opacity: 0; } }
  @keyframes fsui-test-fade-in { from { opacity: 0; } }
`;

/** The `fade` class's animations running now (read at a view transition's `ready`). */
function fadeAnimations(): string[] {
  return document
    .getAnimations()
    .map((animation) => (animation as CSSAnimation).animationName ?? "")
    .filter((name) => name.startsWith("fsui-test-fade-"));
}

/**
 * The unrelated-update rows of `testing.md` 10.1 (#242), registered in a describe block of the
 * calling file, for a part whose string `transition` is keyed on its owner's instance type
 * (conventions 5.1). Counts come from the `startViewTransition` spy, never from timing: an
 * eligible commit calls it before its DOM changes, so once the change is in the DOM a missing
 * call is final. Rows update in-page outside `act` (a view transition commits in its callback,
 * after any `act` scope).
 */
export function unrelatedUpdateRows(part: string, config: UnrelatedUpdateConfig): void {
  const { Harness, Second, rests, show, dispatch, isShown, kind } = config;
  const controllable = config.controlled ?? true;
  /** The map a consumer writes on the public kind (conventions 5.1). */
  const kindMap: ViewTransitionClass = { [kind]: "fade", default: "none" };
  const contrast = config.contrast ?? "unrelated";
  let bumpUnrelated: () => void = () => {};
  let bumpInside: () => void = () => {};
  let setShown: (shown: boolean, type?: string) => void = () => {};

  function Unrelated() {
    const [n, setN] = useState(0);
    bumpUnrelated = () => startTransition(() => setN((v) => v + 1));
    return createElement("output", { "data-testid": "vt-unrelated" }, `unrelated ${n}`);
  }
  function Inside() {
    const [n, setN] = useState(0);
    bumpInside = () => startTransition(() => setN((v) => v + 1));
    return createElement("span", { "data-testid": "vt-inside" }, `inside ${n}`);
  }
  const inside = createElement(Inside);
  function Host({
    transition,
    controlled,
    second,
  }: {
    transition: ViewTransitionClass;
    controlled: boolean;
    second: boolean;
  }) {
    const [shown, setShownState] = useState(false);
    setShown = (next, type) =>
      startTransition(() => {
        if (type !== undefined) addTransitionType(type);
        setShownState(next);
      });
    const beside = config.besideBoundary === true;
    const first = createElement(Harness, {
      transition,
      inside,
      ...(controlled && { shown }),
      ...(beside && { beside: createElement(Unrelated) }),
    });
    const outside = beside ? null : createElement(Unrelated);
    if (second && Second !== undefined && config.secondWraps === true) {
      return createElement("div", null, outside, createElement(Second, { transition }, first));
    }
    return createElement(
      "div",
      null,
      outside,
      first,
      second && Second !== undefined ? createElement(Second, { transition }) : null,
    );
  }

  const text = (id: string) => document.querySelector(`[data-testid="${id}"]`)?.textContent;
  /** A transition that changes the sibling outside the part, awaited until it is in the DOM. */
  async function unrelated(): Promise<void> {
    const before = text("vt-unrelated");
    bumpUnrelated();
    await expect.poll(() => text("vt-unrelated")).not.toBe(before);
  }
  /** A transition that changes the content inside the shown part, awaited until in the DOM. */
  async function changeInside(): Promise<void> {
    const before = text("vt-inside");
    bumpInside();
    await expect.poll(() => text("vt-inside")).not.toBe(before);
  }
  async function renderHost(
    transition: ViewTransitionClass,
    controlled = false,
    second = false,
  ): Promise<void> {
    render(createElement(Host, { transition, controlled, second }));
    await viewTransitionFinished();
  }
  /** The `startViewTransition` calls `run` makes, counted once any view transition finished. */
  async function count(run: () => Promise<void>): Promise<number> {
    await viewTransitionFinished();
    const vt = spyViewTransitions();
    try {
      await run();
      await viewTransitionFinished();
      return vt.calls();
    } finally {
      vt.restore();
    }
  }
  /** Runs `run` and expects one view transition, with the `fade` class on the part's images. */
  async function expectOneFade(run: () => Promise<void>): Promise<void> {
    await viewTransitionFinished();
    const vt = spyViewTransitions();
    try {
      await run();
      await expect.poll(() => vt.calls()).toBe(1);
      await vt.transitions[0]!.ready;
      const seen = fadeAnimations();
      await vt.transitions[0]!.finished;
      expect(seen.length, "the part's ::view-transition-old/new(.fade) animate").toBeGreaterThan(0);
      expect(vt.calls()).toBe(1);
    } finally {
      vt.restore();
    }
  }

  describe(`${part}: unrelated updates (#242, conventions 5.1 "The instance type")`, () => {
    beforeEach(() => {
      leaveActEnvironment();
      addStyle(UNRELATED_FADE_CSS);
    });
    afterEach(async () => {
      await viewTransitionFinished();
    });

    it.each(rests.map((rest) => [rest.name, rest] as const))(
      'transition="fade", %s, an unrelated transition: no startViewTransition',
      async (_, rest) => {
        await renderHost("fade");
        await rest.reach?.();
        expect(await count(unrelated)).toBe(0);
      },
    );

    it('transition="fade", shown: content that changes inside in a transition of its own starts none', async () => {
      await renderHost("fade");
      await show();
      expect(await count(changeInside)).toBe(0);
    });

    it(`transition="fade": ${dispatch.name} runs one view transition with the class on the part; an unrelated transition after it, none`, async () => {
      await renderHost("fade");
      await expectOneFade(dispatch.run);
      expect(await count(unrelated)).toBe(0);
    });

    if (controllable) {
      const mounts = config.mountsOnShow === true;
      const controlledCalls = mounts ? 1 : 0;
      it(`transition="fade", controlled: the parent's own transition starts ${mounts ? "one (enter / exit)" : "none"}, with or without addTransitionType("${kind}")`, async () => {
        await renderHost("fade", true);
        expect(
          await count(async () => {
            setShown(true);
            await expect.poll(isShown).toBe(true);
          }),
        ).toBe(controlledCalls);
        expect(
          await count(async () => {
            setShown(false);
            await expect.poll(isShown).toBe(false);
          }),
        ).toBe(controlledCalls);
        expect(
          await count(async () => {
            setShown(true, kind);
            await expect.poll(isShown).toBe(true);
          }),
        ).toBe(controlledCalls);
      });

      it(`a map keyed on "${kind}", controlled: the parent's transition with addTransitionType runs one`, async () => {
        await renderHost(kindMap, true);
        await expectOneFade(async () => {
          setShown(true, kind);
          await expect.poll(isShown).toBe(true);
        });
      });
    }

    if (Second !== undefined) {
      /**
       * Runs the dispatch with a second, shown instance on the page and returns that instance's
       * `view-transition-name` when React started the view transition (it names every boundary
       * it will capture before that call) and whether a `::view-transition-*` of it animated.
       */
      async function secondDuringDispatch(
        transition: ViewTransitionClass,
      ): Promise<{ name: string; animated: boolean }> {
        await renderHost(transition, false, true);
        let name = "";
        const vt = spyViewTransitions(() => {
          const element = document.querySelector('[data-testid="vt-second"]');
          if (element === null) throw new Error("no vt-second element");
          name = getComputedStyle(element).getPropertyValue("view-transition-name");
        });
        try {
          await dispatch.run();
          await expect.poll(() => vt.calls()).toBe(1);
          await vt.transitions[0]!.ready;
          const animated = document
            .getAnimations()
            .some((animation) =>
              ((animation.effect as KeyframeEffect | null)?.pseudoElement ?? "").endsWith(
                `(${name})`,
              ),
            );
          await vt.transitions[0]!.finished;
          return { name, animated };
        } finally {
          vt.restore();
        }
      }

      it("the instance row: a second instance with the same string is not named and does not animate when the first changes", async () => {
        const { name, animated } = await secondDuringDispatch("fade");
        expect(name).toBe("none");
        expect(animated).toBe(false);
      });

      {
        it(`contrast: with a map keyed on "${kind}" (React's), the second instance is named and plays the class`, async () => {
          const { name, animated } = await secondDuringDispatch(kindMap);
          expect(name).not.toBe("none");
          expect(animated).toBe(true);
        });
      }
    }

    if (contrast === "unrelated") {
      it('contrast: transition={{ default: "fade" }} (React\'s map) and an unrelated transition: one', async () => {
        await renderHost({ default: "fade" });
        expect(await count(unrelated)).toBe(1);
      });
    } else {
      it('contrast: transition={{ default: "fade" }} (React\'s map), shown: content that changes inside runs one', async () => {
        await renderHost({ default: "fade" });
        await show();
        expect(await count(changeInside)).toBe(1);
      });
    }
  });
}
