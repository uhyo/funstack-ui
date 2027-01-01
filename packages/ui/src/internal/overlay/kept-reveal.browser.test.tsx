// `keepMounted` content hidden and shown again while an action that started inside is pending, one
// of a library part, or one of the app's own if the library hears the close: shown at once, not when the action ends (#372, conventions 5.5). Tabs:
// tabs/pending-panel.browser.test.tsx.
import { render, screen } from "@testing-library/react";
import { useState, useTransition } from "react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { leaveActEnvironment, onCleanup, sleep } from "../../__tests__/browser-helpers.js";
import { user } from "../../__tests__/browser-user.js";
import { deferred } from "../../__tests__/helpers.js";
import { AlertDialog } from "../../alert-dialog/index.js";
import { Button } from "../../button/index.js";
import { Dialog } from "../../dialog/index.js";
import { Drawer } from "../../drawer/index.js";
import { Form } from "../../form/index.js";
import { Popover } from "../../popover/index.js";
import { Tree } from "../../tree/index.js";

leaveActEnvironment();

const content = () => screen.getByTestId("content");
const isShown = () => content().checkVisibility();

/** The action stays pending for the whole test, so content that waits for it never shows. */
function setup() {
  const request = deferred();
  onCleanup(() => request.resolve());
  const action = () => request.promise;
  const contents: Record<string, ReactNode> = {
    Form: (
      <Form.Root action={action}>
        <button data-testid="content">Save</button>
      </Form.Root>
    ),
    Button: (
      <Button data-testid="content" action={action}>
        Save
      </Button>
    ),
  };
  return contents;
}

const OVERLAYS = { Dialog, AlertDialog, Drawer, Popover } as const;
const names = Object.keys(OVERLAYS) as (keyof typeof OVERLAYS)[];

describe.each(names)("%s", (name) => {
  // The parts used here have the same props.
  const Overlay = OVERLAYS[name] as typeof Dialog;

  it.each([
    ["Escape", "the Trigger", false],
    ["Escape", "a controlled `open`", true],
    ["a part", "the Trigger", false],
  ])("the app's own action inside; closed by %s, opened by %s", async (how, _, isControlled) => {
    const request = deferred();
    onCleanup(() => request.resolve());
    let setOpen!: (open: boolean) => void;
    function Own() {
      const [, start] = useTransition();
      return (
        <button data-testid="content" onClick={() => start(() => request.promise)}>
          Save
        </button>
      );
    }
    function App() {
      const [open, set] = useState(true);
      setOpen = set;
      const Close = name === "AlertDialog" ? AlertDialog.Cancel : Overlay.Close;
      return (
        <Overlay.Root {...(isControlled ? { open, openChangeAction: set } : { defaultOpen: true })}>
          <Overlay.Trigger data-testid="trigger">Open</Overlay.Trigger>
          <Overlay.Popup keepMounted aria-label="d">
            <Own />
            <Close data-testid="close">Close</Close>
          </Overlay.Popup>
        </Overlay.Root>
      );
    }
    render(<App />);
    await expect.poll(isShown).toBe(true);
    content().click();
    await sleep(50);
    if (how === "Escape") await user.keyboard("{Escape}");
    else screen.getByTestId("close").click();
    await expect.poll(isShown).toBe(false);
    await sleep(50);
    if (isControlled) setOpen(true);
    else screen.getByTestId("trigger").click();
    await expect.poll(isShown).toBe(true);
  });

  it.each(["Form", "Button"])("controlled `open`, a %s inside", async (part) => {
    const contents = setup();
    let setOpen!: (open: boolean) => void;
    function App() {
      const [open, set] = useState(true);
      setOpen = set;
      return (
        <Overlay.Root open={open} openChangeAction={set}>
          <Overlay.Popup keepMounted aria-label="d">
            {contents[part]}
          </Overlay.Popup>
        </Overlay.Root>
      );
    }
    render(<App />);
    await expect.poll(isShown).toBe(true);
    content().click();
    // Twice: the hold lasts as long as the action.
    for (let i = 0; i < 2; i++) {
      await sleep(50);
      setOpen(false);
      await expect.poll(isShown).toBe(false);
      await sleep(50);
      setOpen(true);
      await expect.poll(isShown).toBe(true);
    }
  });

  it.each(["before the close", "while it is closed"])(
    "dismissed and opened by the Trigger; the action starts %s",
    async (when) => {
      const contents = setup();
      render(
        <Overlay.Root defaultOpen>
          <Overlay.Trigger data-testid="trigger">Open</Overlay.Trigger>
          <Overlay.Popup data-testid="popup" keepMounted aria-label="d">
            {contents["Button"]}
          </Overlay.Popup>
        </Overlay.Root>,
      );
      await expect.poll(isShown).toBe(true);
      if (when === "before the close") content().click();
      await sleep(50);
      const popup = screen.getByTestId<HTMLDialogElement>("popup");
      if (name === "Popover") popup.hidePopover();
      else popup.close();
      await expect.poll(isShown).toBe(false);
      await sleep(50);
      if (when === "while it is closed") content().click();
      await sleep(50);
      screen.getByTestId("trigger").click();
      await expect.poll(isShown).toBe(true);
    },
  );
});

it("Tree.Group", async () => {
  const contents = setup();
  let setOpen!: (open: readonly string[]) => void;
  function App() {
    const [open, set] = useState<readonly string[]>(["a"]);
    setOpen = set;
    return (
      <Tree.Root aria-label="Files" open={open} openChangeAction={set}>
        <Tree.Item value="a" branch>
          <Tree.Row>A</Tree.Row>
          <Tree.Group keepMounted>
            <Tree.Item value="b">
              <Tree.Row>B {contents["Button"]}</Tree.Row>
            </Tree.Item>
          </Tree.Group>
        </Tree.Item>
      </Tree.Root>
    );
  }
  render(<App />);
  await expect.poll(isShown).toBe(true);
  content().click();
  await sleep(50);
  setOpen([]);
  await expect.poll(isShown).toBe(false);
  await sleep(50);
  setOpen(["a"]);
  await expect.poll(isShown).toBe(true);
});
