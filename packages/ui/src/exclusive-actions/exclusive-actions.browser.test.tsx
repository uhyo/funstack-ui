// ExclusiveActions (conventions 2.5.2) with real input and outside React's act environment: the
// focus, the Tooltip of a blocked button, and the length of the block beside other pending work.
import { render, screen } from "@testing-library/react";
import { startTransition, useOptimistic, useRef, useState } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { leaveActEnvironment } from "../__tests__/browser-helpers.js";
import { deferred } from "../__tests__/helpers.js";
import { AlertDialog } from "../alert-dialog/index.js";
import { Button } from "../button/index.js";
import { Menu } from "../menu/index.js";
import { Tooltip } from "../tooltip/index.js";
import { ExclusiveActions } from "./index.js";

const el = (id: string) => screen.getByTestId(id);
/** Far sooner than any other work here, which only the test ends. */
const soon = (check: () => void) => vi.waitFor(check, { timeout: 500 });

beforeEach(() => {
  leaveActEnvironment();
});

it("the focus stays on a blocked button, Enter and a click do nothing, and its Tooltip opens", async () => {
  const save = deferred();
  const reject = vi.fn();
  render(
    <ExclusiveActions>
      <Button data-testid="approve" action={() => save.promise}>
        Approve
      </Button>
      <Tooltip.Root delay={0}>
        <Tooltip.Trigger render={<Button data-testid="reject" action={reject} />}>
          Reject
        </Tooltip.Trigger>
        <Tooltip.Popup data-testid="tip">Sends it back</Tooltip.Popup>
      </Tooltip.Root>
    </ExclusiveActions>,
  );
  // The focus is on the other button when the action begins: a script's click moves none.
  el("reject").focus();
  el("approve").click();
  await soon(() => expect(el("reject")).toHaveAttribute("aria-disabled", "true"));
  expect(el("reject")).toHaveFocus();
  await userEvent.keyboard("{Enter}");
  await userEvent.keyboard(" ");
  await userEvent.click(el("reject"), { force: true });
  expect(reject).not.toHaveBeenCalled();
  // Away first: a press closes the tooltip until the pointer comes back.
  await userEvent.hover(el("approve"), { force: true });
  await userEvent.hover(el("reject"), { force: true });
  await soon(() => expect(el("tip").matches(":popover-open")).toBe(true));
  expect(el("reject")).toHaveFocus();
  save.resolve();
  await soon(() => expect(el("reject")).not.toHaveAttribute("aria-disabled"));
  expect(el("reject")).toHaveFocus();
  await userEvent.keyboard("{Enter}");
  expect(reject).toHaveBeenCalledTimes(1);
});

it.each(["another component's action", "a transition of the app"])(
  "%s is pending: the block begins at once and ends with the promise",
  async (kind) => {
    const other = deferred();
    const save = deferred();
    const reject = vi.fn();
    render(
      <>
        <Button data-testid="other" action={() => other.promise}>
          Other
        </Button>
        <ExclusiveActions>
          <Button data-testid="approve" action={() => save.promise}>
            Approve
          </Button>
          <Button data-testid="reject" action={reject}>
            Reject
          </Button>
        </ExclusiveActions>
      </>,
    );
    if (kind === "a transition of the app") startTransition(async () => void (await other.promise));
    else await userEvent.click(el("other"));
    await userEvent.click(el("approve"));
    await soon(() => expect(el("reject")).toHaveAttribute("aria-disabled", "true"));
    save.resolve();
    await soon(() => expect(el("reject")).not.toHaveAttribute("aria-disabled"));
    await userEvent.click(el("reject"));
    expect(reject).toHaveBeenCalledTimes(1);
    other.resolve();
  },
);

it("a Cancel without an action closes the dialog while the Action runs", async () => {
  const save = deferred();
  render(
    <AlertDialog.Root defaultOpen>
      <AlertDialog.Popup data-testid="dialog">
        <AlertDialog.Title>Delete?</AlertDialog.Title>
        <AlertDialog.Description>For good.</AlertDialog.Description>
        <ExclusiveActions>
          <AlertDialog.Cancel data-testid="cancel">Cancel</AlertDialog.Cancel>
          <AlertDialog.Action data-testid="delete" action={() => save.promise}>
            Delete
          </AlertDialog.Action>
          <AlertDialog.Action data-testid="archive" action={vi.fn()}>
            Archive
          </AlertDialog.Action>
        </ExclusiveActions>
      </AlertDialog.Popup>
    </AlertDialog.Root>,
  );
  const dialog = el("dialog") as HTMLDialogElement;
  await vi.waitFor(() => expect(dialog.open).toBe(true));
  await userEvent.click(el("delete"));
  await soon(() => expect(el("archive")).toHaveAttribute("aria-disabled", "true"));
  expect(el("cancel")).not.toHaveAttribute("aria-disabled");
  await userEvent.click(el("cancel"));
  await soon(() => expect(dialog.open).toBe(false));
  save.resolve();
});

/** Both unmount their content at the close, while the action still runs. */
interface Actions {
  readonly remove: () => Promise<void>;
  readonly save: () => void;
}
function ControlledDialog({ remove, save }: Actions) {
  const [open, setOpen] = useState(false);
  return (
    <AlertDialog.Root open={open} openChangeAction={setOpen}>
      <AlertDialog.Trigger data-testid="open">Leave</AlertDialog.Trigger>
      <AlertDialog.Popup>
        <AlertDialog.Title>Delete?</AlertDialog.Title>
        <AlertDialog.Description>For good.</AlertDialog.Description>
        <AlertDialog.Cancel data-testid="cancel">Cancel</AlertDialog.Cancel>
        <AlertDialog.Action data-testid="delete" action={remove}>
          Delete
        </AlertDialog.Action>
        <AlertDialog.Action data-testid="save" action={save}>
          Save
        </AlertDialog.Action>
      </AlertDialog.Popup>
    </AlertDialog.Root>
  );
}
function ContextMenu({ remove, save }: Actions) {
  return (
    <Menu.Root>
      <Menu.ContextTrigger data-testid="open">Report.pdf</Menu.ContextTrigger>
      <Menu.Popup aria-label="File">
        <Menu.Item data-testid="delete" action={remove}>
          Delete
        </Menu.Item>
        <Menu.Item data-testid="save" action={save}>
          Save
        </Menu.Item>
      </Menu.Popup>
    </Menu.Root>
  );
}

it.each([
  ["a controlled dialog", ControlledDialog],
  ["a context menu", ContextMenu],
])("around the Root of %s, a group still blocks after a close and a reopen", async (_, Overlay) => {
  const running = deferred();
  const save = vi.fn();
  render(
    <ExclusiveActions>
      <Overlay remove={() => running.promise} save={save} />
    </ExclusiveActions>,
  );
  const button = Overlay === ContextMenu ? "right" : "left";
  const open = async () => {
    await userEvent.click(el("open"), { button });
    await vi.waitFor(() => expect(el("save")).toBeVisible());
  };
  await open();
  await userEvent.click(el("delete"));
  if (Overlay === ControlledDialog) await userEvent.click(el("cancel"));
  await vi.waitFor(() => expect(screen.queryByTestId("save")).toBeNull());
  await open();
  expect(el("save")).toHaveAttribute("aria-disabled", "true");
  el("save").click();
  expect(save).not.toHaveBeenCalled();
  running.resolve();
  await soon(() => expect(el("save")).not.toHaveAttribute("aria-disabled"));
  await userEvent.click(el("save"));
  expect(save).toHaveBeenCalledTimes(1);
});

// The code of the docs' ExclusiveActionsConfirm.tsx: the flag must be optimistic to open the dialog.
it.each([
  ["Confirm", true, false],
  ["Confirm", true, true],
  ["Cancel", false, false],
  ["Cancel", false, true],
])(
  "an awaited dialog with its own group: %s (answer %s, other save pending %s)",
  async (press, answered, busy) => {
    const other = deferred();
    const done = vi.fn();
    function App() {
      const [asking, setAsking] = useOptimistic(false);
      const answer = useRef<(yes: boolean) => void>(undefined);
      return (
        <>
          <Button data-testid="other" action={() => other.promise}>
            Other
          </Button>
          <ExclusiveActions>
            <Button
              data-testid="delete"
              action={async () => {
                // The second round asks after an `await`, as after a request.
                if (done.mock.calls.length > 0) await new Promise((next) => setTimeout(next, 50));
                setAsking(true);
                done(await new Promise<boolean>((resolve) => (answer.current = resolve)));
              }}
            >
              Delete
            </Button>
            <Button data-testid="archive" action={() => {}}>
              Archive
            </Button>
            <ExclusiveActions>
              <AlertDialog.Root
                open={asking}
                openChangeAction={(open) => {
                  setAsking(open);
                  if (!open) answer.current?.(false);
                }}
              >
                <AlertDialog.Popup data-testid="dialog">
                  <AlertDialog.Title>Delete?</AlertDialog.Title>
                  <AlertDialog.Description>For good.</AlertDialog.Description>
                  <AlertDialog.Cancel data-testid="Cancel">Cancel</AlertDialog.Cancel>
                  <AlertDialog.Action data-testid="Confirm" action={() => answer.current?.(true)}>
                    Confirm
                  </AlertDialog.Action>
                </AlertDialog.Popup>
              </AlertDialog.Root>
            </ExclusiveActions>
          </ExclusiveActions>
        </>
      );
    }
    render(<App />);
    if (busy) await userEvent.click(el("other"));
    const isOpen = () => document.querySelector("dialog")?.open ?? false;
    for (let round = 1; round <= 2; round++) {
      await userEvent.click(el("delete"));
      await vi.waitFor(() => expect(isOpen()).toBe(true));
      expect(el("archive")).toHaveAttribute("aria-disabled", "true");
      await userEvent.click(el(press));
      await vi.waitFor(() => expect(isOpen()).toBe(false));
      await soon(() => expect(el("archive")).not.toHaveAttribute("aria-disabled"));
      expect(done.mock.calls).toEqual(Array.from({ length: round }, () => [answered]));
    }
    other.resolve();
  },
);

it("a confirm dialog that does the work itself needs no group of its own", async () => {
  const saves = [deferred(), deferred()];
  const remove = vi.fn(() => saves[1]!.promise);
  render(
    <ExclusiveActions>
      <Button data-testid="archive" action={() => saves[0]!.promise}>
        Archive
      </Button>
      <AlertDialog.Root>
        <AlertDialog.Trigger data-testid="open">Delete…</AlertDialog.Trigger>
        <AlertDialog.Popup data-testid="dialog">
          <AlertDialog.Title>Delete?</AlertDialog.Title>
          <AlertDialog.Description>For good.</AlertDialog.Description>
          <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
          <AlertDialog.Action data-testid="delete" action={remove}>
            Delete
          </AlertDialog.Action>
        </AlertDialog.Popup>
      </AlertDialog.Root>
    </ExclusiveActions>,
  );
  const dialog = el("dialog") as HTMLDialogElement;
  await userEvent.click(el("archive"));
  await userEvent.click(el("open"));
  await vi.waitFor(() => expect(dialog.open).toBe(true));
  expect(el("delete")).toHaveAttribute("aria-disabled", "true");
  saves[0]!.resolve();
  await soon(() => expect(el("delete")).not.toHaveAttribute("aria-disabled"));
  await userEvent.click(el("delete"));
  expect(remove).toHaveBeenCalledTimes(1);
  await soon(() => expect(el("archive")).toHaveAttribute("aria-disabled", "true"));
  expect(dialog.open).toBe(true);
  saves[1]!.resolve();
  await vi.waitFor(() => expect(dialog.open).toBe(false));
  await soon(() => expect(el("archive")).not.toHaveAttribute("aria-disabled"));
});
