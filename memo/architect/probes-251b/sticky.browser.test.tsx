// TEMPORARY probe: are an urgent dispatch's types sticky while an action scope is open?
import { render, screen } from "@testing-library/react";
import { startTransition, useState } from "react";
import { describe, it } from "vitest";
import { Button } from "../../../packages/ui/src/button/index.js";
import { Popover } from "../../../packages/ui/src/popover/index.js";
import { leaveActEnvironment, sleep, spyViewTransitions } from "../../../packages/ui/src/__tests__/browser-helpers.js";

const SAVE_MS = 1500;
const $ = (id: string) => screen.queryByTestId(id);
const report: string[] = [];
function typesOf(arg: unknown): string[] {
  if (typeof arg !== "object" || arg === null || !("types" in arg)) return ["<none>"];
  const types = (arg as { types?: Iterable<string> }).types;
  return types ? [...types].map((t) => (t.startsWith("fsui-i-") ? "INST" : t)) : ["<none>"];
}
function Scene({ later }: { later: "parent" | "sibling" | "none" }) {
  const [n, setN] = useState(0);
  const [m, setM] = useState(0);
  return (
    <div>
      <Button data-testid="save" action={() => sleep(SAVE_MS)}>Save</Button>
      <button data-testid="bump" onClick={() => startTransition(() => (later === "parent" ? setN((x) => x + 1) : setM((x) => x + 1)))}>
        bump
      </button>
      <output>{m}</output>
      <Popover.Root defaultOpen={false}>
        <Popover.Trigger data-testid="trigger">Open</Popover.Trigger>
        <Popover.Popup data-testid="popup" transition="fade">
          <Popover.Title>Hi {n}</Popover.Title>
        </Popover.Popup>
      </Popover.Root>
    </div>
  );
}
describe("probe sticky", () => {
  for (const gate of ["off", "passive", "layout"])
  for (const when of ["openBeforeSave", "openDuringSave"] as const)
    for (const later of ["parent", "sibling", "none"] as const)
      it(`${gate} ${when} ${later}`, async () => {
        leaveActEnvironment();
        (globalThis as { __gate?: string }).__gate = gate;
        const view = render(<Scene later={later} />);
        await sleep(50);
        const calls: string[] = [];
        const start = performance.now();
        const spy = spyViewTransitions((arg) => calls.push(`${(performance.now() - start).toFixed(0)}ms[${typesOf(arg).join(",")}]`));
        if (when === "openBeforeSave") {
          $("trigger")!.click();
          await sleep(400);
          $("save")!.click();
        } else {
          $("save")!.click();
          await sleep(100);
          $("trigger")!.click();
          await sleep(300);
        }
        const openedVT = calls.length;
        // close again during the scope: a second change must animate too
        if (later === "none") { $("trigger")!.click(); await sleep(400); }
        await sleep(100);
        if (later !== "none") $("bump")!.click();
        await sleep(SAVE_MS + 500);
        spy.restore();
        report.push(`PROBE gate=${gate} | ${when} | later transition: ${later} | open=${$("popup")!.matches(":popover-open")} | VT at open: ${openedVT} | VT: ${calls.join("  ") || "none"}`);
        view.unmount();
        await sleep(100);
      });
  it("report", () => {
    throw new Error("\n" + report.join("\n"));
  });
});
