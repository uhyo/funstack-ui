// A held Enter or Space across the opening or closing of a popup (conventions 3.9.20): its repeats
// activate nothing on the other side. Real key repeats, which jsdom does not have. The rows of the
// parts that refuse a repeat themselves are in menu/menu-item-close.browser.test.tsx.
import { useState } from "react";
import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Button } from "../../button/index.js";
import { Dialog } from "../../dialog/index.js";
import { Menu } from "../../menu/index.js";
import { MultiSelect } from "../../multi-select/index.js";
import { Popover } from "../../popover/index.js";
import { commands } from "vitest/browser";
import { holdKey, releaseKey } from "../../__tests__/browser-commands.js";
import { leaveActEnvironment, quietPeriod } from "../../__tests__/browser-helpers.js";

type Key = "Enter" | "Space";

const el = (id: string): HTMLElement => screen.getByTestId(id);
const focused = (id: string) => vi.waitFor(() => expect(el(id)).toHaveFocus());

/** Five repeats of the key that is down, and its release. */
async function repeat(key: Key = "Enter"): Promise<void> {
  await holdKey(key, 5);
  await releaseKey();
  await quietPeriod(100, "the repeats act");
}

/** One press of `key` on the focused control, released at once. */
async function press(key: Key = "Enter"): Promise<void> {
  await holdKey(key);
  await releaseKey();
}

beforeEach(() => {
  leaveActEnvironment();
});

describe("pressed before the popup opened", () => {
  const contents: readonly [string, (act: () => void) => ReactNode][] = [
    ["a Button", (act) => <Button data-testid="inside" autoFocus action={act} />],
    ["a native button", (act) => <button data-testid="inside" autoFocus onClick={act} />],
    [
      "a field that submits its form",
      (act) => (
        <form action={act}>
          <input data-testid="inside" autoFocus />
        </form>
      ),
    ],
  ];

  it.each(contents)("Dialog, %s", async (_name, content) => {
    const act = vi.fn();
    render(
      <Dialog.Root defaultOpen={false}>
        <Dialog.Trigger data-testid="trigger">Open</Dialog.Trigger>
        <Dialog.Popup aria-label="Dialog">{content(act)}</Dialog.Popup>
      </Dialog.Root>,
    );
    el("trigger").focus();
    await holdKey("Enter");
    await focused("inside");
    await repeat();
    expect(act).not.toHaveBeenCalled();
    // A new press works.
    await press();
    await vi.waitFor(() => expect(act).toHaveBeenCalledTimes(1));
  });

  it.each(contents)("Popover, %s", async (_name, content) => {
    const act = vi.fn();
    render(
      <Popover.Root defaultOpen={false}>
        <Popover.Trigger data-testid="trigger">Open</Popover.Trigger>
        <Popover.Popup aria-label="Popover">{content(act)}</Popover.Popup>
      </Popover.Root>,
    );
    el("trigger").focus();
    await holdKey("Enter");
    await focused("inside");
    await repeat();
    expect(act).not.toHaveBeenCalled();
    await press();
    await vi.waitFor(() => expect(act).toHaveBeenCalledTimes(1));
  });

  it.each(["Enter", "Space"] as const)("%s on a menu item that opens a dialog", async (key) => {
    const act = vi.fn();
    function App() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Menu.Root>
            <Menu.Trigger data-testid="trigger">Row</Menu.Trigger>
            <Menu.Popup>
              <Menu.Item data-testid="item" action={() => setOpen(true)}>
                Delete
              </Menu.Item>
            </Menu.Popup>
          </Menu.Root>
          <Dialog.Root open={open} openChangeAction={setOpen}>
            <Dialog.Popup aria-label="Sure?">
              <Button data-testid="inside" action={act}>
                Delete
              </Button>
            </Dialog.Popup>
          </Dialog.Root>
        </>
      );
    }
    render(<App />);
    el("trigger").focus();
    await press();
    await focused("item");
    await holdKey(key);
    await focused("inside");
    await repeat(key);
    expect(act).not.toHaveBeenCalled();
  });
});

describe("pressed inside, the popup closed", () => {
  it("the app's own button that gets the focus does not open it again", async () => {
    const asked: boolean[] = [];
    function App() {
      const [open, setOpen] = useState(false);
      const change = (next: boolean): void => {
        asked.push(next);
        setOpen(next);
      };
      return (
        <>
          <Button data-testid="opener" action={() => change(true)}>
            Open
          </Button>
          <Dialog.Root open={open} openChangeAction={change}>
            <Dialog.Popup aria-label="Dialog">
              <Dialog.Close data-testid="close">Close</Dialog.Close>
            </Dialog.Popup>
          </Dialog.Root>
        </>
      );
    }
    render(<App />);
    el("opener").focus();
    await press();
    await focused("close");
    await holdKey("Enter");
    await focused("opener");
    await repeat();
    expect(asked).toEqual([true, false]);
    await press();
    await focused("close");
  });
});

it("JS-free mode: a held Enter opens a dialog once, and closes it once", async () => {
  render(
    <Dialog.Root>
      <Dialog.Trigger data-testid="trigger">Open</Dialog.Trigger>
      <Dialog.Popup aria-label="Dialog" data-testid="popup">
        <Dialog.Close data-testid="close">Close</Dialog.Close>
      </Dialog.Popup>
    </Dialog.Root>,
  );
  const states: string[] = [];
  el("popup").addEventListener("beforetoggle", (event) =>
    states.push((event as ToggleEvent).newState),
  );
  el("trigger").focus();
  await holdKey("Enter");
  await focused("close");
  await repeat();
  expect(states).toEqual(["open"]);
  await holdKey("Enter");
  await focused("trigger");
  await repeat();
  expect(states).toEqual(["open", "closed"]);
});

it("a key held on a button of the open popup repeats, also when the Popup's ref changes", async () => {
  function App() {
    const [count, setCount] = useState(0);
    return (
      <Popover.Root defaultOpen={false}>
        <Popover.Trigger data-testid="trigger">Open</Popover.Trigger>
        <Popover.Popup aria-label="Popover" ref={() => {}}>
          <Button data-testid="more" autoFocus action={() => setCount((n) => n + 1)}>
            {count}
          </Button>
        </Popover.Popup>
      </Popover.Root>
    );
  }
  render(<App />);
  el("trigger").focus();
  await press();
  await focused("more");
  for (let times = 1; times <= 4; times++) {
    await holdKey("Enter");
    await vi.waitFor(() => expect(el("more")).toHaveTextContent(String(times)));
  }
});

it.each(["Enter", "Space"] as const)(
  "MultiSelect.Trigger: a held %s opens the listbox and toggles nothing",
  async (key) => {
    const change = vi.fn();
    render(
      <MultiSelect.Root valueChangeAction={change}>
        <MultiSelect.Trigger data-testid="trigger" aria-label="Fruit">
          <MultiSelect.Value />
        </MultiSelect.Trigger>
        <MultiSelect.Popup data-testid="popup">
          <MultiSelect.List>
            <MultiSelect.Option value="apple">Apple</MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>,
    );
    el("trigger").focus();
    await holdKey(key);
    await vi.waitFor(() => expect(el("trigger")).toHaveAttribute("aria-activedescendant"));
    await repeat(key);
    expect(change).not.toHaveBeenCalled();
    expect(el("popup").matches(":popover-open")).toBe(true);
    await holdKey(key);
    await repeat(key);
    expect(change).toHaveBeenCalledTimes(1);
  },
);

describe("the release of a Space that closed or opened a popup at its keydown", () => {
  // A button clicks at the release of Space. Only the button that got the `keydown` does.
  it.each([0, 3])("the Trigger that gets the focus is not pressed (%s repeats)", async (times) => {
    const asked: boolean[] = [];
    render(
      <Menu.Root openChangeAction={(open) => void asked.push(open)}>
        <Menu.Trigger data-testid="trigger">Row</Menu.Trigger>
        <Menu.Popup>
          <Menu.Item data-testid="item" action={() => {}}>
            Archive
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>,
    );
    el("trigger").focus();
    await press();
    await focused("item");
    await holdKey("Space");
    await focused("trigger");
    if (times > 0) await holdKey("Space", times);
    await releaseKey();
    await quietPeriod(100, "the release acts");
    expect(asked).toEqual([true, false]);
  });

  it.each([0, 3])("nor the button of a dialog that it opened (%s repeats)", async (times) => {
    const act = vi.fn();
    function App() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Menu.Root>
            <Menu.Trigger data-testid="trigger">Row</Menu.Trigger>
            <Menu.Popup>
              <Menu.Item data-testid="item" action={() => setOpen(true)}>
                Delete
              </Menu.Item>
            </Menu.Popup>
          </Menu.Root>
          <Dialog.Root open={open} openChangeAction={setOpen}>
            <Dialog.Popup aria-label="Sure?">
              <button data-testid="inside" onClick={act}>
                Delete
              </button>
            </Dialog.Popup>
          </Dialog.Root>
        </>
      );
    }
    render(<App />);
    el("trigger").focus();
    await press();
    await focused("item");
    await holdKey("Space");
    await focused("inside");
    if (times > 0) await holdKey("Space", times);
    await releaseKey();
    await quietPeriod(100, "the release acts");
    expect(act).not.toHaveBeenCalled();
  });
});

it("a key of an IME composition is left alone, and a lost `keyup` cancels no later press", async () => {
  render(
    <Popover.Root defaultOpen={false}>
      <Popover.Trigger data-testid="trigger">Open</Popover.Trigger>
      <Popover.Popup aria-label="Popover">
        <input data-testid="inside" autoFocus />
      </Popover.Popup>
    </Popover.Root>,
  );
  el("trigger").focus();
  await press();
  await focused("inside");
  const down = (init: KeyboardEventInit): boolean =>
    el("inside").dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...init }),
    );
  // `false`: cancelled. No press was seen inside, so a repeat is foreign.
  expect(down({ repeat: true })).toBe(false);
  expect(down({ repeat: true, isComposing: true })).toBe(true);
  // No `keyup` came: a press is no repeat, and its own repeats are its own.
  expect(down({})).toBe(true);
  expect(down({ repeat: true })).toBe(true);
});

// `holdKey` releases the key before, so the keys are sent directly.
it.each([
  ["Enter", "Space", "\n      "],
  ["Space", "Enter", " \n\n\n\n\n\n"],
] as const)(
  "%s and %s down: the release of the first does not end the second",
  async (first, second, text) => {
    render(
      <Dialog.Root defaultOpen={false}>
        <Dialog.Trigger data-testid="trigger">Open</Dialog.Trigger>
        <Dialog.Popup aria-label="Dialog">
          <textarea data-testid="inside" autoFocus />
        </Dialog.Popup>
      </Dialog.Root>,
    );
    el("trigger").click();
    await focused("inside");
    await commands.key("down", first);
    await commands.key("down", second);
    await commands.key("up", first);
    for (let i = 0; i < 5; i++) await commands.key("down", second);
    await commands.key("up", second);
    expect(el("inside")).toHaveValue(text);
  },
);
