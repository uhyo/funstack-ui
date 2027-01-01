// ExclusiveActions (conventions 2.5.2) with real input and outside React's act environment: the
// focus, the Tooltip of a blocked button, and the length of the block beside other pending work.
import { render, screen } from "@testing-library/react";
import { startTransition } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { leaveActEnvironment } from "../__tests__/browser-helpers.js";
import { deferred } from "../__tests__/helpers.js";
import { AlertDialog } from "../alert-dialog/index.js";
import { Button } from "../button/index.js";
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
