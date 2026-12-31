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
  leaveActEnvironment,
  quietPeriod,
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
