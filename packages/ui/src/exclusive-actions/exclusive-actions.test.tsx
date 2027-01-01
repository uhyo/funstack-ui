// ExclusiveActions (conventions 2.5.2) in jsdom. Timing outside `act`, focus and the Tooltip are in
// exclusive-actions.browser.test.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode, useState } from "react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  deferred,
  errorProbe,
  ErrorWatch,
  expectNotPending,
  expectPending,
  expectReported,
  flushTasks,
  silenceWarnings,
} from "../__tests__/helpers.js";
import { AlertDialog } from "../alert-dialog/index.js";
import { Button } from "../button/index.js";
import type { ButtonProps } from "../button/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { Menu } from "../menu/index.js";
import { Popover } from "../popover/index.js";
import { Select } from "../select/index.js";
import { Toast, toast } from "../toast/index.js";
import { ExclusiveActions } from "./index.js";

const el = (id: string) => screen.getByTestId(id);
const click = async (id: string) => {
  await act(async () => void fireEvent.click(el(id)));
  await flushTasks(2);
};
function expectBlocked(id: string) {
  expect(el(id)).toHaveAttribute("aria-disabled", "true");
  expect(el(id)).toHaveAttribute("data-disabled");
  expect(el(id)).not.toHaveAttribute("disabled");
  expectNotPending(el(id));
}
function expectFree(id: string) {
  expect(el(id)).not.toHaveAttribute("aria-disabled");
  expect(el(id)).not.toHaveAttribute("data-disabled");
}

/** "a" and "b" with an action each; `props` of both, or of `b`. */
function Pair({ a, b, bProps }: { a: () => unknown; b: () => unknown; bProps?: ButtonProps }) {
  return (
    <ExclusiveActions>
      <div>
        <Button data-testid="a" action={a as never}>
          A
        </Button>
      </div>
      <Button data-testid="b" action={b as never} {...bProps}>
        B
      </Button>
    </ExclusiveActions>
  );
}

describe("two Buttons", () => {
  it("while one runs, the other is disabled and focusable, and its click is cancelled", async () => {
    const save = deferred();
    const b = vi.fn();
    const states: unknown[] = [];
    render(
      <Pair
        a={() => save.promise}
        b={b}
        bProps={{ className: (state) => (states.push(state), "b") }}
      />,
    );
    await click("a");
    expectPending(el("a"));
    expect(el("a")).toHaveAttribute("aria-disabled", "true");
    expect(el("a")).not.toHaveAttribute("data-disabled");
    expectBlocked("b");
    expect(states.at(-1)).toEqual({ pending: false, disabled: true });
    let uncancelled = true;
    await act(async () => void (uncancelled = fireEvent.click(el("b"))));
    expect(uncancelled).toBe(false);
    expect(b).not.toHaveBeenCalled();
    await act(async () => save.resolve());
    await flushTasks(2);
    expectFree("a");
    expectFree("b");
    expect(states.at(-1)).toEqual({ pending: false, disabled: false });
    await click("b");
    expect(b).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a", "b"],
    ["b", "a"],
  ])("two clicks in one task (%s, then %s) run one action", async (first, second) => {
    const save = deferred();
    const actions = { a: vi.fn(() => save.promise), b: vi.fn(() => save.promise) };
    render(<Pair {...actions} />);
    await act(async () => {
      el(first).click();
      el(second).click();
    });
    expect(actions[first as "a"]).toHaveBeenCalledTimes(1);
    expect(actions[second as "a"]).not.toHaveBeenCalled();
    await act(async () => save.resolve());
  });

  it("a failure releases the group, and is reported", async () => {
    const save = deferred();
    const errors = errorProbe();
    const b = vi.fn();
    render(
      <ErrorWatch probe={errors}>
        <Pair a={() => save.promise} b={b} />
      </ErrorWatch>,
    );
    await click("a");
    const error = new Error("offline");
    await act(async () => save.reject(error));
    await flushTasks(2);
    expectReported(errors, error);
    expectFree("b");
    await click("b");
    expect(b).toHaveBeenCalledTimes(1);
  });

  it("an action that throws at once, and one that returns nothing, block nobody", async () => {
    const errors = errorProbe();
    const b = vi.fn();
    const error = new Error("sync");
    const a = vi.fn(() => {
      if (a.mock.calls.length === 1) throw error;
    });
    render(
      <ErrorWatch probe={errors}>
        <Pair a={a} b={b} />
      </ErrorWatch>,
    );
    for (let i = 1; i <= 2; i++) {
      await act(async () => {
        el("a").click();
        el("b").click();
      });
      expect(a).toHaveBeenCalledTimes(i);
      expect(b).toHaveBeenCalledTimes(i);
      expectFree("b");
    }
    expectReported(errors, error);
  });

  it.each(["resolve", "reject"] as const)(
    "the running button unmounts: the group is held until its promise settles (%s)",
    async (end) => {
      const save = deferred();
      const b = vi.fn();
      function App() {
        const [shown, setShown] = useState(true);
        return (
          <ErrorWatch probe={errorProbe()}>
            <button data-testid="remove" onClick={() => setShown(false)} />
            <ExclusiveActions>
              {shown && (
                <Button data-testid="a" action={() => save.promise}>
                  A
                </Button>
              )}
              <Button data-testid="b" action={b}>
                B
              </Button>
            </ExclusiveActions>
          </ErrorWatch>
        );
      }
      render(<App />);
      await click("a");
      await click("remove");
      expect(screen.queryByTestId("a")).toBeNull();
      expectBlocked("b");
      await act(async () => (end === "resolve" ? save.resolve() : save.reject(new Error("no"))));
      await flushTasks(2);
      expectFree("b");
      await click("b");
      expect(b).toHaveBeenCalledTimes(1);
    },
  );

  it('whilePending="run" is outside the group, both ways', async () => {
    const saves = [deferred(), deferred(), deferred()];
    let call = 0;
    const a = vi.fn(() => saves[call++]!.promise);
    const b = vi.fn(() => saves[call++]!.promise);
    render(<Pair a={a} b={b} bProps={{ whilePending: "run" }} />);
    await click("b");
    expectFree("a");
    await click("a");
    expect(a).toHaveBeenCalledTimes(1);
    expectFree("b");
    await click("b");
    expect(b).toHaveBeenCalledTimes(2);
    await act(async () => saves.forEach(({ resolve }) => resolve()));
  });

  it("the `disabled` prop stays native, and stays after the release", async () => {
    const save = deferred();
    render(<Pair a={() => save.promise} b={vi.fn()} bProps={{ disabled: true }} />);
    await click("a");
    expect(el("b")).toBeDisabled();
    expect(el("b")).not.toHaveAttribute("aria-disabled");
    await act(async () => save.resolve());
    await flushTasks(2);
    expect(el("b")).toBeDisabled();
  });

  it("a Button without an action is no member", async () => {
    const save = deferred();
    const onClick = vi.fn();
    render(
      <ExclusiveActions>
        <Button data-testid="a" action={() => save.promise}>
          A
        </Button>
        <Button data-testid="link" render={<a href="#there" onClick={onClick} />}>
          Details
        </Button>
      </ExclusiveActions>,
    );
    await click("a");
    expectFree("link");
    await click("link");
    expect(onClick).toHaveBeenCalledTimes(1);
    await act(async () => save.resolve());
  });

  it("StrictMode", async () => {
    const save = deferred();
    const b = vi.fn();
    render(
      <StrictMode>
        <Pair a={() => save.promise} b={b} />
      </StrictMode>,
    );
    await click("a");
    expectBlocked("b");
    await act(async () => save.resolve());
    await flushTasks(2);
    await click("b");
    expect(b).toHaveBeenCalledTimes(1);
  });
});

it("nested groups: a button belongs to the nearest one", async () => {
  const save = deferred();
  render(
    <ExclusiveActions>
      <Button data-testid="outer" action={() => {}}>
        Outer
      </Button>
      <Pair a={() => save.promise} b={vi.fn()} />
    </ExclusiveActions>,
  );
  await click("a");
  expectBlocked("b");
  expectFree("outer");
  await act(async () => save.resolve());
});

it("children as a function: `pending` while a member runs, for what is no member", async () => {
  const save = deferred();
  const { container } = render(
    <ExclusiveActions>
      {({ pending }) => (
        <>
          <Pairless action={() => save.promise} />
          <Select.Root disabled={pending} defaultValue="x">
            <Select.Trigger data-testid="select" aria-label="Room" />
          </Select.Root>
        </>
      )}
    </ExclusiveActions>,
  );
  function Pairless({ action }: { action: () => Promise<unknown> }) {
    return (
      <Button data-testid="a" action={action as never}>
        A
      </Button>
    );
  }
  expect(container.children).toHaveLength(2);
  expect(el("select")).toBeEnabled();
  await click("a");
  expect(el("select")).toBeDisabled();
  await act(async () => save.resolve());
  await flushTasks(2);
  expect(el("select")).toBeEnabled();
});

it("renders nothing of its own on the server", () => {
  expect(renderToString(<ExclusiveActions>text</ExclusiveActions>)).toBe("text");
});

/** Each part with a `whilePending` prop, shown, with `action`. `keep`: it stays after its action. */
const parts: readonly [string, (action: () => unknown) => ReactNode][] = [
  [
    "Dialog.Close",
    (action) => (
      <Dialog.Root defaultOpen>
        <Dialog.Popup aria-label="D">
          <Dialog.Close data-testid="part" action={action as never} />
        </Dialog.Popup>
      </Dialog.Root>
    ),
  ],
  [
    "Drawer.Close",
    (action) => (
      <Drawer.Root defaultOpen>
        <Drawer.Popup aria-label="D">
          <Drawer.Close data-testid="part" action={action as never} />
        </Drawer.Popup>
      </Drawer.Root>
    ),
  ],
  [
    "AlertDialog.Action",
    (action) => (
      <AlertDialog.Root defaultOpen>
        <AlertDialog.Popup aria-label="D" aria-describedby="x">
          <AlertDialog.Action data-testid="part" action={action as never} />
        </AlertDialog.Popup>
      </AlertDialog.Root>
    ),
  ],
  [
    "AlertDialog.Cancel",
    (action) => (
      <AlertDialog.Root defaultOpen>
        <AlertDialog.Popup aria-label="D" aria-describedby="x">
          <AlertDialog.Cancel data-testid="part" action={action as never} />
        </AlertDialog.Popup>
      </AlertDialog.Root>
    ),
  ],
  [
    "Popover.Close",
    (action) => (
      <Popover.Root defaultOpen>
        <Popover.Popup aria-label="P">
          <Popover.Close data-testid="part" action={action as never} />
        </Popover.Popup>
      </Popover.Root>
    ),
  ],
  [
    "Menu.Item",
    (action) => (
      <Menu.Root defaultOpen>
        <Menu.Popup aria-label="M">
          <Menu.Item data-testid="part" closeOnActivate={false} action={action as never} />
        </Menu.Popup>
      </Menu.Root>
    ),
  ],
  [
    "Toast.Action",
    (action) => (
      <Toast.Viewport>
        {({ toasts }) =>
          toasts.map((item) => (
            <Toast.Root key={item.id} toast={item}>
              <Toast.Title />
              <Toast.Action data-testid="part" closeOnActivate={false} action={action as never}>
                Undo
              </Toast.Action>
            </Toast.Root>
          ))
        }
      </Toast.Viewport>
    ),
  ],
];

describe.each(parts)("%s", (name, part) => {
  beforeEach(async () => {
    if (name === "Toast.Action")
      await act(async () => void toast({ id: "one", title: "T", duration: null }));
  });
  const group = (own: () => unknown, other: () => unknown) => (
    <ErrorWatch probe={errorProbe()}>
      <ExclusiveActions>
        <Button data-testid="a" action={other as never}>
          A
        </Button>
        {part(own)}
      </ExclusiveActions>
    </ErrorWatch>
  );

  it("is blocked by another member, and runs after it", async () => {
    const save = deferred();
    const own = vi.fn();
    render(group(own, () => save.promise));
    await flushTasks(2);
    await click("a");
    expectBlocked("part");
    await click("part");
    expect(own).not.toHaveBeenCalled();
    await act(async () => save.resolve());
    await flushTasks(2);
    expectFree("part");
    await click("part");
    expect(own).toHaveBeenCalledTimes(1);
  });

  it.each(["resolve", "reject"] as const)("blocks the others while it runs (%s)", async (end) => {
    const save = deferred();
    const other = vi.fn();
    render(group(() => save.promise, other));
    await flushTasks(2);
    await click("part");
    expectBlocked("a");
    await click("a");
    expect(other).not.toHaveBeenCalled();
    await act(async () => (end === "resolve" ? save.resolve() : save.reject(new Error("no"))));
    await flushTasks(3);
    expectFree("a");
    await click("a");
    expect(other).toHaveBeenCalledTimes(1);
  });
});

describe("a close after the action", () => {
  function App({
    save,
    close,
    other,
    unmount = false,
  }: {
    save: () => unknown;
    close: () => unknown;
    other: () => void;
    unmount?: boolean;
  }) {
    const [shown, setShown] = useState(true);
    return (
      <ExclusiveActions>
        <button data-testid="remove" onClick={() => setShown(false)} />
        <Button data-testid="a" action={other}>
          A
        </Button>
        {(shown || !unmount) && (
          <Dialog.Root
            defaultOpen
            openChangeAction={(next) => (next ? undefined : close()) as never}
          >
            <Dialog.Popup aria-label="D">
              <Dialog.Close data-testid="part" action={save as never} />
              <Dialog.Close data-testid="plain" />
            </Dialog.Popup>
          </Dialog.Root>
        )}
      </ExclusiveActions>
    );
  }

  it("holds the group until it has ended", async () => {
    const save = deferred();
    const close = deferred();
    render(<App save={() => save.promise} close={() => close.promise} other={vi.fn()} />);
    await flushTasks(2);
    await click("part");
    await act(async () => save.resolve());
    await flushTasks(2);
    expectBlocked("a");
    await act(async () => close.resolve());
    await flushTasks(2);
    expect(screen.queryByTestId("part")).toBeNull();
    expectFree("a");
  });

  it("the dialog goes during the close: the group is released", async () => {
    const close = deferred();
    render(<App unmount save={async () => {}} close={() => close.promise} other={vi.fn()} />);
    await flushTasks(2);
    await click("part");
    expectBlocked("a");
    await click("remove");
    expectFree("a");
    await act(async () => close.resolve());
    await flushTasks(2);
    expectFree("a");
  });

  it("the dialog goes during the action: the group is released when that settles", async () => {
    const save = deferred();
    render(<App unmount save={() => save.promise} close={() => {}} other={vi.fn()} />);
    await flushTasks(2);
    await click("part");
    await click("remove");
    expectBlocked("a");
    await act(async () => save.resolve());
    await flushTasks(3);
    expectFree("a");
  });

  it("a Close without an action closes the dialog while another member runs, and blocks nobody", async () => {
    const save = deferred();
    const close = deferred();
    render(<App save={vi.fn()} close={() => close.promise} other={() => save.promise as never} />);
    await flushTasks(2);
    await click("a");
    expectBlocked("part");
    expectFree("plain");
    await click("plain");
    await act(async () => save.resolve());
    await flushTasks(2);
    // Its close still waits.
    expectPending(el("plain"));
    expectFree("a");
    await act(async () => close.resolve());
    await flushTasks(2);
    expect(screen.queryByTestId("plain")).toBeNull();
  });
});

describe("an action that waits for a confirm dialog in the same group", () => {
  /** Delete asks in a dialog; `own`: the dialog has a group of its own. */
  function App({ done, own }: { done: (answer: boolean) => void; own: boolean }) {
    const [ask, setAsk] = useState<((answer: boolean) => void) | null>(null);
    const dialog = (
      <AlertDialog.Root
        open={ask !== null}
        openChangeAction={(next) => void (next || ask?.(false))}
      >
        <AlertDialog.Popup aria-label="Sure?" aria-describedby="x">
          <AlertDialog.Cancel data-testid="cancel">Cancel</AlertDialog.Cancel>
          <AlertDialog.Action data-testid="confirm" action={() => ask?.(true)}>
            Yes
          </AlertDialog.Action>
        </AlertDialog.Popup>
      </AlertDialog.Root>
    );
    return (
      <ExclusiveActions>
        <Button
          data-testid="delete"
          action={async () => {
            const answer = await new Promise<boolean>((resolve) => {
              // Outside the transition, or the dialog would wait for its own answer.
              setTimeout(() => setAsk(() => resolve));
            });
            setAsk(null);
            done(answer);
          }}
        >
          Delete
        </Button>
        <Button data-testid="a" action={() => {}}>
          Archive
        </Button>
        {own ? <ExclusiveActions>{dialog}</ExclusiveActions> : dialog}
      </ExclusiveActions>
    );
  }
  const ask = async () => {
    await click("delete");
    await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));
    await flushTasks(3);
  };

  it("the confirm button is blocked by the action that waits for it; Cancel ends the wait", async () => {
    const done = vi.fn();
    const warnings = silenceWarnings();
    render(<App own={false} done={done} />);
    await ask();
    expectBlocked("confirm");
    expect(warnings).not.toHaveBeenCalled();
    await click("confirm");
    await click("confirm");
    expect(warnings.mock.calls).toEqual([
      [
        "This button is blocked because another action of the same ExclusiveActions is running. " +
          "If that action waits for this dialog, put an ExclusiveActions of its own around the dialog.",
      ],
    ]);
    expect(done).not.toHaveBeenCalled();
    await click("cancel");
    await flushTasks(3);
    expect(done.mock.calls).toEqual([[false]]);
    expectFree("a");
  });

  it("with a group of its own around the dialog, it can be confirmed", async () => {
    const done = vi.fn();
    const warnings = silenceWarnings();
    render(<App own done={done} />);
    await ask();
    expectBlocked("a");
    expectFree("confirm");
    await click("confirm");
    await flushTasks(3);
    expect(done.mock.calls).toEqual([[true]]);
    expectFree("a");
    expectFree("delete");
    expectNotPending(el("delete"));
    expect(warnings).not.toHaveBeenCalled();
  });
});

it("a dialog opened while a member runs: its button is blocked (Reject asks for a reason)", async () => {
  silenceWarnings(); // The advice, which cannot tell this dialog from an awaited one.
  const save = deferred();
  const reject = vi.fn();
  render(
    <ExclusiveActions>
      <Button data-testid="a" action={() => save.promise}>
        Approve
      </Button>
      <Dialog.Root openChangeAction={() => {}}>
        <Dialog.Trigger data-testid="open">Reject…</Dialog.Trigger>
        <Dialog.Popup aria-label="Reason">
          <Dialog.Close data-testid="part" action={reject} />
        </Dialog.Popup>
      </Dialog.Root>
    </ExclusiveActions>,
  );
  await click("a");
  await click("open");
  expectBlocked("part");
  await click("part");
  expect(reject).not.toHaveBeenCalled();
  await act(async () => save.resolve());
  await flushTasks(2);
  await click("part");
  expect(reject).toHaveBeenCalledTimes(1);
});

it("no advice for a blocked press outside dialogs, or in a dialog that was open at the start", async () => {
  const warnings = silenceWarnings();
  const saves = [deferred(), deferred()];
  let call = 0;
  const run = () => saves[call++]!.promise;
  render(
    <ExclusiveActions>
      <Button data-testid="a" action={run}>
        A
      </Button>
      <Button data-testid="b" action={run}>
        B
      </Button>
      <Dialog.Root openChangeAction={() => {}}>
        <Dialog.Trigger data-testid="open">Open</Dialog.Trigger>
        <Dialog.Popup aria-label="D">
          <Button data-testid="c" action={run}>
            C
          </Button>
          <Button data-testid="d" action={run}>
            D
          </Button>
        </Dialog.Popup>
      </Dialog.Root>
    </ExclusiveActions>,
  );
  await click("a");
  await click("b");
  await act(async () => saves[0]!.resolve());
  await flushTasks(2);
  await click("open");
  await click("c");
  expectBlocked("d");
  await click("d");
  expect(call).toBe(2);
  expect(warnings).not.toHaveBeenCalled();
  await act(async () => saves[1]!.resolve());
});

it("the advice, for a dialog that the action itself opens before it returns its promise", async () => {
  const warnings = silenceWarnings();
  const save = deferred();
  render(
    <ExclusiveActions>
      <Button
        data-testid="a"
        action={() => {
          (el("dialog") as HTMLDialogElement).setAttribute("open", "");
          return save.promise;
        }}
      >
        A
      </Button>
      <dialog data-testid="dialog">
        <Button data-testid="b" action={() => {}}>
          B
        </Button>
      </dialog>
    </ExclusiveActions>,
  );
  await click("a");
  await click("b");
  expect(warnings).toHaveBeenCalledTimes(1);
  await act(async () => save.resolve());
});
