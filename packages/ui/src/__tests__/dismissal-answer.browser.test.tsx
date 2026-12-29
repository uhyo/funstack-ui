// Conventions 3.9.4 (#329 step 4): a controlled overlay that was dismissed is not shown again until
// the parent has answered. The parents here answer late: FUNSTACK Router (`open` in the URL), the
// app's own `startTransition`, and `history.back()`, idle with a slow render and with a save pending.
// Outside React's act environment, with the real Escape.
import { Router, route, useSearchParams } from "@funstack/router";
import { render, screen } from "@testing-library/react";
import { startTransition, useState } from "react";
import type { ReactNode } from "react";
import { userEvent } from "vitest/browser";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ActionErrorProvider } from "../action-error/index.js";
import { Button } from "../button/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { Menu } from "../menu/index.js";
import { Popover } from "../popover/index.js";
import { leaveActEnvironment, onCleanup, quietPeriod, sleep } from "./browser-helpers.js";

type Change = (open: boolean, details: { readonly reason: string }) => unknown;
interface RootProps {
  readonly open: boolean;
  readonly openChangeAction?: Change;
  readonly onOpenChange?: Change;
}
type SetOpen = (open: boolean) => unknown;

const overlays: Record<string, (root: RootProps, transition?: "auto") => ReactNode> = {
  Dialog: (root, transition) => (
    <Dialog.Root {...root}>
      <Dialog.Popup data-testid="popup" aria-label="Edit" transition={transition}>
        <input aria-label="Name" />
      </Dialog.Popup>
    </Dialog.Root>
  ),
  Drawer: (root, transition) => (
    <Drawer.Root {...root}>
      <Drawer.Popup data-testid="popup" aria-label="Edit" side="left" transition={transition}>
        <input aria-label="Name" />
      </Drawer.Popup>
    </Drawer.Root>
  ),
  Popover: (root, transition) => (
    <Popover.Root {...root}>
      <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
      <Popover.Popup data-testid="popup" aria-label="Filters" transition={transition}>
        <input aria-label="Name" />
      </Popover.Popup>
    </Popover.Root>
  ),
  Menu: (root, transition) => (
    <Menu.Root {...root}>
      <Menu.Trigger data-testid="trigger">Actions</Menu.Trigger>
      <Menu.Popup data-testid="popup" transition={transition}>
        <Menu.Item>Archive</Menu.Item>
      </Menu.Popup>
    </Menu.Root>
  ),
};

const popup = () => screen.queryByTestId("popup");
const isOpen = () => popup()?.matches(":popover-open, dialog[open]") ?? false;

let endSave = () => {};
function Save() {
  return (
    <Button data-testid="save" action={() => new Promise<void>((resolve) => (endSave = resolve))}>
      Save
    </Button>
  );
}

/** Renders for `ms` whenever `open` changes, in slices that React can interrupt between. */
function Slow({ ms, open }: { readonly ms: number; readonly open: boolean }) {
  return Array.from({ length: ms / 4 }, (_, i) => <Slice key={`${i} ${open}`} />);
}
function Slice() {
  const start = performance.now();
  while (performance.now() - start < 4);
  return null;
}

const parents = [
  "router",
  "startTransition",
  "history.back()",
  "navigation.back()",
  "navigation.navigate()",
] as const;
type Parent = (typeof parents)[number];
/**
 * The limit of 3.9.4: the browser starts a `history.back()` some time after the call (Firefox 10 to
 * 25 ms, Chromium only on a busy machine), and nothing tells the library of it. Its rows are in
 * "history.back() returns nothing" below.
 */
const mayComeBack = (parent: Parent) => parent === "history.back()";

interface Scene {
  readonly overlay: string;
  /** Which callbacks the Root gets. */
  readonly props: "action" | "handler" | "both";
  readonly parent: Parent;
  readonly slow: number;
}
const heard = vi.fn<Change>();

function View({ scene, open, set }: { scene: Scene; open: boolean; set: SetOpen }) {
  const change: Change = (next, details) => {
    heard(next, details);
    return set(next);
  };
  return (
    <>
      <Save />
      {overlays[scene.overlay]!({
        open,
        ...(scene.props !== "handler" && { openChangeAction: change }),
        ...(scene.props !== "action" && { onOpenChange: change }),
      })}
      <Slow ms={scene.slow} open={open} />
    </>
  );
}
function StatePage({ scene }: { readonly scene: Scene }) {
  const [open, setOpen] = useState(true);
  return <View scene={scene} open={open} set={(next) => startTransition(() => setOpen(next))} />;
}
function UrlPage({ scene }: { readonly scene: Scene }) {
  const [params, setParams] = useSearchParams();
  return (
    <View
      scene={scene}
      open={params.get("dialog") === "1"}
      set={(next) => {
        if (scene.parent === "history.back()") return history.back();
        if (scene.parent === "navigation.back()") return navigation.back().finished;
        if (scene.parent === "navigation.navigate()")
          return navigation.navigate(location.pathname).finished;
        return setParams(next ? { dialog: "1" } : {});
      }}
    />
  );
}

/** Two entries of the history: the page, and the page with the overlay open. */
async function openScene(scene: Scene): Promise<void> {
  const address = location.href;
  // Synchronous: the teardown does not wait, and a later URL change would reach the next row.
  onCleanup(() => {
    endSave();
    history.replaceState(null, "", address);
  });
  if (scene.parent === "startTransition") render(<StatePage scene={scene} />);
  else {
    history.pushState(null, "", location.pathname);
    history.pushState(null, "", `${location.pathname}?dialog=1`);
    render(<Router routes={[route({ path: "/*", component: () => <UrlPage scene={scene} /> })]} />);
  }
  await expect.poll(isOpen).toBe(true);
  await sleep(50);
}

const shows = () =>
  [
    vi.spyOn(HTMLElement.prototype, "showPopover"),
    vi.spyOn(HTMLDialogElement.prototype, "showModal"),
  ] as const;

beforeEach(() => {
  leaveActEnvironment();
  heard.mockClear();
  vi.spyOn(console, "info").mockImplementation(() => {});
});

describe("a dismissal whose answer is on its way (3.9.4)", () => {
  for (const overlay of Object.keys(overlays))
    for (const parent of parents.filter((parent) => !mayComeBack(parent)))
      for (const props of ["action", "handler", "both"] as const)
        it(`${overlay}, ${parent}, ${props}: Escape closes it for good, told once`, async () => {
          await openScene({ overlay, parent, props, slow: 60 });
          const spies = shows();
          // The second finds nothing to close.
          await userEvent.keyboard("{Escape}");
          expect(isOpen()).toBe(false);
          await userEvent.keyboard("{Escape}");
          await quietPeriod(250, "the popup must not come back");
          expect(isOpen()).toBe(false);
          expect(popup()?.querySelector("input, [role=menuitem]") ?? null).toBeNull();
          for (const spy of spies) expect(spy).not.toHaveBeenCalled();
          expect(heard).toHaveBeenCalledTimes(1);
          expect(location.search).not.toContain("dialog=1");
        });

  for (const overlay of Object.keys(overlays))
    for (const parent of parents.filter((parent) => !mayComeBack(parent)))
      it(`${overlay}, ${parent}, during a save: hidden at once, a second Escape asks nothing`, async () => {
        await openScene({ overlay, parent, props: "action", slow: 0 });
        screen.getByTestId("save").click();
        await expect.poll(() => screen.getByTestId("save").hasAttribute("data-pending")).toBe(true);
        const spies = shows();
        await userEvent.keyboard("{Escape}");
        expect(isOpen()).toBe(false);
        await quietPeriod(120, "the save holds the parent's answer; the popup stays hidden");
        await userEvent.keyboard("{Escape}");
        await quietPeriod(50, "a second history.back() would leave the page");
        expect(isOpen()).toBe(false);
        endSave();
        await expect
          .poll(() => popup()?.querySelector("input, [role=menuitem]") ?? null)
          .toBeNull();
        await quietPeriod(80, "nor after the save");
        expect(isOpen()).toBe(false);
        for (const spy of spies) expect(spy).not.toHaveBeenCalled();
        expect(heard).toHaveBeenCalledTimes(1);
      });

  // Turns (2.5): the open is still at work when its popup is dismissed.
  for (const overlay of ["Popover", "Menu"])
    it(`${overlay}: Escape during a slow open hides it at once, goes back once, and nothing shows it again`, async () => {
      const address = location.href;
      let loaded = () => {};
      onCleanup(() => {
        loaded();
        endSave();
        history.replaceState(null, "", address);
      });
      function Page() {
        const [open, setOpen] = useState(false);
        const change: Change = async (next, details) => {
          heard(next, details);
          if (next) {
            history.pushState(null, "", `${location.pathname}?dialog=1`);
            setOpen(true);
            await new Promise<void>((resolve) => (loaded = resolve));
          } else {
            await navigation.back().finished;
            setOpen(false);
          }
        };
        return (
          <>
            <Save />
            {overlays[overlay]!({ open, openChangeAction: change })}
          </>
        );
      }
      history.pushState(null, "", location.pathname);
      render(<Page />);
      // With a save pending the open's `setOpen(true)` shows the popup while the open runs.
      screen.getByTestId("save").click();
      await expect.poll(() => screen.getByTestId("save").hasAttribute("data-pending")).toBe(true);
      screen.getByTestId("trigger").click();
      await expect.poll(isOpen).toBe(true);
      const spies = shows();
      await userEvent.keyboard("{Escape}");
      expect(isOpen()).toBe(false);
      await quietPeriod(80, "the action is not called while the open runs");
      expect(heard).toHaveBeenCalledTimes(1);
      expect(isOpen()).toBe(false);
      loaded();
      await expect.poll(() => location.search).not.toContain("dialog=1");
      await expect.poll(() => popup()?.querySelector("input, [role=menuitem]") ?? null).toBeNull();
      await quietPeriod(80, "the popup must not come back");
      expect(isOpen()).toBe(false);
      for (const spy of spies) expect(spy).not.toHaveBeenCalled();
      expect(heard.mock.calls.map(([next]) => next)).toEqual([true, false]);
    });

  it("Popover: a navigation that is replaced (its promise rejects) is not reported and closes it", async () => {
    const errors = vi.fn();
    const unhandled = vi.fn((event: PromiseRejectionEvent) => event.preventDefault());
    addEventListener("unhandledrejection", unhandled);
    onCleanup(() => removeEventListener("unhandledrejection", unhandled));
    const outcome = vi.fn();
    const address = location.href;
    onCleanup(() => history.replaceState(null, "", address));
    function Page() {
      const [params] = useSearchParams();
      return overlays.Popover!({
        open: params.get("dialog") === "1",
        openChangeAction: () => {
          const { finished } = navigation.navigate(`${location.pathname}?step=one`);
          finished!.catch((error: unknown) => outcome((error as Error).name));
          // Another part of the app navigates elsewhere before the first has finished.
          navigation.navigate(`${location.pathname}?step=two`);
          return finished;
        },
      });
    }
    history.pushState(null, "", `${location.pathname}?dialog=1`);
    render(
      <ActionErrorProvider onError={errors}>
        <Router routes={[route({ path: "/*", component: Page })]} />
      </ActionErrorProvider>,
    );
    await expect.poll(isOpen).toBe(true);
    const spies = shows();
    await userEvent.keyboard("{Escape}");
    await expect.poll(() => outcome.mock.calls).toEqual([["AbortError"]]);
    await quietPeriod(150, "neither a report nor the popup");
    expect(isOpen()).toBe(false);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
    expect(unhandled).not.toHaveBeenCalled();
    expect(location.search).toBe("?step=two");
  });

  // An async `onOpenChange` is an answer on its way too, whatever closed the popup.
  for (const overlay of ["Popover", "Menu"])
    for (const how of ["Escape", "a press outside"])
      for (const adopts of [true, false])
        it(`${overlay}, an async onOpenChange that ${adopts ? "adopts" : "keeps `open`"}, ${how}: open in no frame before it settles`, async () => {
          let settled = false;
          function Page() {
            const [open, setOpen] = useState(true);
            const change: Change = async (next) => {
              await sleep(300);
              settled = true;
              if (adopts) setOpen(next);
            };
            return (
              <>
                {overlays[overlay]!({ open, onOpenChange: change })}
                <p data-testid="outside" style={{ position: "fixed", right: 0, bottom: 0 }}>
                  outside
                </p>
              </>
            );
          }
          render(<Page />);
          await expect.poll(isOpen).toBe(true);
          await sleep(50);
          if (how === "Escape") await userEvent.keyboard("{Escape}");
          else await userEvent.click(screen.getByTestId("outside"));
          await expect.poll(isOpen).toBe(false);
          const frames: boolean[] = [];
          while (!settled) {
            frames.push(isOpen());
            await new Promise((resolve) => requestAnimationFrame(resolve));
          }
          expect(frames.slice(0, -1)).not.toContain(true);
          if (adopts) {
            await quietPeriod(100, "the popup must not come back");
            expect(isOpen()).toBe(false);
          } else await expect.poll(isOpen).toBe(true);
        });

  for (const overlay of Object.keys(overlays))
    it(`${overlay}: history.back() returns nothing, so the popup may come back for a moment; it ends closed`, async () => {
      // Tolerant: whether it comes back depends on the engine and on how slow the page is.
      await openScene({ overlay, parent: "history.back()", props: "action", slow: 60 });
      await userEvent.keyboard("{Escape}");
      await expect.poll(() => location.search).not.toContain("dialog=1");
      await expect.poll(() => popup()?.querySelector("input, [role=menuitem]") ?? null).toBeNull();
      expect(isOpen()).toBe(false);
      expect(heard).toHaveBeenCalledTimes(1);
    });

  for (const how of ["history.back()", "navigation.back()"] as const)
    it(`Dialog, ${how}, during a save: two clicks on Close go back one page`, async () => {
      const back = vi.fn(() => {
        if (how === "navigation.back()") return navigation.back().finished;
        return history.back();
      });
      const address = location.href;
      // Synchronous: the teardown does not wait, and a later URL change would reach the next row.
      onCleanup(() => {
        endSave();
        history.replaceState(null, "", address);
      });
      function Page() {
        const [params] = useSearchParams();
        return (
          <Dialog.Root
            open={params.get("dialog") === "1"}
            openChangeAction={(open): unknown => (open ? undefined : back())}
          >
            <Dialog.Popup data-testid="popup" aria-label="Edit">
              <Save />
              <Dialog.Close>Close</Dialog.Close>
            </Dialog.Popup>
          </Dialog.Root>
        );
      }
      history.pushState(null, "", `${location.pathname}?step=one`);
      history.pushState(null, "", `${location.pathname}?step=two`);
      history.pushState(null, "", `${location.pathname}?step=two&dialog=1`);
      render(<Router routes={[route({ path: "/*", component: Page })]} />);
      await expect.poll(isOpen).toBe(true);
      screen.getByTestId("save").click();
      for (let i = 0; i < 2; i++) {
        screen.getByRole("button", { name: "Close" }).click();
        await sleep(80);
      }
      expect(back).toHaveBeenCalledTimes(1);
      expect(location.search).toBe("?step=two");
      endSave();
      await expect.poll(isOpen).toBe(false);
    });

  for (const overlay of Object.keys(overlays))
    it(`${overlay}: an async answer starts no view transition, the popup is hidden already`, async () => {
      let answer = () => {};
      function Page() {
        const [open, setOpen] = useState(true);
        const action: Change = async (next) => {
          await new Promise<void>((resolve) => (answer = resolve));
          startTransition(() => setOpen(next));
        };
        return overlays[overlay]!({ open, openChangeAction: action }, "auto");
      }
      render(<Page />);
      await expect.poll(isOpen).toBe(true);
      await sleep(400);
      // `document.startViewTransition` is missing in engines without it; the row holds there too.
      const start = vi.fn();
      if ("startViewTransition" in document) {
        const spy = vi.spyOn(document, "startViewTransition");
        spy.mockImplementation(((...args: unknown[]) => {
          start();
          return Reflect.apply(Document.prototype.startViewTransition, document, args);
        }) as typeof document.startViewTransition);
        onCleanup(() => spy.mockRestore());
      }
      await userEvent.keyboard("{Escape}");
      await expect.poll(isOpen).toBe(false);
      answer();
      await expect.poll(() => popup()?.querySelector("input, [role=menuitem]") ?? null).toBeNull();
      await quietPeriod(100, "a view transition of the hidden popup's close");
      expect(start).not.toHaveBeenCalled();
    });
});
