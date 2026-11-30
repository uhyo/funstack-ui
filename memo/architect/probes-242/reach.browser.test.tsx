// Probe for #242 (architect, design/242c): which boundaries react-dom 19.3.1 names in a commit
// that changes something else. Reports through a failing `report` test on purpose.
import { render, screen } from "@testing-library/react";
import { addTransitionType, startTransition, useState, ViewTransition } from "react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { server } from "vitest/browser";
import { leaveActEnvironment, sleep, viewTransitionFinished } from "../__tests__/browser-helpers.js";

const lines: string[] = [];
let calls = 0;
let named: string[] = [];
let original: typeof document.startViewTransition;
beforeEach(() => {
  leaveActEnvironment();
  calls = 0; named = [];
  original = document.startViewTransition;
  document.startViewTransition = function (this: Document, arg: any) {
    calls++;
    // names present when React asks for the transition = what it named before mutation
    named = [...document.querySelectorAll<HTMLElement>("[data-b]")].filter((e) => e.style.viewTransitionName !== "").map((e) => e.dataset.b!);
    return original.call(this, arg);
  } as typeof document.startViewTransition;
});
afterEach(async () => { await viewTransitionFinished(); document.startViewTransition = original; });

const B = ({ id = "b", children }: { id?: string; children?: ReactNode }) => (
  <ViewTransition default={{ k: "fade", default: "fade" }}><div data-b={id} style={{ minHeight: 20 }}>{children}</div></ViewTransition>
);
const Fn = ({ children }: { children: ReactNode }) => <>{children}</>;
function U({ grow }: { grow?: boolean }) {
  const [n, setN] = useState(0);
  return <p data-testid="u" style={{ height: grow ? 20 + n * 20 : undefined }} onClick={() => startTransition(() => { addTransitionType("k"); setN((x) => x + 1); })}>{n}</p>;
}
const layouts: Record<string, ReactNode> = {
  "div>[U, B]": <div><U /><B /></div>,
  "div>[U, div>B]": <div><U /><div><B /></div></div>,
  "div>[U, div>div>B]": <div><U /><div><div><B /></div></div></div>,
  "div>[U, Fn>Fn>B]": <div><U /><Fn><Fn><B /></Fn></Fn></div>,
  "div>[U, Fn>div>B]": <div><U /><Fn><div><B /></div></Fn></div>,
  "div>[U, div>Fn>B]": <div><U /><div><Fn><B /></Fn></div></div>,
  "div>[div>U, div>B]": <div><div><U /></div><div><B /></div></div>,
  "div>[div>div>U, B]": <div><div><div><U /></div></div><B /></div>,
  "div>[div>[U, div>B], x]  (U inside the same root element)": <div><div><U /><div><B /></div></div><span /></div>,
  "B(outer) > U  (ancestor)": <B id="outer"><U /></B>,
  "B(outer) > div > div > U  (ancestor, deep)": <B id="outer"><div><div><U /></div></div></B>,
  "B(outer) > div > B(inner) > U grows  (nested, inner resizes)": <B id="outer"><div><B id="inner"><U grow /></B></div></B>,
  "B(outer) > div > B(inner) > U  (nested, no resize)": <B id="outer"><div><B id="inner"><U /></B></div></B>,
};
for (const [name, ui] of Object.entries(layouts)) {
  it(name, async () => {
    render(ui);
    await sleep(50);
    screen.getByTestId("u").click();
    await sleep(120);
    const playing = [...new Set(document.documentElement.getAnimations({ subtree: true })
      .map((a) => (a.effect as KeyframeEffect).pseudoElement ?? "")
      .filter((p) => /view-transition-(old|new)\(/.test(p) && !p.includes("root")))];
    const hidden = document.documentElement.getAnimations({ subtree: true })
      .filter((a) => /view-transition-group\((?!root)/.test((a.effect as KeyframeEffect).pseudoElement ?? "") && !(a as CSSAnimation).animationName).length;
    await sleep(500);
    lines.push(`[reach] ${server.browser} ${name}: calls=${calls} named=[${named}] images=${playing.length} hiddenGroups=${hidden}`);
  });
}
it("report", () => { expect.fail("\n" + lines.join("\n")); });
