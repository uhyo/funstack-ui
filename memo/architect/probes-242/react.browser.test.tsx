// Probe for #242 (architect). Pure React: when does an unrelated transition start a view transition?
import { render, screen } from "@testing-library/react";
import { addTransitionType, startTransition, useState, ViewTransition } from "react";
import type { ReactNode, ViewTransitionClass } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { server } from "vitest/browser";
import { mouse } from "../__tests__/browser-commands.js";
import { leaveActEnvironment, sleep, viewTransitionFinished } from "../__tests__/browser-helpers.js";

interface Rec { start: number; ready?: number; end?: number; anims?: string[]; vtBox?: string }
let recs: Rec[] = [];
const lines: string[] = [];
let original: typeof document.startViewTransition;
beforeEach(() => {
  leaveActEnvironment();
  recs = [];
  original = document.startViewTransition;
  document.startViewTransition = function (this: Document, arg: any) {
    const rec: Rec = { start: performance.now() };
    recs.push(rec);
    const t = original.call(this, arg);
    t.ready.then(() => {
      rec.ready = performance.now();
      rec.anims = document.documentElement.getAnimations({ subtree: true }).map((a) => {
        const e = a.effect as KeyframeEffect;
        return `${e.pseudoElement} ${e.getTiming().duration}ms ${(a as CSSAnimation).animationName ?? "script"}`;
      });
      const cs = getComputedStyle(document.documentElement, "::view-transition");
      rec.vtBox = `${cs.width}x${cs.height} pe=${cs.pointerEvents}`;
    }, () => {});
    t.finished.then(() => { rec.end = performance.now(); });
    return t;
  } as typeof document.startViewTransition;
});
afterEach(async () => {
  await viewTransitionFinished();
  document.startViewTransition = original;
});

function Unrelated({ children, urgent, type }: { children?: ReactNode; urgent?: boolean; type?: string }) {
  const [n, setN] = useState(0);
  const [clicks, setClicks] = useState(0);
  return (
    <div id="approot">
      <button data-testid="go" onClick={() => {
        if (urgent) setN((x) => x + 1);
        else startTransition(() => { if (type) addTransitionType(type); setN((x) => x + 1); });
      }}>go</button>
      <p data-testid="n">{n}</p>
      <button data-testid="target" style={{ display: "block", width: 200, height: 40 }} onClick={() => setClicks((c) => c + 1)}>target</button>
      <input data-testid="typed" />
      <output data-testid="clicks">{clicks}</output>
      {children}
    </div>
  );
}

async function run(label: string, ui: ReactNode, opts: { css?: string } = {}) {
  const style = document.createElement("style");
  style.textContent = opts.css ?? "";
  document.head.append(style);
  try {
    render(ui);
    await sleep(100);
    const target = screen.getByTestId("target");
    const box = target.getBoundingClientRect();
    const x = box.left + 10, y = box.top + 10;
    const hits: string[] = [];
    let sampling = true;
    const t0 = performance.now();
    screen.getByTestId("go").click();
    (function sample() {
      if (!sampling) return;
      const el = document.elementFromPoint(x, y);
      hits.push(`${Math.round(performance.now() - t0)}:${el?.tagName}${el?.id ? "#" + el.id : ""}`);
      setTimeout(sample, 16);
    })();
    // a real click 60ms in
    await sleep(60);
    const before = performance.now();
    await mouse.down(x, y); await mouse.up(x, y);
    const clickReturned = performance.now() - before;
    const clicksAt = screen.getByTestId("clicks").textContent;
    await sleep(600);
    sampling = false;
    const dedup: string[] = [];
    for (const h of hits) { const tag = h.split(":")[1]; if (dedup.length === 0 || dedup[dedup.length - 1].split(":")[1] !== tag) dedup.push(h); }
    lines.push(`[242] ${server.browser} ${label}: n=${screen.getByTestId("n").textContent} vts=${recs.length} ` +
      recs.map((r) => `dur=${r.end !== undefined ? Math.round(r.end - r.start) : "?"} ready@${r.ready !== undefined ? Math.round(r.ready - r.start) : "?"} box=${r.vtBox} anims=[${r.anims?.join("; ")}]`).join(" | ") +
      ` hits=${dedup.join(",")} clickReturned=${Math.round(clickReturned)}ms clicksRightAfter=${clicksAt} clicksFinal=${screen.getByTestId("clicks").textContent}`);
  } finally {
    style.remove();
  }
}

const fadeCss = `::view-transition-old(.fade),::view-transition-new(.fade){animation-duration:300ms}`;

it("A none: no boundary", () => run("A no boundary", <Unrelated />));
it("B visible boundary fade", () => run("B visible fade", <Unrelated><ViewTransition default="fade"><div style={{ height: 50 }}>box</div></ViewTransition></Unrelated>, { css: fadeCss }));
it("C closed dialog fade", () => run("C closed dialog fade", <Unrelated><ViewTransition default="fade"><dialog>closed</dialog></ViewTransition></Unrelated>, { css: fadeCss }));
it("D closed popover fade", () => run("D closed popover fade", <Unrelated><ViewTransition default="fade"><div popover="auto">closed</div></ViewTransition></Unrelated>, { css: fadeCss }));
it("E visible boundary map none", () => run("E visible map default none", <Unrelated><ViewTransition default={{ x: "fade", default: "none" } as ViewTransitionClass}><div style={{ height: 50 }}>box</div></ViewTransition></Unrelated>, { css: fadeCss }));
it("F visible boundary fade, urgent update", () => run("F visible fade urgent", <Unrelated urgent><ViewTransition default="fade"><div style={{ height: 50 }}>box</div></ViewTransition></Unrelated>, { css: fadeCss }));
it("G visible boundary fade + pointer-events none", () => run("G visible fade pe-none", <Unrelated><ViewTransition default="fade"><div style={{ height: 50 }}>box</div></ViewTransition></Unrelated>, { css: fadeCss + "::view-transition{pointer-events:none}" }));
it("H visible boundary fade + user-named container", () => run("H visible fade + named approot", <Unrelated><ViewTransition default="fade"><div style={{ height: 50 }}>box</div></ViewTransition></Unrelated>, { css: fadeCss + "#approot{view-transition-name:main}" }));
it("I same + pointer-events none", () => run("I visible fade + named approot + pe-none", <Unrelated><ViewTransition default="fade"><div style={{ height: 50 }}>box</div></ViewTransition></Unrelated>, { css: fadeCss + "#approot{view-transition-name:main}::view-transition{pointer-events:none}" }));
it("J closed dialog fade + user-named", () => run("J closed dialog + named approot", <Unrelated><ViewTransition default="fade"><dialog>closed</dialog></ViewTransition></Unrelated>, { css: fadeCss + "#approot{view-transition-name:main}" }));
it("K boundary with no host child", () => run("K boundary no host", <Unrelated><ViewTransition default="fade">{null}</ViewTransition></Unrelated>, { css: fadeCss }));
it("L visible, typed commit, map matches", () => run("L visible map typed match", <Unrelated type="x"><ViewTransition default={{ x: "fade", default: "none" } as ViewTransitionClass}><div style={{ height: 50 }}>box</div></ViewTransition></Unrelated>, { css: fadeCss }));
it("M target inside changing boundary", () => run("M real update of boundary containing nothing clickable", <UnrelatedInside />, { css: fadeCss }));

function UnrelatedInside() {
  const [n, setN] = useState(0);
  const [clicks, setClicks] = useState(0);
  return (
    <div id="approot">
      <button data-testid="go" onClick={() => startTransition(() => setN((x) => x + 1))}>go</button>
      <button data-testid="target" style={{ display: "block", width: 200, height: 40 }} onClick={() => setClicks((c) => c + 1)}>target</button>
      <output data-testid="clicks">{clicks}</output>
      <ViewTransition default="fade"><div style={{ height: 50 }}><p data-testid="n">{n}</p></div></ViewTransition>
    </div>
  );
}

it("report", () => { expect.fail("\n" + lines.join("\n\n")); });
