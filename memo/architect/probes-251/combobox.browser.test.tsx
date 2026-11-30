// TEMPORARY probe for the #251 / #253 design. Not committed.
import { render, screen } from "@testing-library/react";
import { useState } from "react";
import { userEvent } from "vitest/browser";
import { describe, it } from "vitest";
import { Button } from "../../../packages/ui/src/button/index.js";
import { Combobox } from "../../../packages/ui/src/combobox/index.js";
import { Dialog } from "../../../packages/ui/src/dialog/index.js";
import { leaveActEnvironment, sleep } from "../../../packages/ui/src/__tests__/browser-helpers.js";

const SAVE_MS = 1500;
const $ = (id: string) => screen.queryByTestId(id);
const flags = globalThis as { __probeAccept?: boolean };
const report: string[] = [];

async function within(check: () => boolean, timeout: number): Promise<number | null> {
  const start = performance.now();
  while (performance.now() - start < timeout) {
    if (check()) return performance.now() - start;
    await new Promise((r) => requestAnimationFrame(r));
  }
  return null;
}
const fmt = (n: number | null) => (n === null ? "NEVER" : n.toFixed(0));
const popOpen = (id: string) => $(id)?.matches(":popover-open") ?? false;

const ITEMS = [
  { id: "gh", name: "Grace Hopper" },
  { id: "al", name: "Ada Lovelace" },
  { id: "gr", name: "Greta" },
];

type Mode = "none" | "await" | "reject";

function Box({ mode, onPick }: { mode: Mode; onPick?: (id: string | null) => void }) {
  return (
    <Combobox.Root
      valueChangeAction={
        mode === "none" && onPick === undefined
          ? undefined
          : async (next, details) => {
              if (onPick !== undefined) {
                onPick(next);
                return;
              }
              await sleep(SAVE_MS);
              if (mode === "reject") details.reject();
            }
      }
    >
      <Combobox.Input data-testid="input" aria-label="Author" />
      <Combobox.Popup data-testid="list-popup">
        <Combobox.List>
          {({ query }) =>
            ITEMS.filter((i) => i.name.toLowerCase().includes(query.toLowerCase())).map((i) => (
              <Combobox.Option key={i.id} value={i.id} label={i.name}>
                {i.name}
              </Combobox.Option>
            ))
          }
        </Combobox.List>
      </Combobox.Popup>
    </Combobox.Root>
  );
}

function Plain({ mode }: { mode: Mode }) {
  return (
    <div>
      <Button data-testid="save" action={() => sleep(SAVE_MS)}>
        Save
      </Button>
      <Box mode={mode} />
    </div>
  );
}

function Palette({ escape }: { escape: boolean }) {
  const [open, setOpen] = useState(false);
  const [ran, setRan] = useState<string | null>(null);
  const run = (id: string | null) => {
    setOpen(false);
    setRan(id);
  };
  return (
    <div>
      <Button data-testid="save" action={() => sleep(SAVE_MS)}>
        Save
      </Button>
      <button type="button" data-testid="opener" onClick={() => setOpen(true)}>
        Open
      </button>
      <output data-testid="ran">{String(ran)}</output>
      <Dialog.Root open={open} openChangeAction={setOpen} onOpenChange={setOpen}>
        <Dialog.Popup data-testid="dialog">
          <Dialog.Title>Commands</Dialog.Title>
          <Box mode="none" onPick={(id) => (escape ? queueMicrotask(() => run(id)) : run(id))} />
        </Dialog.Popup>
      </Dialog.Root>
    </div>
  );
}

async function pick() {
  ($("input") as HTMLInputElement).focus();
  await userEvent.keyboard("gra");
  await within(() => popOpen("list-popup"), 1000);
  await sleep(50);
  await userEvent.keyboard("{ArrowDown}");
  await sleep(30);
}

describe("probe 253", () => {
  for (const proto of [false, true])
    for (const savePending of [false, true])
      for (const mode of ["none", "await", "reject"] as const)
        it(`plain proto=${proto} save=${savePending} mode=${mode}`, async () => {
          leaveActEnvironment();
          flags.__probeAccept = proto;
          const view = render(<Plain mode={mode} />);
          await sleep(50);
          if (savePending) $("save")!.click();
          await sleep(50);
          await pick();
          const start = performance.now();
          await userEvent.keyboard("{Enter}");
          const input = $("input") as HTMLInputElement;
          const text = await within(() => input.value === "Grace Hopper", 3000);
          const closed = await within(() => !popOpen("list-popup"), 3000);
          const closedAt = performance.now() - start;
          const pendingAtClose = input.hasAttribute("data-pending");
          const settled = await within(() => !input.hasAttribute("data-pending"), 4000);
          const settledAt = performance.now() - start;
          await sleep(100);
          report.push(
            `PROBE plain | ${proto ? "proto" : "master"} | other save=${savePending} | action=${mode} | text ${fmt(text)} | listbox closed at ${closed === null ? "NEVER" : closedAt.toFixed(0)} | input data-pending at close ${pendingAtClose} | pending ends at ${settled === null ? "NEVER" : settledAt.toFixed(0)} | final text "${input.value}" open=${popOpen("list-popup")}`,
          );
          flags.__probeAccept = undefined;
          view.unmount();
        });

  for (const proto of [false, true])
    for (const escape of [false, true])
      it(`palette proto=${proto} escape=${escape}`, async () => {
        leaveActEnvironment();
        flags.__probeAccept = proto;
        const view = render(<Palette escape={escape} />);
        await sleep(50);
        $("save")!.click();
        await sleep(50);
        $("opener")!.click();
        await within(() => ($("dialog") as HTMLDialogElement).open, 1000);
        await sleep(50);
        await pick();
        const start = performance.now();
        await userEvent.keyboard("{Enter}");
        const listClosed = await within(() => !popOpen("list-popup"), 3000);
        const listAt = performance.now() - start;
        const dialogClosed = await within(() => !($("dialog") as HTMLDialogElement).open, 3000);
        const dialogAt = performance.now() - start;
        await within(() => $("ran")!.textContent === "gh", 3000);
        const ranAt = performance.now() - start;
        await sleep(1600);
        report.push(
          `PROBE palette | ${proto ? "proto" : "master"} | ${escape ? "queueMicrotask" : "in the action"} | listbox closed at ${listClosed === null ? "NEVER" : listAt.toFixed(0)} | dialog closed at ${dialogClosed === null ? "NEVER" : dialogAt.toFixed(0)} | command ran at ${ranAt.toFixed(0)}`,
        );
        flags.__probeAccept = undefined;
        view.unmount();
      });

  it("report", () => {
    throw new Error("\n" + report.join("\n"));
  });
});
