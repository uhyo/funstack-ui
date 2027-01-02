// Combobox `multiple` (design/components/combobox.md 15), jsdom. The value contract (pending,
// optimistic, rejections, overlap and the replay of resolved changes, controlled veto, details)
// runs through the shared value-action suite with the driver in
// __tests__/drivers/combobox-multiple.tsx; this file covers what is Combobox's own: a pick
// toggles, clears the text and leaves the listbox open; the chips and their keys; Backspace; the
// removal announcement; free text; the hidden inputs, `required` and form reset.
//
// In combobox-multiple.browser.test.tsx instead: the keydown hand-over of a printable key from a
// chip to the Input with the real keyboard, light dismiss on `ChipRemove`, `valueMissing` while
// the removal of the last chip is pending, Tab out of a chip.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState, startTransition } from "react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { comboboxMultipleDriver } from "../__tests__/drivers/combobox-multiple.js";
import {
  deferred,
  expectNotPending,
  expectPending,
  flushTasks,
  setupUser,
  silenceErrors,
  silenceWarnings,
  errorProbe,
  ErrorWatch,
  expectReported,
} from "../__tests__/helpers.js";
import type { ErrorProbe } from "../__tests__/helpers.js";
import { describeValueAction } from "../__tests__/value-action-suite.js";
import { Field } from "../field/index.js";
import { Combobox } from "./index.js";
import type {
  ComboboxChipState,
  ComboboxRootMultipleProps,
  ComboboxMultipleRootState,
  ComboboxMultipleValueChangeDetails,
  ComboboxOpenChangeDetails,
} from "./index.js";
import { byKind } from "../__tests__/by-kind.js";

describeValueAction(comboboxMultipleDriver);

type Action = (next: string[], details: ComboboxMultipleValueChangeDetails) => unknown;

const COUNTRIES = [
  { code: "jp", name: "Japan" },
  { code: "jm", name: "Jamaica" },
  { code: "fr", name: "France" },
  { code: "de", name: "Germany" },
] as const;

function Options({ query }: { query: string }) {
  const q = query.toLowerCase();
  return COUNTRIES.filter((c) => c.name.toLowerCase().includes(q)).map((c) => (
    <Combobox.Option key={c.code} value={c.code} data-testid={`opt-${c.code}`}>
      {c.name}
    </Combobox.Option>
  ));
}

interface HarnessProps {
  root?: Partial<ComboboxRootMultipleProps>;
  required?: boolean;
  errors?: ErrorProbe;
  /** Render the chips (default true). */
  chips?: boolean;
  chip?: (value: string) => ReactNode;
}

function Box({ root, required, chips = true, chip }: HarnessProps) {
  return (
    <Combobox.Root selectionMode="multiple" {...root}>
      <Combobox.Label>Countries</Combobox.Label>
      {chips && (
        <Combobox.Chips data-testid="chips">
          {({ value }) =>
            value.map(
              (v) =>
                chip?.(v) ?? (
                  <Combobox.Chip key={v} value={v} data-testid={`chip-${v}`}>
                    {({ label }) => (
                      <>
                        <span>{label ?? v}</span>
                        <Combobox.ChipRemove
                          aria-label={`Remove ${label ?? v}`}
                          data-testid={`remove-${v}`}
                        />
                      </>
                    )}
                  </Combobox.Chip>
                ),
            )
          }
        </Combobox.Chips>
      )}
      <Combobox.Input data-testid="input" required={required} />
      <Combobox.Trigger aria-label="Show all" data-testid="trigger" />
      <Combobox.Clear aria-label="Clear" data-testid="clear" />
      <Combobox.Popup data-testid="popup">
        <Combobox.List data-testid="list">{({ query }) => <Options query={query} />}</Combobox.List>
        <Combobox.Empty>No country</Combobox.Empty>
      </Combobox.Popup>
    </Combobox.Root>
  );
}

function Harness(props: HarnessProps) {
  const box = props.errors ? (
    <ErrorWatch probe={props.errors}>
      <Box {...props} />
    </ErrorWatch>
  ) : (
    <Box {...props} />
  );
  return (
    <form data-testid="form">
      <button type="button" data-testid="elsewhere">
        Elsewhere
      </button>
      {box}
      <input data-testid="next" />
    </form>
  );
}

const input = () => screen.getByTestId("input") as HTMLInputElement;
const popup = () => screen.getByTestId("popup");
const list = () => screen.getByTestId("list");
const option = (code: string) => screen.getByTestId(`opt-${code}`);
const chip = (code: string) => screen.getByTestId(`chip-${code}`);
const chipsEl = () => screen.getByTestId("chips");
const isOpen = () => popup().matches(":popover-open");
const chipTexts = () =>
  screen.queryAllByRole("listitem").map((el) => el.querySelector("span")?.textContent);
const hiddenValues = () =>
  [...document.querySelectorAll<HTMLInputElement>('input[type="hidden"]')].map((el) => [
    el.name,
    el.value,
  ]);
const formValues = () =>
  new FormData(screen.getByTestId("form") as HTMLFormElement).getAll("countries");

async function typeText(user: ReturnType<typeof setupUser>, text: string) {
  if (document.activeElement !== input()) await user.click(input());
  await user.keyboard(text);
  await flushTasks(2);
}

function stubAriaNotify() {
  const notify = vi.fn();
  Object.defineProperty(Element.prototype, "ariaNotify", {
    configurable: true,
    value: function (this: Element, message: string) {
      notify(this, message);
    },
  });
  return notify;
}

afterEach(() => {
  delete (Element.prototype as { ariaNotify?: unknown }).ariaNotify;
});

describe("Combobox multiple (jsdom)", () => {
  describe("markup and ARIA (15.1, 15.7)", () => {
    it("renders a multiselectable listbox, a named list of focusable chips and one hidden input per value", async () => {
      const user = setupUser();
      render(<Harness root={{ name: "countries", defaultValue: ["jp", "fr"] }} />);
      expect(chipsEl()).toHaveAttribute("role", "list");
      expect(chipsEl()).toHaveAttribute(
        "aria-labelledby",
        screen.getByText("Countries").getAttribute("id"),
      );
      const items = screen.getAllByRole("listitem");
      expect(items).toHaveLength(2);
      for (const item of items) {
        expect(item).toHaveAttribute("tabindex", "-1");
        expect(item).not.toHaveAttribute("data-pending");
      }
      const remove = screen.getByTestId("remove-jp");
      expect(remove).toHaveAttribute("type", "button");
      expect(remove).toHaveAttribute("tabindex", "-1");
      expect(hiddenValues()).toEqual([
        ["countries", "jp"],
        ["countries", "fr"],
      ]);
      expect(formValues()).toEqual(["jp", "fr"]);
      expect(input()).not.toHaveAttribute("data-empty");
      expect(input()).toHaveAttribute("role", "combobox");
      await typeText(user, "a");
      expect(list()).toHaveAttribute("aria-multiselectable", "true");
      expect(option("jp")).toHaveAttribute("aria-selected", "true");
      expect(option("jm")).toHaveAttribute("aria-selected", "false");
    });

    it("drops the list role while empty and keeps one nameless hidden input", () => {
      render(<Harness root={{ name: "countries" }} />);
      expect(chipsEl()).not.toHaveAttribute("role");
      expect(chipsEl()).not.toHaveAttribute("aria-labelledby");
      expect(chipsEl()).toHaveAttribute("data-empty", "");
      expect(hiddenValues()).toEqual([["", ""]]);
      expect(formValues()).toEqual([]);
      expect(input()).toHaveAttribute("data-empty", "");
    });

    it("a single Combobox has no aria-multiselectable and its state gains `values`", async () => {
      const user = setupUser();
      render(
        <Combobox.Root defaultValue="jp" defaultInputValue="Japan">
          <Combobox.Label>Country</Combobox.Label>
          <Combobox.Input
            data-testid="input"
            className={(s) => `values-${s.values.join("+")}-${String(s.value)}`}
          />
          <Combobox.Popup>
            <Combobox.List data-testid="list">
              {({ query }) => <Options query={query} />}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Root>,
      );
      expect(input()).toHaveClass("values-jp-jp");
      await user.click(input());
      await user.keyboard("{ArrowDown}");
      await flushTasks(2);
      expect(list()).not.toHaveAttribute("aria-multiselectable");
    });

    it("a Chip renders `label ?? value` by default; the label comes from the cache", async () => {
      const user = setupUser();
      render(
        <Harness
          root={{ defaultValue: ["jp"] }}
          chip={(v) => <Combobox.Chip key={v} value={v} data-testid={`chip-${v}`} />}
        />,
      );
      // No Option for "jp" was ever mounted: the raw value.
      expect(chip("jp")).toHaveTextContent("jp");
      await typeText(user, "j");
      // The Option registered: the chip learns its text.
      expect(chip("jp")).toHaveTextContent("Japan");
      await user.click(option("jm"));
      expect(chip("jm")).toHaveTextContent("Jamaica");
    });
  });

  describe("a pick (15.3)", () => {
    it("toggles, clears the text and leaves the listbox open; nothing stays active", async () => {
      const action = vi.fn<Action>();
      const text = vi.fn();
      const user = setupUser();
      render(<Harness root={{ valueChangeAction: action, onInputValueChange: text }} />);
      await typeText(user, "ja");
      await user.keyboard("{Enter}");
      await flushTasks(2);
      expect(action).toHaveBeenCalledTimes(1);
      const [next, details] = action.mock.calls[0]!;
      expect(next).toEqual(["jp"]);
      expect(details).toMatchObject({
        reason: "activate",
        added: ["jp"],
        removed: [],
        custom: false,
      });
      expect(details.event?.type).toBe("keydown");
      expect(input().value).toBe("");
      expect(text).toHaveBeenLastCalledWith("", expect.objectContaining({ reason: "activate" }));
      expect(isOpen()).toBe(true);
      expect(input()).not.toHaveAttribute("aria-activedescendant");
      expect(chipTexts()).toEqual(["Japan"]);
      // Enter on the same option, reached with the arrow keys, toggles it off.
      await user.keyboard("{ArrowDown}{Enter}");
      expect(action).toHaveBeenCalledTimes(2);
      expect(action.mock.calls[1]![1]).toMatchObject({ added: [], removed: ["jp"] });
      expect(chipTexts()).toEqual([]);
      expect(isOpen()).toBe(true);
    });

    it("a click toggles too; the text is not written when it is already empty", async () => {
      const action = vi.fn<Action>();
      const text = vi.fn();
      const user = setupUser();
      render(<Harness root={{ valueChangeAction: action, onInputValueChange: text }} />);
      await user.click(screen.getByTestId("trigger"));
      await flushTasks(2);
      text.mockClear();
      await user.click(option("fr"));
      expect(action).toHaveBeenLastCalledWith(
        ["fr"],
        expect.objectContaining({ added: ["fr"], removed: [] }),
      );
      expect(text).not.toHaveBeenCalled();
      expect(isOpen()).toBe(true);
      await user.click(option("jp"));
      expect(chipTexts()).toEqual(["France", "Japan"]);
    });

    it("a pick shows data-pending on the chip, the option, the Input and Chips; a rejection removes the chip again and is reported", async () => {
      const errors = errorProbe();
      const save = deferred();
      const user = setupUser();
      render(<Harness root={{ valueChangeAction: () => save.promise }} errors={errors} />);
      await typeText(user, "fr");
      await user.click(option("fr"));
      expectPending(chip("fr"));
      expectPending(option("fr"));
      expectPending(input());
      expectPending(chipsEl());
      expect(input().value).toBe("");
      await typeText(user, "ja");
      await act(async () => save.reject(new Error("nope")));
      await flushTasks(2);
      expectReported(errors, expect.objectContaining({ message: "nope" }));
      expect(chipTexts()).toEqual([]);
      expectNotPending(input());
      // What the user typed meanwhile stays.
      expect(input().value).toBe("ja");
    });

    it("the text typed after a pick survives the pick's rejection", async () => {
      const errors = errorProbe();
      const first = deferred();
      const second = deferred();
      const saves = [first, second];
      const user = setupUser();
      render(
        <Harness root={{ valueChangeAction: () => saves.shift()!.promise }} errors={errors} />,
      );
      await typeText(user, "fr");
      await user.click(option("fr"));
      await user.click(option("jp"));
      await typeText(user, "ge");
      await act(async () => first.reject(new Error("superseded")));
      await act(async () => second.resolve());
      expectReported(errors, expect.objectContaining({ message: "superseded" }));
      // Walkthrough 2: only the resolved change is kept.
      expect(chipTexts()).toEqual(["Japan"]);
      expect(input().value).toBe("ge");
    });

    it("Alt+ArrowUp closes without picking", async () => {
      const action = vi.fn<Action>();
      const user = setupUser();
      render(<Harness root={{ valueChangeAction: action }} />);
      await typeText(user, "j");
      await user.keyboard("{ArrowDown}{Alt>}{ArrowUp}{/Alt}");
      await flushTasks(2);
      expect(action).not.toHaveBeenCalled();
      expect(isOpen()).toBe(false);
    });

    it("Clear removes every value in one change and empties the text", async () => {
      const notify = stubAriaNotify();
      const action = vi.fn<Action>();
      const user = setupUser();
      render(<Harness root={{ defaultValue: ["jp", "fr"], valueChangeAction: action }} />);
      await typeText(user, "ge");
      await user.click(screen.getByTestId("clear"));
      expect(action).toHaveBeenCalledExactlyOnceWith(
        [],
        expect.objectContaining({ added: [], removed: ["jp", "fr"], reason: "activate" }),
      );
      expect(input().value).toBe("");
      expect(document.activeElement).toBe(input());
      expect(notify).toHaveBeenCalledWith(input(), "jp, fr removed");
      notify.mockClear();
      await user.click(screen.getByTestId("clear"));
      expect(action).toHaveBeenCalledTimes(1);
      expect(notify).not.toHaveBeenCalledWith(input(), expect.anything());
    });
  });

  describe("Backspace and the removal announcement (15.6, 15.7)", () => {
    it("removes the last chip in the empty input and announces it; not while text is typed, not on repeat", async () => {
      const notify = stubAriaNotify();
      const action = vi.fn<Action>();
      const user = setupUser();
      render(<Harness root={{ defaultValue: ["jp"], valueChangeAction: action }} />);
      await user.click(screen.getByTestId("trigger"));
      await flushTasks(2);
      await user.click(option("fr"));
      expect(chipTexts()).toEqual(["Japan", "France"]);
      await user.keyboard("x{Backspace}");
      expect(action).toHaveBeenCalledTimes(1);
      await user.keyboard("{Backspace}");
      expect(action).toHaveBeenCalledTimes(2);
      const [next, details] = action.mock.calls[1]!;
      expect(next).toEqual(["jp"]);
      expect(details).toMatchObject({ reason: "activate", added: [], removed: ["fr"] });
      expect(details.event?.type).toBe("keydown");
      expect(chipTexts()).toEqual(["Japan"]);
      expect(notify).toHaveBeenCalledWith(input(), "France removed");
      // A held key does not go on to eat chips.
      fireEvent.keyDown(input(), { key: "Backspace", repeat: true });
      expect(action).toHaveBeenCalledTimes(2);
    });

    it("announceRemoved overrides the message and gets the state after the removal; null announces nothing", async () => {
      const notify = stubAriaNotify();
      const announceRemoved = vi.fn(
        (labels: readonly string[], state: ComboboxMultipleRootState) =>
          `${labels.join("+")} gone, ${state.value.join("+")} left`,
      );
      const user = setupUser();
      const { unmount } = render(
        <Harness root={{ defaultValue: ["jp", "fr"], announceRemoved }} />,
      );
      await user.click(input());
      await user.keyboard("{Backspace}");
      expect(notify).toHaveBeenLastCalledWith(input(), "fr gone, jp left");
      unmount();
      notify.mockClear();
      render(<Harness root={{ defaultValue: ["jp"], announceRemoved: () => null }} />);
      await user.click(input());
      await user.keyboard("{Backspace}");
      expect(notify).not.toHaveBeenCalled();
    });

    it("the label is the Chip's `label` prop, else the cache, else the chip's text", async () => {
      const notify = stubAriaNotify();
      const user = setupUser();
      render(
        <Harness
          root={{ defaultValue: ["jp", "fr", "xx"] }}
          chip={(v) => (
            <Combobox.Chip key={v} value={v} label={v === "jp" ? "Nippon" : undefined}>
              {v === "xx" ? "Atlantis" : `chip ${v}`}
            </Combobox.Chip>
          )}
        />,
      );
      await typeText(user, "fr");
      await user.keyboard("{Escape}");
      // France was learnt from its Option.
      await user.clear(input());
      notify.mockClear();
      await user.keyboard("{Backspace}");
      expect(notify).toHaveBeenLastCalledWith(input(), "Atlantis removed");
      await user.keyboard("{Backspace}");
      expect(notify).toHaveBeenLastCalledWith(input(), "France removed");
      await user.keyboard("{Backspace}");
      expect(notify).toHaveBeenLastCalledWith(input(), "Nippon removed");
    });

    it("a removed chip disappears at once and comes back on rejection, in its old place", async () => {
      const reportError = vi.fn();
      vi.stubGlobal("reportError", reportError);
      silenceErrors();
      const errors = errorProbe();
      const save = deferred();
      const user = setupUser();
      render(
        <Harness
          root={{ defaultValue: ["jp", "fr", "de"], valueChangeAction: () => save.promise }}
          errors={errors}
        />,
      );
      await user.click(screen.getByTestId("remove-fr"));
      expect(chipTexts()).toEqual(["jp", "de"]);
      expectPending(input());
      expectPending(chipsEl());
      expectNotPending(chip("jp"));
      await act(async () => save.reject(new Error("no")));
      expectReported(errors, expect.objectContaining({ message: "no" }));
      vi.unstubAllGlobals();
    });

    it("a removal rolled back by a superseded rejection brings the chip back without focus", async () => {
      const reportError = vi.fn();
      vi.stubGlobal("reportError", reportError);
      const first = deferred();
      const second = deferred();
      const saves = [first, second];
      const user = setupUser();
      render(
        <Harness
          root={{
            defaultValue: ["jp", "fr", "de"],
            valueChangeAction: () => saves.shift()!.promise,
          }}
        />,
      );
      await user.click(screen.getByTestId("remove-fr"));
      await user.click(screen.getByTestId("remove-de"));
      expect(chipTexts()).toEqual(["jp"]);
      expect(document.activeElement).toBe(input());
      await act(async () => first.reject(new Error("superseded")));
      await act(async () => second.resolve());
      expect(chipTexts()).toEqual(["jp", "fr"]);
      expect(document.activeElement).toBe(input());
      vi.unstubAllGlobals();
    });

    it("the option of a value being removed shows data-pending", async () => {
      const save = deferred();
      const user = setupUser();
      render(<Harness root={{ defaultValue: ["jp"], valueChangeAction: () => save.promise }} />);
      await typeText(user, "j");
      await user.click(option("jp"));
      expect(option("jp")).toHaveAttribute("aria-selected", "false");
      expectPending(option("jp"));
      expectNotPending(option("jm"));
      await act(async () => save.resolve());
      expectNotPending(option("jp"));
    });
  });

  describe("chip focus and keys (15.6)", () => {
    it("the inline-start arrow at the caret's start moves focus to the last chip and closes the listbox; text is kept", async () => {
      const onFact = vi.fn();
      const user = setupUser();
      render(
        <Harness
          root={{ defaultValue: ["jp", "fr"], openChangeAction: byKind(undefined, onFact) }}
        />,
      );
      await typeText(user, "j");
      expect(isOpen()).toBe(true);
      // The caret is after "j": the arrow moves it.
      await user.keyboard("{ArrowLeft}");
      expect(document.activeElement).toBe(input());
      await user.keyboard("{ArrowLeft}");
      await flushTasks(2);
      expect(document.activeElement).toBe(chip("fr"));
      expect(isOpen()).toBe(false);
      expect(onFact).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({ reason: "dismiss" }),
      );
      expect(input().value).toBe("j");
    });

    it("previous / next arrows, Home / End, Escape and the next arrow off the last chip", async () => {
      const user = setupUser();
      render(<Harness root={{ defaultValue: ["jp", "fr", "de"] }} />);
      await user.click(input());
      await user.keyboard("{ArrowLeft}");
      expect(document.activeElement).toBe(chip("de"));
      await user.keyboard("{ArrowLeft}");
      expect(document.activeElement).toBe(chip("fr"));
      await user.keyboard("{Home}");
      expect(document.activeElement).toBe(chip("jp"));
      await user.keyboard("{ArrowLeft}");
      expect(document.activeElement).toBe(chip("jp"));
      await user.keyboard("{End}");
      expect(document.activeElement).toBe(chip("de"));
      await user.keyboard("{ArrowRight}");
      expect(document.activeElement).toBe(input());
      await user.keyboard("{ArrowLeft}{Escape}");
      expect(document.activeElement).toBe(input());
    });

    it("follows the inline direction under dir=rtl", async () => {
      const user = setupUser();
      render(
        <div dir="rtl" style={{ direction: "rtl" }}>
          <Harness root={{ defaultValue: ["jp", "fr"] }} />
        </div>,
      );
      await user.click(input());
      await user.keyboard("{ArrowLeft}");
      expect(document.activeElement).toBe(input());
      await user.keyboard("{ArrowRight}");
      expect(document.activeElement).toBe(chip("fr"));
      await user.keyboard("{ArrowRight}");
      expect(document.activeElement).toBe(chip("jp"));
      await user.keyboard("{ArrowLeft}");
      expect(document.activeElement).toBe(chip("fr"));
    });

    it("Backspace and Delete remove the focused chip after moving focus: next, else previous, else the Input", async () => {
      const notify = stubAriaNotify();
      const action = vi.fn<Action>();
      const user = setupUser();
      render(<Harness root={{ defaultValue: ["jp", "fr", "de"], valueChangeAction: action }} />);
      await user.click(input());
      await user.keyboard("{ArrowLeft}{ArrowLeft}");
      expect(document.activeElement).toBe(chip("fr"));
      await user.keyboard("{Delete}");
      expect(action).toHaveBeenLastCalledWith(
        ["jp", "de"],
        expect.objectContaining({ removed: ["fr"] }),
      );
      expect(action.mock.calls[0]![1].event?.type).toBe("keydown");
      expect(document.activeElement).toBe(chip("de"));
      expect(notify).toHaveBeenLastCalledWith(input(), "fr removed");
      await user.keyboard("{Backspace}");
      expect(document.activeElement).toBe(chip("jp"));
      await user.keyboard("{Backspace}");
      expect(document.activeElement).toBe(input());
      expect(chipTexts()).toEqual([]);
    });

    it("a printable key focuses the Input in the keydown; Enter and Space do nothing", async () => {
      const action = vi.fn<Action>();
      const user = setupUser();
      render(<Harness root={{ defaultValue: ["jp"], valueChangeAction: action }} />);
      await user.click(input());
      await user.keyboard("{ArrowLeft}");
      await user.keyboard("{Enter}");
      await user.keyboard(" ");
      expect(document.activeElement).toBe(chip("jp"));
      expect(action).not.toHaveBeenCalled();
      // user-event types into the element focused when the key goes down: the Input.
      await user.keyboard("g");
      await flushTasks(2);
      expect(document.activeElement).toBe(input());
      expect(input().value).toBe("g");
      expect(isOpen()).toBe(true);
    });

    it("focus leaving a chip for outside the combobox is focus leaving: the text is dropped", async () => {
      const text = vi.fn();
      const user = setupUser();
      render(<Harness root={{ defaultValue: ["jp"], onInputValueChange: text }} />);
      await typeText(user, "zz");
      await user.keyboard("{Home}{ArrowLeft}");
      expect(document.activeElement).toBe(chip("jp"));
      expect(input().value).toBe("zz");
      act(() => screen.getByTestId("next").focus());
      await flushTasks(2);
      expect(input().value).toBe("");
      expect(text).toHaveBeenLastCalledWith("", expect.objectContaining({ reason: "dismiss" }));
    });

    it("a press in Chips does not take focus; its click focuses the Input; ChipRemove removes and announces", async () => {
      const notify = stubAriaNotify();
      const action = vi.fn<Action>();
      const user = setupUser();
      render(<Harness root={{ defaultValue: ["jp", "fr"], valueChangeAction: action }} />);
      expect(fireEvent.pointerDown(chip("jp"))).toBe(false);
      expect(fireEvent.mouseDown(chip("jp"))).toBe(false);
      expect(fireEvent.mouseDown(screen.getByTestId("remove-jp"))).toBe(false);
      await user.click(chip("jp"));
      expect(document.activeElement).toBe(input());
      act(() => screen.getByTestId("elsewhere").focus());
      await user.click(screen.getByTestId("remove-jp"));
      expect(action).toHaveBeenCalledExactlyOnceWith(
        ["fr"],
        expect.objectContaining({ reason: "activate", added: [], removed: ["jp"] }),
      );
      expect(action.mock.calls[0]![1].event?.type).toBe("click");
      expect(document.activeElement).toBe(input());
      expect(notify).toHaveBeenLastCalledWith(input(), "jp removed");
    });

    it("chips do nothing while disabled; ChipRemove is natively disabled", async () => {
      const action = vi.fn<Action>();
      const user = setupUser();
      render(
        <Harness root={{ defaultValue: ["jp"], valueChangeAction: action, disabled: true }} />,
      );
      expect(screen.getByTestId("remove-jp")).toBeDisabled();
      expect(chipsEl()).toHaveAttribute("data-disabled", "");
      expect(chip("jp")).toHaveAttribute("data-disabled", "");
      act(() => chip("jp").focus());
      await user.keyboard("{Delete}");
      expect(action).not.toHaveBeenCalled();
      expect(hiddenValues()).toEqual([]);
    });
  });

  describe("free text and focus leaving (15.9)", () => {
    it("without allowCustomValue: focus leaving clears the text; Enter while closed clears it and is not prevented", async () => {
      const action = vi.fn<Action>();
      const user = setupUser();
      render(<Harness root={{ valueChangeAction: action }} />);
      await typeText(user, "zz");
      await user.keyboard("{Escape}");
      act(() => popup().hidePopover());
      const enter = fireEvent.keyDown(input(), { key: "Enter" });
      expect(enter).toBe(true);
      expect(input().value).toBe("");
      await typeText(user, "yy");
      act(() => screen.getByTestId("next").focus());
      await flushTasks(2);
      expect(input().value).toBe("");
      expect(action).not.toHaveBeenCalled();
    });

    it("with allowCustomValue: Enter adds the text (prevented, open or closed); a duplicate adds nothing; leaving adds it", async () => {
      const action = vi.fn<Action>();
      const user = setupUser();
      render(<Harness root={{ allowCustomValue: true, valueChangeAction: action }} />);
      await typeText(user, "Narnia");
      expect(isOpen()).toBe(true);
      expect(fireEvent.keyDown(input(), { key: "Enter" })).toBe(false);
      await flushTasks(2);
      expect(action).toHaveBeenLastCalledWith(
        ["Narnia"],
        expect.objectContaining({ added: ["Narnia"], removed: [], custom: true }),
      );
      expect(input().value).toBe("");
      expect(isOpen()).toBe(true);
      expect(chipTexts()).toEqual(["Narnia"]);
      act(() => popup().hidePopover());
      await flushTasks(2);
      await user.keyboard("Narnia");
      act(() => popup().hidePopover());
      await flushTasks(2);
      expect(fireEvent.keyDown(input(), { key: "Enter" })).toBe(false);
      await flushTasks(2);
      expect(action).toHaveBeenCalledTimes(1);
      expect(input().value).toBe("");
      await user.keyboard("Oz");
      act(() => screen.getByTestId("next").focus());
      await flushTasks(2);
      expect(action).toHaveBeenLastCalledWith(
        ["Narnia", "Oz"],
        expect.objectContaining({ added: ["Oz"], custom: true }),
      );
      expect(action.mock.calls.at(-1)![1].event?.type).toBe("focusout");
      expect(input().value).toBe("");
    });

    it("Enter with an empty text while closed is the form's (not prevented, nothing dispatched)", async () => {
      const action = vi.fn<Action>();
      render(<Harness root={{ allowCustomValue: true, valueChangeAction: action }} />);
      act(() => input().focus());
      expect(fireEvent.keyDown(input(), { key: "Enter" })).toBe(true);
      expect(action).not.toHaveBeenCalled();
    });
  });

  describe("form, required, reset (15.8)", () => {
    it("required renders native required only while the selection is empty, aria-required always", async () => {
      const save = deferred();
      const user = setupUser();
      render(
        <Harness
          required
          root={{ name: "countries", defaultValue: ["jp"], valueChangeAction: () => save.promise }}
        />,
      );
      expect(input().required).toBe(false);
      expect(input()).toHaveAttribute("aria-required", "true");
      expect(input().validity.valueMissing).toBe(false);
      await user.click(screen.getByTestId("remove-jp"));
      // Optimistic: required at once, while the removal is pending.
      expect(input().required).toBe(true);
      expect(input().validity.valueMissing).toBe(true);
      expect(formValues()).toEqual([]);
      await act(async () => save.resolve());
      expect(input().required).toBe(true);
    });

    it("form reset dispatches the reset target whole, with the diff", async () => {
      const action = vi.fn<Action>();
      const user = setupUser();
      render(
        <Harness root={{ name: "countries", defaultValue: ["jp"], valueChangeAction: action }} />,
      );
      await typeText(user, "fr");
      await user.click(option("fr"));
      await user.click(screen.getByTestId("remove-jp"));
      await typeText(user, "ge");
      expect(formValues()).toEqual(["fr"]);
      action.mockClear();
      await act(async () => (screen.getByTestId("form") as HTMLFormElement).reset());
      await flushTasks(1);
      expect(action).toHaveBeenCalledExactlyOnceWith(
        ["jp"],
        expect.objectContaining({ reason: "platform", added: ["jp"], removed: ["fr"] }),
      );
      expect(action.mock.calls[0]![1].event?.type).toBe("reset");
      expect(formValues()).toEqual(["jp"]);
      expect(input().value).toBe("");
    });

    it("walkthrough 7: a reset during a save ends on the reset target", async () => {
      const save = deferred();
      const actions: [string[], ComboboxMultipleValueChangeDetails][] = [];
      const user = setupUser();
      render(
        <Harness
          root={{
            name: "countries",
            defaultValue: ["jp"],
            valueChangeAction: (next, details) => {
              actions.push([next, details]);
              return details.reason === "platform" ? undefined : save.promise;
            },
          }}
        />,
      );
      await typeText(user, "fr");
      await user.click(option("fr"));
      await act(async () => (screen.getByTestId("form") as HTMLFormElement).reset());
      await flushTasks(1);
      expect(formValues()).toEqual(["jp"]);
      await act(async () => save.resolve());
      expect(actions).toHaveLength(2);
      expect(actions[1]![1]).toMatchObject({ reason: "platform", removed: ["fr"] });
      expect(formValues()).toEqual(["jp"]);
      expect(chipTexts()).toEqual(["Japan"]);
    });

    it("inside a Field: validate reads the first value; required follows the selection", async () => {
      const validate = vi.fn(() => null);
      const user = setupUser();
      render(
        <form>
          <Field.Root name="countries" validate={validate} required>
            <Field.Label>Countries</Field.Label>
            <Combobox.Root selectionMode="multiple" defaultValue={["fr", "jp"]}>
              <Combobox.Input data-testid="input" />
              <Combobox.Popup>
                <Combobox.List>{({ query }) => <Options query={query} />}</Combobox.List>
              </Combobox.Popup>
            </Combobox.Root>
          </Field.Root>
        </form>,
      );
      expect(input().required).toBe(false);
      expect(input()).toHaveAttribute("aria-required", "true");
      await typeText(user, "ger");
      await user.click(option("de"));
      await flushTasks(1);
      expect(validate).toHaveBeenLastCalledWith("fr", expect.any(FormData));
    });

    it("a removal the parent does not adopt rolls back: the chip returns and `required` leaves", async () => {
      const save = deferred();
      const user = setupUser();
      render(
        <Harness
          required
          root={{ name: "countries", value: ["jp"], valueChangeAction: () => save.promise }}
        />,
      );
      await user.click(screen.getByTestId("remove-jp"));
      expect(input().required).toBe(true);
      await act(async () => save.resolve());
      expect(chipTexts()).toEqual(["jp"]);
      expect(input().required).toBe(false);
      expect(formValues()).toEqual(["jp"]);
    });

    it("server HTML: the default chips and hidden inputs; `required` exactly when the default is empty", () => {
      const html = (defaultValue: string[]) =>
        renderToString(<Harness required root={{ name: "countries", defaultValue }} />);
      const full = html(["jp", "fr"]);
      expect(full).toContain('<input type="hidden" name="countries" value="jp"/>');
      expect(full).toContain('<input type="hidden" name="countries" value="fr"/>');
      expect(full).toContain('role="listitem"');
      expect(full).toContain('aria-required="true"');
      expect(full).not.toMatch(/<input[^>]*role="combobox"[^>]*required=""/);
      const empty = html([]);
      expect(empty).toMatch(
        /<input[^>]*required=""[^>]*role="combobox"|<input[^>]*role="combobox"[^>]*required=""/,
      );
      expect(empty).not.toContain('name="countries"');
    });
  });

  describe("controlled (15.4)", () => {
    it("an update-on-success parent applies the diff as a functional update", async () => {
      function Parent() {
        const [tags, setTags] = useState<string[]>(["jp"]);
        return (
          <>
            <output data-testid="tags">{tags.join(",")}</output>
            <Harness
              root={{
                value: tags,
                valueChangeAction: async (_next, { added, removed }) => {
                  await Promise.resolve();
                  startTransition(() =>
                    setTags((prev) => [
                      ...prev.filter((t) => !removed.includes(t)),
                      ...added.filter((t) => !prev.includes(t)),
                    ]),
                  );
                },
              }}
            />
          </>
        );
      }
      const user = setupUser();
      render(<Parent />);
      await typeText(user, "fr");
      await user.click(option("fr"));
      await flushTasks(2);
      expect(screen.getByTestId("tags")).toHaveTextContent("jp,fr");
      expect(chipTexts()).toEqual(["Japan", "France"]);
    });

    // 15.1: a value that joins from outside (the parent, while the listbox is closed and no
    // Option is mounted) takes the label cache's entry from an earlier open.
    it("a value set by the parent shows the label an Option showed before", async () => {
      const user = setupUser();
      const ui = (value: string[]) => <Harness root={{ value, valueChangeAction: () => {} }} />;
      const { rerender } = render(ui(["jp"]));
      await user.click(screen.getByTestId("trigger"));
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      act(() => popup().hidePopover());
      await flushTasks(2);
      expect(screen.queryByTestId("opt-fr")).toBeNull();
      rerender(ui(["jp", "fr"]));
      expect(chipTexts()).toEqual(["Japan", "France"]);
    });
  });

  describe("states", () => {
    it("Chip and ChipRemove state; the Root's state has the list", async () => {
      const save = deferred();
      const chipStates: ComboboxChipState[] = [];
      const rootStates: ComboboxMultipleRootState[] = [];
      const user = setupUser();
      render(
        <Combobox.Root
          selectionMode="multiple"
          defaultValue={["jp"]}
          valueChangeAction={() => save.promise}
        >
          {(state) => {
            rootStates.push(state);
            return (
              <>
                <Combobox.Label>Countries</Combobox.Label>
                <Combobox.Chips>
                  {({ value }) =>
                    value.map((v) => (
                      <Combobox.Chip key={v} value={v}>
                        {(s) => {
                          chipStates.push(s);
                          return (
                            <Combobox.ChipRemove
                              aria-label="Remove"
                              data-testid={`remove-${v}`}
                              className={(r) => `r-${r.value}-${String(r.pending)}`}
                            />
                          );
                        }}
                      </Combobox.Chip>
                    ))
                  }
                </Combobox.Chips>
                <Combobox.Input data-testid="input" />
                <Combobox.Popup>
                  <Combobox.List>{({ query }) => <Options query={query} />}</Combobox.List>
                </Combobox.Popup>
              </>
            );
          }}
        </Combobox.Root>,
      );
      await typeText(user, "fr");
      await user.click(option("fr"));
      expect(rootStates.at(-1)!.value).toEqual(["jp", "fr"]);
      expect(rootStates.at(-1)!.pending).toBe(true);
      expect(chipStates.filter((s) => s.value === "fr").at(-1)).toEqual({
        value: "fr",
        label: "France",
        pending: true,
        disabled: false,
        readOnly: false,
      });
      expect(screen.getByTestId("remove-fr")).toHaveClass("r-fr-true");
      expect(screen.getByTestId("remove-jp")).toHaveClass("r-jp-false");
      await act(async () => save.resolve());
      expect(screen.getByTestId("remove-fr")).toHaveClass("r-fr-false");
    });
  });

  describe("review fixes (#164 review)", () => {
    it("M1: the announcement's text fallback skips ChipRemove and aria-hidden content", async () => {
      const notify = stubAriaNotify();
      const user = setupUser();
      render(
        <Harness
          root={{ defaultValue: ["TypeScript"] }}
          chip={(v) => (
            <Combobox.Chip key={v} value={v} data-testid={`chip-${v}`}>
              <span aria-hidden="true">#</span>
              {v}
              <Combobox.ChipRemove aria-label={`Remove ${v}`}>
                <span aria-hidden>×</span>
              </Combobox.ChipRemove>
              <Combobox.ChipRemove aria-label={`Remove ${v} too`}>x</Combobox.ChipRemove>
            </Combobox.Chip>
          )}
        />,
      );
      await user.click(input());
      await user.keyboard("{Backspace}");
      expect(notify).toHaveBeenCalledWith(input(), "TypeScript removed");
    });

    it("M2: a focused chip unmounted by a rollback passes focus to the next chip", async () => {
      const reportError = vi.fn();
      vi.stubGlobal("reportError", reportError);
      const first = deferred();
      const second = deferred();
      const saves = [first, second];
      const user = setupUser();
      render(
        <Harness
          root={{ defaultValue: ["xx"], valueChangeAction: () => saves.shift()!.promise }}
        />,
      );
      await typeText(user, "fr");
      await user.click(option("fr"));
      await typeText(user, "ger");
      await user.click(option("de"));
      await user.keyboard("{ArrowLeft}{ArrowLeft}");
      expect(document.activeElement).toBe(chip("fr"));
      await act(async () => first.reject(new Error("superseded")));
      await act(async () => second.resolve());
      expect(screen.queryByTestId("chip-fr")).toBeNull();
      expect(document.activeElement).toBe(chip("de"));
      vi.unstubAllGlobals();
    });

    it("F1: a chip re-registering in a commit without the Root leaves no record for a later one", async () => {
      const setLabels: ((label: string) => void)[] = [];
      function OwnLabelChip({ value }: { value: string }) {
        const [label, setLabel] = useState(value);
        setLabels.push(setLabel);
        return (
          <Combobox.Chip value={value} label={label} data-testid={`chip-${value}`}>
            {value}
          </Combobox.Chip>
        );
      }
      const ui = (value: string[]) => (
        <Harness
          root={{ value, valueChangeAction: () => {} }}
          chip={(v) => <OwnLabelChip key={v} value={v} />}
        />
      );
      const { rerender } = render(ui(["jp", "fr"]));
      const user = setupUser();
      await user.click(input());
      await user.keyboard("{ArrowLeft}");
      expect(document.activeElement).toBe(chip("fr"));
      // The chip's own state changes its `label`: a commit the Root is not part of; the chip's
      // registration is cleaned up (and redone) while it has focus.
      await act(async () => setLabels.at(-1)!("France"));
      expect(document.activeElement).toBe(chip("fr"));
      act(() => (document.activeElement as HTMLElement).blur());
      expect(document.activeElement).toBe(document.body);
      rerender(ui(["jp"]));
      // Focus was not on the chip when it went: nothing pulls it back into the combobox.
      expect(document.activeElement).toBe(document.body);
    });

    it("M2: a controlled parent dropping the focused chip: the previous chip, then the Input", async () => {
      const ui = (value: string[]) => <Harness root={{ value, valueChangeAction: () => {} }} />;
      const { rerender } = render(ui(["jp", "fr"]));
      const user = setupUser();
      await user.click(input());
      await user.keyboard("{ArrowLeft}");
      expect(document.activeElement).toBe(chip("fr"));
      rerender(ui(["jp"]));
      expect(document.activeElement).toBe(chip("jp"));
      rerender(ui([]));
      expect(document.activeElement).toBe(input());
      // A chip that only re-renders keeps focus.
      rerender(ui(["jp"]));
      await user.keyboard("{ArrowLeft}");
      expect(document.activeElement).toBe(chip("jp"));
      rerender(ui(["jp"]));
      expect(document.activeElement).toBe(chip("jp"));
    });

    it("m1 (autoHighlight={false}): Enter with text while an open is on its way is prevented and keeps the text; after Escape the closed rule holds", async () => {
      const open = deferred();
      const action = vi.fn<Action>();
      const user = setupUser();
      render(
        <Harness
          root={{
            autoHighlight: false,
            openChangeAction: () => open.promise,
            valueChangeAction: action,
          }}
        />,
      );
      await typeText(user, "ja");
      expect(isOpen()).toBe(false);
      expect(fireEvent.keyDown(input(), { key: "Enter" })).toBe(false);
      expect(input().value).toBe("ja");
      await act(async () => open.resolve());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      // Escape-then-Enter: the platform hid the listbox, its `toggle` fact is still queued.
      popup().hidePopover();
      expect(fireEvent.keyDown(input(), { key: "Enter" })).toBe(true);
      await flushTasks(2);
      expect(input().value).toBe("");
      expect(action).not.toHaveBeenCalled();
    });

    it("m2: a chip focused while an open is on its way cancels it: a request ('activate'), no fact", async () => {
      const opens: ReturnType<typeof deferred<void>>[] = [];
      const openAction = vi.fn((_next: boolean, _details: ComboboxOpenChangeDetails) => {
        const d = deferred();
        opens.push(d);
        return d.promise;
      });
      const onFact = vi.fn();
      const user = setupUser();
      render(
        <Harness root={{ defaultValue: ["jp"], openChangeAction: byKind(openAction, onFact) }} />,
      );
      await typeText(user, "j");
      await user.keyboard("{Home}{ArrowLeft}");
      expect(document.activeElement).toBe(chip("jp"));
      expect(onFact).not.toHaveBeenCalled();
      await act(async () => opens[0]!.resolve());
      await flushTasks(2);
      expect(openAction.mock.calls.map(([next, d]) => [next, d.reason])).toEqual([
        [true, "activate"],
        [false, "activate"],
      ]);
      expect(openAction.mock.calls[1]![1].event?.type).toBe("focusin");
      expect(onFact).not.toHaveBeenCalled();
      await act(async () => opens[1]!.resolve());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
    });

    it("m3: AltGr characters, IME starts and astral characters hand over to the Input; Ctrl+letter does not", async () => {
      const user = setupUser();
      render(<Harness root={{ defaultValue: ["jp"] }} />);
      const focusChip = async () => {
        await user.click(input());
        await user.keyboard("{ArrowLeft}");
        expect(document.activeElement).toBe(chip("jp"));
      };
      await focusChip();
      fireEvent.keyDown(chip("jp"), { key: "a", ctrlKey: true });
      expect(document.activeElement).toBe(chip("jp"));
      fireEvent.keyDown(chip("jp"), {
        key: "@",
        ctrlKey: true,
        altKey: true,
        modifierAltGraph: true,
      } as KeyboardEventInit);
      expect(document.activeElement).toBe(input());
      await focusChip();
      fireEvent.keyDown(chip("jp"), { key: "Process", keyCode: 229 });
      expect(document.activeElement).toBe(input());
      await focusChip();
      fireEvent.keyDown(chip("jp"), { key: "😀" });
      expect(document.activeElement).toBe(input());
    });

    it("n1: an empty Chips carries no name, the consumer's aria-label included", () => {
      const ui = (value: string[]) => (
        <Combobox.Root selectionMode="multiple" value={value} valueChangeAction={() => {}}>
          <Combobox.Chips data-testid="chips" aria-label="Selected">
            {({ value: v }) => v.map((x) => <Combobox.Chip key={x} value={x} />)}
          </Combobox.Chips>
          <Combobox.Input aria-label="Countries" />
        </Combobox.Root>
      );
      const { rerender } = render(ui([]));
      expect(chipsEl()).not.toHaveAttribute("aria-label");
      expect(chipsEl()).not.toHaveAttribute("role");
      rerender(ui(["jp"]));
      expect(chipsEl()).toHaveAttribute("aria-label", "Selected");
      expect(chipsEl()).toHaveAttribute("role", "list");
    });

    it("n4: a reset equal to the intended value is dispatched while changes are in flight (#151)", async () => {
      const reportError = vi.fn();
      vi.stubGlobal("reportError", reportError);
      const add = deferred();
      const remove = deferred();
      const actions: ComboboxMultipleValueChangeDetails[] = [];
      const user = setupUser();
      render(
        <Harness
          root={{
            name: "countries",
            defaultValue: ["jp"],
            valueChangeAction: (_next, details) => {
              actions.push(details);
              if (details.reason === "platform") return undefined;
              return details.added.length > 0 ? add.promise : remove.promise;
            },
          }}
        />,
      );
      await typeText(user, "fr");
      await user.click(option("fr"));
      await user.click(option("fr"));
      expect(formValues()).toEqual(["jp"]);
      await act(async () => (screen.getByTestId("form") as HTMLFormElement).reset());
      await flushTasks(1);
      expect(actions.map((d) => d.reason)).toEqual(["activate"]);
      await act(async () => add.resolve());
      await act(async () => remove.reject(new Error("not removed")));
      expect(actions.map((d) => d.reason)).toEqual(["activate", "activate", "platform"]);
      expect(actions[2]).toMatchObject({ added: [], removed: [] });
      expect(formValues()).toEqual(["jp"]);
      expect(chipTexts()).toEqual(["Japan"]);
      vi.unstubAllGlobals();
    });
  });

  describe("dev warnings (15.2)", () => {
    it("Chips, Chip and ChipRemove under a single Root warn; ChipRemove outside a Chip throws", () => {
      const error = silenceErrors();
      render(
        <Combobox.Root>
          <Combobox.Chips data-testid="chips">
            <Combobox.Chip value="jp">
              <Combobox.ChipRemove aria-label="Remove" />
            </Combobox.Chip>
          </Combobox.Chips>
          <Combobox.Input aria-label="x" />
        </Combobox.Root>,
      );
      const messages = error.mock.calls.map((c) => String(c[0]));
      expect(messages.some((m) => m.startsWith("Combobox.Chips: rendered under"))).toBe(true);
      expect(messages.some((m) => m.startsWith("Combobox.Chip: rendered under"))).toBe(true);
      expect(messages.some((m) => m.startsWith("Combobox.ChipRemove: rendered under"))).toBe(true);
      expect(chipsEl()).not.toHaveAttribute("role");
      expect(() =>
        render(
          <Combobox.Root selectionMode="multiple">
            <Combobox.ChipRemove aria-label="Remove" />
          </Combobox.Root>,
        ),
      ).toThrow("Combobox.ChipRemove must be rendered inside a Combobox.Chip.");
    });

    it("a Chip whose value is not selected warns; switching `selectionMode` after mount warns and is ignored", () => {
      const error = silenceErrors();
      const ui = (multiple: boolean) => (
        <Combobox.Root
          selectionMode={(multiple ? "multiple" : "single") as "multiple"}
          defaultValue={["jp"]}
        >
          <Combobox.Chips data-testid="chips">
            <Combobox.Chip value="xx" />
          </Combobox.Chips>
          <Combobox.Input aria-label="x" data-testid="input" />
        </Combobox.Root>
      );
      const { rerender } = render(ui(true));
      expect(
        error.mock.calls.some((c) => String(c[0]).startsWith("Combobox.Chip: its value")),
      ).toBe(true);
      rerender(ui(false));
      expect(
        error.mock.calls.some((c) =>
          String(c[0]).startsWith("Combobox.Root: `selectionMode` changed after mount"),
        ),
      ).toBe(true);
      expect(input()).not.toHaveAttribute("data-empty");
    });

    it("does not warn in normal use, nor for a value without defaultInputValue", async () => {
      const error = silenceErrors();
      const user = setupUser();
      render(<Harness root={{ defaultValue: ["jp"], name: "countries" }} />);
      await typeText(user, "fr");
      await user.click(option("fr"));
      expect(error).not.toHaveBeenCalled();
    });
  });
});

// #239 (design 2.3, 15.1): with `multiple` the text is a search, never a chip's name; a chip's
// label is the last text an Option showed for its value.
describe("Combobox multiple: the label cache after a language switch (#239)", () => {
  const CITIES: Record<string, Record<string, string>> = {
    en: { dxb: "Dubai", cai: "Cairo" },
    ar: { dxb: "دبي", cai: "القاهرة" },
  };

  function CityBox({ locale, text }: { locale: string; text?: string }) {
    return (
      <Combobox.Root selectionMode="multiple" defaultValue={["dxb"]} inputValue={text ?? ""}>
        <Combobox.Label>Cities</Combobox.Label>
        <Combobox.Chips>
          {({ value }) =>
            value.map((v) => (
              <Combobox.Chip key={v} value={v} data-testid={`chip-${v}`}>
                {({ label }) => <span>{label ?? v}</span>}
              </Combobox.Chip>
            ))
          }
        </Combobox.Chips>
        <Combobox.Input data-testid="input" />
        <Combobox.Popup data-testid="popup">
          <Combobox.List>
            {() =>
              Object.entries(CITIES[locale]!).map(([v, name]) => (
                <Combobox.Option key={v} value={v} label={name}>
                  {name}
                </Combobox.Option>
              ))
            }
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    );
  }

  async function openList(user: ReturnType<typeof setupUser>) {
    act(() => input().focus());
    await user.keyboard("{ArrowDown}");
    await flushTasks(2);
    expect(isOpen()).toBe(true);
  }

  it("a controlled inputValue change teaches nothing: the chip's label is unchanged", async () => {
    const user = setupUser();
    const { rerender } = render(<CityBox locale="en" />);
    await openList(user);
    act(() => popup().hidePopover());
    await flushTasks(2);
    expect(chip("dxb")).toHaveTextContent("Dubai");
    rerender(<CityBox locale="en" text="دبي" />);
    await flushTasks(2);
    expect(input().value).toBe("دبي");
    expect(chip("dxb")).toHaveTextContent("Dubai");
  });

  it("a mounted Chip re-renders when the Option for its value registers a new label", async () => {
    const user = setupUser();
    const { rerender } = render(<CityBox locale="en" />);
    await openList(user);
    expect(chip("dxb")).toHaveTextContent("Dubai");
    rerender(<CityBox locale="ar" />);
    await flushTasks(2);
    expect(chip("dxb")).toHaveTextContent("دبي");
  });
});

// #280: a "create new" option in `multiple`. The parent answers `new:Zed` with the created id in
// place of it; the text was cleared by the pick and nothing is written back (no rollback of the
// text exists in `multiple`, design 15.3); the chip takes the new Option's label as it mounts.
describe("Combobox multiple: a create-new option answered with another value (#280)", () => {
  function CreateBox({
    texts,
    create,
  }: {
    texts: (next: string, details: { reason: string }) => void;
    create: () => Promise<string>;
  }) {
    const [value, setValue] = useState<string[]>([]);
    const [agents, setAgents] = useState([{ id: "a1", name: "Mango" }]);
    return (
      <>
        <output data-testid="parent-value">{value.join(",")}</output>
        <Combobox.Root
          selectionMode="multiple"
          value={value}
          onInputValueChange={texts}
          valueChangeAction={async (next) => {
            const fresh = next.find((v) => v.startsWith("new:"));
            if (fresh === undefined) {
              startTransition(() => setValue(next));
              return;
            }
            const id = await create();
            startTransition(() => {
              setAgents((list) => [...list, { id, name: fresh.slice(4) }]);
              setValue(next.map((v) => (v === fresh ? id : v)));
            });
          }}
        >
          <Combobox.Label>Agents</Combobox.Label>
          <Combobox.Chips>
            {({ value: vs }) =>
              vs.map((v) => (
                <Combobox.Chip key={v} value={v} data-testid={`chip-${v}`}>
                  {({ label }) => label ?? v}
                </Combobox.Chip>
              ))
            }
          </Combobox.Chips>
          <Combobox.Input data-testid="input" />
          <Combobox.Popup data-testid="popup">
            <Combobox.List>
              {({ query }) => (
                <>
                  {agents
                    .filter((a) => a.name.toLowerCase().includes(query.toLowerCase()))
                    .map((a) => (
                      <Combobox.Option key={a.id} value={a.id} data-testid={`opt-${a.id}`}>
                        {a.name}
                      </Combobox.Option>
                    ))}
                  {query !== "" ? (
                    <Combobox.Option value={`new:${query}`} data-testid="opt-new">
                      {`Create “${query}”`}
                    </Combobox.Option>
                  ) : null}
                </>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Root>
      </>
    );
  }

  it("the created value replaces the pick; no text is written back; the chip shows its name", async () => {
    const texts = vi.fn<(next: string, details: { reason: string }) => void>();
    const created = deferred<string>();
    const user = setupUser();
    render(<CreateBox texts={texts} create={() => created.promise} />);
    await user.click(screen.getByTestId("input"));
    await user.keyboard("Zed");
    await flushTasks(2);
    await user.click(screen.getByTestId("opt-new"));
    expect(screen.getByTestId("chip-new:Zed")).toHaveTextContent("Create “Zed”");
    await act(async () => created.resolve("a2"));
    await flushTasks(3);
    expect(screen.getByTestId("parent-value")).toHaveTextContent("a2");
    expect(screen.getByTestId("chip-a2")).toHaveTextContent("Zed");
    expect((screen.getByTestId("input") as HTMLInputElement).value).toBe("");
    expect(texts.mock.calls.map(([t, d]) => [t, d.reason])).toEqual([
      ["Z", "activate"],
      ["Ze", "activate"],
      ["Zed", "activate"],
      ["", "activate"],
    ]);
  });
});

// Conventions 3.1, design 15.2: `multiple` is the deprecated alias of `selectionMode="multiple"`,
// read once at mount; `selectionMode` wins; any `multiple` prop warns once per Root.
describe("deprecated `multiple` alias", () => {
  const DEPRECATED = 'Combobox.Root: "multiple" is deprecated. Use selectionMode="multiple".';
  const deprecations = (spy: ReturnType<typeof silenceWarnings>) =>
    spy.mock.calls.filter((c) => String(c[0]) === DEPRECATED).length;
  const shape = (value: unknown) => (
    <span data-testid="shape">{Array.isArray(value) ? "list" : "one"}</span>
  );
  const shapeEl = () => screen.getByTestId("shape");

  it("`multiple` alone is multiple mode and warns once per Root", () => {
    const warnings = silenceWarnings();
    const ui = (n: number) => (
      <Combobox.Root multiple defaultValue={["jp", "fr"]} name="c">
        {(state) => (
          <>
            {shape(state.value)}
            <span>{n}</span>
            <Combobox.Input aria-label="Country" />
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Option value="jp">Japan</Combobox.Option>
                <Combobox.Option value="fr">France</Combobox.Option>
              </Combobox.List>
            </Combobox.Popup>
          </>
        )}
      </Combobox.Root>
    );
    const { rerender } = render(ui(1));
    rerender(ui(2));
    expect(shapeEl()).toHaveTextContent("list");
    // One hidden input per value (design 15.8).
    expect(document.querySelectorAll('input[type="hidden"][name="c"]')).toHaveLength(2);
    expect(deprecations(warnings)).toBe(1);
  });

  it("each Root that receives `multiple` warns", () => {
    const warnings = silenceWarnings();
    render(
      <>
        <Combobox.Root multiple>
          <Combobox.Input aria-label="A" />
        </Combobox.Root>
        <Combobox.Root multiple>
          <Combobox.Input aria-label="B" />
        </Combobox.Root>
      </>,
    );
    expect(deprecations(warnings)).toBe(2);
  });

  it("`selectionMode` alone does not warn", () => {
    const warnings = silenceWarnings();
    render(
      <Combobox.Root selectionMode="multiple" defaultValue={["jp"]}>
        {(state) => (
          <>
            {shape(state.value)}
            <Combobox.Input aria-label="Country" />
          </>
        )}
      </Combobox.Root>,
    );
    expect(shapeEl()).toHaveTextContent("list");
    expect(warnings).not.toHaveBeenCalled();
  });

  it('`multiple` with `selectionMode="single"`: `selectionMode` wins (single mode), and it warns', () => {
    const warnings = silenceWarnings();
    render(
      // @ts-expect-error `multiple` contradicts `selectionMode="single"` (design 15.2).
      <Combobox.Root selectionMode="single" multiple defaultValue="jp">
        {(state: { value: unknown }) => (
          <>
            {shape(state.value)}
            <Combobox.Input aria-label="Country" />
          </>
        )}
      </Combobox.Root>,
    );
    expect(shapeEl()).toHaveTextContent("one");
    expect(deprecations(warnings)).toBe(1);
  });

  it("`multiple={false}` is single mode and warns", () => {
    const warnings = silenceWarnings();
    render(
      <Combobox.Root multiple={false} defaultValue="jp">
        {(state) => (
          <>
            {shape(state.value)}
            <Combobox.Input aria-label="Country" />
          </>
        )}
      </Combobox.Root>,
    );
    expect(shapeEl()).toHaveTextContent("one");
    expect(deprecations(warnings)).toBe(1);
  });

  it("changing `multiple` after mount warns as a mode switch and is ignored", () => {
    silenceWarnings();
    const errors = silenceErrors();
    const ui = (multiple: boolean) => (
      <Combobox.Root multiple={multiple as true}>
        {(state) => (
          <>
            {shape(state.value)}
            <Combobox.Input aria-label="Country" />
          </>
        )}
      </Combobox.Root>
    );
    const { rerender } = render(ui(true));
    rerender(ui(false));
    expect(
      errors.mock.calls.some((c) =>
        String(c[0]).startsWith("Combobox.Root: `selectionMode` changed after mount"),
      ),
    ).toBe(true);
    expect(shapeEl()).toHaveTextContent("list");
  });
});
