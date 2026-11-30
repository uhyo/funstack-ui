// Accordion rows that need a real engine (issue #22; see the note at the top of
// accordion.test.tsx): Enter/Space on a focused <summary> synthesize the click the library
// intercepts, `<details name>` exclusivity, a script-driven `open` flip standing in for
// find-in-page, and clicks on form controls nested inside the summary. Runs in headless
// Chromium through vitest browser mode.
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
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
function UnrelatedHarness({ transition, inside, shown }: UnrelatedUpdateHarnessProps) {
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
  controlledType: "fsui-accordion-open",
  contrast: "inside",
});

// #242, accordion.md 8.3: types belong to the commit, so every Item with a string is named when
// any item opens, and the open items below the opening one slide to their new place. What the
// design says of an item that neither changed nor moved ("hidden by React") does not hold in
// react-dom 19.3.1: React hides unchanged boundaries only in a commit where no boundary changed,
// so the item above keeps its name and plays the class on identical old and new images (same
// with a hand-written map). Pinned so a React change is noticed (memo/developer/issue-242.md).
describe("Accordion siblings with a string transition (#242)", () => {
  beforeEach(() => {
    leaveActEnvironment();
    addStyle(`
      ::view-transition-old(.slide) { animation: 80ms both sibling-out; }
      ::view-transition-new(.slide) { animation: 80ms both sibling-in; }
      @keyframes sibling-out { to { opacity: 0; } }
      @keyframes sibling-in { from { opacity: 0; } }
    `);
  });
  afterEach(async () => {
    await viewTransitionFinished();
  });

  it('transition="slide" on every Item: opening one names every item; the open items below it move, the one above does not move but plays the class', async () => {
    render(
      <Accordion.Root defaultValue={["w", "y", "z"]}>
        {(["w", "x", "y", "z"] as const).map((v) => (
          <Accordion.Item key={v} value={v} data-testid={`item-${v}`} transition="slide">
            <Accordion.Trigger data-testid={`trigger-${v}`}>{v}</Accordion.Trigger>
            <Accordion.Panel>
              <div style={{ height: 40 }}>{`panel ${v}`}</div>
            </Accordion.Panel>
          </Accordion.Item>
        ))}
      </Accordion.Root>,
    );
    await viewTransitionFinished();
    // React writes each named boundary's `view-transition-name` before it calls
    // startViewTransition: read them there to tell the items' groups apart.
    const names = new Map<string, string>();
    const vt = spyViewTransitions(() => {
      for (const v of ["w", "x", "y", "z"]) {
        names.set(v, getComputedStyle(item(v)).getPropertyValue("view-transition-name"));
      }
    });
    try {
      trigger("x").click();
      await expect.poll(() => vt.calls()).toBe(1);
      await vt.transitions[0]!.ready;
      const animations = document.getAnimations();
      /** The items whose group's UA animation changes the transform (it moves). */
      const moved = ["w", "x", "y", "z"].filter((v) =>
        animations.some((animation) => {
          if (
            (animation as CSSAnimation).animationName !==
            `-ua-view-transition-group-anim-${names.get(v)}`
          ) {
            return false;
          }
          const frames = (animation.effect as KeyframeEffect).getKeyframes();
          return frames[0]?.["transform"] !== frames.at(-1)?.["transform"];
        }),
      );
      /** The items whose images play the `slide` class. */
      const playing = ["w", "x", "y", "z"].filter((v) =>
        animations.some(
          (animation) =>
            (animation as CSSAnimation).animationName === "sibling-in" &&
            (animation.effect as KeyframeEffect).pseudoElement ===
              `::view-transition-new(${names.get(v)})`,
        ),
      );
      const seen = JSON.stringify({ names: [...names], moved, playing });
      await vt.transitions[0]!.finished;
      // Every item with the string was named in the commit (the types are the commit's).
      for (const v of ["w", "x", "y", "z"]) expect(names.get(v), seen).not.toBe("none");
      expect(moved, seen).toEqual(expect.arrayContaining(["y", "z"]));
      expect(moved, seen).not.toContain("w");
      // react-dom 19.3.1: not hidden (see the note above the describe block).
      expect(playing, seen).toEqual(["w", "x", "y", "z"]);
      expect(vt.calls()).toBe(1);
    } finally {
      vt.restore();
    }
  });
});
