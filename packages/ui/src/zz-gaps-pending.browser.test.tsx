// proto dev/gaps: back to a kept panel while something in it is pending.
import { startTransition, useActionState, useOptimistic, useState, useTransition } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { Button } from "./button/index.js";
import { Tabs } from "./tabs/index.js";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
const SAVE = 1500;

function UseTransition() {
  const [pending, start] = useTransition();
  return (
    <button data-testid="go" onClick={() => start(async () => sleep(SAVE))}>
      {pending ? "saving" : "save"}
    </button>
  );
}
function UseOptimistic() {
  const [n, setN] = useState(0);
  const [o, setO] = useOptimistic(n);
  return (
    <button
      data-testid="go"
      onClick={() =>
        startTransition(async () => {
          setO(n + 1);
          await sleep(SAVE);
          startTransition(() => setN(n + 1));
        })
      }
    >
      {o}
    </button>
  );
}
function UseActionState() {
  const [n, act, pending] = useActionState(async (p: number) => {
    await sleep(SAVE);
    return p + 1;
  }, 0);
  return (
    <button data-testid="go" onClick={() => startTransition(() => act())}>
      {pending ? "saving" : n}
    </button>
  );
}
function FormAction() {
  return (
    <form action={async () => sleep(SAVE)}>
      <button data-testid="go">save</button>
    </form>
  );
}
function OwnTransition() {
  const [n, setN] = useState(0);
  return (
    <button
      data-testid="go"
      onClick={() =>
        startTransition(async () => {
          await sleep(SAVE);
          startTransition(() => setN(n + 1));
        })
      }
    >
      {n}
    </button>
  );
}
function OwnTransitionNoState() {
  return (
    <button data-testid="go" onClick={() => startTransition(async () => sleep(SAVE))}>
      x
    </button>
  );
}
function TimerStart() {
  const [pending, start] = useTransition();
  return (
    <button data-testid="go" onClick={() => setTimeout(() => start(async () => sleep(SAVE)), 200)}>
      {pending ? "saving" : "save"}
    </button>
  );
}
function TimerButton() {
  const [n, setN] = useState(0);
  return (
    <>
      <button
        data-testid="go"
        onClick={() => setTimeout(() => document.getElementById("lib")?.click(), 200)}
      >
        {n}
      </button>
      <Button
        id="lib"
        action={async () => {
          await sleep(SAVE);
          setN(1);
        }}
      >
        save
      </Button>
    </>
  );
}
function LibButton() {
  return (
    <Button data-testid="go" action={async () => sleep(SAVE)}>
      save
    </Button>
  );
}
const kinds: Record<string, () => ReactNode> = {
  useTransition: UseTransition,
  useOptimistic: UseOptimistic,
  useActionState: UseActionState,
  formAction: FormAction,
  ownTransition: OwnTransition,
  ownNoState: OwnTransitionNoState,
  Button: LibButton,
  timerStart: TimerStart,
  timerButton: TimerButton,
};
const modes = {
  visited: {},
  kept: { keepMounted: true as const },
  unmount: { keepMounted: false as const },
};

const rows: string[] = [];
for (const [mode, keep] of Object.entries(modes)) {
  for (const sw of ["plain"]) {
    for (const [kind, Kind] of Object.entries(kinds)) {
      it(`${mode} ${sw} ${kind}`, async () => {
        const host = document.createElement("div");
        document.body.append(host);
        const root = createRoot(host);
        root.render(
          <Tabs.Root defaultValue="a" {...(sw === "action" ? { valueChangeAction: () => {} } : {})}>
            <Tabs.List aria-label="t">
              <Tabs.Tab value="a">A</Tabs.Tab>
              <Tabs.Tab value="b">B</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="a" {...keep}>
              <span data-testid="in-a">a</span>
              <Kind />
            </Tabs.Panel>
            <Tabs.Panel value="b" {...keep}>
              <span data-testid="in-b">b</span>
            </Tabs.Panel>
          </Tabs.Root>,
        );
        await sleep(150);
        const tab = (i: number) => host.querySelectorAll("[role=tab]")[i] as HTMLElement;
        const shown = (id: string) =>
          (host.querySelector(`[data-testid=${id}]`) as HTMLElement | null)?.checkVisibility() ??
          false;
        const see = () => (shown("in-a") ? "A" : shown("in-b") ? "B" : "-");
        const t0 = performance.now();
        (host.querySelector("[data-testid=go]") as HTMLElement).click();
        const waitFor = async (want: string, limit: number) => {
          const from = performance.now();
          const seen = new Set<string>();
          while (performance.now() - from < limit) {
            const now = see();
            seen.add(now);
            if (now === want)
              return { ms: Math.round(performance.now() - from), seen: [...seen].join("") };
            await frame();
          }
          return { ms: -1, seen: [...seen].join("") };
        };
        await sleep(100);
        tab(1).click();
        const toB = await waitFor("B", 2500);
        // Stay on B for a moment, as a user would (React renders the hidden panel meanwhile).
        await sleep(300);
        const atB = Math.round(performance.now() - t0);
        tab(0).click();
        const toA = await waitFor("A", 2500);
        rows.push(
          `${mode.padEnd(8)}${sw.padEnd(7)}${kind.padEnd(15)} toB ${String(toB.ms).padStart(5)}ms (${toB.seen}) at ${atB}; toA ${String(toA.ms).padStart(5)}ms (${toA.seen})`,
        );
        await userEvent.keyboard("{Escape}");
        root.unmount();
        host.remove();
        await sleep(Math.max(0, SAVE + 300 - (performance.now() - t0)));
      });
    }
  }
}
it("table", () => {
  expect(rows.join("\n")).toEqual("see");
});
