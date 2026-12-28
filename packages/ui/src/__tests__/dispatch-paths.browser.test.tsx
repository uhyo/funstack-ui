// The paths of a dispatch in real browsers (conventions 2.3, 2.3.1; the "(d)" test plan of #329):
// under a pending save the app's own state never waits for it; with nothing pending a change
// keeps the old content and runs its view transition; and a user event right after a save has
// settled is not held by it. The rows run outside React's act environment. Next to
// `latest-intent.browser.test.tsx` (a request with no action of the app behind it).
import { render, screen } from "@testing-library/react";
import { Suspense, use, useState, ViewTransition } from "react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Button } from "../button/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { Grid } from "../grid/index.js";
import type { GridSort } from "../grid/index.js";
import { isActionPending } from "../internal/action/pending-actions.js";
import { Menu } from "../menu/index.js";
import { Tabs } from "../tabs/index.js";
import { Toggle } from "../toggle/index.js";
import { leaveActEnvironment, onCleanup, sleep, spyViewTransitions } from "./browser-helpers.js";
import { user } from "./browser-user.js";
import { deferred } from "./helpers.js";
import type { Deferred } from "./helpers.js";

/** "At once": the save never settles by itself, so this only has room for a slow CI frame. */
const AT_ONCE_MS = 300;

const $ = (testId: string) => screen.queryByTestId(testId) as HTMLElement;
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

async function atOnce(check: () => boolean, what: string): Promise<void> {
  const start = performance.now();
  while (!check()) {
    if (performance.now() - start > AT_ONCE_MS) throw new Error(`not at once: ${what}`);
    await frame();
  }
}

let save: Deferred<void>;
beforeEach(() => {
  leaveActEnvironment();
  save = deferred();
  const info = vi.spyOn(console, "info").mockImplementation(() => {});
  onCleanup(() => info.mockRestore());
});

const SaveButton = () => (
  <Button data-testid="save" action={() => save.promise}>
    Save
  </Button>
);

async function startSave(): Promise<void> {
  await user.click($("save"));
  await expect.poll(() => $("save").hasAttribute("data-pending")).toBe(true);
}
const saving = () => $("save").hasAttribute("data-pending");
const endSave = async (): Promise<void> => {
  save.resolve();
  await expect.poll(saving).toBe(false);
};

const PEOPLE = ["Ann", "Bob", "Cy"];
/** A controlled Grid whose rows load per sort; `loads` holds the sorts that are not there yet. */
function People({ loads }: { loads: ReadonlyMap<string, Promise<void>> }) {
  const [sort, setSort] = useState<GridSort | null>(null);
  const key = sort === null ? "none" : sort.direction;
  return (
    <Grid.Root sort={sort} sortChangeAction={setSort}>
      <Grid.Table aria-label="People">
        <Grid.Head>
          <Grid.Row>
            <Grid.ColumnHeader column="name">
              <Grid.SortTrigger data-testid="sort">Name</Grid.SortTrigger>
            </Grid.ColumnHeader>
          </Grid.Row>
        </Grid.Head>
        <Grid.Body>
          <Suspense
            fallback={
              <Grid.Row value="loading">
                <Grid.Cell data-testid="fallback">Loading</Grid.Cell>
              </Grid.Row>
            }
          >
            <Rows sortKey={key} load={loads.get(key)} />
          </Suspense>
        </Grid.Body>
      </Grid.Table>
    </Grid.Root>
  );
}
function Rows({ sortKey, load }: { sortKey: string; load: Promise<void> | undefined }): ReactNode {
  if (load !== undefined) use(load);
  const names = sortKey === "descending" ? PEOPLE.toReversed() : PEOPLE;
  return names.map((name) => (
    <ViewTransition key={name}>
      <Grid.Row value={name}>
        <Grid.Cell data-testid="name">{`${name} ${sortKey}`}</Grid.Cell>
      </Grid.Row>
    </ViewTransition>
  ));
}
const firstRow = () => screen.queryAllByTestId("name")[0]?.textContent;

describe("a save is pending: the app's state commits at once", () => {
  it("a Grid sort", async () => {
    render(
      <>
        <SaveButton />
        <People loads={new Map()} />
      </>,
    );
    await startSave();
    $("sort").click();
    await atOnce(() => firstRow() === "Ann ascending", "the sorted rows");
    $("sort").click();
    await atOnce(() => firstRow() === "Cy descending", "the second sort");
    expect(saving()).toBe(true);
    await endSave();
    expect(firstRow()).toBe("Cy descending");
  });

  it("a Menu item that opens a Drawer", async () => {
    function Scene() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <SaveButton />
          <Menu.Root>
            <Menu.Trigger data-testid="menu">More</Menu.Trigger>
            <Menu.Popup data-testid="menu-popup">
              <Menu.Item data-testid="item" action={() => setOpen(true)}>
                Details
              </Menu.Item>
            </Menu.Popup>
          </Menu.Root>
          <Drawer.Root open={open} openChangeAction={setOpen} onOpenChange={setOpen}>
            <Drawer.Popup data-testid="drawer" aria-label="Details">
              <Drawer.Close data-testid="close">Close</Drawer.Close>
            </Drawer.Popup>
          </Drawer.Root>
        </>
      );
    }
    render(<Scene />);
    await startSave();
    await user.click($("menu"));
    await atOnce(() => $("menu-popup").matches(":popover-open"), "the menu");
    $("item").click();
    await atOnce(() => ($("drawer") as HTMLDialogElement).open, "the drawer");
    await atOnce(() => !$("menu-popup").matches(":popover-open"), "the menu's close");
    $("close").click();
    await atOnce(() => !($("drawer") as HTMLDialogElement).open, "the drawer's close");
    expect(saving()).toBe(true);
    await endSave();
    await sleep(100);
    expect(($("drawer") as HTMLDialogElement).open).toBe(false);
  });

  it("a controlled Dialog's Close, and the Dialog opens and closes again meanwhile", async () => {
    function Scene() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <SaveButton />
          <Dialog.Root open={open} openChangeAction={setOpen} onOpenChange={setOpen}>
            <Dialog.Trigger data-testid="open">Edit</Dialog.Trigger>
            <Dialog.Popup data-testid="dialog" aria-label="Edit">
              <Dialog.Close data-testid="close">Close</Dialog.Close>
            </Dialog.Popup>
          </Dialog.Root>
        </>
      );
    }
    render(<Scene />);
    await startSave();
    const dialog = () => $("dialog") as HTMLDialogElement;
    for (let round = 0; round < 2; round++) {
      await user.click($("open"));
      await atOnce(() => dialog().open, "the open");
      $("close").click();
      await atOnce(() => !dialog().open, "the close");
    }
    expect(document.activeElement).toBe($("open"));
    expect(saving()).toBe(true);
    await endSave();
    await sleep(100);
    expect(dialog().open).toBe(false);
  });

  it("Tabs with a synchronous action: the library's own view transition still runs, with its types", async () => {
    const types: string[][] = [];
    const vt = spyViewTransitions((arg) => {
      types.push([...((arg as { types?: Iterable<string> }).types ?? [])]);
    });
    onCleanup(vt.restore);
    render(
      <>
        <SaveButton />
        <Tabs.Root defaultValue="a" valueChangeAction={() => {}}>
          <Tabs.List aria-label="T">
            <Tabs.Tab value="a">A</Tabs.Tab>
            <Tabs.Tab value="b" data-testid="tab">
              B
            </Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="a" transition="panel">
            Panel A
          </Tabs.Panel>
          <Tabs.Panel value="b" transition="panel" data-testid="panel">
            Panel B
          </Tabs.Panel>
        </Tabs.Root>
      </>,
    );
    await startSave();
    $("tab").click();
    await atOnce(() => $("panel")?.checkVisibility() ?? false, "the panel");
    expect(vt.calls()).toBe(1);
    expect(types[0]).toContain("fsui-tabs");
    expect(saving()).toBe(true);
    await vt.transitions[0]!.finished;
    await endSave();
  });

  it("a dispatch while a view transition runs", async () => {
    const running = document.startViewTransition(() => sleep(200));
    void running.ready.catch(() => {});
    render(
      <>
        <SaveButton />
        <People loads={new Map()} />
      </>,
    );
    $("save").click();
    $("sort").click();
    // The browser shows nothing new before the transition's callback ends; React's commit is due.
    await atOnce(() => firstRow() === "Ann ascending", "the sorted rows");
    expect(isActionPending()).toBe(true);
    await running.finished;
    expect(firstRow()).toBe("Ann ascending");
    await endSave();
    expect(firstRow()).toBe("Ann ascending");
  });
});

describe("nothing is pending", () => {
  it("a sort keeps the old rows while the new ones load, then runs the app's view transition", async () => {
    const vt = spyViewTransitions();
    onCleanup(vt.restore);
    const load = deferred();
    render(<People loads={new Map([["ascending", load.promise]])} />);
    $("sort").click();
    await sleep(100);
    expect(firstRow()).toBe("Ann none");
    expect($("fallback")).toBeNull();
    expect($("sort").hasAttribute("data-pending")).toBe(true);
    expect(vt.calls()).toBe(0);
    load.resolve();
    await expect.poll(firstRow).toBe("Ann ascending");
    expect(vt.calls()).toBeGreaterThanOrEqual(1);
    await expect.poll(() => $("sort").hasAttribute("data-pending")).toBe(false);
  });
});

describe("a user event right after a save has settled", () => {
  // The event is a task that was queued before the save settled, so nothing can come earlier. Its
  // dispatch must see nothing pending (the transition path) and must not be held.
  for (const outcome of ["resolves", "rejects"] as const) {
    it(`the save ${outcome}: the next task's click runs in a transition that is not held`, async () => {
      const paths: string[] = [];
      function Scene() {
        const [on, setOn] = useState(false);
        return (
          <>
            <SaveButton />
            <Toggle
              data-testid="toggle"
              pressed={on}
              pressedChangeAction={(next) => {
                paths.push(isActionPending() ? "event" : "transition");
                setOn(next);
              }}
            >
              Bold
            </Toggle>
            <output data-testid="app">{String(on)}</output>
          </>
        );
      }
      const reported = vi.fn();
      vi.stubGlobal("reportError", reported);
      onCleanup(() => vi.unstubAllGlobals());
      render(<Scene />);
      for (const app of ["true", "false", "true"]) {
        save = deferred();
        await startSave();
        const { port1, port2 } = new MessageChannel();
        const clicked = new Promise<void>((resolve) => {
          port1.onmessage = () => {
            $("toggle").click();
            resolve();
          };
        });
        port2.postMessage(null);
        if (outcome === "resolves") save.resolve();
        else save.reject(new Error("offline"));
        await clicked;
        await atOnce(() => $("app").textContent === app, "the toggle's state");
        await expect.poll(() => $("toggle").hasAttribute("data-pending")).toBe(false);
        await expect.poll(saving).toBe(false);
      }
      expect(paths).toEqual(["transition", "transition", "transition"]);
      expect(reported).toHaveBeenCalledTimes(outcome === "rejects" ? 3 : 0);
    });
  }
});
