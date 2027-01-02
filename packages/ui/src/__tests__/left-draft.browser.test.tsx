// A kept draft belongs to the saved value it was left on (#383, conventions 3.3.1 rule 11) with real focus: a
// click on a button (Safari gives it no focus), an open IME composition, the DatePicker's popup; and a
// form reset while a save runs (#382, rule 10). The jsdom rows are in left-draft.test.tsx and
// reset-to-invalid.test.tsx.
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { cdp } from "vitest/browser";
import { describe, expect, it, vi } from "vitest";
import { DateField } from "../date-field/index.js";
import { DatePicker } from "../date-picker/index.js";
import { NumberField } from "../number-field/index.js";
import { TextField } from "../text-field/index.js";
import { mouse } from "./browser-commands.js";
import { user } from "./browser-user.js";
import { browserName } from "./engine.js";
import { settle } from "./browser-helpers.js";
import { deferred, flushTasks } from "./helpers.js";

interface Details {
  readonly valid: boolean;
  readonly reason: string;
  readonly keepDraft: (message?: string) => void;
}
type Action = (next: any, details: Details) => unknown;

interface Case {
  readonly name: string;
  readonly saved: unknown;
  readonly other: unknown;
  readonly savedText: string;
  readonly otherText: string;
  readonly bad: string;
  readonly good: string;
  readonly empty: unknown;
  readonly ui: (value: any, action: Action) => ReactNode;
}

const dates = {
  saved: "2027-01-10",
  other: "2027-02-20",
  savedText: "01/10/2027",
  otherText: "02/20/2027",
  bad: "soon",
  good: "03/03/2027",
  empty: null,
};
const cases: readonly Case[] = [
  {
    name: "TextField",
    saved: "saved",
    other: "other",
    savedText: "saved",
    otherText: "other",
    bad: "AB",
    good: "good",
    empty: "",
    ui: (value, action) => (
      <TextField pattern="[a-z]+" value={value} valueCommitAction={action} aria-label="T" />
    ),
  },
  {
    name: "NumberField",
    saved: 10,
    other: 20,
    savedText: "10",
    otherText: "20",
    bad: "1",
    good: "30",
    empty: null,
    ui: (value, action) => (
      <NumberField.Root locale="en-US" min={5} value={value} valueCommitAction={action}>
        <NumberField.Input aria-label="N" />
      </NumberField.Root>
    ),
  },
  {
    name: "DateField",
    ...dates,
    ui: (value, action) => (
      <DateField.Root locale="en-US" value={value} valueChangeAction={action}>
        <DateField.Input aria-label="D" />
      </DateField.Root>
    ),
  },
  {
    name: "DatePicker, a range parsed anew at each render",
    ...dates,
    saved: { start: "2027-01-10", end: "2027-06-12" },
    other: { start: "2027-02-20", end: "2027-06-12" },
    ui: (value, action) => (
      <DatePicker.Root
        locale="en-US"
        selectionMode="range"
        value={
          value && {
            start: Temporal.PlainDate.from(value.start),
            end: Temporal.PlainDate.from(value.end),
          }
        }
        valueChangeAction={action}
      >
        <DatePicker.Input range="start" aria-label="From" />
        <DatePicker.Input range="end" aria-label="To" />
        <DatePicker.Trigger>Open</DatePicker.Trigger>
        <DatePicker.Popup aria-label="Dates">
          <button type="button">In the popup</button>
        </DatePicker.Popup>
      </DatePicker.Root>
    ),
  },
];

const input = () => screen.getAllByRole<HTMLInputElement>("textbox")[0]!;
const isUnsaved = () => document.querySelector("form [data-unsaved]") !== null;
const click = (name: string) => user.click(screen.getByRole("button", { name }));
const type = async (text: string) => {
  await user.click(input());
  await user.clear(input());
  await user.keyboard(text);
};

let set: (value: unknown) => void;
const refetch = async (value: unknown) => {
  await act(async () => set(value));
  await flushTasks(2);
};
function App({ of, action }: { of: Case; action?: Action }) {
  const [value, setValue] = useState<unknown>(of.saved);
  set = setValue;
  return (
    <form>
      {of.ui(value, action ?? ((next) => setValue(next)))}
      <button type="button" onClick={() => setValue(of.empty)}>
        Clear
      </button>
      <button type="button">Elsewhere</button>
      <button type="reset">Reset</button>
    </form>
  );
}

describe.each(cases)("$name", (of) => {
  it("a click on a button leaves the field, and the Clear it does replaces the refused text", async () => {
    render(<App of={of} />);
    await type(of.bad);
    await click("Clear");
    await settle(() => expect(input()).toHaveValue(""));
    expect(document.activeElement).not.toBe(input());
    expect(isUnsaved()).toBe(false);
  });

  it("a refetch replaces a text that was left, not one that is being typed", async () => {
    render(<App of={of} />);
    await type(of.bad);
    await refetch(of.other);
    expect(input()).toHaveValue(of.bad);
    await click("Elsewhere");
    await flushTasks(2);
    // Typed over the new value: left on it.
    expect(input()).toHaveValue(of.bad);
    expect(isUnsaved()).toBe(true);
    await refetch(of.saved);
    expect(input()).toHaveValue(of.savedText);
    expect(isUnsaved()).toBe(false);
  });

  it("back in the field: the refetched value shows at the blur", async () => {
    render(<App of={of} />);
    await type(of.bad);
    await click("Elsewhere");
    await user.click(input());
    await refetch(of.other);
    expect(input()).toHaveValue(of.bad);
    await click("Elsewhere");
    await settle(() => expect(input()).toHaveValue(of.otherText));
    expect(isUnsaved()).toBe(false);
  });

  it("two saves in turn, the second fails: its text stays", async () => {
    const gates = [deferred<void>(), deferred<void>()];
    let calls = 0;
    const action: Action = async (next, details) => {
      const mine = calls++;
      await gates[mine]!.promise;
      if (mine === 1) return details.keepDraft("No.");
      set(next);
    };
    render(<App of={of} action={action} />);
    await type(of.good);
    await click("Elsewhere");
    await type(of.otherText);
    await click("Elsewhere");
    await act(async () => gates[0]!.resolve());
    await flushTasks(3);
    await act(async () => gates[1]!.resolve());
    await flushTasks(3);
    expect(calls).toBe(2);
    expect(input()).toHaveValue(of.otherText);
    expect(isUnsaved()).toBe(true);
  });

  it.each(["succeeds", "fails"])("Clear during a pending save that then %s", async (end) => {
    const gate = deferred<void>();
    const action: Action = async (next, details) => {
      await gate.promise;
      if (end === "fails") return details.keepDraft("No.");
      set(next);
    };
    render(<App of={of} action={action} />);
    await type(of.good);
    await click("Elsewhere");
    await click("Clear");
    await act(async () => gate.resolve());
    await flushTasks(3);
    // The text that failed is unsaved, left on the cleared value; the next change replaces it.
    expect(input()).toHaveValue(of.good);
    expect(isUnsaved()).toBe(end === "fails");
    await refetch(of.other);
    expect(input()).toHaveValue(of.otherText);
  });

  it("a reset while a save runs: the reset target is the value", async () => {
    const gate = deferred<void>();
    const calls: string[] = [];
    const action: Action = async (next, { reason }) => {
      calls.push(reason);
      if (reason === "activate") await gate.promise;
      set(next);
    };
    render(<App of={of} action={action} />);
    await type(of.good);
    await click("Elsewhere");
    await click("Reset");
    await act(async () => gate.resolve());
    await settle(() => expect(calls).toEqual(["activate", "platform"]));
    await settle(() => expect(input()).toHaveValue(of.savedText));
    expect(isUnsaved()).toBe(false);
  });
});

it.runIf(browserName === "chromium")(
  "a refetch during an IME composition leaves it alone, before and after a refused text",
  async () => {
    const of = cases[0]!;
    render(<App of={of} />);
    const ended = vi.fn();
    input().addEventListener("compositionend", ended);
    const compose = (text: string) =>
      act(async () => {
        await cdp().send("Input.imeSetComposition", {
          text,
          selectionStart: text.length,
          selectionEnd: text.length,
        });
      });
    await type(of.bad);
    await click("Elsewhere");
    await user.click(input());
    await user.keyboard("{End}");
    await compose("に");
    await refetch(of.other);
    expect(ended).not.toHaveBeenCalled();
    expect(input()).toHaveValue("ABに");
    await compose("にほ");
    expect(input()).toHaveValue("ABにほ");
    await act(async () => void (await cdp().send("Input.insertText", { text: "日本" })));
    expect(input()).toHaveValue("AB日本");
    await click("Elsewhere");
    await flushTasks(2);
    expect(input()).toHaveValue("AB日本");
    expect(isUnsaved()).toBe(true);
  },
);

it("DatePicker: the popup belongs to the field, and its close outside ends the draft", async () => {
  const of = cases[3]!;
  render(<App of={of} />);
  const popup = () => screen.queryByRole("dialog");
  await type(of.bad);
  await click("Elsewhere");
  await user.click(screen.getByText("Open"));
  await settle(() => expect(popup()).not.toBeNull());
  await click("In the popup");
  await refetch(of.other);
  expect(input()).toHaveValue(of.bad);
  await mouse.click(window.innerWidth - 10, window.innerHeight - 10);
  await settle(() => expect(popup()).toBeNull());
  if (document.activeElement !== document.body) await click("Elsewhere");
  await settle(() => expect(input()).toHaveValue(of.otherText));
  expect(isUnsaved()).toBe(false);
});
