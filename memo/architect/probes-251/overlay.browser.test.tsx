// TEMPORARY probe for the #251 / #253 / #256 design. Not committed.
import { render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { AlertDialog } from "../../../packages/ui/src/alert-dialog/index.js";
import { Button } from "../../../packages/ui/src/button/index.js";
import { Dialog } from "../../../packages/ui/src/dialog/index.js";
import { Popover } from "../../../packages/ui/src/popover/index.js";
import { leaveActEnvironment, sleep } from "../../../packages/ui/src/__tests__/browser-helpers.js";

const SAVE_MS = 1500;
const $ = (id: string) => screen.queryByTestId(id);
const flags = globalThis as { __probeGate?: boolean; __probeFact?: boolean };

async function within(check: () => boolean, timeout: number): Promise<number | null> {
  const start = performance.now();
  while (performance.now() - start < timeout) {
    if (check()) return performance.now() - start;
    await new Promise((r) => requestAnimationFrame(r));
  }
  return null;
}
const dlgOpen = (id: string) => ($(id) as HTMLDialogElement | null)?.open ?? false;
const popOpen = (id: string) => $(id)?.matches(":popover-open") ?? false;

type Kind = "alert" | "dialog" | "popover";
type Shape = "both" | "factOnly";
const log: string[] = [];
const report: string[] = [];

function Scene({ kind, shape, merged }: { kind: Kind; shape: Shape; merged: boolean }) {
  const [open, setOpen] = useState(false);
  const closeEl = merged ? <button onClick={() => setOpen(false)} /> : undefined;
  const fact = (next: boolean, details: { reason: string }) => {
    log.push(`onOpenChange(${next}, ${details.reason})`);
    setOpen(next);
  };
  const action = shape === "both" ? setOpen : undefined;
  return (
    <div>
      <Button data-testid="save" action={() => sleep(SAVE_MS)}>
        Save
      </Button>
      <button type="button" data-testid="opener" onClick={() => setOpen(true)}>
        Open
      </button>
      <output data-testid="state">{String(open)}</output>
      {kind === "alert" && (
        <AlertDialog.Root open={open} openChangeAction={action} onOpenChange={fact}>
          <AlertDialog.Popup data-testid="pop">
            <AlertDialog.Title>Delete?</AlertDialog.Title>
            <AlertDialog.Cancel data-testid="close" render={closeEl}>
              Cancel
            </AlertDialog.Cancel>
            <AlertDialog.Action>Delete</AlertDialog.Action>
          </AlertDialog.Popup>
        </AlertDialog.Root>
      )}
      {kind === "dialog" && (
        <Dialog.Root open={open} openChangeAction={action} onOpenChange={fact}>
          <Dialog.Popup data-testid="pop">
            <Dialog.Title>Hi</Dialog.Title>
            <Dialog.Close data-testid="close" render={closeEl}>
              Close
            </Dialog.Close>
          </Dialog.Popup>
        </Dialog.Root>
      )}
      {kind === "popover" && (
        <Popover.Root open={open} openChangeAction={action} onOpenChange={fact}>
          <Popover.Popup data-testid="pop" side={null}>
            <Popover.Title>Hi</Popover.Title>
            <Popover.Close data-testid="close" render={closeEl}>
              Close
            </Popover.Close>
          </Popover.Popup>
        </Popover.Root>
      )}
    </div>
  );
}

interface Row {
  name: string;
  shape: Shape;
  merged: boolean;
  gate: boolean;
  fact: boolean;
}
const rows: Row[] = [
  {
    name: "A master: both props, Close part",
    shape: "both",
    merged: false,
    gate: false,
    fact: false,
  },
  {
    name: "B master: both props, merged urgent onClick",
    shape: "both",
    merged: true,
    gate: false,
    fact: false,
  },
  {
    name: "C gate: both props, merged urgent onClick",
    shape: "both",
    merged: true,
    gate: true,
    fact: false,
  },
  {
    name: "D gate: both props, Close part (still a request)",
    shape: "both",
    merged: false,
    gate: true,
    fact: false,
  },
  {
    name: "E master: onOpenChange only, Close part",
    shape: "factOnly",
    merged: false,
    gate: false,
    fact: false,
  },
  {
    name: "F fact: onOpenChange only, Close part",
    shape: "factOnly",
    merged: false,
    gate: false,
    fact: true,
  },
];

describe("probe 256", () => {
  for (const kind of ["alert", "dialog", "popover"] as const)
    for (const savePending of [true, false])
      for (const row of rows)
        it(`${kind} ${row.name} save=${savePending}`, async () => {
          leaveActEnvironment();
          flags.__probeGate = row.gate;
          flags.__probeFact = row.fact;
          log.length = 0;
          const errors = vi.spyOn(console, "error");
          const isOpen = () => (kind === "popover" ? popOpen("pop") : dlgOpen("pop"));
          const view = render(<Scene kind={kind} shape={row.shape} merged={row.merged} />);
          await sleep(50);
          if (savePending) $("save")!.click();
          await sleep(100);
          $("opener")!.click();
          const opened = await within(isOpen, 2500);
          await sleep(50);
          (globalThis as { __probeLog?: string[] }).__probeLog = [`click t=${performance.now().toFixed(0)}`];
          $("close")!.click();
          await sleep(60);
          const early = $("state")!.textContent;
          const closed = await within(() => !isOpen(), 2500);
          const pendingAtClose = $("save")!.hasAttribute("data-pending");
          const state = $("state")!.textContent;
          await within(() => !$("save")!.hasAttribute("data-pending"), 2500);
          await sleep(150);
          const afterSettle = isOpen();
          $("opener")!.click();
          const reopened = await within(isOpen, 1000);
          await sleep(100);
          report.push(
            `PROBE ${kind} | ${row.name} | save=${savePending} | opened ${opened?.toFixed(0)} | closed ${closed?.toFixed(0) ?? "NEVER"} (save pending at close: ${pendingAtClose}, parent open=${state}) | open after settle ${afterSettle} | reopened ${reopened?.toFixed(0) ?? "NEVER"} stays ${isOpen()} | early parent open=${early} | ${JSON.stringify(log)} | errors ${errors.mock.calls.length} ${JSON.stringify(errors.mock.calls.map((c) => String(c[0]).slice(0, 100)))}`,
          );
          expect(true).toBe(true);
          flags.__probeGate = false;
          flags.__probeFact = false;
          view.unmount();
        });
  it("report", () => {
    throw new Error("\n" + report.join("\n"));
  });
});
