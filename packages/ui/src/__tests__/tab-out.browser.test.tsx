// Tab out of the last control of a page or a modal layer: focus goes to the browser's own UI (here
// the page around the test's frame), `focusout` names no target, and in Chromium the document has
// no focus any more (#338; design/components/combobox.md 5.4). The user has left the control all
// the same, so what it commits on leaving is committed. A switch to another window or tab looks
// alike, but keeps the control the document's active element: there a Combobox commits nothing.
// The engine's own keys, no `act`.
import { render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { AlertDialog } from "../alert-dialog/index.js";
import { Combobox } from "../combobox/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { NumberField } from "../number-field/index.js";
import { OTPField } from "../otp-field/index.js";
import { TextField } from "../text-field/index.js";
import { leaveActEnvironment, onCleanup, quietPeriod } from "./browser-helpers.js";

type Commit = (next: unknown) => void;

const tags = ["Java", "Ruby"];
const box = (
  <>
    <Combobox.Input data-testid="field" aria-label="Field" />
    <Combobox.Popup data-testid="popup">
      <Combobox.List>
        {({ query }) =>
          tags
            .filter((tag) => tag.toLowerCase().includes(query))
            .map((tag) => (
              <Combobox.Option key={tag} value={tag}>
                {tag}
              </Combobox.Option>
            ))
        }
      </Combobox.List>
    </Combobox.Popup>
  </>
);

/** A value that is refused until the last field, which the user leaves, allows it. */
function LateCommit({ commit }: { commit: Commit }) {
  const [max, setMax] = useState(10);
  return (
    <>
      <NumberField.Root max={max} valueCommitAction={(next) => commit(next)}>
        <NumberField.Input data-testid="first" aria-label="Amount" />
      </NumberField.Root>
      <TextField
        data-testid="field"
        aria-label="Limit"
        defaultValue=""
        valueCommitAction={(next) => setMax(Number(next))}
      />
    </>
  );
}

const layers: Record<string, (content: ReactNode) => ReactNode> = {
  "a page": (content) => (
    <>
      <button type="button">Before</button>
      {content}
    </>
  ),
  "a modal Dialog": (content) => (
    <Dialog.Root defaultOpen>
      <Dialog.Popup aria-label="Edit">
        <Dialog.Close>Close</Dialog.Close>
        {content}
      </Dialog.Popup>
    </Dialog.Root>
  ),
  "an AlertDialog": (content) => (
    <AlertDialog.Root defaultOpen>
      <AlertDialog.Popup aria-label="Edit">
        <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
        {content}
      </AlertDialog.Popup>
    </AlertDialog.Root>
  ),
  "a modal Drawer": (content) => (
    <Drawer.Root defaultOpen>
      <Drawer.Popup aria-label="Edit">
        <Drawer.Close>Close</Drawer.Close>
        {content}
      </Drawer.Popup>
    </Drawer.Root>
  ),
};

/** What is typed into the last field, and what leaving it commits. */
const controls: Record<string, [(commit: Commit) => ReactNode, string, unknown[]]> = {
  "Combobox, tags with allowCustomValue": [
    (commit) => (
      <Combobox.Root selectionMode="multiple" allowCustomValue valueChangeAction={commit}>
        {box}
      </Combobox.Root>
    ),
    "ja",
    [["ja"]],
  ],
  "Combobox with allowCustomValue": [
    (commit) => (
      <Combobox.Root allowCustomValue valueChangeAction={commit}>
        {box}
      </Combobox.Root>
    ),
    "ja",
    ["ja"],
  ],
  TextField: [
    (commit) => (
      <TextField
        data-testid="field"
        aria-label="Field"
        defaultValue=""
        valueCommitAction={commit}
      />
    ),
    "ja",
    ["ja"],
  ],
  NumberField: [
    (commit) => (
      <NumberField.Root valueCommitAction={commit}>
        <NumberField.Input data-testid="field" aria-label="Field" />
      </NumberField.Root>
    ),
    "12",
    [12],
  ],
  // Committed by its last character; leaving adds nothing and loses nothing.
  OTPField: [
    (commit) => (
      <OTPField.Root length={2} completeAction={(next) => commit(next)}>
        <OTPField.Input data-testid="field" aria-label="Field" />
        <OTPField.Slot index={0}>-</OTPField.Slot>
        <OTPField.Slot index={1}>-</OTPField.Slot>
      </OTPField.Root>
    ),
    "12",
    ["12"],
  ],
  "a refused value that the last field makes valid": [
    (commit) => <LateCommit commit={commit} />,
    "30",
    [20],
  ],
};

const field = () => screen.getByTestId<HTMLInputElement>("field");

beforeEach(() => leaveActEnvironment());

async function type(text: string): Promise<void> {
  const first = screen.queryByTestId("first");
  if (first !== null) {
    await userEvent.click(first);
    await userEvent.keyboard("20{Tab}");
  } else {
    await userEvent.click(field());
  }
  await userEvent.keyboard(text);
}

/** Tab, out of the last element: the focus is nowhere in this document. */
async function tabOut(): Promise<void> {
  await userEvent.keyboard("{Tab}");
  // Firefox moves the focus out of the frame after the key has been handled.
  await vi.waitFor(() => expect(document.activeElement).toBe(document.body));
}

describe.each(Object.entries(layers))("Tab out of the last element of %s", (_, layer) => {
  it.each(Object.entries(controls))("%s", async (_, [control, text, commits]) => {
    const commit = vi.fn<Commit>();
    render(layer(control((next) => commit(next))));
    await type(text);
    await tabOut();
    await vi.waitFor(() => expect(commit).toHaveBeenCalledTimes(commits.length));
    await quietPeriod(50, "a second commit");
    expect(commit.mock.calls.map(([next]) => next)).toEqual(commits);
  });

  it("Combobox without allowCustomValue: the text reverts and the listbox closes", async () => {
    render(layer(<Combobox.Root>{box}</Combobox.Root>));
    await type("ja");
    await vi.waitFor(() => expect(screen.getByTestId("popup")).toBeVisible());
    await tabOut();
    await vi.waitFor(() => expect(field().value).toBe(""));
    // It follows the popup's `toggle`, a task after the hide.
    await vi.waitFor(() => expect(field()).toHaveAttribute("aria-expanded", "false"));
    expect(screen.getByTestId("popup").matches(":popover-open")).toBe(false);
  });

  it("MultiSelect: the listbox closes", async () => {
    render(
      layer(
        <MultiSelect.Root>
          <MultiSelect.Trigger data-testid="field" aria-label="Field">
            <MultiSelect.Value />
          </MultiSelect.Trigger>
          <MultiSelect.Popup data-testid="popup">
            <MultiSelect.List>
              <MultiSelect.Option value="a">A</MultiSelect.Option>
            </MultiSelect.List>
          </MultiSelect.Popup>
        </MultiSelect.Root>,
      ),
    );
    await userEvent.click(field());
    await vi.waitFor(() => expect(screen.getByTestId("popup")).toBeVisible());
    await tabOut();
    await vi.waitFor(() => expect(field()).toHaveAttribute("aria-expanded", "false"));
    expect(screen.getByTestId("popup").matches(":popover-open")).toBe(false);
  });
});

// The document has no focus here either, but the field stays its active element, as measured in
// Chromium for a new tab: the user comes back to it.
it("a switch to another window commits nothing; a real leave after it does", async () => {
  const commit = vi.fn();
  render(
    <Combobox.Root allowCustomValue valueChangeAction={commit}>
      {box}
    </Combobox.Root>,
  );
  await type("ja");
  await vi.waitFor(() => expect(screen.getByTestId("popup")).toBeVisible());
  const hasFocus = vi.spyOn(document, "hasFocus").mockReturnValue(false);
  field().dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  window.dispatchEvent(new FocusEvent("blur"));
  await quietPeriod(100, "a commit");
  hasFocus.mockRestore();
  expect(commit).not.toHaveBeenCalled();
  expect(field().value).toBe("ja");
  expect(field()).toHaveAttribute("aria-expanded", "true");
  await tabOut();
  await vi.waitFor(() => expect(commit).toHaveBeenCalledTimes(1));
});

it("the focus going to the page around a frame is a leave: the field does not get it back", async () => {
  const commit = vi.fn<Commit>();
  render(
    <Combobox.Root allowCustomValue valueChangeAction={(next) => commit(next)}>
      {box}
    </Combobox.Root>,
  );
  await type("ja");
  const other = window.parent.document.createElement("button");
  window.parent.document.body.append(other);
  onCleanup(() => other.remove());
  other.focus();
  await vi.waitFor(() => expect(commit.mock.calls).toEqual([["ja"]]));
  expect(document.activeElement).toBe(document.body);
});
