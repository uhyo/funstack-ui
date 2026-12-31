// Browser tests of design/components/menu.md 2.3: a menu closes when an item is chosen and the
// item is kept while its action runs, with real input and the real top layer. The other rows are
// in menu-item-close.test.tsx (jsdom). Outside React's act environment, so that nothing waits for
// the pending action.
import { render, screen } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { server, userEvent } from "vitest/browser";
import { ActionErrorProvider } from "../action-error/index.js";
import {
  imageGenerated,
  leaveActEnvironment,
  quietPeriod,
  spyViewTransitions,
  viewTransitionFinished,
} from "../__tests__/browser-helpers.js";
import { deferred } from "../__tests__/helpers.js";
import { Dialog } from "../dialog/index.js";
import { Menu } from "./index.js";
import type { MenuItemProps, MenuPopupProps } from "./index.js";

const el = (id: string) => screen.getByTestId(id);
const isOpen = (id = "popup") => el(id).matches(":popover-open");
const opened = () => vi.waitFor(() => expect(isOpen()).toBe(true));
const closed = () => vi.waitFor(() => expect(isOpen()).toBe(false));
/** Within one paint or so: far sooner than any pending action here, which only a test settles. */
const soon = (check: () => void) => vi.waitFor(check, { timeout: 500 });

beforeEach(() => {
  leaveActEnvironment();
});

function RowMenu({
  action,
  item,
  popup,
  rename,
}: {
  action: MenuItemProps["action"];
  item?: Partial<MenuItemProps>;
  popup?: Partial<MenuPopupProps>;
  rename?: () => void;
}) {
  return (
    <>
      <button type="button" data-testid="page" style={{ position: "fixed", right: 0, bottom: 0 }}>
        Page
      </button>
      <Menu.Root>
        <Menu.Trigger data-testid="trigger">Actions</Menu.Trigger>
        <Menu.Popup data-testid="popup" {...popup}>
          <Menu.Item data-testid="archive" action={action} {...item}>
            Archive
          </Menu.Item>
          <Menu.Item data-testid="rename" action={rename}>
            Rename
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    </>
  );
}

const popups: readonly [string, Partial<MenuPopupProps>][] = [
  ["plain", {}],
  ["transition", { transition: "auto" }],
  ["keepMounted", { keepMounted: true }],
];

describe.each(popups)("an item with a pending action (%s)", (_name, popup) => {
  it("the menu closes, the focus is on the pending Trigger, and the page can be used", async () => {
    const save = deferred();
    const page = vi.fn();
    render(<RowMenu action={() => save.promise} popup={popup} />);
    el("page").addEventListener("click", page);
    await userEvent.click(el("trigger"));
    await opened();
    await userEvent.click(el("archive"));
    await soon(() => expect(isOpen()).toBe(false));
    await soon(() => expect(el("trigger")).toHaveFocus());
    expect(el("trigger")).toHaveAttribute("data-pending");
    await userEvent.click(el("page"));
    expect(page).toHaveBeenCalledTimes(1);
    save.resolve();
    await vi.waitFor(() => expect(el("trigger")).not.toHaveAttribute("data-pending"));
    if (popup.keepMounted !== true) {
      await vi.waitFor(() => expect(screen.queryByTestId("archive")).toBeNull());
    }
  });

  it.each(["click", "Enter", "Space"])(
    "opened again: the item ignores %s, another item runs",
    async (input) => {
      const save = deferred();
      const action = vi.fn(() => save.promise);
      const rename = vi.fn();
      render(<RowMenu action={action} popup={popup} rename={rename} />);
      const press = async (id: string) => {
        // A press during a view transition only ends it (conventions 3.9.19).
        await viewTransitionFinished();
        if (input === "click") {
          // Playwright waits until an `aria-disabled` element is enabled, unless forced.
          await userEvent.click(el(id), { force: true });
        } else {
          el(id).focus();
          await userEvent.keyboard(input === "Enter" ? "{Enter}" : " ");
        }
      };
      await press("trigger");
      await opened();
      await press("archive");
      await soon(() => expect(isOpen()).toBe(false));
      expect(action).toHaveBeenCalledTimes(1);

      await press("trigger");
      await soon(() => expect(isOpen()).toBe(true));
      expect(el("archive")).toHaveAttribute("data-pending");
      expect(el("archive")).toHaveAttribute("aria-disabled", "true");
      await press("archive");
      await quietPeriod(100, "the ignored item closes the menu");
      expect(isOpen()).toBe(true);
      expect(action).toHaveBeenCalledTimes(1);

      await press("rename");
      await soon(() => expect(isOpen()).toBe(false));
      expect(rename).toHaveBeenCalledTimes(1);

      await press("trigger");
      await opened();
      save.resolve();
      await vi.waitFor(() => expect(el("archive")).not.toHaveAttribute("aria-disabled"));
      expect(isOpen()).toBe(true);
      await press("archive");
      expect(action).toHaveBeenCalledTimes(2);
    },
  );

  // React does not reveal an `<Activity>` whose content has a pending async transition: kept in a
  // hidden one, the menu would open again only once the action is over.
  it("a keep-open item: dismissed with Escape during its action, the menu opens again at once", async () => {
    const save = deferred();
    const action = vi.fn(() => save.promise);
    render(<RowMenu action={action} popup={popup} item={{ closeOnActivate: false }} />);
    await userEvent.click(el("trigger"));
    await opened();
    await userEvent.click(el("archive"));
    await vi.waitFor(() => expect(el("archive")).toHaveAttribute("aria-disabled", "true"));
    expect(isOpen()).toBe(true);
    await userEvent.keyboard("{Escape}");
    await closed();
    await soon(() => expect(el("trigger")).toHaveFocus());
    await userEvent.click(el("trigger"));
    await soon(() => expect(isOpen()).toBe(true));
    expect(el("archive")).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(el("archive"), { force: true });
    expect(action).toHaveBeenCalledTimes(1);
  });
});

describe("the content kept in a closed menu", () => {
  it.each(popups)(
    "is out of reach: the focus, the accessibility tree, form data and ids (%s)",
    async (_name, popup) => {
      const save = deferred();
      render(
        <form data-testid="form">
          <input data-testid="before" name="before" defaultValue="1" />
          <RowMenu action={() => save.promise} popup={popup} />
          <input data-testid="after" name="after" defaultValue="2" />
        </form>,
      );
      await userEvent.click(el("trigger"));
      await opened();
      await viewTransitionFinished();
      await userEvent.click(el("archive"));
      await closed();
      await viewTransitionFinished();
      await vi.waitFor(() => expect(el("trigger")).toHaveFocus());
      // Kept, but not rendered: not in the accessibility tree, not found by a search in the page.
      expect(el("archive").getClientRects()).toHaveLength(0);
      expect(el("archive").checkVisibility()).toBe(false);
      expect(screen.queryByRole("menuitem")).toBeNull();
      const { find } = window as unknown as { find: (text: string) => boolean };
      expect(find.call(window, "Actions")).toBe(true);
      getSelection()?.removeAllRanges();
      expect(find.call(window, "Archive")).toBe(false);
      el("archive").focus();
      expect(el("trigger")).toHaveFocus();
      const data = new FormData(el("form") as HTMLFormElement);
      expect([...data.keys()]).toEqual(["before", "after"]);
      const ids = [...document.querySelectorAll("[id]")].map(({ id }) => id);
      expect(new Set(ids).size).toBe(ids.length);
      // Tab does not stop in the closed menu (WebKit's Tab skips buttons, here too).
      el("before").focus();
      const stops: (string | undefined)[] = [];
      for (let i = 0; i < 4 && document.activeElement !== el("after"); i++) {
        await userEvent.tab();
        stops.push((document.activeElement as HTMLElement).dataset["testid"]);
      }
      expect(stops.at(-1)).toBe("after");
      expect(stops).not.toContain("archive");
      expect(stops).not.toContain("rename");
    },
  );

  it.each(popups)(
    "a submenu in it is closed, and the next open focuses the first item (%s)",
    async (_name, popup) => {
      const save = deferred();
      const facts = vi.fn();
      render(
        <Menu.Root>
          <Menu.Trigger data-testid="trigger">Actions</Menu.Trigger>
          <Menu.Popup data-testid="popup" {...popup}>
            <Menu.Item data-testid="first">First</Menu.Item>
            <Menu.Root onOpenChange={(open, { reason }) => facts(open, reason)}>
              <Menu.SubmenuTrigger data-testid="move">Move</Menu.SubmenuTrigger>
              <Menu.Popup data-testid="sub">
                <Menu.Item data-testid="archive" action={() => save.promise}>
                  Archive
                </Menu.Item>
              </Menu.Popup>
            </Menu.Root>
          </Menu.Popup>
        </Menu.Root>,
      );
      await userEvent.click(el("trigger"));
      await opened();
      await viewTransitionFinished();
      await userEvent.click(el("move"));
      await vi.waitFor(() => expect(isOpen("sub")).toBe(true));
      await userEvent.click(el("archive"));
      await closed();
      await vi.waitFor(() => expect(isOpen("sub")).toBe(false));
      await vi.waitFor(() => expect(el("trigger")).toHaveFocus());
      expect(el("move")).not.toHaveAttribute("data-open");
      expect(facts.mock.calls).toEqual([[false, "dismiss"]]);
      await viewTransitionFinished();
      await userEvent.click(el("trigger"));
      await soon(() => expect(isOpen()).toBe(true));
      await vi.waitFor(() => expect(el("first")).toHaveFocus());
      await quietPeriod(100, "the submenu opens again");
      expect(isOpen("sub")).toBe(false);
      expect(facts).toHaveBeenCalledTimes(1);
    },
  );

  // The content does not unmount at the close, and the exit must not depend on that.
  it.each([false, true])(
    "the exit is one view transition, at the close and not at the settle (keepMounted: %s)",
    async (keepMounted) => {
      const save = deferred();
      render(<RowMenu action={() => save.promise} popup={{ transition: "auto", keepMounted }} />);
      await userEvent.click(el("trigger"));
      await opened();
      await viewTransitionFinished();
      let name = "";
      const spy = spyViewTransitions(() => {
        name = el("popup").style.viewTransitionName;
      });
      await userEvent.click(el("archive"));
      await vi.waitFor(() => expect(spy.calls()).toBe(1));
      await spy.transitions[0]!.ready;
      expect(name).not.toBe("");
      expect(imageGenerated(`::view-transition-old(${name})`)).toBe(true);
      await closed();
      await viewTransitionFinished();
      save.resolve();
      await vi.waitFor(() => expect(el("trigger")).not.toHaveAttribute("data-pending"));
      if (!keepMounted) await vi.waitFor(() => expect(screen.queryByTestId("archive")).toBeNull());
      await quietPeriod(100, "a view transition starts after the settle");
      expect(spy.calls()).toBe(1);
    },
  );
});

it("a context menu opened again at another place: the item runs for it", async () => {
  const save = deferred();
  const action = vi.fn(() => save.promise);
  render(
    <Menu.Root>
      <Menu.ContextTrigger data-testid="region" style={{ width: 300, height: 300 }}>
        Rows
      </Menu.ContextTrigger>
      <Menu.Popup data-testid="popup" aria-label="Row">
        <Menu.Item data-testid="archive" action={action}>
          Archive
        </Menu.Item>
      </Menu.Popup>
    </Menu.Root>,
  );
  for (const [run, position] of [
    { x: 20, y: 20 },
    { x: 60, y: 120 },
  ].entries()) {
    await userEvent.click(el("region"), { button: "right", position });
    await soon(() => expect(isOpen()).toBe(true));
    expect(el("archive")).not.toHaveAttribute("aria-disabled");
    expect(el("archive").hasAttribute("data-pending")).toBe(run === 1);
    await userEvent.click(el("archive"));
    await soon(() => expect(isOpen()).toBe(false));
    expect(action).toHaveBeenCalledTimes(run + 1);
    expect(el("region")).toHaveAttribute("data-pending");
  }
});

it("an action that opens a dialog: the focus comes back to the Trigger when it closes", async () => {
  function Row() {
    const [renaming, setRenaming] = useState(false);
    return (
      <>
        <RowMenu action={() => setRenaming(true)} />
        <Dialog.Root open={renaming} openChangeAction={setRenaming}>
          <Dialog.Popup aria-label="Rename" data-testid="dialog">
            <input data-testid="name" />
            <Dialog.Close data-testid="done">Done</Dialog.Close>
          </Dialog.Popup>
        </Dialog.Root>
      </>
    );
  }
  render(<Row />);
  await userEvent.click(el("trigger"));
  await opened();
  await userEvent.click(el("archive"));
  await vi.waitFor(() => expect((el("dialog") as HTMLDialogElement).open).toBe(true));
  await closed();
  await vi.waitFor(() => expect(el("dialog").contains(document.activeElement)).toBe(true));
  await userEvent.click(el("done"));
  await vi.waitFor(() => expect((el("dialog") as HTMLDialogElement).open).toBe(false));
  // WebKit focuses no button for a click, and a dialog gives the focus back in every engine.
  await vi.waitFor(() => expect(el("trigger"), server.browser).toHaveFocus());
});

it("the action disables the Trigger: the focus is on it, aria-disabled, and a failure is reported", async () => {
  const save = deferred();
  const reported = vi.fn();
  function Row() {
    const [busy, setBusy] = useState(false);
    return (
      <ActionErrorProvider onError={reported}>
        <Menu.Root>
          <Menu.Trigger data-testid="trigger" disabled={busy}>
            Actions
          </Menu.Trigger>
          <Menu.Popup data-testid="popup">
            <Menu.Item
              data-testid="archive"
              action={async () => {
                // Outside the action's transition: at once.
                queueMicrotask(() => setBusy(true));
                try {
                  await save.promise;
                } finally {
                  setBusy(false);
                }
              }}
            >
              Archive
            </Menu.Item>
          </Menu.Popup>
        </Menu.Root>
      </ActionErrorProvider>
    );
  }
  render(<Row />);
  await userEvent.click(el("trigger"));
  await opened();
  await userEvent.click(el("archive"));
  await soon(() => expect(isOpen()).toBe(false));
  await soon(() => expect(el("trigger")).toHaveAttribute("aria-disabled", "true"));
  expect(el("trigger")).toHaveFocus();
  expect(el("trigger")).toHaveAttribute("data-pending");
  save.reject(new Error("offline"));
  await vi.waitFor(() => expect(reported).toHaveBeenCalledTimes(1));
  await vi.waitFor(() => expect(el("trigger")).not.toHaveAttribute("aria-disabled"));
  expect(el("trigger")).toHaveFocus();
  expect(isOpen()).toBe(false);
});
