// A fact's `details.returnValue` is the value of that close, not of an earlier one (#305;
// design/components/dialog.md 2.7 and 8.2). The browser keeps `dialog.returnValue` across a
// show (HTML writes it only in `close(v)` / `requestClose(v)` and a `method="dialog"` submit),
// so after a close with a value a later dismissal would report that value again; the library
// resets it to `""` when the dialog opens, except while an earlier close still waits for its
// `close` event (that event's fact reads the value first). The real-engine rows are in
// dialog.browser.test.tsx ("returnValue after a reopen").
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { flushTasks, hydrateFromServer, setupUser, silenceErrors } from "../__tests__/helpers.js";
import { Harness, openThroughTrigger, popup } from "../__tests__/dialog-harness.js";
import type { ActionFn } from "../__tests__/dialog-harness.js";
import { AlertDialog } from "../alert-dialog/index.js";
import type { AlertDialogOpenChangeDetails } from "../alert-dialog/index.js";
import { Drawer } from "../drawer/index.js";
import type { DrawerOpenChangeDetails } from "../drawer/index.js";
import { byKind } from "../__tests__/by-kind.js";

/** Closes the open dialog through its Close part (`value="x"` in the harness). */
async function closeWithValue(user: ReturnType<typeof setupUser>): Promise<void> {
  await user.click(screen.getByTestId("close"));
  await flushTasks(2);
  expect(popup().open).toBe(false);
  expect(popup().returnValue).toBe("x");
}

function escapeAt(target: Element): void {
  act(() => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    );
  });
}

function mockRect(dialog: HTMLDialogElement): void {
  vi.spyOn(dialog, "getBoundingClientRect").mockReturnValue({
    top: 100,
    left: 100,
    bottom: 300,
    right: 300,
    width: 200,
    height: 200,
    x: 100,
    y: 100,
    toJSON: () => ({}),
  });
}

describe("Dialog: returnValue after a close with a value (#305)", () => {
  it.each(["uncontrolled", "controlled"] as const)(
    "%s: a reopen starts at '' and a close request (Escape) reports ''",
    async (mode) => {
      const user = setupUser();
      const fact = vi.fn<ActionFn>();
      render(<Harness mode={mode} fact={fact} />);
      await openThroughTrigger(user);
      await closeWithValue(user);
      await openThroughTrigger(user);
      expect(popup().open).toBe(true);
      expect(popup().returnValue).toBe("");
      // A modal dialog's Escape is the browser's close request (jsdom has no close watcher).
      await act(async () => popup().requestClose());
      await flushTasks(2);
      expect(fact).toHaveBeenCalledTimes(1);
      expect(fact).toHaveBeenCalledWith(false, expect.objectContaining({ returnValue: "" }));
      expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
    },
  );

  it("non-modal Escape after a reopen reports ''", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    render(<Harness mode="uncontrolled" modal={false} fact={fact} />);
    await openThroughTrigger(user);
    await closeWithValue(user);
    await openThroughTrigger(user);
    escapeAt(screen.getByTestId("content"));
    await flushTasks(2);
    expect(popup().open).toBe(false);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact.mock.calls[0]![1]).toMatchObject({ reason: "dismiss", returnValue: "" });
  });

  it("light dismiss after a reopen reports ''", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    render(<Harness mode="uncontrolled" fact={fact} popup={{ lightDismiss: true }} />);
    await openThroughTrigger(user);
    await closeWithValue(user);
    await openThroughTrigger(user);
    mockRect(popup());
    fireEvent.pointerDown(popup(), { clientX: 10, clientY: 10 });
    fireEvent.click(popup(), { clientX: 10, clientY: 10 });
    await flushTasks(2);
    expect(popup().open).toBe(false);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact.mock.calls[0]![1]).toMatchObject({ reason: "dismiss", returnValue: "" });
  });

  it("a dismissal with a value that the parent refused: the re-show starts at ''", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    render(<Harness mode="controlled" refuseClose fact={fact} />);
    await openThroughTrigger(user);
    await act(async () => popup().requestClose("esc"));
    await flushTasks(2);
    // The fact carries its own value; the refusal shows the dialog again.
    expect(fact.mock.calls[0]![1]).toMatchObject({ reason: "dismiss", returnValue: "esc" });
    expect(popup().open).toBe(true);
    expect(popup().returnValue).toBe("");
    await act(async () => popup().requestClose());
    await flushTasks(2);
    expect(fact).toHaveBeenCalledTimes(2);
    expect(fact.mock.calls[1]![1]).toMatchObject({ reason: "dismiss", returnValue: "" });
  });

  it("a script's show before an earlier close's event is dropped: that close's fact reads its own value", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    render(<Harness mode="controlled" refuseClose fact={fact} />);
    await openThroughTrigger(user);
    // One task: a script close with a value, then a script show before the `close` event.
    act(() => {
      popup().close("first");
      popup().showModal();
    });
    // Cancelled (conventions 3.9.18 item 5): not an opening, so not reset.
    expect(popup().open).toBe(false);
    expect(popup().returnValue).toBe("first");
    await flushTasks(2);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact.mock.calls[0]![1]).toMatchObject({ reason: "dismiss", returnValue: "first" });
    // The refused fact's re-show reset it.
    expect(popup().open).toBe(true);
    expect(popup().returnValue).toBe("");
    await act(async () => popup().requestClose());
    await flushTasks(2);
    expect(fact).toHaveBeenCalledTimes(2);
    expect(fact.mock.calls[1]![1]).toMatchObject({ reason: "dismiss", returnValue: "" });
  });

  it("a dialog opened before hydration after a close with a value: mount reconciliation resets it", async () => {
    silenceErrors();
    const fact = vi.fn<ActionFn>();
    await hydrateFromServer(<Harness mode="uncontrolled" fact={fact} />, {
      mutate: async (container) => {
        // Before hydration: opened, closed with a value, opened again, natively; the events of
        // the first two ran before hydration.
        const dialog = container.querySelector<HTMLDialogElement>("[data-testid=popup]")!;
        dialog.showModal();
        dialog.close("early");
        await flushTasks(2);
        dialog.showModal();
        expect(dialog.returnValue).toBe("early");
      },
      inAct: true,
      flush: null,
    });
    await flushTasks(2);
    expect(popup().open).toBe(true);
    expect(popup().returnValue).toBe("");
    await act(async () => popup().requestClose());
    await flushTasks(2);
    const dismissals = fact.mock.calls.filter(([next]) => !next);
    expect(dismissals.at(-1)![1]).toMatchObject({ reason: "dismiss", returnValue: "" });
  });

  it("JS-free mode leaves returnValue to the browser", async () => {
    const user = setupUser();
    render(<Harness mode="static" />);
    await user.click(screen.getByTestId("trigger"));
    await user.click(screen.getByTestId("close"));
    await flushTasks(2);
    expect(popup().returnValue).toBe("x");
    await user.click(screen.getByTestId("trigger"));
    expect(popup().open).toBe(true);
    expect(popup().returnValue).toBe("x");
  });
});

describe("AlertDialog and Drawer share the reset (#305)", () => {
  it("AlertDialog: Action value, reopen, Escape reports ''", async () => {
    const user = setupUser();
    const fact = vi.fn<(next: boolean, details: AlertDialogOpenChangeDetails) => void>();
    render(
      <AlertDialog.Root defaultOpen={false} openChangeAction={byKind(undefined, fact)}>
        <AlertDialog.Trigger data-testid="trigger">Delete</AlertDialog.Trigger>
        <AlertDialog.Popup data-testid="popup">
          <AlertDialog.Title>Delete?</AlertDialog.Title>
          <AlertDialog.Description>Gone for good.</AlertDialog.Description>
          <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
          <AlertDialog.Action data-testid="close" value="x">
            Delete
          </AlertDialog.Action>
        </AlertDialog.Popup>
      </AlertDialog.Root>,
    );
    await openThroughTrigger(user);
    await closeWithValue(user);
    await openThroughTrigger(user);
    expect(popup().returnValue).toBe("");
    await act(async () => popup().requestClose());
    await flushTasks(2);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact.mock.calls[0]![1]).toMatchObject({ reason: "dismiss", returnValue: "" });
  });

  it("Drawer: Close value, reopen, Escape reports ''", async () => {
    const user = setupUser();
    const fact = vi.fn<(next: boolean, details: DrawerOpenChangeDetails) => void>();
    render(
      <Drawer.Root defaultOpen={false} openChangeAction={byKind(undefined, fact)}>
        <Drawer.Trigger data-testid="trigger">Menu</Drawer.Trigger>
        <Drawer.Popup data-testid="popup">
          <Drawer.Title>Menu</Drawer.Title>
          <Drawer.Close data-testid="close" value="x">
            Done
          </Drawer.Close>
        </Drawer.Popup>
      </Drawer.Root>,
    );
    await openThroughTrigger(user);
    await closeWithValue(user);
    await openThroughTrigger(user);
    expect(popup().returnValue).toBe("");
    await act(async () => popup().requestClose());
    await flushTasks(2);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact.mock.calls[0]![1]).toMatchObject({ reason: "dismiss", returnValue: "" });
  });
});
