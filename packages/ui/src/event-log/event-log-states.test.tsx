// The event log of every non-overlay state (#293, conventions 16.5, testing.md 10.1 "Event log"),
// jsdom: one table row per `component` + `state` of the 16.5 table, run through the same checks:
// the entry's exact keys and values, equal to the action's arguments and before the action, with
// and without the action, controlled and uncontrolled; attempts that fail add nothing; disabled
// logs nothing; a form reset is one "platform" entry; the log never holds the change. What a typed
// state withholds is event-log-privacy.test.tsx, so the typed rows run here under `typedValues`.
// event-log-inventory.test.ts fails when a state owner has no row here.
import { act, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  flushTasks,
  setupUser,
  errorProbe,
  ErrorWatch,
  expectReported,
} from "../__tests__/helpers.js";
import { unrelatedAction } from "../__tests__/unrelated-action.js";
import { Button } from "../button/index.js";
import { Combobox } from "../combobox/index.js";
import { Listbox } from "../listbox/index.js";
import { OTPField } from "../otp-field/index.js";
import { Slider } from "../slider/index.js";
import { NumberField } from "../number-field/index.js";
import { FileUpload } from "../file-upload/index.js";
import { TagGroup } from "../tag-group/index.js";
import { TextField } from "../text-field/index.js";
import { toast, Toast } from "../toast/index.js";
import { Toggle } from "../toggle/index.js";
import { EventLogProvider } from "./index.js";
import type { EventLogEntry } from "./index.js";
import { pick, textFile } from "../__tests__/file-upload-helpers.js";
import { runnableStateRows, slide } from "../__tests__/event-log-rows.js";
import type { Props, StateRow } from "../__tests__/event-log-rows.js";

type User = ReturnType<typeof setupUser>;

function setup(row: StateRow, props: Props = {}, extra?: ReactNode) {
  const order: string[] = [];
  const entries: EventLogEntry[] = [];
  const onEvent = (entry: EventLogEntry) => {
    // Overlay rows of the same component (a Combobox's `open`) are the overlay suite's.
    if (entry.component !== row.component || entry.state !== row.state) return;
    order.push("entry");
    entries.push(entry);
  };
  const view = render(
    <EventLogProvider onEvent={onEvent} id="s" typedValues>
      {extra}
      <form data-testid="form">{row.render(props)}</form>
    </EventLogProvider>,
  );
  return { order, entries, view };
}

const expected = (row: StateRow, reason = "activate", values: object = row.entry) => ({
  kind: "request",
  component: row.component,
  state: row.state,
  ...values,
  reason,
  scope: ["s"],
});

async function change(row: StateRow, user: User) {
  await row.open?.(user);
  await row.change(user);
}

describe.each(runnableStateRows)("$label", (row) => {
  it("uncontrolled with no action: one entry with the exact shape, and the change happens", async () => {
    const user = setupUser();
    const { entries } = setup(row, row.initial);
    await change(row, user);
    await flushTasks(2);
    expect(entries).toStrictEqual([expected(row)]);
    // Plain data (16.2 item 1).
    expect(JSON.parse(JSON.stringify(entries[0]))).toStrictEqual(entries[0]);
    expect(row.shown()).toBe(true);
  });

  it("with the action: the entry is logged before the call, with the action's own arguments", async () => {
    const user = setupUser();
    const { order, entries } = setup(row, {
      ...row.initial,
      [row.action]: (next: unknown, details: Record<string, unknown>) => {
        order.push("action");
        const { value, added, removed } = entries[0]!;
        expect(value).toStrictEqual(row.needsTemporal ? String(next) : next);
        expect(added).toStrictEqual(details.added);
        expect(removed).toStrictEqual(details.removed);
        expect(entries[0]!.reason).toBe(details.reason);
      },
    });
    await change(row, user);
    await flushTasks(2);
    expect(order).toEqual(["entry", "action"]);
    expect(entries).toStrictEqual([expected(row)]);
  });

  it.each([
    ["no action", false],
    ["an action", true],
  ])("an onEvent that edits the entry changes nothing else (%s)", async (_label, withAction) => {
    const user = setupUser();
    const action = vi.fn();
    // `Object.assign` and `length` write through `readonly`, as a JavaScript app would.
    const spoil = (value: unknown) => {
      if (Array.isArray(value)) value.splice(0, value.length, "spoiled");
      else if (typeof value === "object" && value !== null) {
        for (const key of Object.keys(value)) Object.assign(value, { [key]: "spoiled" });
      }
    };
    render(
      <EventLogProvider
        typedValues
        onEvent={(entry) => {
          for (const value of [entry.value, entry.added, entry.removed]) spoil(value);
        }}
      >
        {row.render({ ...row.initial, ...(withAction && { [row.action]: action }) })}
      </EventLogProvider>,
    );
    await change(row, user);
    await flushTasks(2);
    expect(row.shown()).toBe(true);
    if (!withAction) return;
    expect(action).toHaveBeenCalledTimes(1);
    const [next, { added, removed }] = action.mock.calls[0]!;
    expect({
      // The entry of a date is its ISO string, what the action receives a Temporal object.
      value: row.needsTemporal ? String(next) : next,
      ...(added !== undefined && { added }),
      ...(removed !== undefined && { removed }),
    }).toStrictEqual(row.entry);
  });

  it("a controlled parent that does not adopt adds no entry", async () => {
    const user = setupUser();
    const { entries } = setup(row, row.controlled);
    await change(row, user);
    await flushTasks(2);
    expect(entries).toStrictEqual([expected(row)]);
    expect(row.shown()).toBe(false);
  });

  it("details.reject() adds no entry", async () => {
    const user = setupUser();
    const { entries } = setup(row, {
      ...row.initial,
      [row.action]: async (_next: unknown, details: { reject: () => void }) => {
        await Promise.resolve();
        details.reject();
      },
    });
    await change(row, user);
    await flushTasks(3);
    expect(entries).toHaveLength(1);
    expect(row.shown()).toBe(false);
  });

  it("disabled: nothing is logged", async () => {
    const user = setupUser();
    const { entries } = setup(row, { ...row.initial, disabled: true });
    await change(row, user).catch(() => {});
    await flushTasks(2);
    expect(entries).toEqual([]);
  });

  it("an unrelated pending action does not hold the change", async () => {
    const user = setupUser();
    const unrelated = unrelatedAction();
    const { entries } = setup(row, row.initial, <unrelated.Unrelated />);
    await unrelated.start(user);
    await change(row, user);
    await flushTasks(1);
    const seen = { busy: unrelated.busy(), shown: row.shown(), entries: entries.length };
    await unrelated.settle();
    expect(seen).toEqual({ busy: true, shown: true, entries: 1 });
  });

  it("a throwing onEvent goes to reportError and the change goes on", async () => {
    const user = setupUser();
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const error = new Error("log");
    render(
      <EventLogProvider
        onEvent={() => {
          throw error;
        }}
      >
        {row.render(row.initial)}
      </EventLogProvider>,
    );
    await change(row, user);
    await flushTasks(2);
    expect(reportError).toHaveBeenCalledWith(error);
    expect(row.shown()).toBe(true);
  });

  it("outside a provider and under an id-only one the change is the same", async () => {
    const user = setupUser();
    const { unmount } = render(<>{row.render(row.initial)}</>);
    await change(row, user);
    await flushTasks(2);
    expect(row.shown()).toBe(true);
    unmount();
    render(<EventLogProvider id="x">{row.render(row.initial)}</EventLogProvider>);
    await change(row, user);
    await flushTasks(2);
    expect(row.shown()).toBe(true);
  });

  if (row.reset !== undefined) {
    const reset = row.reset;
    it("a form reset is one 'platform' entry, and none when nothing changes", async () => {
      const user = setupUser();
      const { entries } = setup(row, row.initial);
      const form = screen.getByTestId<HTMLFormElement>("form");
      await act(async () => form.reset());
      await flushTasks(2);
      expect(entries).toEqual([]);
      await change(row, user);
      await flushTasks(2);
      await act(async () => form.reset());
      await flushTasks(2);
      expect(entries).toStrictEqual([expected(row), expected(row, "platform", reset)]);
    });
  }
});

describe("one entry per gesture (16.5)", () => {
  it("Slider: the entry of several thumbs is a copy of the tuple the action receives", async () => {
    const action = vi.fn();
    render(
      <EventLogProvider onEvent={(e) => (e.value as number[]).fill(0)}>
        <Slider.Root defaultValue={[10, 90]} valueCommitAction={action}>
          <Slider.Track>
            <Slider.Thumb index={0} aria-label="Low" data-testid="low" />
            <Slider.Thumb index={1} aria-label="High" />
          </Slider.Track>
        </Slider.Root>
      </EventLogProvider>,
    );
    const low = screen.getByRole<HTMLInputElement>("slider", { name: "Low" });
    await slide("low", "20");
    await flushTasks(2);
    expect(action.mock.calls.map(([next]) => next)).toEqual([[20, 90]]);
    expect(low.value).toBe("20");
  });

  it("Slider: a burst of steps between press and release is one entry; the actions' steps none", async () => {
    const steps = vi.fn();
    const entries: EventLogEntry[] = [];
    render(
      <EventLogProvider onEvent={(e) => entries.push(e)}>
        <Slider.Root defaultValue={[10, 90]} valueChangeAction={steps}>
          <Slider.Track>
            <Slider.Thumb index={0} aria-label="Low" data-testid="low" />
            <Slider.Thumb index={1} aria-label="High" />
          </Slider.Track>
        </Slider.Root>
      </EventLogProvider>,
    );
    await slide("low", "11", "12", "13");
    expect(steps).toHaveBeenCalledTimes(3);
    expect(entries.map((e) => e.value)).toEqual([[13, 90]]);
  });

  it("Slider and NumberField: the 'dismiss' step after a rejected commit has no entry", async () => {
    const user = setupUser();
    const steps = vi.fn();
    const entries: EventLogEntry[] = [];
    const refuse = (_: unknown, details: { reject: () => void }) => details.reject();
    render(
      <EventLogProvider onEvent={(e) => entries.push(e)}>
        <Slider.Root defaultValue={1} valueChangeAction={steps} valueCommitAction={refuse}>
          <Slider.Track>
            <Slider.Thumb aria-label="Volume" data-testid="volume" />
          </Slider.Track>
        </Slider.Root>
        <NumberField.Root defaultValue={1} valueChangeAction={steps} valueCommitAction={refuse}>
          <NumberField.Input aria-label="Seats" />
        </NumberField.Root>
      </EventLogProvider>,
    );
    await slide("volume", "5");
    await flushTasks(3);
    await user.click(screen.getByRole("textbox", { name: "Seats" }));
    await user.keyboard("{ArrowUp}");
    await flushTasks(3);
    const reasons = steps.mock.calls.map(([, d]) => (d as { reason: string }).reason);
    expect(reasons.filter((r) => r === "dismiss")).toHaveLength(2);
    expect(entries.map((e) => [e.component, e.reason])).toEqual([
      ["Slider", "activate"],
      ["NumberField", "activate"],
    ]);
  });

  it("TextField: typing logs nothing; the blur is one entry; an unchanged text none", async () => {
    const user = setupUser();
    const onEvent = vi.fn();
    render(
      <EventLogProvider onEvent={onEvent}>
        <TextField aria-label="Name" />
      </EventLogProvider>,
    );
    await user.type(screen.getByRole("textbox"), "Ada");
    expect(onEvent).not.toHaveBeenCalled();
    await user.tab();
    expect(onEvent).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("textbox"));
    await user.tab();
    expect(onEvent).toHaveBeenCalledTimes(1);
  });

  // An invalid draft is not dispatched (3.3.1), so there is no request to log.
  it.each(["with", "without"])("an invalid draft logs nothing %s a commit action", async (w) => {
    const user = setupUser();
    const entries: EventLogEntry[] = [];
    const action = w === "with" ? { valueCommitAction: vi.fn() } : {};
    render(
      <EventLogProvider onEvent={(e) => entries.push(e)}>
        <TextField aria-label="Code" pattern="[0-9]+" {...action} />
        <NumberField.Root max={5} {...action}>
          <NumberField.Input aria-label="Seats" />
        </NumberField.Root>
      </EventLogProvider>,
    );
    const code = screen.getByRole("textbox", { name: "Code" });
    const seats = screen.getByRole("textbox", { name: "Seats" });
    await user.type(code, "abc");
    await user.click(seats);
    await user.keyboard("77");
    await user.click(code);
    await flushTasks(2);
    await user.tab();
    await user.tab();
    await flushTasks(2);
    expect(code).toHaveAttribute("data-unsaved");
    expect(seats).toHaveAttribute("data-unsaved");
    expect(entries).toEqual([]);
  });

  it("details.keepDraft() adds no entry", async () => {
    const user = setupUser();
    const onEvent = vi.fn();
    render(
      <EventLogProvider onEvent={onEvent}>
        <TextField aria-label="Name" valueCommitAction={(_, d) => d.keepDraft("no")} />
      </EventLogProvider>,
    );
    await user.type(screen.getByRole("textbox"), "Ada");
    await user.tab();
    await flushTasks(2);
    expect(screen.getByRole("textbox")).toHaveAttribute("data-unsaved");
    expect(onEvent).toHaveBeenCalledTimes(1);
  });
});

describe("no entry (16.5)", () => {
  it("OTPField, a Combobox's text, TagGroup, FileUpload, Button and a toast log nothing", async () => {
    const user = setupUser();
    const onEvent = vi.fn();
    const removeAction = vi.fn();
    const completeAction = vi.fn();
    render(
      <EventLogProvider onEvent={onEvent} typedValues>
        <OTPField.Root length={6} completeAction={completeAction}>
          <OTPField.Input aria-label="Code" />
        </OTPField.Root>
        <Combobox.Root allowCustomValue>
          <Combobox.Input aria-label="Drink" />
        </Combobox.Root>
        <TagGroup.Root removeAction={removeAction}>
          <TagGroup.List aria-label="Tags">
            <TagGroup.Tag value="a">
              A <TagGroup.Remove aria-label="Remove A" />
            </TagGroup.Tag>
          </TagGroup.List>
        </TagGroup.Root>
        <FileUpload.Root uploadAction={() => "id"}>
          <FileUpload.Trigger>Choose</FileUpload.Trigger>
          <FileUpload.List>
            {({ items }) =>
              items.map((item) => (
                <FileUpload.Item key={item.id} item={item}>
                  <FileUpload.Remove aria-label="Remove file" />
                </FileUpload.Item>
              ))
            }
          </FileUpload.List>
        </FileUpload.Root>
        <Button action={() => {}}>Save</Button>
        <Toast.Viewport>
          {({ toasts }) =>
            toasts.map((t) => (
              <Toast.Root key={t.id} toast={t}>
                <Toast.Title />
              </Toast.Root>
            ))
          }
        </Toast.Viewport>
      </EventLogProvider>,
    );
    await user.click(screen.getByRole("textbox", { name: "Code" }));
    await user.keyboard("123456");
    await user.click(screen.getByRole("combobox", { name: "Drink" }));
    await user.keyboard("te");
    // The popup's own `open` request; the text has none.
    expect(onEvent.mock.calls.filter(([e]) => e.state !== "open")).toEqual([]);
    onEvent.mockClear();
    await user.click(screen.getByRole("button", { name: "Remove A" }));
    onEvent.mockClear();
    await pick([textFile("a.txt")]);
    await user.click(screen.getByRole("button", { name: "Remove file" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    let id = "";
    await act(async () => {
      id = toast({ title: "Saved" });
    });
    await act(async () => toast.dismiss(id));
    await flushTasks(2);
    expect(completeAction).toHaveBeenCalled();
    expect(removeAction).toHaveBeenCalled();
    expect(onEvent).not.toHaveBeenCalled();
  });

  it("a controlled parent changing its prop, and a pick of the selected option", async () => {
    const user = setupUser();
    const onEvent = vi.fn();
    const ui = (value: string) => (
      <EventLogProvider onEvent={onEvent}>
        <Listbox.Root value={value}>
          <Listbox.List aria-label="Size">
            <Listbox.Option value="s">S</Listbox.Option>
            <Listbox.Option value="m">M</Listbox.Option>
          </Listbox.List>
        </Listbox.Root>
      </EventLogProvider>
    );
    const { rerender } = render(ui("s"));
    rerender(ui("m"));
    await user.click(screen.getByRole("option", { name: "M" }));
    expect(onEvent).not.toHaveBeenCalled();
  });

  it("neither an action that calls reject() nor one that throws adds an entry for the outcome", async () => {
    const user = setupUser();
    const onEvent = vi.fn();
    const errors = errorProbe();
    const error = new Error("save failed");
    render(
      <ErrorWatch probe={errors}>
        <EventLogProvider onEvent={onEvent}>
          <Toggle pressedChangeAction={(_, d) => d.reject()}>Bold</Toggle>
          <Toggle pressedChangeAction={() => Promise.reject(error)}>Italic</Toggle>
        </EventLogProvider>
      </ErrorWatch>,
    );
    await user.click(screen.getByRole("button", { name: "Bold" }));
    await flushTasks(2);
    expect(onEvent).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Italic" }));
    await flushTasks(2);
    expect(onEvent).toHaveBeenCalledTimes(2);
    expectReported(errors, error);
  });
});
