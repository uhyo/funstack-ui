// TEMPORARY probe (#257): which Suspense reveals of a bare <ViewTransition> start a view
// transition in react-dom 19.3.1 (no library parts).
import { screen } from "@testing-library/react";
import { createRoot } from "react-dom/client";
import { startTransition, Suspense, use, useEffect, useState, ViewTransition } from "react";
import { describe, it } from "vitest";
import { leaveActEnvironment, sleep, spyViewTransitions } from "../__tests__/browser-helpers.js";

const $ = (id: string) => screen.queryByTestId(id);
const report: string[] = [];
const cache = new Map<string, Promise<void>>();
const load = (key: string, ms: number) => {
  let p = cache.get(key);
  if (!p) cache.set(key, (p = sleep(ms)));
  return p;
};
function Data({ k }: { k: string }) {
  use(load(k, 300));
  return (
    <>
      <p>table</p>
      <ViewTransition default="none">
        <div data-testid="vt">x</div>
      </ViewTransition>
    </>
  );
}

describe("probe 257 raw", () => {
  for (const scenario of [
    "initial-suspense",
    "initial-suspense-effect-fetch",
    "re-suspend-urgent",
    "nav-transition",
    "effect-transition",
  ]) {
    it(scenario, async () => {
      leaveActEnvironment();
      cache.clear();
      const s = spyViewTransitions();
      function Scene() {
        const [k, setK] = useState(scenario === "initial-suspense-effect-fetch" ? null : "a");
        const [page, setPage] = useState(
          scenario === "nav-transition" || scenario === "effect-transition" ? 0 : 1,
        );
        useEffect(() => {
          if (scenario === "initial-suspense-effect-fetch") setK("a");
          if (scenario === "effect-transition") startTransition(() => setPage(1));
        }, []);
        return (
          <>
            <button data-testid="refetch" onClick={() => setK("b")}>
              refetch
            </button>
            <button data-testid="nav" onClick={() => startTransition(() => setPage(1))}>
              nav
            </button>
            {page === 1 && (
              <Suspense fallback={<i data-testid="fallback">loading</i>}>
                {k !== null && <Data k={k} />}
              </Suspense>
            )}
          </>
        );
      }
      const host = document.body.appendChild(document.createElement("div"));
      const root = createRoot(host);
      root.render(<Scene />);
      const view = { unmount: () => (root.unmount(), host.remove()) };
      await sleep(60);
      if (scenario === "nav-transition") $("nav")!.click();
      const t0 = performance.now();
      while ($("vt") === null && performance.now() - t0 < 6000) await sleep(20);
      const took = performance.now() - t0;
      await sleep(500);
      const first = s.calls();
      let second = -1;
      if (scenario === "re-suspend-urgent") {
        $("refetch")!.click();
        await sleep(900);
        second = s.calls() - first;
      }
      s.restore();
      report.push(
        `RAW ${scenario} | VT at first reveal: ${first}${second >= 0 ? ` | at the re-reveal: ${second}` : ""} | mounted=${$("vt") !== null} after ${took.toFixed(0)}ms`,
      );
      view.unmount();
      await sleep(50);
    });
  }
  it("report", () => {
    throw new Error("\n" + report.join("\n"));
  });
});
