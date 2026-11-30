// #251 rulings (design/CHANGELOG.md 2026-12-01; conventions 5.1, 5.3): a string `transition` is
// live for one commit, the one that changes the value the boundary shows. React 19.3 queues the
// types of a transition that ends while an async action is pending again on every later
// transition's commit until the action settles; without the gate a part's string replayed its
// animation at that settle. Each row changes a part while an unrelated save is pending, then
// starts a later transition on the part's parent (which reaches the part), settles the save, and
// counts `startViewTransition` calls until 300 ms after it.
import { render, screen } from "@testing-library/react";
import { startTransition, useState, useTransition } from "react";
import type { ReactNode, ViewTransitionClass } from "react";
import { describe, expect, it } from "vitest";
import { Accordion } from "../accordion/index.js";
import { Button } from "../button/index.js";
import { Collapsible } from "../collapsible/index.js";
import { Dialog } from "../dialog/index.js";
import { Popover } from "../popover/index.js";
import { Tabs } from "../tabs/index.js";
import { leaveActEnvironment, sleep, spyViewTransitions } from "./browser-helpers.js";
import { deferred } from "./helpers.js";
import type { Deferred } from "./helpers.js";

const $ = (testId: string) => screen.queryByTestId(testId);

/** Polls `check` once per frame; whether it passed within `timeout` ms. */
async function within(check: () => boolean, timeout: number): Promise<boolean> {
  const start = performance.now();
  while (performance.now() - start < timeout) {
    if (check()) return true;
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
  return false;
}

/** The unrelated save (the app's own `useTransition`), pending until `work` settles. */
function Unrelated({ work }: { work: Deferred<void> }) {
  const [busy, start] = useTransition();
  return (
    <button
      type="button"
      data-testid="unrelated"
      data-busy={busy ? "" : undefined}
      onClick={() => start(() => work.promise)}
    >
      Unrelated
    </button>
  );
}

/** The part's parent: re-renders the part in a transition of its own (`bump`). */
function Parent({ children }: { children: (n: number) => ReactNode }) {
  const [n, setN] = useState(0);
  return (
    <div>
      <button
        type="button"
        data-testid="bump"
        onClick={() => startTransition(() => setN((v) => v + 1))}
      >
        {n}
      </button>
      {children(n)}
    </div>
  );
}

interface Scene {
  readonly render: (n: number) => ReactNode;
  /** The change made while the save is pending, and how to tell it landed. */
  readonly change: () => void;
  readonly changed: () => boolean;
}

const scenes: Record<string, Scene> = {
  "Tabs.Panel": {
    render: (n) => (
      <Tabs.Root defaultValue="a">
        <Tabs.List>
          <Tabs.Tab value="a">A</Tabs.Tab>
          <Tabs.Tab value="b" data-testid="change">
            B
          </Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a" transition="fade" keepMounted="until-found">
          a {n}
        </Tabs.Panel>
        <Tabs.Panel value="b" transition="fade" keepMounted="until-found">
          <span data-testid="content">b {n}</span>
        </Tabs.Panel>
      </Tabs.Root>
    ),
    change: () => $("change")!.click(),
    changed: () => $("content")?.checkVisibility() ?? false,
  },
  "Accordion.Item": {
    render: (n) => (
      <Accordion.Root defaultValue={[]}>
        <Accordion.Item value="a" transition="fade">
          <Accordion.Trigger data-testid="change">A</Accordion.Trigger>
          <Accordion.Panel>
            <span data-testid="content">Alpha {n}</span>
          </Accordion.Panel>
        </Accordion.Item>
      </Accordion.Root>
    ),
    change: () => $("change")!.click(),
    changed: () => $("content")?.checkVisibility() ?? false,
  },
  "Collapsible.Root": {
    render: (n) => (
      <Collapsible.Root defaultOpen={false} transition="fade">
        <Collapsible.Trigger data-testid="change">More</Collapsible.Trigger>
        <Collapsible.Panel>
          <span data-testid="content">More {n}</span>
        </Collapsible.Panel>
      </Collapsible.Root>
    ),
    change: () => $("change")!.click(),
    changed: () => $("content")?.checkVisibility() ?? false,
  },
  "Dialog.Popup": {
    render: (n) => (
      <Dialog.Root defaultOpen={false} modal={false}>
        <Dialog.Trigger data-testid="change">Edit</Dialog.Trigger>
        <Dialog.Popup data-testid="popup" transition="fade">
          <Dialog.Title>Edit {n}</Dialog.Title>
        </Dialog.Popup>
      </Dialog.Root>
    ),
    change: () => $("change")!.click(),
    changed: () => ($("popup") as HTMLDialogElement | null)?.open ?? false,
  },
};

/** Renders a scene, starts the save, makes the change, bumps the parent, settles; the calls. */
async function countCalls(
  ui: (n: number) => ReactNode,
  during: () => Promise<void>,
): Promise<number> {
  leaveActEnvironment();
  const work = deferred();
  const view = render(
    <>
      <Unrelated work={work} />
      <Parent>{ui}</Parent>
    </>,
  );
  await sleep(50);
  const spy = spyViewTransitions();
  $("unrelated")!.click();
  expect(await within(() => $("unrelated")!.hasAttribute("data-busy"), 500)).toBe(true);
  await sleep(100);
  await during();
  $("bump")!.click();
  await sleep(100);
  expect($("unrelated")).toHaveAttribute("data-busy");
  work.resolve();
  expect(await within(() => !$("unrelated")!.hasAttribute("data-busy"), 1000)).toBe(true);
  await sleep(300);
  const calls = spy.calls();
  spy.restore();
  view.unmount();
  return calls;
}

describe("a string transition is live for one commit (#251 rulings)", () => {
  for (const [name, scene] of Object.entries(scenes))
    it(`${name}: changed during a pending save, then a later transition on the parent: 1 call`, async () => {
      const calls = await countCalls(scene.render, async () => {
        scene.change();
        expect(await within(scene.changed, 1000)).toBe(true);
        await sleep(300);
      });
      expect(calls).toBe(1);
    });

  function PopoverScene({ transition }: { transition: ViewTransitionClass }) {
    return (
      <Popover.Root defaultOpen={false}>
        <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
        <Popover.Popup data-testid="popup" transition={transition}>
          Filters
        </Popover.Popup>
      </Popover.Root>
    );
  }
  const popoverOpen = () => $("popup")?.matches(":popover-open") ?? false;
  const openPopover = async () => {
    $("trigger")!.click();
    expect(await within(popoverOpen, 1000)).toBe(true);
    await sleep(300);
  };

  it("Popover opened 100 ms into the save, then a later transition on its parent: 1 call", async () => {
    expect(await countCalls(() => <PopoverScene transition="fade" />, openPopover)).toBe(1);
  });

  it("the same, closed again during the save: 2 calls (open, close), none at the settle", async () => {
    const calls = await countCalls(
      () => <PopoverScene transition="fade" />,
      async () => {
        await openPopover();
        $("trigger")!.click();
        expect(await within(() => !popoverOpen(), 1000)).toBe(true);
        await sleep(300);
      },
    );
    expect(calls).toBe(2);
  });

  it("contrast, a type map keyed on fsui-popover-open: 2 calls (the documented caveat of 5.3)", async () => {
    const calls = await countCalls(
      () => <PopoverScene transition={{ "fsui-popover-open": "fade", default: "none" }} />,
      openPopover,
    );
    expect(calls).toBe(2);
  });

  it("Button with transition: a 300 ms action during the save, then a later transition: 1 call", async () => {
    const calls = await countCalls(
      () => (
        <Button data-testid="run" transition="fade" action={() => sleep(300)}>
          Run
        </Button>
      ),
      async () => {
        $("run")!.click();
        expect(await within(() => $("run")!.hasAttribute("data-pending"), 500)).toBe(true);
        await sleep(400);
      },
    );
    expect(calls).toBe(1);
  });
});
