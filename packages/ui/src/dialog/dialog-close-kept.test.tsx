// The Popup's `close` listener outlives a detached ref and an unmount, from the closing
// `beforetoggle` until that close's `close` event has come (#303; conventions 3.9.2.1,
// design/components/dialog.md 2.5), jsdom. The shim queues `close` as a task and dispatches it on a
// hidden or removed `<dialog>`, as Chromium and Firefox do (measured), so a render between the
// close and its event (an `<Activity>` that hides the Popup, an unmount) is one synchronous step.
// The cross-engine rows (a popover part's `toggle` doing that hide or unmount) are in
// dialog-close-kept.browser.test.tsx.
import { act, render, screen } from "@testing-library/react";
import { Activity, startTransition, Suspense, use, useState } from "react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { flushTasks, setupUser } from "../__tests__/helpers.js";
import { AlertDialog } from "../alert-dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { EventLogProvider } from "../event-log/index.js";
import type { EventLogEntry } from "../event-log/index.js";
import { Dialog } from "./index.js";
import type { DialogOpenChangeDetails } from "./index.js";

type OpenChange = (open: boolean, details: DialogOpenChangeDetails) => void;

const popup = (): HTMLDialogElement => screen.getByTestId("popup") as HTMLDialogElement;
const trigger = (): HTMLElement => screen.getByTestId("trigger");

/** Lets queued microtasks run (an apply effect's disconnect check), no task. */
async function microtasks(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

interface Controls {
  setVisible: (visible: boolean) => void;
  setOpen: (open: boolean) => void;
}

/**
 * A Dialog whose Popup sits in a consumer `<Activity>` (the Root and the Trigger stay visible).
 * Controlled when `controlled`, else uncontrolled.
 */
function ActivityDialog({
  onOpenChange,
  controls,
  controlled = false,
  keepMounted = true,
  extra,
}: {
  onOpenChange: OpenChange;
  controls: Controls;
  controlled?: boolean;
  keepMounted?: boolean;
  extra?: ReactNode;
}) {
  const [visible, setVisible] = useState(true);
  const [open, setOpen] = useState(false);
  controls.setVisible = setVisible;
  controls.setOpen = setOpen;
  const rootProps = controlled
    ? {
        open,
        onOpenChange: (next: boolean, details: DialogOpenChangeDetails) => {
          setOpen(next);
          onOpenChange(next, details);
        },
        openChangeAction: (next: boolean) => setOpen(next),
      }
    : { defaultOpen: false, onOpenChange };
  return (
    <>
      <input data-testid="field" aria-label="Field" />
      <Dialog.Root {...rootProps} modal={false}>
        <Dialog.Trigger data-testid="trigger">Open</Dialog.Trigger>
        <Activity mode={visible ? "visible" : "hidden"}>
          <Dialog.Popup data-testid="popup" aria-label="Notes" keepMounted={keepMounted}>
            <button data-testid="inside">Inside</button>
            {extra}
          </Dialog.Popup>
        </Activity>
      </Dialog.Root>
    </>
  );
}

function newControls(): Controls {
  return { setVisible: () => {}, setOpen: () => {} };
}

async function openWithTrigger(user: ReturnType<typeof setupUser>): Promise<void> {
  await user.click(trigger());
  await flushTasks(2);
  expect(popup().open).toBe(true);
}

describe("the close listener outlives a detached ref (#303)", () => {
  it("row 1: an <Activity> hides the Popup between a dismissal and its close: one fact, with the close event; the Dialog opens again", async () => {
    const user = setupUser();
    const onOpenChange = vi.fn<OpenChange>();
    const controls = newControls();
    render(<ActivityDialog onOpenChange={onOpenChange} controls={controls} />);
    await openWithTrigger(user);
    const element = popup();
    // One task: the dismissal (`beforetoggle` now, `close` queued) and the hide.
    element.requestClose();
    act(() => controls.setVisible(false));
    expect(onOpenChange).not.toHaveBeenCalled();
    await flushTasks(2);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    const [open, details] = onOpenChange.mock.calls[0]!;
    expect(open).toBe(false);
    expect(details.reason).toBe("dismiss");
    expect(details.event?.type).toBe("close");
    act(() => controls.setVisible(true));
    await flushTasks(2);
    expect(trigger()).not.toHaveAttribute("data-open");
    expect(popup().open).toBe(false);
    await openWithTrigger(user);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
  });

  it("row 2: the Dialog unmounts between a script close('x') and its close event: one fact, with that returnValue", async () => {
    const onOpenChange = vi.fn<OpenChange>();
    let setMounted!: (mounted: boolean) => void;
    function Conditional() {
      const [mounted, set] = useState(true);
      setMounted = set;
      return mounted ? (
        <Dialog.Root defaultOpen modal={false} onOpenChange={onOpenChange}>
          <Dialog.Trigger data-testid="trigger">Open</Dialog.Trigger>
          <Dialog.Popup data-testid="popup" aria-label="Notes">
            notes
          </Dialog.Popup>
        </Dialog.Root>
      ) : null;
    }
    render(<Conditional />);
    await flushTasks(2);
    const element = popup();
    expect(element.open).toBe(true);
    element.close("x");
    act(() => setMounted(false));
    expect(element.isConnected).toBe(false);
    await flushTasks(2);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    const [open, details] = onOpenChange.mock.calls[0]!;
    expect(open).toBe(false);
    expect(details.reason).toBe("dismiss");
    expect(details.returnValue).toBe("x");
    expect(details.event?.type).toBe("close");
  });

  it("row 3: hidden and revealed again before the close event: one fact, not two", async () => {
    const user = setupUser();
    const onOpenChange = vi.fn<OpenChange>();
    const controls = newControls();
    render(<ActivityDialog onOpenChange={onOpenChange} controls={controls} />);
    await openWithTrigger(user);
    const element = popup();
    element.requestClose();
    act(() => controls.setVisible(false));
    await microtasks();
    act(() => controls.setVisible(true));
    await microtasks();
    // The wait still holds: the reveal does not show the dialog before its close event.
    expect(element.open).toBe(false);
    await flushTasks(2);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange.mock.calls[0]![1].event?.type).toBe("close");
    expect(trigger()).not.toHaveAttribute("data-open");
    expect(popup().open).toBe(false);
    await openWithTrigger(user);
  });

  it("row 4: a controlled close (the echo) hidden before its close event: shown again by open={true}; Escape after it is a fact", async () => {
    const user = setupUser();
    const onOpenChange = vi.fn<OpenChange>();
    const controls = newControls();
    render(<ActivityDialog onOpenChange={onOpenChange} controls={controls} controlled />);
    await openWithTrigger(user);
    onOpenChange.mockClear();
    const element = popup();
    // One task: the controlled close (the apply effect's `close()`, the echo), then the hide. In a
    // transition, so that the deferred value follows in the same synchronous `act`.
    act(() => startTransition(() => controls.setOpen(false)));
    expect(element.open).toBe(false);
    act(() => controls.setVisible(false));
    await flushTasks(2);
    act(() => controls.setVisible(true));
    await flushTasks(2);
    act(() => startTransition(() => controls.setOpen(true)));
    await flushTasks(2);
    expect(popup().open).toBe(true);
    expect(onOpenChange).not.toHaveBeenCalled();
    // The echo's marker did not outlive its event: a dismissal now is a fact.
    popup().requestClose();
    await flushTasks(2);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "dismiss" }),
    );
    expect(popup().open).toBe(false);
    await openWithTrigger(user);
  });

  it("row 5: a step out, a show, a dismissal and a hide before the first close event: the step out's event is skipped, the dismissal told once", async () => {
    const user = setupUser();
    const onOpenChange = vi.fn<OpenChange>();
    const controls = newControls();
    render(<ActivityDialog onOpenChange={onOpenChange} controls={controls} />);
    await openWithTrigger(user);
    const element = popup();
    const close = vi.spyOn(element, "close");
    // The hide steps the shown dialog out (the library's `close()`, its event tagged).
    act(() => controls.setVisible(false));
    await microtasks();
    expect(close).toHaveBeenCalledTimes(1);
    expect(element.open).toBe(false);
    // The reveal shows it again (a return), before the step out's event.
    act(() => controls.setVisible(true));
    await microtasks();
    expect(element.open).toBe(true);
    // A dismissal, then the hide, still before any close event.
    element.requestClose();
    act(() => controls.setVisible(false));
    await microtasks();
    expect(onOpenChange).not.toHaveBeenCalled();
    await flushTasks(3);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "dismiss" }),
    );
    act(() => controls.setVisible(true));
    await flushTasks(2);
    expect(trigger()).not.toHaveAttribute("data-open");
    expect(popup().open).toBe(false);
    await openWithTrigger(user);
  });

  it("row 6: a remount mid-close (#159): one report (the replay), none from the old element's close", async () => {
    const user = setupUser();
    const onOpenChange = vi.fn<OpenChange>();
    let setTransition!: (on: boolean) => void;
    function Remounting() {
      const [on, set] = useState(false);
      setTransition = set;
      return (
        <Dialog.Root defaultOpen={false} modal={false} onOpenChange={onOpenChange}>
          <Dialog.Trigger data-testid="trigger">Open</Dialog.Trigger>
          <Dialog.Popup
            data-testid="popup"
            aria-label="Notes"
            transition={on ? { default: "none" } : undefined}
          >
            notes
          </Dialog.Popup>
        </Dialog.Root>
      );
    }
    render(<Remounting />);
    await openWithTrigger(user);
    const first = popup();
    first.requestClose();
    act(() => setTransition(true));
    expect(popup()).not.toBe(first);
    await flushTasks(3);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "dismiss" }),
    );
    // The replay's report has no event: the old element's `close` was not heard.
    expect(onOpenChange.mock.calls[0]![1].event).toBeUndefined();
  });

  // The record says the close began with focus inside, and focus is on `<body>` at the event:
  // attached, the Popup focuses the Trigger (design 6.2 rule 1); detached, it does nothing. (Focus
  // on a field outside would not tell them apart: rule 1 leaves focus that is outside alone.)
  for (const hidden of [true, false]) {
    it(`row 7: ${hidden ? "detached at its close event, the Popup moves no focus" : "(control) attached at its close event, focus returns to the Trigger"}`, async () => {
      const user = setupUser();
      const onOpenChange = vi.fn<OpenChange>();
      const controls = newControls();
      render(<ActivityDialog onOpenChange={onOpenChange} controls={controls} />);
      await openWithTrigger(user);
      const element = popup();
      act(() => screen.getByTestId("inside").focus());
      // The close begins with focus inside (the record the `close` listener reads).
      element.requestClose();
      act(() => (document.activeElement as HTMLElement).blur());
      expect(document.activeElement).toBe(document.body);
      if (hidden) act(() => controls.setVisible(false));
      await flushTasks(2);
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(document.activeElement).toBe(hidden ? document.body : trigger());
    });
  }

  // Review N3: the #159 replay runs the focus work only while the Popup's element is attached. A
  // Suspense fallback hides the new element (its ref detached, the Popup still mounted, so the
  // replay runs); an `<Activity>` hide would stop the Popup's passive effects and skip the replay.
  for (const hidden of [true, false]) {
    it(`row 6b: a remount mid-close, ${hidden ? "then a Suspense fallback before the replay: the replay moves no focus" : "(control) attached at the replay: focus returns to the Trigger"}`, async () => {
      const user = setupUser();
      const onOpenChange = vi.fn<OpenChange>();
      const never = new Promise<never>(() => {});
      function Suspend(): ReactNode {
        return use(never);
      }
      let setTransition!: (on: boolean) => void;
      let setSuspended!: (suspended: boolean) => void;
      function Remounting() {
        const [on, setOn] = useState(false);
        const [suspended, setSus] = useState(false);
        setTransition = setOn;
        setSuspended = setSus;
        return (
          <Dialog.Root defaultOpen={false} modal={false} onOpenChange={onOpenChange}>
            <Dialog.Trigger data-testid="trigger">Open</Dialog.Trigger>
            <Suspense fallback={<span data-testid="fallback" />}>
              {suspended && <Suspend />}
              <Dialog.Popup
                data-testid="popup"
                aria-label="Notes"
                transition={on ? { default: "none" } : undefined}
              >
                <button data-testid="inside">Inside</button>
              </Dialog.Popup>
            </Suspense>
          </Dialog.Root>
        );
      }
      render(<Remounting />);
      await openWithTrigger(user);
      const first = popup();
      act(() => screen.getByTestId("inside").focus());
      // One task: the close begins with focus inside, focus goes to `<body>`, the element remounts
      // (its `close` is replayed a task later) and, in the row, a fallback hides the new one.
      first.requestClose();
      act(() => (document.activeElement as HTMLElement).blur());
      act(() => setTransition(true));
      expect(popup()).not.toBe(first);
      if (hidden) {
        act(() => setSuspended(true));
        expect(screen.getByTestId("fallback")).toBeInTheDocument();
      }
      await flushTasks(3);
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange.mock.calls[0]![1].event).toBeUndefined();
      expect(document.activeElement).toBe(hidden ? document.body : trigger());
    });
  }

  it("row 8: a JS-free Dialog hidden by an <Activity> between its close and the event: one close entry", async () => {
    const user = setupUser();
    const log = vi.fn<(entry: EventLogEntry) => void>();
    let setVisible!: (visible: boolean) => void;
    function JsFree() {
      const [visible, set] = useState(true);
      setVisible = set;
      return (
        <EventLogProvider onEvent={log}>
          <Dialog.Root modal={false}>
            <Dialog.Trigger data-testid="trigger">Open</Dialog.Trigger>
            <Activity mode={visible ? "visible" : "hidden"}>
              <Dialog.Popup data-testid="popup" aria-label="Notes">
                notes
              </Dialog.Popup>
            </Activity>
          </Dialog.Root>
        </EventLogProvider>
      );
    }
    render(<JsFree />);
    await user.click(trigger());
    await flushTasks(2);
    expect(popup().open).toBe(true);
    log.mockClear();
    popup().requestClose();
    act(() => setVisible(false));
    await flushTasks(3);
    expect(log.mock.calls.map(([e]) => [e.component, e.kind, e.value, e.reason])).toEqual([
      ["Dialog", "fact", false, "dismiss"],
    ]);
  });
});

describe("row 9: AlertDialog and Drawer (useDialogPopup)", () => {
  it("AlertDialog: hidden between a dismissal and its close event: one fact; it opens again", async () => {
    const user = setupUser();
    const onOpenChange = vi.fn<OpenChange>();
    let setVisible!: (visible: boolean) => void;
    function Hidden() {
      const [visible, set] = useState(true);
      setVisible = set;
      return (
        <AlertDialog.Root defaultOpen={false} onOpenChange={onOpenChange}>
          <AlertDialog.Trigger data-testid="trigger">Delete</AlertDialog.Trigger>
          <Activity mode={visible ? "visible" : "hidden"}>
            <AlertDialog.Popup data-testid="popup" keepMounted>
              <AlertDialog.Title>Delete?</AlertDialog.Title>
              <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
            </AlertDialog.Popup>
          </Activity>
        </AlertDialog.Root>
      );
    }
    render(<Hidden />);
    await openWithTrigger(user);
    popup().requestClose();
    act(() => setVisible(false));
    await flushTasks(2);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange.mock.calls[0]![1].event?.type).toBe("close");
    act(() => setVisible(true));
    await flushTasks(2);
    expect(trigger()).not.toHaveAttribute("data-open");
    await openWithTrigger(user);
  });

  it("Drawer: hidden between a dismissal and its close event: one fact; it opens again", async () => {
    const user = setupUser();
    const onOpenChange = vi.fn<OpenChange>();
    let setVisible!: (visible: boolean) => void;
    function Hidden() {
      const [visible, set] = useState(true);
      setVisible = set;
      return (
        <Drawer.Root defaultOpen={false} modal={false} onOpenChange={onOpenChange}>
          <Drawer.Trigger data-testid="trigger">Filters</Drawer.Trigger>
          <Activity mode={visible ? "visible" : "hidden"}>
            <Drawer.Popup data-testid="popup" aria-label="Filters" keepMounted>
              filters
            </Drawer.Popup>
          </Activity>
        </Drawer.Root>
      );
    }
    render(<Hidden />);
    await openWithTrigger(user);
    popup().requestClose();
    act(() => setVisible(false));
    await flushTasks(2);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange.mock.calls[0]![1].event?.type).toBe("close");
    act(() => setVisible(true));
    await flushTasks(2);
    expect(trigger()).not.toHaveAttribute("data-open");
    await openWithTrigger(user);
  });
});
