// Temporary probe for #242 (not committed): what do unchanged open siblings do?
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { server } from "vitest/browser";
import { Accordion } from "../accordion/index.js";
import {
  addStyle,
  leaveActEnvironment,
  spyViewTransitions,
  viewTransitionFinished,
} from "../__tests__/browser-helpers.js";

const lines: string[] = [];
const ids = ["w", "x", "y", "z"];

for (const variant of ["slide", "map"] as const) {
  it(variant, async () => {
    leaveActEnvironment();
    addStyle(`
      ::view-transition-old(.slide) { animation: 100ms both probe-out; }
      ::view-transition-new(.slide) { animation: 100ms both probe-in; }
      @keyframes probe-out { to { transform: translateX(-20px); opacity: 0; } }
      @keyframes probe-in { from { transform: translateX(20px); opacity: 0; } }
    `);
    const t =
      variant === "slide"
        ? "slide"
        : { "fsui-accordion-open": "slide", "fsui-accordion-close": "slide", default: "none" };
    render(
      <Accordion.Root defaultValue={["w", "y", "z"]}>
        {ids.map((v) => (
          <Accordion.Item key={v} value={v} data-testid={`item-${v}`} transition={t}>
            <Accordion.Trigger data-testid={`trigger-${v}`}>{v}</Accordion.Trigger>
            <Accordion.Panel>
              <div style={{ height: 40 }}>{`panel ${v}`}</div>
            </Accordion.Panel>
          </Accordion.Item>
        ))}
      </Accordion.Root>,
    );
    await viewTransitionFinished();
    const names = new Map<string, string>();
    const vt = spyViewTransitions(() => {
      for (const v of ids) {
        names.set(
          v,
          getComputedStyle(screen.getByTestId(`item-${v}`)).getPropertyValue(
            "view-transition-name",
          ),
        );
      }
    });
    screen.getByTestId("trigger-x").click();
    await expect.poll(() => vt.calls()).toBe(1);
    await vt.transitions[0]!.ready;
    const per: Record<string, string[]> = {};
    for (const a of document.getAnimations()) {
      const e = a.effect as KeyframeEffect;
      const pe = e.pseudoElement ?? "";
      const v = ids.find((id) => pe.endsWith(`(${names.get(id)})`)) ?? pe;
      (per[v] ??= []).push(
        `${pe.replace(/\(.*\)/, "")}:${(a as CSSAnimation).animationName ?? "script"}:${e.getTiming().duration}`,
      );
    }
    const after = ids.map(
      (v) =>
        `${v}=${getComputedStyle(screen.getByTestId(`item-${v}`)).getPropertyValue("view-transition-name")}`,
    );
    await vt.transitions[0]!.finished;
    lines.push(
      `[${server.browser}] ${variant}: names=${JSON.stringify([...names])} afterMut=${after} anims=${JSON.stringify(per)}`,
    );
    vt.restore();
  });
}

it("report", () => {
  expect(lines).toEqual([]);
});
