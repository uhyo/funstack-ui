// The default of `whilePending` on the parts (#329 step 2, conventions 2.5.1): an async action is
// ignored while its promise is unsettled, a synchronous one never, whatever it started. The same
// rows for every part that has the prop; the guard's own rows are in use-action-trigger.test.tsx,
// the form's in form-double-submit.test.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Suspense, use, useState } from "react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  deferred,
  errorProbe,
  ErrorWatch,
  expectNotPending,
  expectPending,
  expectReported,
  flushTasks,
} from "../../__tests__/helpers.js";
import { AlertDialog } from "../../alert-dialog/index.js";
import { Button } from "../../button/index.js";
import { Dialog } from "../../dialog/index.js";
import { Drawer } from "../../drawer/index.js";
import { Menu } from "../../menu/index.js";
import { Popover } from "../../popover/index.js";
import { createToastManager, Toast } from "../../toast/index.js";

type Work = () => unknown;

let manager = createToastManager();

const inToast = (part: ReactNode) => (
  <Toast.Viewport manager={manager}>
    {({ toasts }) =>
      toasts.map((toast) => (
        <Toast.Root key={toast.id} toast={toast}>
          {part}
        </Toast.Root>
      ))
    }
  </Toast.Viewport>
);

const staying: readonly [string, (action: Work) => ReactNode][] = [
  [
    "Button",
    (action) => (
      <Button data-testid="part" action={action}>
        Go
      </Button>
    ),
  ],
  [
    "Menu.Item, closeOnActivate={false}",
    (action) => (
      <Menu.Root defaultOpen>
        <Menu.Trigger>Menu</Menu.Trigger>
        <Menu.Popup>
          <Menu.Item data-testid="part" closeOnActivate={false} action={action}>
            Go
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    ),
  ],
  [
    "Toast.Action, closeOnActivate={false}",
    (action) =>
      inToast(
        <Toast.Action data-testid="part" closeOnActivate={false} action={action}>
          Go
        </Toast.Action>,
      ),
  ],
];

const closing: readonly [string, (action: Work) => ReactNode][] = [
  [
    "Dialog.Close",
    (action) => (
      <Dialog.Root defaultOpen>
        <Dialog.Popup aria-label="Edit">
          <Dialog.Close data-testid="part" action={action}>
            Go
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Root>
    ),
  ],
  [
    "Drawer.Close",
    (action) => (
      <Drawer.Root defaultOpen>
        <Drawer.Popup aria-label="Edit">
          <Drawer.Close data-testid="part" action={action}>
            Go
          </Drawer.Close>
        </Drawer.Popup>
      </Drawer.Root>
    ),
  ],
  [
    "AlertDialog.Action",
    (action) => (
      <AlertDialog.Root defaultOpen>
        <AlertDialog.Popup>
          <AlertDialog.Title>Delete?</AlertDialog.Title>
          <AlertDialog.Description>It is gone then.</AlertDialog.Description>
          <AlertDialog.Action data-testid="part" action={action}>
            Go
          </AlertDialog.Action>
        </AlertDialog.Popup>
      </AlertDialog.Root>
    ),
  ],
  [
    "Popover.Close",
    (action) => (
      <Popover.Root defaultOpen>
        <Popover.Trigger>Share</Popover.Trigger>
        <Popover.Popup aria-label="Share">
          <Popover.Close data-testid="part" action={action}>
            Go
          </Popover.Close>
        </Popover.Popup>
      </Popover.Root>
    ),
  ],
  [
    "Menu.Item",
    (action) => (
      <Menu.Root defaultOpen>
        <Menu.Trigger>Menu</Menu.Trigger>
        <Menu.Popup>
          <Menu.Item data-testid="part" action={action}>
            Go
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    ),
  ],
  [
    "Toast.Action",
    (action) =>
      inToast(
        <Toast.Action data-testid="part" action={action}>
          Go
        </Toast.Action>,
      ),
  ],
];

const part = () => screen.getByTestId("part");

async function show(ui: ReactNode) {
  manager = createToastManager();
  render(ui);
  await act(async () => void manager({ title: "Saved", duration: null }));
  await flushTasks(2);
}

describe.each([...staying, ...closing])("%s with an async action", (_name, ui) => {
  it("two clicks in one task run it once; focus stays; a failure lets the next click run", async () => {
    const errors = errorProbe();
    const runs = [deferred(), deferred()];
    let call = 0;
    const action = vi.fn<Work>(() => runs[call++]!.promise);
    await show(<Late errors={errors} ui={ui} action={action} />);
    act(() => part().focus());
    let second = true;
    act(() => {
      fireEvent.click(part());
      second = fireEvent.click(part());
    });
    expect(second).toBe(false);
    expect(action).toHaveBeenCalledTimes(1);
    expectPending(part());
    expect(part()).toHaveAttribute("aria-disabled", "true");
    expect(part()).not.toHaveAttribute("data-disabled");
    expect(part()).not.toBeDisabled();
    expect(part()).toHaveFocus();

    const error = new Error("offline");
    await act(async () => runs[0]!.reject(error));
    await flushTasks(2);
    expectReported(errors, error);
    expectNotPending(part());
    expect(part()).not.toHaveAttribute("aria-disabled");
    expect(part()).toHaveFocus();
    act(() => void fireEvent.click(part()));
    expect(action).toHaveBeenCalledTimes(2);
    await act(async () => runs[1]!.resolve());
    await flushTasks(2);
  });
});

/** `ui` is called in render, so that the toast rows read the current manager. */
function Late({
  errors,
  ui,
  action,
}: {
  errors: ReturnType<typeof errorProbe>;
  ui: (action: Work) => ReactNode;
  action: Work;
}) {
  return <ErrorWatch probe={errors}>{ui(action)}</ErrorWatch>;
}

describe.each(staying)("%s with a synchronous action", (_name, ui) => {
  it("two clicks in one task run it twice", async () => {
    const action = vi.fn();
    await show(<Late errors={errorProbe()} ui={ui} action={action} />);
    let second = false;
    act(() => {
      fireEvent.click(part());
      second = fireEvent.click(part());
    });
    expect(second).toBe(true); // not cancelled
    expect(action).toHaveBeenCalledTimes(2);
    expect(part()).not.toHaveAttribute("aria-disabled");
    await flushTasks(1);
  });

  it("whose content is loading: data-pending, not aria-disabled, and every click runs", async () => {
    const pages = [Promise.resolve("page 0"), deferred<string>(), deferred<string>()] as const;
    const promises = [pages[0], pages[1].promise, pages[2].promise];
    const next = vi.fn();
    function Content({ page }: { page: number }) {
      return <output data-testid="content">{use(promises[page]!)}</output>;
    }
    function App() {
      const [page, setPage] = useState(0);
      return (
        <>
          <Suspense fallback="Loading">
            <Content page={page} />
          </Suspense>
          {ui(() => {
            next();
            setPage((p) => Math.min(p + 1, 2));
          })}
        </>
      );
    }
    await act(async () => show(<App />));
    act(() => part().focus());
    await act(async () => void fireEvent.click(part()));
    expectPending(part());
    expect(part()).not.toHaveAttribute("aria-disabled");
    expect(screen.getByTestId("content")).toHaveTextContent("page 0");
    let second = false;
    await act(async () => {
      second = fireEvent.click(part());
    });
    expect(second).toBe(true); // not cancelled
    expect(next).toHaveBeenCalledTimes(2);
    expect(part()).not.toHaveAttribute("aria-disabled");
    await act(async () => {
      pages[1].resolve("page 1");
      pages[2].resolve("page 2");
    });
    await flushTasks(2);
    expect(screen.getByTestId("content")).toHaveTextContent("page 2");
    expectNotPending(part());
    expect(part()).toHaveFocus();
  });
});

describe("a Close part whose action settled", () => {
  it("an action taken away while it runs: the click is the close alone, and is not ignored", async () => {
    const saving = deferred();
    const ui = (action: Work | undefined) => (
      <Dialog.Root defaultOpen>
        <Dialog.Popup aria-label="Edit" data-testid="popup">
          <Dialog.Close data-testid="part" action={action}>
            Go
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Root>
    );
    const { rerender } = render(ui(() => saving.promise));
    await flushTasks(2);
    act(() => void fireEvent.click(part()));
    rerender(ui(undefined));
    expect(part()).not.toHaveAttribute("aria-disabled");
    await act(async () => void fireEvent.click(part()));
    await flushTasks(2);
    await act(async () => saving.resolve());
    expect((screen.getByTestId("popup") as HTMLDialogElement).open).toBe(false);
  });

  it("shows data-pending while the Root's close is awaited, without aria-disabled", async () => {
    const saving = deferred();
    const leaving = deferred();
    render(
      <Dialog.Root defaultOpen openChangeAction={() => leaving.promise}>
        <Dialog.Popup aria-label="Edit" data-testid="popup">
          <Dialog.Close data-testid="part" action={() => saving.promise}>
            Go
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Root>,
    );
    await flushTasks(2);
    act(() => void fireEvent.click(part()));
    expect(part()).toHaveAttribute("aria-disabled", "true");
    await act(async () => saving.resolve());
    await flushTasks(2);
    expectPending(part());
    expect(part()).not.toHaveAttribute("aria-disabled");
    await act(async () => leaving.resolve());
    await flushTasks(2);
    expect((screen.getByTestId("popup") as HTMLDialogElement).open).toBe(false);
  });
});
