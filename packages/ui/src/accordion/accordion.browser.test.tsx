// Accordion rows that need a real engine (issue #22; see the note at the top of
// accordion.test.tsx): Enter/Space on a focused <summary> synthesize the click the library
// intercepts, `<details name>` exclusivity, a script-driven `open` flip standing in for
// find-in-page, and clicks on form controls nested inside the summary. Runs in headless
// Chromium through vitest browser mode.
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ViewTransitionClass } from "react";
import { user } from "../__tests__/browser-user.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addStyle,
  leaveActEnvironment,
  spyViewTransitions,
  unrelatedUpdateRows,
  viewTransitionFinished,
} from "../__tests__/browser-helpers.js";
import type { UnrelatedUpdateHarnessProps } from "../__tests__/browser-helpers.js";
import { deferred } from "../__tests__/helpers.js";
import { Accordion } from "./index.js";
import type { AccordionValueChangeDetails } from "./index.js";

type ActionFn = (next: string[], details: AccordionValueChangeDetails) => void | Promise<void>;

const item = (v: string) => screen.getByTestId(`item-${v}`) as HTMLDetailsElement;
const trigger = (v: string) => screen.getByTestId(`trigger-${v}`);

/** `toggle` is dispatched from a queued task; let it run inside `act`. */
const flushToggle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

function LibraryList({ action, children }: { action: ActionFn; children?: React.ReactNode }) {
  return (
    <Accordion.Root defaultValue={[]} valueChangeAction={action} data-testid="root">
      <Accordion.Item value="a" data-testid="item-a">
        <Accordion.Trigger data-testid="trigger-a">A {children}</Accordion.Trigger>
        <Accordion.Panel>Alpha</Accordion.Panel>
      </Accordion.Item>
      <Accordion.Item value="b" data-testid="item-b">
        <Accordion.Trigger data-testid="trigger-b">B</Accordion.Trigger>
        <Accordion.Panel>Beta</Accordion.Panel>
      </Accordion.Item>
    </Accordion.Root>
  );
}

describe("Accordion (browser)", () => {
  it("Enter and Space on a focused summary are intercepted in library mode", async () => {
    const d = deferred();
    const action = vi.fn<ActionFn>(() => d.promise);
    render(<LibraryList action={action} />);

    trigger("a").focus();
    expect(trigger("a")).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(action).toHaveBeenCalledTimes(1);
    expect(action.mock.calls[0]?.[0]).toEqual(["a"]);
    expect(action.mock.calls[0]?.[1].event?.type).toBe("click");
    // Intercepted: the browser did not touch `open`; the trigger shows the optimistic state.
    expect(item("a").open).toBe(false);
    expect(trigger("a")).toHaveAttribute("data-open", "");
    expect(trigger("a")).toHaveAttribute("data-pending", "");

    await act(async () => {
      d.resolve();
    });
    expect(item("a").open).toBe(true);
    expect(trigger("a")).not.toHaveAttribute("data-pending");

    await user.keyboard(" ");
    expect(action).toHaveBeenCalledTimes(2);
    expect(action.mock.calls[1]?.[0]).toEqual([]);
    expect(action.mock.calls[1]?.[1].event?.type).toBe("click");
    await act(async () => {});
    expect(item("a").open).toBe(false);
  });

  it("JS-free: Enter/Space toggle natively and `exclusive` closes the other item through `name`", async () => {
    render(
      <Accordion.Root exclusive>
        <Accordion.Item value="a" defaultOpen data-testid="item-a">
          <Accordion.Trigger data-testid="trigger-a">A</Accordion.Trigger>
          <Accordion.Panel>Alpha</Accordion.Panel>
        </Accordion.Item>
        <Accordion.Item value="b" data-testid="item-b">
          <Accordion.Trigger data-testid="trigger-b">B</Accordion.Trigger>
          <Accordion.Panel>Beta</Accordion.Panel>
        </Accordion.Item>
      </Accordion.Root>,
    );
    expect(item("a").open).toBe(true);
    expect(item("a").getAttribute("name")).toBe(item("b").getAttribute("name"));

    await user.click(trigger("b"));
    expect(item("b").open).toBe(true);
    expect(item("a").open).toBe(false); // the platform's exclusive group
    expect(item("b")).not.toHaveAttribute("data-open");

    trigger("a").focus();
    await user.keyboard("{Enter}");
    expect(item("a").open).toBe(true);
    expect(item("b").open).toBe(false);
    await user.keyboard(" ");
    expect(item("a").open).toBe(false);
  });

  it("platform path: a script-opened item dispatches with reason 'platform' and is re-closed when refused", async () => {
    const d = deferred();
    const action = vi.fn<ActionFn>(() => d.promise);
    function Parent() {
      const [value] = useState<string[]>([]);
      return (
        <Accordion.Root value={value} valueChangeAction={action} data-testid="root">
          <Accordion.Item value="a" data-testid="item-a">
            <Accordion.Trigger data-testid="trigger-a">A</Accordion.Trigger>
            <Accordion.Panel>Alpha</Accordion.Panel>
          </Accordion.Item>
        </Accordion.Root>
      );
    }
    render(<Parent />);

    act(() => {
      item("a").open = true; // what find-in-page does
    });
    await flushToggle();
    expect(action).toHaveBeenCalledTimes(1);
    const details = action.mock.calls[0]![1];
    expect(details.reason).toBe("platform");
    expect(details.added).toEqual(["a"]);
    expect(details.removed).toEqual([]);
    expect(details.event).toBeInstanceOf(ToggleEvent);
    expect(item("a").open).toBe(true); // stays visible while the action runs
    expect(trigger("a")).toHaveAttribute("data-pending", "");

    await act(async () => {
      d.resolve();
    });
    expect(item("a").open).toBe(false); // the parent kept `[]`
    expect(trigger("a")).not.toHaveAttribute("data-open");
    await flushToggle();
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("clicks on form controls nested in the summary neither toggle nor dispatch (library mode)", async () => {
    const action = vi.fn<ActionFn>();
    render(
      <LibraryList action={action}>
        <select data-testid="select" aria-label="pick">
          <option>one</option>
        </select>
        <textarea data-testid="textarea" aria-label="notes" />
        <span contentEditable data-testid="editable" suppressContentEditableWarning>
          edit me
        </span>
        <input data-testid="text" aria-label="text" />
        <label data-testid="label">
          <input type="checkbox" data-testid="checkbox" /> check
        </label>
      </LibraryList>,
    );

    for (const id of ["select", "textarea", "editable", "text", "checkbox"]) {
      await user.click(screen.getByTestId(id));
      await flushToggle();
      expect(item("a").open, id).toBe(false);
      expect(action, id).not.toHaveBeenCalled();
      // The control itself still works: the click reached it.
      if (id === "checkbox") expect(screen.getByTestId(id)).toBeChecked();
      else expect(screen.getByTestId(id), id).toHaveFocus();
    }
  });
});

/** The unrelated-update rows' harness (testing.md 10.1, #242): Item and Panel both with `transition`. */
function UnrelatedHarness({ transition, inside, shown, beside }: UnrelatedUpdateHarnessProps) {
  const rootProps =
    shown === undefined
      ? { defaultValue: [] }
      : { value: shown ? ["a"] : [], valueChangeAction: () => {} };
  return (
    <Accordion.Root {...rootProps}>
      <Accordion.Item value="a" data-testid="vt-item-a" transition={transition}>
        <Accordion.Trigger data-testid="vt-trigger-a">A</Accordion.Trigger>
        <Accordion.Panel transition={transition}>{inside}</Accordion.Panel>
      </Accordion.Item>
      <Accordion.Item value="b" transition={transition}>
        <Accordion.Trigger>B</Accordion.Trigger>
        <Accordion.Panel transition={transition}>Beta</Accordion.Panel>
      </Accordion.Item>
      {beside}
    </Accordion.Root>
  );
}

const vtExpanded = () => (screen.getByTestId("vt-item-a") as HTMLDetailsElement).open;
async function expandVt(): Promise<void> {
  screen.getByTestId("vt-trigger-a").click();
  await expect.poll(vtExpanded).toBe(true);
}

unrelatedUpdateRows("Accordion.Item and Accordion.Panel", {
  Harness: UnrelatedHarness,
  rests: [{ name: "collapsed" }, { name: "expanded", reach: expandVt }],
  show: expandVt,
  dispatch: { name: "a Trigger's expand", run: expandVt },
  isShown: vtExpanded,
  kind: "fsui-accordion-open",
  // Inside the Root's element, next to the Items, where react-dom reaches them (helper docs).
  besideBoundary: true,
  secondWraps: true,
  // An outer Accordion whose open Item's Panel holds the first one: the inner expand changes the
  // outer Item's size, and the outer Item is an ancestor of the change (conventions 5.1, reach).
  Second: ({ transition, children }) => (
    <Accordion.Root defaultValue={["o"]}>
      <Accordion.Item value="o" transition={transition} data-testid="vt-second">
        <Accordion.Trigger>Other</Accordion.Trigger>
        <Accordion.Panel>{children}</Accordion.Panel>
      </Accordion.Item>
    </Accordion.Root>
  ),
});

// #242, accordion.md 8.3, conventions 5.1 "The instance type". Items w (open, above), x (opens),
// y and z (open, below). A string is keyed on the item's own instance type: only x is named. A
// map keyed on the public kind names every item that has it, and react-dom 19.3.1 keeps the
// class on each of them once one changed size, so all four play it (React's behaviour). The
// documented recipe to move the siblings: the "auto" map on the Item, the string on the Panel.
describe("Accordion siblings and transition (#242)", () => {
  const ITEMS = ["w", "x", "y", "z"] as const;
  const KIND_MAP: ViewTransitionClass = {
    "fsui-accordion-open": "slide",
    "fsui-accordion-close": "slide",
    default: "none",
  };
  const MOVE: ViewTransitionClass = {
    "fsui-accordion-open": "auto",
    "fsui-accordion-close": "auto",
    default: "none",
  };

  beforeEach(() => {
    leaveActEnvironment();
    addStyle(`
      ::view-transition-old(.slide) { animation: 80ms both sibling-out; }
      ::view-transition-new(.slide) { animation: 80ms both sibling-in; }
      ::view-transition-old(.fade) { animation: 80ms both panel-out; }
      ::view-transition-new(.fade) { animation: 80ms both panel-in; }
      @keyframes sibling-out { to { opacity: 0; } }
      @keyframes sibling-in { from { opacity: 0; } }
      @keyframes panel-out { to { opacity: 0; } }
      @keyframes panel-in { from { opacity: 0; } }
    `);
  });
  afterEach(async () => {
    await viewTransitionFinished();
  });

  interface Seen {
    /** Each item's and each panel's `view-transition-name` when React started the transition. */
    readonly names: Map<string, string>;
    /** The keys (`w`, `panel-x`, …) whose group's UA animation changes the transform. */
    readonly moved: string[];
    /** The keys whose `new` image plays `keyframes`. */
    readonly playing: (keyframes: string) => string[];
    /** The animation names on the root's images. */
    readonly root: string[];
  }

  /** Renders the four items, opens x and reads what animates at `ready`. */
  async function openX(item: ViewTransitionClass, panel?: ViewTransitionClass): Promise<Seen> {
    render(
      <Accordion.Root defaultValue={["w", "y", "z"]}>
        {ITEMS.map((v) => (
          <Accordion.Item key={v} value={v} data-testid={`item-${v}`} transition={item}>
            <Accordion.Trigger data-testid={`trigger-${v}`}>{v}</Accordion.Trigger>
            <Accordion.Panel data-testid={`panel-${v}`} transition={panel}>
              <div style={{ height: 40 }}>{`panel ${v}`}</div>
            </Accordion.Panel>
          </Accordion.Item>
        ))}
      </Accordion.Root>,
    );
    await viewTransitionFinished();
    // React writes each named boundary's `view-transition-name` before it calls
    // startViewTransition: read them there to tell the groups apart.
    const names = new Map<string, string>();
    const vt = spyViewTransitions(() => {
      for (const v of ITEMS) {
        names.set(v, getComputedStyle(item_(v)).getPropertyValue("view-transition-name"));
        names.set(
          `panel-${v}`,
          getComputedStyle(screen.getByTestId(`panel-${v}`)).getPropertyValue(
            "view-transition-name",
          ),
        );
      }
    });
    try {
      trigger("x").click();
      await expect.poll(() => vt.calls()).toBe(1);
      await vt.transitions[0]!.ready;
      const animations = document.getAnimations();
      const named = (key: string) => {
        const name = names.get(key);
        return name !== undefined && name !== "none" ? name : null;
      };
      const keys = [...names.keys()];
      const seen: Seen = {
        names,
        moved: keys.filter((key) =>
          animations.some((animation) => {
            const name = named(key);
            if (
              name === null ||
              (animation as CSSAnimation).animationName !== `-ua-view-transition-group-anim-${name}`
            ) {
              return false;
            }
            const frames = (animation.effect as KeyframeEffect).getKeyframes();
            return frames[0]?.["transform"] !== frames.at(-1)?.["transform"];
          }),
        ),
        playing: (keyframes) =>
          keys.filter((key) =>
            animations.some(
              (animation) =>
                named(key) !== null &&
                (animation as CSSAnimation).animationName === keyframes &&
                (animation.effect as KeyframeEffect).pseudoElement ===
                  `::view-transition-new(${named(key)})`,
            ),
          ),
        root: animations
          .filter((animation) =>
            ((animation.effect as KeyframeEffect).pseudoElement ?? "").endsWith("(root)"),
          )
          .map((animation) => (animation as CSSAnimation).animationName ?? "script"),
      };
      await vt.transitions[0]!.finished;
      expect(vt.calls()).toBe(1);
      return seen;
    } finally {
      vt.restore();
    }
  }
  const item_ = (v: string) => screen.getByTestId(`item-${v}`);
  const describeSeen = (seen: Seen) =>
    JSON.stringify({ names: [...seen.names], moved: seen.moved, root: seen.root });

  it('transition="slide" on every Item: only the opening item is named and plays; the items below move with the root cross-fade', async () => {
    const seen = await openX("slide");
    const info = describeSeen(seen);
    for (const v of ["w", "y", "z"]) expect(seen.names.get(v), info).toBe("none");
    expect(seen.names.get("x"), info).not.toBe("none");
    expect(seen.playing("sibling-in"), info).toEqual(["x"]);
    // What the unnamed items below do (the docs sentence): they are part of the root snapshot,
    // which cross-fades with the UA animation because x changed size.
    expect(seen.root, info).toEqual(expect.arrayContaining(["-ua-view-transition-fade-in"]));
  });

  it("a map keyed on fsui-accordion-open on every Item (React's): every item is named and plays the class; y and z move, w does not", async () => {
    const seen = await openX(KIND_MAP);
    const info = describeSeen(seen);
    for (const v of ITEMS) expect(seen.names.get(v), info).not.toBe("none");
    expect(seen.moved, info).toEqual(expect.arrayContaining(["y", "z"]));
    expect(seen.moved, info).not.toContain("w");
    expect(seen.playing("sibling-in"), info).toEqual(["w", "x", "y", "z"]);
  });

  it('the recipe: the "auto" map on the Item and transition="fade" on the Panel: y and z move, w is static, only x\'s Panel plays fade', async () => {
    const seen = await openX(MOVE, "fade");
    const info = describeSeen(seen);
    for (const v of ITEMS) expect(seen.names.get(v), info).not.toBe("none");
    expect(seen.moved, info).toEqual(expect.arrayContaining(["y", "z"]));
    expect(seen.moved, info).not.toContain("w");
    expect(seen.playing("panel-in"), info).toEqual(["panel-x"]);
    for (const v of ["w", "y", "z"]) expect(seen.names.get(`panel-${v}`), info).toBe("none");
  });
});
