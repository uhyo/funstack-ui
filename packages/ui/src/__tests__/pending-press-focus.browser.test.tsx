// A press that a pure trigger ignores while pending moves no focus (conventions 2.5.1): real mouse
// and touch input on a part whose action moves the focus to a field, as "Send again" of a message box.
import { render, screen } from "@testing-library/react";
import { useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AlertDialog } from "../alert-dialog/index.js";
import { Button } from "../button/index.js";
import { Dialog } from "../dialog/index.js";
import { Form } from "../form/index.js";
import { Popover } from "../popover/index.js";
import { createToastManager, Toast } from "../toast/index.js";
import { centre, mouse, touch } from "./browser-commands.js";
import { leaveActEnvironment, sleep } from "./browser-helpers.js";
import { onCleanup } from "./cleanups.js";
import { deferred } from "./helpers.js";
import { browserName, pressFocusesButtons } from "./engine.js";

type Work = () => Promise<void>;

interface Part {
  readonly name: string;
  readonly ui: (work: Work, field: ReactNode) => ReactNode;
}

const PART = { "data-testid": "part" };

const parts: readonly Part[] = [
  {
    name: "Button action",
    ui: (work, field) => (
      <>
        {field}
        <Button {...PART} action={work}>
          Send again
        </Button>
      </>
    ),
  },
  {
    name: "Button formAction",
    ui: (work, field) => (
      <form>
        {field}
        <Button {...PART} formAction={work}>
          Send again
        </Button>
      </form>
    ),
  },
  {
    name: "a link rendered by Button",
    ui: (work, field) => (
      <>
        {field}
        <Button {...PART} action={work} render={<a href="#sent" />}>
          Send again
        </Button>
      </>
    ),
  },
  {
    name: "Dialog.Close action",
    ui: (work, field) => (
      <Dialog.Root defaultOpen>
        <Dialog.Popup aria-label="Edit">
          {field}
          <Dialog.Close {...PART} action={work}>
            Save
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Root>
    ),
  },
  {
    name: "AlertDialog.Action",
    ui: (work, field) => (
      <AlertDialog.Root defaultOpen>
        <AlertDialog.Popup>
          <AlertDialog.Title>Delete?</AlertDialog.Title>
          <AlertDialog.Description>It is gone then.</AlertDialog.Description>
          {field}
          <AlertDialog.Action {...PART} action={work}>
            Delete
          </AlertDialog.Action>
        </AlertDialog.Popup>
      </AlertDialog.Root>
    ),
  },
  {
    name: "Popover.Close action",
    ui: (work, field) => (
      <Popover.Root defaultOpen>
        <Popover.Trigger>Edit</Popover.Trigger>
        <Popover.Popup aria-label="Edit">
          {field}
          <Popover.Close {...PART} action={work}>
            Save
          </Popover.Close>
        </Popover.Popup>
      </Popover.Root>
    ),
  },
];

const part = () => screen.getByTestId("part");
const field = () => screen.getByTestId("field") as HTMLInputElement;

/** Renders `ui` with an action that moves the focus to the field and waits for `answer`. */
async function setup(ui: Part["ui"], options: { readonly moves?: boolean } = {}) {
  const answer = deferred();
  const run = vi.fn();
  function App(): ReactNode {
    const input = useRef<HTMLInputElement>(null);
    return ui(
      async () => {
        run();
        if (options.moves !== false) input.current!.focus();
        await answer.promise;
      },
      <input ref={input} data-testid="field" defaultValue="Hello there" aria-label="Message" />,
    );
  }
  onCleanup(leaveActEnvironment());
  render(<App />);
  await sleep(50);
  onCleanup(() => answer.resolve());
  return { answer, run };
}

const doubleClick = async (): Promise<void> => {
  const { x, y } = centre(part());
  await mouse.dblclick(x, y);
  await sleep(50);
};
const click = async (): Promise<void> => {
  const { x, y } = centre(part());
  await mouse.click(x, y);
  await sleep(50);
};

afterEach(async () => {
  await mouse.releaseHeld();
  await touch.releaseHeld();
});

describe("a press that is ignored while pending", () => {
  it.each(parts)(
    "$name: a double click leaves the focus where the action put it",
    async ({ ui }) => {
      const { run } = await setup(ui);
      await doubleClick();
      expect(run).toHaveBeenCalledTimes(1);
      expect(part()).toHaveAttribute("aria-disabled", "true");
      expect(document.activeElement).toBe(field());
    },
  );

  it("the Button goes away with its action: the focus is still in the field", async () => {
    const answer = deferred();
    function Message(): ReactNode {
      const [failed, setFailed] = useState(true);
      const input = useRef<HTMLInputElement>(null);
      return (
        <>
          <input ref={input} data-testid="field" aria-label="Message" />
          {failed && (
            <Button
              {...PART}
              action={async () => {
                input.current!.focus();
                await answer.promise;
                setFailed(false);
              }}
            >
              Send again
            </Button>
          )}
        </>
      );
    }
    onCleanup(leaveActEnvironment());
    render(<Message />);
    await doubleClick();
    answer.resolve();
    await vi.waitFor(() => expect(screen.queryByTestId("part")).toBeNull());
    expect(document.activeElement).toBe(field());
  });

  it("the selection in the field stays, and the consumer's onMouseDown runs", async () => {
    const pressed = vi.fn();
    await setup((work, input) => (
      <>
        {input}
        <Button {...PART} action={work} onMouseDown={pressed}>
          Send again
        </Button>
      </>
    ));
    await click();
    field().setSelectionRange(2, 5);
    await click();
    expect(pressed).toHaveBeenCalledTimes(2);
    expect([field().selectionStart, field().selectionEnd]).toEqual([2, 5]);
    expect(document.activeElement).toBe(field());
  });

  it("a Button that has the focus keeps it", async () => {
    const { run } = await setup(parts[0]!.ui, { moves: false });
    part().focus();
    part().click();
    await sleep(50);
    await click();
    expect(run).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(part());
  });

  it.runIf(browserName === "chromium")("a second tap", async () => {
    const { run } = await setup(parts[0]!.ui);
    const { x, y } = centre(part());
    for (let i = 0; i < 2; i++) {
      await touch.start(x, y);
      await touch.end();
      await sleep(50);
    }
    expect(run).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(field());
  });
});

describe("a press that acts moves the focus as the browser does", () => {
  /** A press focuses the button, except in Safari, where the focus only leaves the field. */
  const expectFocusMoved = async (): Promise<void> => {
    expect(document.activeElement).not.toBe(field());
    expect(document.activeElement === part()).toBe(await pressFocusesButtons());
  };

  it('whilePending="run"', async () => {
    const { run } = await setup(
      (work, input) => (
        <>
          {input}
          <Button {...PART} action={work} whilePending="run">
            Add
          </Button>
        </>
      ),
      { moves: false },
    );
    await click();
    field().focus();
    await click();
    expect(run).toHaveBeenCalledTimes(2);
    await expectFocusMoved();
  });

  it("a Button whose promise has settled", async () => {
    const { run, answer } = await setup(parts[0]!.ui, { moves: false });
    await click();
    answer.resolve();
    await vi.waitFor(() => expect(part()).not.toHaveAttribute("aria-disabled"));
    field().focus();
    await click();
    expect(run).toHaveBeenCalledTimes(2);
    await expectFocusMoved();
  });

  it("Form.Submit, which submits changed data while pending", async () => {
    const { run } = await setup(
      (work, input) => (
        <Form.Root action={work}>
          {input}
          <Form.Submit {...PART}>Save</Form.Submit>
        </Form.Root>
      ),
      { moves: false },
    );
    await click();
    field().focus();
    await click();
    expect(run).toHaveBeenCalledTimes(1);
    await expectFocusMoved();
  });
});

it("Toast.Action: a double click leaves the focus where the action put it", async () => {
  const manager = createToastManager();
  const run = vi.fn();
  const answer = deferred();
  onCleanup(() => answer.resolve());
  onCleanup(leaveActEnvironment());
  render(
    <>
      <input data-testid="field" aria-label="Message" />
      <Toast.Viewport manager={manager}>
        {({ toasts }) =>
          toasts.map((toast) => (
            <Toast.Root key={toast.id} toast={toast}>
              <Toast.Title />
              <Toast.Action
                {...PART}
                action={async () => {
                  run();
                  field().focus();
                  await answer.promise;
                }}
              >
                Undo
              </Toast.Action>
            </Toast.Root>
          ))
        }
      </Toast.Viewport>
    </>,
  );
  manager({ title: "Deleted", duration: null });
  await vi.waitFor(() => part());
  await sleep(300);
  await doubleClick();
  expect(run).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(field());
});
