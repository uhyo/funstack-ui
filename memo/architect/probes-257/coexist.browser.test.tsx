// TEMPORARY probe (#257): a closed Popup with `transition` mounting in a commit that runs a
// view transition of its own (a consumer boundary entering), and a click right after the mount.
import { render, screen } from "@testing-library/react";
import { startTransition, useState, ViewTransition } from "react";
import { describe, it, vi } from "vitest";
import { Dialog } from "../dialog/index.js";
import { leaveActEnvironment, sleep, spyViewTransitions } from "../__tests__/browser-helpers.js";

const $ = (id: string) => screen.queryByTestId(id);
const report: string[] = [];
const G = globalThis as { __lazy?: string };

describe("probe 257 coexist", () => {
  for (const mode of ["off", "on", "two"])
    for (const keep of [false, true])
      for (const withPage of [false, true]) {
        it(`${mode} keep=${keep} page=${withPage}`, async () => {
          leaveActEnvironment();
          G.__lazy = mode;
          const errors = vi.spyOn(console, "error").mockImplementation(() => {});
          const warns = vi.spyOn(console, "warn").mockImplementation(() => {});
          const marks: string[] = [];
          const t0 = { v: 0 };
          const stamp = (what: string) =>
            marks.push(`${what}@${(performance.now() - t0.v).toFixed(0)}`);
          const s = spyViewTransitions(() => stamp("VT"));
          let clicks = 0;
          function Scene() {
            const [shown, setShown] = useState(false);
            const page = (
              <section data-testid="page">
                <button data-testid="row" onClick={() => clicks++}>
                  row
                </button>
              </section>
            );
            return (
              <>
                <button data-testid="show" onClick={() => startTransition(() => setShown(true))}>
                  show
                </button>
                {shown && (
                  <>
                    {withPage ? <ViewTransition enter="page">{page}</ViewTransition> : page}
                    <Dialog.Root defaultOpen={false}>
                      <Dialog.Trigger data-testid="trigger">open</Dialog.Trigger>
                      <Dialog.Popup
                        data-testid="popup"
                        transition="fade"
                        keepMounted={keep}
                        aria-label="d"
                        ref={(el) => {
                          stamp(el ? "ref" : "ref-null");
                          return () => stamp("ref-detach");
                        }}
                      >
                        content
                      </Dialog.Popup>
                    </Dialog.Root>
                  </>
                )}
              </>
            );
          }
          const view = render(<Scene />);
          await sleep(50);
          t0.v = performance.now();
          $("show")!.click();
          // Poll each microtask-ish tick for the row, click it the moment it exists.
          let rowAt = -1;
          let popupAtRow: boolean | null = null;
          for (let i = 0; i < 2000 && rowAt < 0; i++) {
            await new Promise<void>((r) => queueMicrotask(r));
            if ($("row")) {
              rowAt = performance.now() - t0.v;
              popupAtRow = $("popup") !== null;
              $("row")!.click();
            }
            if (i % 50 === 49) await new Promise((r) => setTimeout(r, 0));
          }
          await sleep(500);
          $("trigger")?.click();
          await sleep(500);
          const opened = ($("popup") as HTMLDialogElement | null)?.open ?? false;
          s.restore();
          report.push(
            `COEXIST ${mode} keep=${keep} page=${withPage} | VT=${s.calls()} | row at ${rowAt.toFixed(0)}ms, popup present then=${popupAtRow}, row click handled=${clicks} | ${marks.join(" ")} | opens after=${opened} | console.error=${errors.mock.calls.length} warn=${warns.mock.calls.length} ${errors.mock.calls.map((c) => String(c[0]).slice(0, 80)).join(" / ")}`,
          );
          errors.mockRestore();
          warns.mockRestore();
          view.unmount();
          await sleep(50);
        });
      }
  it("report", () => {
    G.__lazy = undefined;
    throw new Error("\n" + report.join("\n"));
  });
});
