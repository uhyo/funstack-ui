// A panel that was selected once stays mounted (tabs.md 5.1, 5.2). What needs a real
// `display: none` is in kept-panel.browser.test.tsx and tabs-form.browser.test.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Activity, StrictMode, Suspense, use, useEffect, useLayoutEffect, useState } from "react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { createSuspender, deferred, setupUser, flushTasks } from "../__tests__/helpers.js";
import { Field } from "../field/index.js";
import { Form } from "../form/index.js";
import { NumberField } from "../number-field/index.js";
import { Slider } from "../slider/index.js";
import { Tabs } from "./index.js";
import type { TabsPanelProps } from "./index.js";
import { panelId, panelValue } from "./tabs-ids.js";

const tab = (name: string) => screen.getByRole("tab", { name });
const panel = (value: string) => document.querySelector(`[data-testid="panel-${value}"]`);

function App({
  panels = {},
  children = (value) => <input aria-label={`input ${value}`} />,
  initial = "a",
}: {
  panels?: Partial<TabsPanelProps>;
  children?: (value: string) => ReactNode;
  initial?: string;
}) {
  return (
    <Tabs.Root defaultValue={initial}>
      <Tabs.List aria-label="Sections">
        {["a", "b", "c"].map((value) => (
          <Tabs.Tab key={value} value={value}>
            {value}
          </Tabs.Tab>
        ))}
      </Tabs.List>
      {["a", "b", "c"].map((value) => (
        <Tabs.Panel key={value} value={value} data-testid={`panel-${value}`} {...panels}>
          {children(value)}
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  );
}

describe("which panels are mounted", () => {
  const mounted = () => ["a", "b", "c"].filter((value) => panel(value) !== null).join("");

  it("default: from the first selection on, the initial one included; the text stays", async () => {
    const user = setupUser();
    render(<App />);
    expect(mounted()).toBe("a");
    await user.type(screen.getByLabelText("input a"), "typed");
    await user.click(tab("b"));
    expect(mounted()).toBe("ab");
    expect(panel("a")).not.toBeVisible();
    expect(panel("a")).not.toHaveAttribute("data-selected");
    // Not referenced while it is hidden (conventions 1.1.1).
    expect(tab("a")).not.toHaveAttribute("aria-controls");
    expect(tab("b")).toHaveAttribute("aria-controls", panel("b")!.id);
    expect(screen.getAllByRole("tabpanel")).toEqual([panel("b")]);
    await user.click(tab("a"));
    expect(screen.getByLabelText("input a")).toHaveValue("typed");
    expect(panel("a")).toBeVisible();
    expect(mounted()).toBe("ab");
  });

  it("`false`: the selected panel only, from nothing each time", async () => {
    const user = setupUser();
    render(<App panels={{ keepMounted: false }} />);
    await user.type(screen.getByLabelText("input a"), "typed");
    await user.click(tab("b"));
    expect(mounted()).toBe("b");
    await user.click(tab("a"));
    expect(mounted()).toBe("a");
    expect(screen.getByLabelText("input a")).toHaveValue("");
  });

  it("`true`: every panel, those never selected too", () => {
    render(<App panels={{ keepMounted: true }} />);
    expect(mounted()).toBe("abc");
    expect(panel("c")).not.toBeVisible();
  });

  // The hidden fields are for a submission before the hydration (design 5.4 point 4).
  it.each([undefined, true, false])("keepMounted %s: the server HTML", (keepMounted) => {
    const html = renderToString(<App panels={{ keepMounted }} />);
    expect(html).toContain("input a");
    expect(html.includes("input b")).toBe(keepMounted === true);
    const page = new DOMParser().parseFromString(html, "text/html");
    const [a, ...others] = page.querySelectorAll<HTMLElement>("[role=tabpanel]");
    expect(a!.hasAttribute("hidden")).toBe(false);
    expect(a!.style.display).toBe("");
    expect(others.map((other) => [other.getAttribute("hidden"), other.style.display])).toEqual(
      others.map(() => ["", "none"]),
    );
  });

  // Design 5.4 point 2: under a `Form.Root` the first render is right already.
  it("in a Form.Root the fields of a hidden panel are there with the first commit", () => {
    const seen: string[][] = [];
    function Page() {
      useLayoutEffect(() => {
        seen.push([...document.querySelectorAll("form input")].map((el) => el.ariaLabel!));
      }, []);
      return <App panels={{ keepMounted: true }} />;
    }
    render(
      <Form.Root action={() => {}}>
        <Page />
      </Form.Root>,
    );
    expect(seen).toEqual([["input a", "input b", "input c"]]);
  });

  it("a panel selected and left before it was on screen was not visited", async () => {
    const suspender = createSuspender();
    suspender.resolve("a");
    suspender.resolve("c");
    const user = setupUser();
    render(
      <Suspense fallback="loading">
        <App>{(value) => <suspender.Suspender value={value} />}</App>
      </Suspense>,
    );
    await user.click(tab("b"));
    await user.click(tab("c"));
    expect(mounted()).toBe("ac");
  });
});

describe("effects and requests", () => {
  for (const strict of [false, true]) {
    it(`effects stop and run again; the state initialiser does not (StrictMode: ${strict})`, async () => {
      const live = new Set<string>();
      const initialiser = vi.fn(() => 0);
      function Content({ value }: { value: string }) {
        useState(initialiser);
        useLayoutEffect(() => {
          live.add(`layout ${value}`);
          return () => void live.delete(`layout ${value}`);
        }, [value]);
        useEffect(() => {
          live.add(`effect ${value}`);
          return () => void live.delete(`effect ${value}`);
        }, [value]);
        return value;
      }
      const user = setupUser();
      const app = <App>{(value) => <Content value={value} />}</App>;
      render(strict ? <StrictMode>{app}</StrictMode> : app);
      await user.click(tab("b"));
      expect([...live].sort()).toEqual(["effect b", "layout b"]);
      const calls = initialiser.mock.calls.length;
      await user.click(tab("a"));
      expect([...live].sort()).toEqual(["effect a", "layout a"]);
      expect(initialiser).toHaveBeenCalledTimes(calls);
    });
  }

  it("a request made during the first visit is not made again", async () => {
    const requests: string[] = [];
    function Content({ value }: { value: string }) {
      const [request] = useState(() => {
        requests.push(value);
        return Promise.resolve(`data ${value}`);
      });
      return (
        <Suspense fallback="loading">
          <Data request={request} />
        </Suspense>
      );
    }
    function Data({ request }: { request: Promise<string> }) {
      return use(request);
    }
    const user = setupUser();
    render(<App>{(value) => <Content value={value} />}</App>);
    await user.click(tab("b"));
    await flushTasks(3);
    await user.click(tab("a"));
    await user.click(tab("b"));
    expect(panel("b")).toHaveTextContent("data b");
    expect(requests).toEqual(["a", "b"]);
  });
});

it("panelValue is the inverse of panelId", () => {
  for (const value of ["a", "a b", "a_20_", "_", "日本😀", "x-panel-y", ""]) {
    expect(panelValue("_r_1_", panelId("_r_1_", value))).toBe(value);
  }
  expect(panelValue("_r_1_", "_r_11_-panel-a")).toBeNull();
  expect(panelValue("_r_1_", "")).toBeNull();
});

describe("a gesture an <Activity> interrupts (internal-hooks.md 3.8 rule 12)", () => {
  function Host({
    commit,
    mode = "visible",
    show = true,
  }: {
    commit: (value: number | null) => void;
    mode?: "visible" | "hidden";
    show?: boolean;
  }) {
    return (
      <Activity mode={mode}>
        {show && (
          <>
            <Slider.Root defaultValue={50} valueCommitAction={commit}>
              <Slider.Track>
                <Slider.Thumb aria-label="Volume" />
              </Slider.Track>
            </Slider.Root>
            <NumberField.Root defaultValue={5} valueCommitAction={commit}>
              <NumberField.Input aria-label="n" />
              <NumberField.Increment data-testid="inc" />
            </NumberField.Root>
          </>
        )}
      </Activity>
    );
  }
  /** A key held on the range: `input` came, the `change` or the `keyup` not yet. */
  const holdKey = () => {
    fireEvent.input(screen.getByRole("slider"), { target: { value: "51" } });
    fireEvent.pointerDown(screen.getByTestId("inc"), { button: 0, isPrimary: true, pointerId: 1 });
  };

  it("hidden: ends on the last value, once", async () => {
    const commit = vi.fn();
    const { rerender } = render(<Host commit={commit} />);
    holdKey();
    expect(commit).not.toHaveBeenCalled();
    rerender(<Host commit={commit} mode="hidden" />);
    await flushTasks(3);
    expect(commit.mock.calls.map(([value]) => value).sort()).toEqual([51, 6]);
    rerender(<Host commit={commit} />);
    await flushTasks(3);
    expect(commit).toHaveBeenCalledTimes(2);
  });

  it("the Thumb that was moved is the pending one", async () => {
    const save = deferred();
    const app = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <Slider.Root defaultValue={[20, 50]} valueCommitAction={() => save.promise}>
          <Slider.Track>
            <Slider.Thumb index={0} aria-label="From" data-testid="from" />
            <Slider.Thumb index={1} aria-label="To" data-testid="to" />
          </Slider.Track>
        </Slider.Root>
      </Activity>
    );
    const { rerender } = render(app("visible"));
    fireEvent.input(screen.getByRole("slider", { name: "To" }), { target: { value: "51" } });
    rerender(app("hidden"));
    await flushTasks(2);
    rerender(app("visible"));
    await flushTasks(2);
    expect(screen.getByTestId("to")).toHaveAttribute("data-pending");
    expect(screen.getByTestId("from")).not.toHaveAttribute("data-pending");
    // Before the unmount: React throws for an action that outlives a hidden boundary (#331).
    await act(async () => save.resolve());
  });

  it.each(["visible", "hidden"] as const)("unmounted while %s: saves nothing", async (mode) => {
    const commit = vi.fn();
    const { rerender } = render(<Host commit={commit} />);
    if (mode === "hidden") rerender(<Host commit={commit} mode="hidden" />);
    else holdKey();
    rerender(<Host commit={commit} mode={mode} show={false} />);
    await flushTasks(3);
    expect(commit).not.toHaveBeenCalled();
  });
});
