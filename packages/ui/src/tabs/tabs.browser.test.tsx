// Tabs rows that need a real engine (design section 12): the Indicator is placed by CSS Anchor
// Positioning against the optimistic Tab, with no measurement code in the library; a committed
// switch reaches `document.startViewTransition` with the Tabs transition types; a real pointer
// click (mousedown focus, then click) dispatches once; axe finds no dangling `aria-controls`
// during a pending switch, and the reference is in place by the view transition's `ready` (#241).
import { act, render, screen } from "@testing-library/react";
import { startTransition, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axeViolations } from "../__tests__/axe.js";
import { user } from "../__tests__/browser-user.js";
import { supportsFocusgroup } from "../__tests__/engine.js";
import { deferred } from "../__tests__/helpers.js";
import { Tabs } from "./index.js";
import type { TabsValueChangeDetails } from "./index.js";
import {
  leaveActEnvironment,
  spyViewTransitions,
  unrelatedUpdateRows,
  viewTransitionFinished,
} from "../__tests__/browser-helpers.js";
import type { UnrelatedUpdateHarnessProps } from "../__tests__/browser-helpers.js";

describe("Tabs.Indicator anchor positioning", () => {
  it("is placed under the optimistic tab and moves before the action resolves", async () => {
    const d = deferred();
    render(
      <Tabs.Root defaultValue="a" valueChangeAction={() => d.promise}>
        <Tabs.List aria-label="x" style={{ position: "relative", display: "flex", gap: 40 }}>
          <Tabs.Tab value="a" style={{ width: 60 }}>
            A
          </Tabs.Tab>
          <Tabs.Tab value="b" style={{ width: 120 }}>
            B
          </Tabs.Tab>
          <Tabs.Indicator
            data-testid="indicator"
            style={{
              position: "absolute",
              bottom: 0,
              left: "anchor(left)",
              width: "anchor-size(width)",
              height: 2,
            }}
          />
        </Tabs.List>
      </Tabs.Root>,
    );
    const indicator = screen.getByTestId("indicator");
    const tabA = screen.getByRole("tab", { name: "A" });
    const tabB = screen.getByRole("tab", { name: "B" });

    const expectUnder = (el: HTMLElement) => {
      const a = el.getBoundingClientRect();
      const i = indicator.getBoundingClientRect();
      expect(Math.round(i.left)).toBe(Math.round(a.left));
      expect(Math.round(i.width)).toBe(Math.round(a.width));
    };

    expectUnder(tabA);
    await act(async () => {
      tabB.click();
    });
    // Optimistic: the action is still pending.
    expect(indicator).toHaveAttribute("data-pending", "");
    expectUnder(tabB);
    await act(async () => {
      d.resolve();
    });
    expectUnder(tabB);
  });
});

describe("Tabs view transitions", () => {
  it("a committed switch passes fsui-tabs and the direction type to startViewTransition", async () => {
    // The switch commits in the view transition's callback, after the click's `act` scope, and
    // the Panel presence settles in that commit (#241).
    leaveActEnvironment();
    const types: string[][] = [];
    // Record what React passes, then let the real transition run.
    spyViewTransitions((arg) => {
      if (typeof arg === "object" && arg.types != null) types.push([...arg.types]);
    });

    render(
      <Tabs.Root defaultValue="b" activationMode="manual">
        <Tabs.List aria-label="x">
          <Tabs.Tab value="a">A</Tabs.Tab>
          <Tabs.Tab value="b">B</Tabs.Tab>
          <Tabs.Tab value="c">C</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a" transition="auto">
          Alpha
        </Tabs.Panel>
        <Tabs.Panel value="b" transition="auto">
          Beta
        </Tabs.Panel>
        <Tabs.Panel value="c" transition="auto">
          Gamma
        </Tabs.Panel>
      </Tabs.Root>,
    );

    await user.click(screen.getByRole("tab", { name: "C" }));
    await expect.poll(() => screen.queryByText("Gamma")).not.toBeNull();
    await expect.poll(() => types.length).toBeGreaterThan(0);
    expect(types.at(-1)).toEqual(expect.arrayContaining(["fsui-tabs", "fsui-tabs-next"]));
    expect(types.at(-1)).not.toContain("fsui-tabs-prev");

    types.length = 0;
    await user.click(screen.getByRole("tab", { name: "A" }));
    await expect.poll(() => screen.queryByText("Alpha")).not.toBeNull();
    await expect.poll(() => types.length).toBeGreaterThan(0);
    expect(types.at(-1)).toEqual(expect.arrayContaining(["fsui-tabs", "fsui-tabs-prev"]));
    expect(types.at(-1)).not.toContain("fsui-tabs-next");
  });
});

describe("Tabs aria-controls names a mounted Panel only (#241, conventions 1.1.1)", () => {
  function Box({ action }: { action?: () => Promise<void> }) {
    return (
      <div data-testid="box">
        <Tabs.Root defaultValue="general" valueChangeAction={action}>
          <Tabs.List aria-label="Settings">
            <Tabs.Tab value="general">General</Tabs.Tab>
            <Tabs.Tab value="billing">Billing</Tabs.Tab>
            <Tabs.Tab value="danger">Danger</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="general" transition="auto">
            General settings
          </Tabs.Panel>
          <Tabs.Panel value="billing" transition="auto">
            Billing settings
          </Tabs.Panel>
          <Tabs.Panel value="danger" transition="auto">
            Danger zone
          </Tabs.Panel>
        </Tabs.Root>
      </div>
    );
  }
  const tab = (name: string) => screen.getByRole("tab", { name });
  const panelIdOf = (t: Element) => t.id.replace("-tab-", "-panel-");

  beforeEach(() => {
    // The Panels' `transition` commits a switch in the view transition's callback, after any
    // `act` scope, and the presence settles in that commit.
    leaveActEnvironment();
  });
  afterEach(async () => {
    await viewTransitionFinished();
  });

  it("axe: settled, during a pending switch, and after it, no violation", async () => {
    const d = deferred();
    render(<Box action={() => d.promise} />);
    const box = screen.getByTestId("box");
    await expect.poll(() => tab("Billing").hasAttribute("aria-controls")).toBe(false);
    expect(await axeViolations(box)).toEqual([]);

    tab("Billing").click();
    await expect.poll(() => tab("Billing").getAttribute("aria-selected")).toBe("true");
    expect(tab("Billing")).toHaveAttribute("data-pending");
    // The optimistic tab is selected before its Panel exists: it names nothing yet (was a
    // dangling id, `aria-valid-attr-value`).
    expect(tab("Billing")).not.toHaveAttribute("aria-controls");
    expect(tab("General")).toHaveAttribute("aria-controls", panelIdOf(tab("General")));
    expect(await axeViolations(box)).toEqual([]);

    d.resolve();
    await expect.poll(() => screen.queryByText("Billing settings")).not.toBeNull();
    // The Panel mounts in the view transition's update callback; the presence it registers
    // re-renders the Tabs in React's work after `ready` (the next row), so the text can be in the
    // DOM a frame before the reference (#270): wait for the reference, then for the transition.
    await expect
      .poll(() => tab("Billing").getAttribute("aria-controls"))
      .toBe(panelIdOf(tab("Billing")));
    await viewTransitionFinished();
    expect(tab("General")).not.toHaveAttribute("aria-controls");
    expect(await axeViolations(box)).toEqual([]);
  });

  it("Panel transition: the reference is in place when the view transition is ready", async () => {
    const { transitions } = spyViewTransitions();
    render(<Box />);
    tab("Billing").click();
    await expect.poll(() => transitions.length).toBeGreaterThan(0);
    await transitions.at(-1)!.ready;
    // The new state is captured: the Billing panel is mounted and its tab already names it.
    expect(document.getElementById(panelIdOf(tab("Billing")))).not.toBeNull();
    expect(tab("Billing")).toHaveAttribute("aria-controls", panelIdOf(tab("Billing")));
    expect(tab("General")).not.toHaveAttribute("aria-controls");
    await transitions.at(-1)!.finished;
  });
});

describe("Tabs pointer activation", () => {
  it.each(["automatic", "manual"] as const)(
    "%s: a real click dispatches exactly once",
    async (activationMode) => {
      const action = vi.fn<(next: string, details: TabsValueChangeDetails) => void>();
      render(
        <Tabs.Root defaultValue="a" activationMode={activationMode} valueChangeAction={action}>
          <Tabs.List aria-label="x">
            <Tabs.Tab value="a">A</Tabs.Tab>
            <Tabs.Tab value="b">B</Tabs.Tab>
            <Tabs.Tab value="c">C</Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>,
      );
      const tab = (name: string) => screen.getByRole("tab", { name });

      // Focus comes from outside the list (the body): only the click handler dispatches.
      await user.click(tab("B"));
      await expect.poll(() => tab("B").getAttribute("aria-selected")).toBe("true");
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]?.[0]).toBe("b");

      // Where mousedown focuses a button, focus moves from B to C before the click: in automatic
      // mode the focus handler dispatches and the click is a no-op; in manual mode the click
      // dispatches. Where it does not (WebKit on macOS follows the platform and leaves buttons
      // unfocused), the click dispatches in both modes. Either way exactly once.
      let focusedBeforeClick = false;
      let clicked = false;
      tab("C").addEventListener("focus", () => (focusedBeforeClick ||= !clicked));
      tab("C").addEventListener("click", () => (clicked = true), { capture: true });
      await user.click(tab("C"));
      await expect.poll(() => tab("C").getAttribute("aria-selected")).toBe("true");
      expect(action).toHaveBeenCalledTimes(2);
      expect(action.mock.calls[1]?.[0]).toBe("c");
      expect(action.mock.calls[1]?.[1].event?.type).toBe(
        activationMode === "automatic" && focusedBeforeClick ? "focusin" : "click",
      );
    },
  );
});

describe("Tabs.List experimental_focusGroup", () => {
  // The feature check itself is pinned per engine in __tests__/environment.browser.test.tsx.
  it.each([
    ["horizontal", "ArrowRight", "ArrowLeft"],
    ["vertical", "ArrowDown", "ArrowUp"],
  ] as const)(
    "%s: arrows, Home and End move focus natively where supported, by JS elsewhere",
    async (orientation, nextKey, prevKey) => {
      const action = vi.fn<(next: string) => void>();
      render(
        <Tabs.Root defaultValue="a" orientation={orientation} valueChangeAction={action}>
          <Tabs.List aria-label="x" experimental_focusGroup>
            <Tabs.Tab value="a">A</Tabs.Tab>
            <Tabs.Tab value="b">B</Tabs.Tab>
            <Tabs.Tab value="c">C</Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>,
      );
      const tab = (name: string) => screen.getByRole("tab", { name });
      expect(screen.getByRole("tablist")).toHaveAttribute(
        "focusgroup",
        `tablist ${orientation === "vertical" ? "block" : "inline"} wrap nomemory`,
      );
      // Chromium leaves a tabindex=-1 element out of the focusgroup, so on the native path the
      // unselected tabs drop it; elsewhere roving tabindex stays.
      await expect
        .poll(() => tab("B").getAttribute("tabindex"))
        .toBe(supportsFocusgroup ? null : "-1");

      // The JS handler calls preventDefault; the native path leaves the key to the browser's
      // default action, so a bubble listener on the document sees it not prevented.
      const prevented: boolean[] = [];
      const record = (event: KeyboardEvent) => prevented.push(event.defaultPrevented);
      document.addEventListener("keydown", record);
      try {
        await user.click(tab("A"));
        await expect.poll(() => document.activeElement).toBe(tab("A"));

        await user.keyboard(`{${nextKey}}`);
        await expect.poll(() => document.activeElement).toBe(tab("B"));
        await expect.poll(() => tab("B").getAttribute("aria-selected")).toBe("true");
        await user.keyboard("{End}");
        await expect.poll(() => document.activeElement).toBe(tab("C"));
        await user.keyboard(`{${nextKey}}`); // loop defaults to true: wraps
        await expect.poll(() => document.activeElement).toBe(tab("A"));
        await user.keyboard(`{${prevKey}}`);
        await expect.poll(() => document.activeElement).toBe(tab("C"));
        await user.keyboard("{Home}");
        await expect.poll(() => document.activeElement).toBe(tab("A"));
        await expect.poll(() => tab("A").getAttribute("aria-selected")).toBe("true");
      } finally {
        document.removeEventListener("keydown", record);
      }
      expect(prevented).toEqual(Array(5).fill(!supportsFocusgroup));
      expect(action.mock.calls.map(([next]) => next)).toEqual(["b", "c", "a", "c", "a"]);
    },
  );

  it("manual activation: Tab always enters and leaves on the selected tab, one tab stop", async () => {
    render(
      <>
        <button type="button">before</button>
        <Tabs.Root defaultValue="b" activationMode="manual">
          <Tabs.List aria-label="x" experimental_focusGroup>
            <Tabs.Tab value="a">A</Tabs.Tab>
            <Tabs.Tab value="b">B</Tabs.Tab>
            <Tabs.Tab value="c">C</Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>
        <button type="button">after</button>
      </>,
    );
    const tab = (name: string) => screen.getByRole("tab", { name });
    const button = (name: string) => screen.getByRole("button", { name });
    await expect
      .poll(() => tab("A").getAttribute("tabindex"))
      .toBe(supportsFocusgroup ? null : "-1");

    button("before").focus();
    await user.keyboard("{Tab}");
    await expect.poll(() => document.activeElement).toBe(tab("B"));
    await user.keyboard("{ArrowRight}");
    await expect.poll(() => document.activeElement).toBe(tab("C"));
    expect(tab("B")).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Tab}");
    await expect.poll(() => document.activeElement).toBe(button("after"));
    // Back in: the selected tab, not the last focused one (`nomemory` + `focusgroupstart`).
    await user.keyboard("{Shift>}{Tab}{/Shift}");
    await expect.poll(() => document.activeElement).toBe(tab("B"));
    await user.keyboard("{Shift>}{Tab}{/Shift}");
    await expect.poll(() => document.activeElement).toBe(button("before"));
  });
});

/**
 * The unrelated-update rows' harness (testing.md 10.1, #242). `keepMounted="until-found"`: a
 * switch only updates the panels' boundaries, so the rows see the type map alone. With the
 * other strategies a switch mounts or reveals a panel, and `enter` / `exit` carry the string
 * whatever caused it (the row below).
 */
function UnrelatedHarness({ transition, inside, shown, beside }: UnrelatedUpdateHarnessProps) {
  const rootProps =
    shown === undefined
      ? { defaultValue: "a" }
      : { value: shown ? "b" : "a", valueChangeAction: () => {} };
  return (
    <Tabs.Root {...rootProps}>
      <Tabs.List aria-label="Sections">
        <Tabs.Tab value="a">A</Tabs.Tab>
        <Tabs.Tab value="b" data-testid="vt-tab-b">
          B
        </Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="a" keepMounted="until-found" transition={transition}>
        {inside}
      </Tabs.Panel>
      <Tabs.Panel
        value="b"
        keepMounted="until-found"
        transition={transition}
        data-testid="vt-panel-b"
      >
        {/* Taller than panel a: a switch changes the size of a Panel around this Tabs. */}
        <div style={{ height: 80 }}>Beta</div>
      </Tabs.Panel>
      {beside}
    </Tabs.Root>
  );
}

/** The committed selection (the Tab's `aria-selected` is optimistic): panel b is shown. */
const vtSecondSelected = () => !screen.getByTestId("vt-panel-b").hasAttribute("hidden");

unrelatedUpdateRows("Tabs.Panel", {
  Harness: UnrelatedHarness,
  rests: [
    { name: "the first panel selected" },
    {
      name: "the second panel selected after a switch",
      reach: async () => {
        screen.getByTestId("vt-tab-b").click();
        await expect.poll(vtSecondSelected).toBe(true);
      },
    },
  ],
  show: async () => {},
  dispatch: {
    name: "a Tab's switch",
    run: async () => {
      screen.getByTestId("vt-tab-b").click();
      await expect.poll(vtSecondSelected).toBe(true);
    },
  },
  isShown: vtSecondSelected,
  kind: "fsui-tabs",
  // Inside the Root's element, next to the Panels, where react-dom reaches them (helper docs).
  besideBoundary: true,
  secondWraps: true,
  // An outer Tabs whose selected Panel holds the first one: the inner switch changes the outer
  // Panel's size, and the outer Panel is an ancestor of the change (conventions 5.1, reach).
  Second: ({ transition, children }) => (
    <Tabs.Root defaultValue="a">
      <Tabs.List aria-label="Other">
        <Tabs.Tab value="a">A</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel
        value="a"
        keepMounted="until-found"
        transition={transition}
        data-testid="vt-second"
      >
        {children}
      </Tabs.Panel>
    </Tabs.Root>
  ),
});

// #242: `enter` and `exit` carry the string, so a Panel that mounts or unmounts animates
// whatever caused it, a controlled parent's untyped transition included.
describe("Tabs.Panel: mount and unmount in an untyped transition (#242)", () => {
  beforeEach(() => {
    leaveActEnvironment();
  });

  it('transition="fade", keepMounted={false}: a controlled switch without a type runs one view transition (enter and exit)', async () => {
    let select: (value: string) => void = () => {};
    function Controlled() {
      const [value, setValue] = useState("a");
      select = (next) => startTransition(() => setValue(next));
      return (
        <Tabs.Root value={value} valueChangeAction={() => {}}>
          <Tabs.List aria-label="Sections">
            <Tabs.Tab value="a">A</Tabs.Tab>
            <Tabs.Tab value="b">B</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="a" transition="fade" keepMounted={false}>
            Alpha
          </Tabs.Panel>
          <Tabs.Panel value="b" transition="fade" keepMounted={false}>
            Beta
          </Tabs.Panel>
        </Tabs.Root>
      );
    }
    render(<Controlled />);
    await viewTransitionFinished();
    const vt = spyViewTransitions();
    try {
      select("b");
      await expect.poll(() => screen.queryByText("Beta")).not.toBeNull();
      expect(vt.calls()).toBe(1);
      await vt.transitions[0]!.finished;
    } finally {
      vt.restore();
    }
  });
});
