// Temporary probe for #242 (not committed): which unchanged boundaries does an unrelated
// transition name?
import { render } from "@testing-library/react";
import { startTransition, useState, ViewTransition } from "react";
import type { ReactNode } from "react";
import { expect, it } from "vitest";
import { server } from "vitest/browser";
import { Tabs } from "../tabs/index.js";
import { Accordion } from "../accordion/index.js";
import { Collapsible } from "../collapsible/index.js";
import {
  spyViewTransitions,
  viewTransitionFinished,
  leaveActEnvironment,
} from "../__tests__/browser-helpers.js";

const lines: string[] = [];
let bump = () => {};
function U() {
  const [n, setN] = useState(0);
  bump = () => startTransition(() => setN((v) => v + 1));
  return <output data-testid="u">{n}</output>;
}
const vt = (
  <ViewTransition default="fade">
    <div>x</div>
  </ViewTransition>
);
const variants: [string, ReactNode][] = [
  [
    "div>[U, VT]",
    <div>
      <U />
      {vt}
    </div>,
  ],
  [
    "div>[U, div>VT]",
    <div>
      <U />
      <div>{vt}</div>
    </div>,
  ],
  [
    "div>[U, div>div>VT]",
    <div>
      <U />
      <div>
        <div>{vt}</div>
      </div>
    </div>,
  ],
  [
    "div>[div>U, div>VT]",
    <div>
      <div>
        <U />
      </div>
      <div>{vt}</div>
    </div>,
  ],
  [
    "div>[VT, U]",
    <div>
      {vt}
      <U />
    </div>,
  ],
  [
    "div>[div>VT, U]",
    <div>
      <div>{vt}</div>
      <U />
    </div>,
  ],
];
const map = { default: "fade" };
variants.push(
  [
    "div>[U, div>VTmap]",
    <div>
      <U />
      <div>
        <ViewTransition default={map}>
          <div>x</div>
        </ViewTransition>
      </div>
    </div>,
  ],
  [
    "div>[U, div>VT>details]",
    <div>
      <U />
      <div>
        <ViewTransition default="fade">
          <details open>
            <summary>s</summary>x
          </details>
        </ViewTransition>
      </div>
    </div>,
  ],
  [
    "Tabs map",
    <div>
      <U />
      <Tabs.Root defaultValue="a">
        <Tabs.List aria-label="t">
          <Tabs.Tab value="a">A</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a" transition={map}>
          x
        </Tabs.Panel>
      </Tabs.Root>
    </div>,
  ],
  [
    "Tabs map until-found",
    <div>
      <U />
      <Tabs.Root defaultValue="a">
        <Tabs.List aria-label="t">
          <Tabs.Tab value="a">A</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a" keepMounted="until-found" transition={map}>
          x
        </Tabs.Panel>
      </Tabs.Root>
    </div>,
  ],
  [
    "Accordion map",
    <div>
      <U />
      <Accordion.Root defaultValue={[]}>
        <Accordion.Item value="a" transition={map}>
          <Accordion.Trigger>A</Accordion.Trigger>
          <Accordion.Panel>x</Accordion.Panel>
        </Accordion.Item>
      </Accordion.Root>
    </div>,
  ],
  [
    "Collapsible map",
    <div>
      <U />
      <Collapsible.Root defaultOpen={false} transition={map}>
        <Collapsible.Trigger>A</Collapsible.Trigger>
        <Collapsible.Panel>x</Collapsible.Panel>
      </Collapsible.Root>
    </div>,
  ],
);
for (const [name, tree] of variants) {
  it(name, async () => {
    leaveActEnvironment();
    render(tree);
    await viewTransitionFinished();
    const spy = spyViewTransitions();
    const before = document.querySelector("[data-testid=u]")!.textContent;
    bump();
    await expect
      .poll(() => document.querySelector("[data-testid=u]")!.textContent)
      .not.toBe(before);
    await viewTransitionFinished();
    lines.push(`[${server.browser}] ${name}: ${spy.calls()}`);
    spy.restore();
  });
}
it("report", () => {
  expect(lines).toEqual([]);
});
