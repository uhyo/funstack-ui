// TEMPORARY probe (#257): reveals of a closed, never-opened Popup with `transition`.
import { screen } from "@testing-library/react";
import { createRoot } from "react-dom/client";
import { Activity, startTransition, Suspense, use, useState } from "react";
import { describe, it } from "vitest";
import { Dialog } from "../dialog/index.js";
import { leaveActEnvironment, sleep, spyViewTransitions } from "../__tests__/browser-helpers.js";

const $ = (id: string) => screen.queryByTestId(id);
const report: string[] = [];
const G = globalThis as { __lazy?: string };

function Part({ keep = false }: { keep?: boolean }) {
  return (
    <Dialog.Root defaultOpen={false}>
      <Dialog.Trigger data-testid="trigger">open</Dialog.Trigger>
      <Dialog.Popup data-testid="popup" transition="fade" keepMounted={keep} aria-label="d">
        content
        <Dialog.Close data-testid="close">close</Dialog.Close>
      </Dialog.Popup>
    </Dialog.Root>
  );
}
async function until(check: () => boolean, timeout = 3000) {
  const start = performance.now();
  while (performance.now() - start < timeout) {
    if (check()) return true;
    await new Promise((r) => requestAnimationFrame(r));
  }
  return false;
}
const cache = new Map<number, Promise<void>>();
const load = (n: number, ms: number) => {
  let p = cache.get(n);
  if (!p) cache.set(n, (p = sleep(ms)));
  return p;
};

describe("probe 257 reveal", () => {
  for (const mode of ["off", "on", "two"]) {
    for (const shield of [false, true])
      for (const scenario of [
        "initial-suspense",
        "re-suspend",
        "activity",
        "transition-nav",
      ]) {
        it(`${mode} ${scenario} shield=${shield}`, async () => {
          leaveActEnvironment();
          G.__lazy = mode;
          cache.clear();
          const calls: string[] = [];
          const s = spyViewTransitions(() => calls.push("VT"));
          const body = (
            <>
              <p>table</p>
              <Part />
            </>
          );
          const inner = shield ? <div>{body}</div> : body;
          function Data({ n }: { n: number }) {
            use(load(n, 400));
            return inner;
          }
          function Scene() {
            const [n, setN] = useState(0);
            const [vis, setVis] = useState(false);
            const [page, setPage] = useState(0);
            return (
              <>
                <button data-testid="refetch" onClick={() => setN((x) => x + 1)}>
                  refetch
                </button>
                <button data-testid="reveal" onClick={() => startTransition(() => setVis(true))}>
                  reveal
                </button>
                <button data-testid="nav" onClick={() => startTransition(() => setPage(1))}>
                  nav
                </button>
                {scenario === "activity" ? (
                  <Activity mode={vis ? "visible" : "hidden"}>{inner}</Activity>
                ) : scenario === "transition-nav" ? (
                  page === 1 && (
                    <Suspense fallback={<i data-testid="fallback">loading</i>}>
                      <Data n={100} />
                    </Suspense>
                  )
                ) : (
                  <Suspense fallback={<i data-testid="fallback">loading</i>}>
                    <Data n={n} />
                  </Suspense>
                )}
              </>
            );
          }
          const host = document.body.appendChild(document.createElement("div"));
          const root = createRoot(host);
          root.render(<Scene />);
          const view = { unmount: () => (root.unmount(), host.remove()) };
          let sawFallback = false;
          if (scenario === "initial-suspense") {
            await sleep(100);
            sawFallback = $("fallback") !== null;
            await until(() => $("popup") !== null);
            await sleep(500);
          } else if (scenario === "transition-nav") {
            await sleep(100);
            $("nav")!.click();
            await until(() => $("popup") !== null);
            await sleep(500);
          } else if (scenario === "activity") {
            await sleep(300);
            calls.length = 0;
            $("reveal")!.click();
            await sleep(600);
          } else {
            await until(() => $("popup") !== null);
            await sleep(500);
            if (scenario === "re-suspend-after-open") {
              $("trigger")!.click();
              await until(() => ($("popup") as HTMLDialogElement).open);
              await sleep(400);
              $("close")!.click();
              await until(() => !($("popup") as HTMLDialogElement).open);
              await sleep(400);
            }
            calls.length = 0;
            $("refetch")!.click();
            await sleep(100);
            sawFallback = $("fallback") !== null;
            await sleep(900);
          }
          s.restore();
          report.push(
            `REVEAL ${mode} | ${scenario} shield=${shield} | fallback=${sawFallback} | VT calls: ${calls.length}`,
          );
          view.unmount();
          await sleep(50);
        });
      }
  }
  it("report", () => {
    G.__lazy = undefined;
    throw new Error("\n" + report.join("\n"));
  });
});
