// Conventions 9.5, #298: an absolutely positioned Tabs.Indicator whose box has no width or no
// height (positioned without `anchor()` / `anchor-size()`) logs one `console.warn`. Only a
// browser lays out the Indicator, so every row is here.
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { addStyle, flushFor } from "../__tests__/browser-helpers.js";
import { silenceWarnings } from "../__tests__/helpers.js";
import { Tabs } from "./index.js";

const HINT = "Tabs.Indicator: the indicator has no";

const supportsAnchoring = CSS.supports("anchor-name: --a");

function hints(warn: ReturnType<typeof silenceWarnings>): string[] {
  return warn.mock.calls.map(([message]) => String(message)).filter((m) => m.includes(HINT));
}

function Settings({
  value,
  defaultValue = "general",
  hidden = false,
  orientation,
  indicator,
}: {
  value?: string | null;
  defaultValue?: string | null;
  hidden?: boolean;
  orientation?: "vertical";
  indicator?: ReactNode;
}) {
  return (
    <div style={hidden ? { display: "none" } : undefined}>
      <Tabs.Root
        {...(value !== undefined ? { value, onValueChange: () => {} } : { defaultValue })}
        orientation={orientation}
      >
        <Tabs.List className="list" aria-label="Settings">
          <Tabs.Tab value="general">General</Tabs.Tab>
          <Tabs.Tab value="billing">Billing</Tabs.Tab>
          <Tabs.Indicator className="indicator">{indicator}</Tabs.Indicator>
        </Tabs.List>
        <Tabs.Panel value="general">General settings</Tabs.Panel>
        <Tabs.Panel value="billing">Billing settings</Tabs.Panel>
      </Tabs.Root>
    </div>
  );
}

const LIST = ".list { position: relative; display: flex; }";
// The dogfood stylesheet (run 11, F13): no anchor sizing, so the empty span has no width.
const UNANCHORED = `${LIST} .indicator { position: absolute; bottom: 0; height: 2px; background: red; }`;
const ANCHORED = `${LIST} .indicator { position: absolute; bottom: 0; left: anchor(left);
  width: anchor-size(width); height: 2px; background: red; }`;

describe("Tabs.Indicator without anchor sizing (#298)", () => {
  it.runIf(supportsAnchoring)("warns once, naming the missing width and the fix", async () => {
    const warn = silenceWarnings();
    addStyle(UNANCHORED);
    render(
      <>
        <Settings />
        <Settings />
      </>,
    );
    await flushFor();
    expect(hints(warn)).toEqual([expect.stringContaining("has no width, so it draws nothing")]);
    expect(hints(warn)[0]).toContain("width: anchor-size(width)");
  });

  it.runIf(!supportsAnchoring)("an engine without anchor positioning: no hint", async () => {
    const warn = silenceWarnings();
    addStyle(UNANCHORED);
    render(<Settings />);
    await flushFor();
    expect(hints(warn)).toEqual([]);
  });

  it("anchored with anchor() / anchor-size(): no hint", async () => {
    const warn = silenceWarnings();
    addStyle(ANCHORED);
    render(<Settings />);
    await flushFor();
    if (supportsAnchoring) {
      expect(document.querySelector(".indicator")!.getBoundingClientRect().width).toBeGreaterThan(
        0,
      );
    }
    expect(hints(warn)).toEqual([]);
  });

  it("an unstyled Indicator, or one drawn by a pseudo-element: no hint", async () => {
    const warn = silenceWarnings();
    const remove = addStyle(LIST);
    const { unmount } = render(<Settings />);
    await flushFor();
    unmount();
    remove();
    addStyle(
      `${UNANCHORED} .indicator::after { content: ""; position: absolute; inset: 0 -20px; }`,
    );
    render(<Settings />);
    await flushFor();
    expect(hints(warn)).toEqual([]);
  });

  it("inside a hidden subtree: no hint", async () => {
    const warn = silenceWarnings();
    addStyle(UNANCHORED);
    render(<Settings hidden />);
    await flushFor();
    expect(hints(warn)).toEqual([]);
  });

  it("an entry from zero width: no hint once it has grown", async () => {
    const warn = silenceWarnings();
    addStyle(`${ANCHORED} .indicator { transition: width 150ms; }
      @starting-style { .indicator { width: 0; } }`);
    render(<Settings />);
    await flushFor(300);
    expect(hints(warn)).toEqual([]);
  });

  // #298 review, item 1: a zero-height line drawn by a box-shadow or an outline is visible.
  it.each([
    ["a spread box-shadow", "box-shadow: 0 0 0 1px red;"],
    ["an outline", "outline: 1px solid red;"],
  ])("a zero-height Indicator drawn with %s: no hint", async (_name, draw) => {
    const warn = silenceWarnings();
    addStyle(`${LIST} .indicator { position: absolute; bottom: 1px; left: anchor(left);
      width: anchor-size(width); height: 0; ${draw} }`);
    render(<Settings />);
    await flushFor();
    if (supportsAnchoring) {
      const box = document.querySelector(".indicator")!.getBoundingClientRect();
      expect([box.width > 0, box.height]).toEqual([true, 0]);
    }
    expect(hints(warn)).toEqual([]);
  });

  it.runIf(supportsAnchoring)(
    "a vertical list without anchor sizing: names the height",
    async () => {
      const warn = silenceWarnings();
      addStyle(`.list { position: relative; display: flex; flex-direction: column; }
      .indicator { position: absolute; left: 0; width: 2px; background: red; }`);
      render(<Settings orientation="vertical" />);
      await flushFor();
      expect(hints(warn)).toEqual([expect.stringContaining("has no height, so it draws nothing")]);
    },
  );

  it("an Indicator with content on a zero-size box: no hint", async () => {
    const warn = silenceWarnings();
    // The child is out of flow: the Indicator's own box stays zero-width, the child draws.
    addStyle(`${UNANCHORED} .indicator i { position: absolute; inset: 0 -20px; background: red; }`);
    render(<Settings indicator={<i />} />);
    await flushFor();
    if (supportsAnchoring) {
      expect(document.querySelector(".indicator")!.getBoundingClientRect().width).toBe(0);
    }
    expect(hints(warn)).toEqual([]);
  });

  it.runIf(supportsAnchoring)("an infinite animation does not hold the check", async () => {
    const warn = silenceWarnings();
    addStyle(`${UNANCHORED} @keyframes fsui-pulse-probe { to { opacity: 0.5; } }
      .indicator { animation: fsui-pulse-probe 1s infinite; }`);
    render(<Settings />);
    await flushFor();
    expect(hints(warn)).toHaveLength(1);
  });

  it.runIf(supportsAnchoring)("checked again when a selection appears", async () => {
    const warn = silenceWarnings();
    addStyle(UNANCHORED);
    const { rerender } = render(<Settings value={null} />);
    await flushFor();
    expect(document.querySelector(".indicator")).toHaveAttribute("hidden");
    expect(hints(warn)).toEqual([]);
    rerender(<Settings value="billing" />);
    await flushFor();
    expect(hints(warn)).toHaveLength(1);
  });
});
