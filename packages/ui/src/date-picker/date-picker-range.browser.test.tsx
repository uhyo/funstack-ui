// A range in a DatePicker with a real pointer, keys and popover (design/components/date-picker.md 5).
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mouse } from "../__tests__/browser-commands.js";
import { leaveActEnvironment, onCleanup, sleep } from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { deferred } from "../__tests__/helpers.js";
import { Calendar } from "../calendar/index.js";
import { Field } from "../field/index.js";
import { Form } from "../form/index.js";
import type { DateRange, DateRangeLike } from "../internal/date/date-like.js";
import { DatePicker } from "./index.js";
import type { DatePickerRootRangeProps } from "./index.js";

const q = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.querySelector<T>(`[data-testid="${id}"]`)!;
const input = (id: "start" | "end") => q<HTMLInputElement>(id);
const shown = () => [input("start").value, input("end").value];
const isOpen = () => q("popup")?.matches(":popover-open") ?? false;
const opened = () => expect.poll(isOpen).toBe(true);
const closed = () => expect.poll(isOpen).toBe(false);
const at = () => {
  const active = document.activeElement!;
  return active.getAttribute("data-testid") ?? active.getAttribute("aria-label") ?? active.tagName;
};
const label = (n: number, weekday: string) => `${weekday}, January ${n}, 2027`;
const WED20 = label(20, "Wednesday");
const FRI22 = label(22, "Friday");
const day = (name: string) => document.querySelector(`td[aria-label="${name}"]`)!;

const save = vi.fn((_next: DateRange | null) => {});
const calls = () => save.mock.calls.map(([next]) => next && `${next.start}/${next.end}`);
beforeEach(() => void save.mockClear());

function Picker({
  keepsFocus = false,
  ...props
}: Partial<DatePickerRootRangeProps> & {
  /** As Safari on a Mac: a press on the button moves no focus. */
  readonly keepsFocus?: boolean;
}) {
  return (
    <DatePicker.Root
      locale="en-US"
      today="2027-01-05"
      defaultValue={{ start: "2027-01-10", end: "2027-01-14" }}
      startName="from"
      endName="to"
      valueChangeAction={save}
      data-testid="root"
      style={{ width: 400, marginTop: 20 }}
      {...props}
      selectionMode="range"
    >
      <DatePicker.Input range="start" aria-label="First night" data-testid="start" />
      <DatePicker.Input range="end" aria-label="Last night" data-testid="end" />
      <DatePicker.Trigger
        data-testid="trigger"
        onMouseDown={(event) => keepsFocus && event.preventDefault()}
      />
      <DatePicker.Popup data-testid="popup" style={{ margin: 0 }}>
        <DatePicker.Calendar>
          <Calendar.Heading />
          <Calendar.Next data-testid="next">n</Calendar.Next>
          <Calendar.Grid />
        </DatePicker.Calendar>
      </DatePicker.Popup>
    </DatePicker.Root>
  );
}

async function mount(ui: ReactNode): Promise<void> {
  onCleanup(leaveActEnvironment());
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  onCleanup(() => {
    root.unmount();
    host.remove();
  });
  root.render(ui);
  await expect.poll(() => q("trigger")).not.toBeNull();
  await sleep(50);
}
async function press(element: Element, times = 1): Promise<void> {
  const box = element.getBoundingClientRect();
  const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
  await mouse.move(x, y);
  for (let i = 0; i < times; i++) {
    await mouse.down(x, y);
    await mouse.up(x, y);
  }
}
async function write(id: "start" | "end", text: string): Promise<void> {
  await user.click(input(id));
  input(id).select();
  await user.keyboard(text);
}
const alone = { defaultValue: null };

describe("DatePicker, a range in an engine", () => {
  it.each(["start", "end"] as const)(
    "opened by key from the %s input: two picks by key, and the focus returns there",
    async (from) => {
      await mount(<Picker />);
      await user.click(input(from));
      await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
      await opened();
      await expect.poll(at).toBe(label(10, "Sunday"));
      await user.keyboard("{ArrowRight}{Enter}");
      await expect.poll(shown).toEqual(["01/11/2027", ""]);
      expect(isOpen()).toBe(true);
      await user.keyboard("{ArrowRight}{ArrowRight}{Enter}");
      await closed();
      expect(calls()).toEqual(["2027-01-11/2027-01-13"]);
      expect(at()).toBe(from);
      expect(shown()).toEqual(["01/11/2027", "01/13/2027"]);
    },
  );

  it("two presses, and the focus is on the Trigger", async () => {
    await mount(<Picker />);
    await press(q("trigger"));
    await opened();
    await press(day(FRI22));
    await expect.poll(shown).toEqual(["01/22/2027", ""]);
    await press(day(WED20));
    await closed();
    expect(calls()).toEqual(["2027-01-20/2027-01-22"]);
    expect(at()).toBe("trigger");
  });

  it("the first Escape takes the first pick back, the second closes", async () => {
    await mount(<Picker />);
    await user.click(input("end"));
    await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
    await opened();
    await press(day(WED20));
    await expect.poll(shown).toEqual(["01/20/2027", ""]);
    await user.keyboard("{Escape}");
    await expect.poll(shown).toEqual(["01/10/2027", "01/14/2027"]);
    await sleep(100);
    expect(isOpen()).toBe(true);
    await user.keyboard("{Escape}");
    await closed();
    expect(at()).toBe("end");
    expect(calls()).toEqual([]);
  });

  it("a press on the end input after the first pick: the popup closes, the start stays, the end is typed", async () => {
    await mount(<Picker />);
    await press(q("trigger"));
    await opened();
    await press(day(WED20));
    await expect.poll(shown).toEqual(["01/20/2027", ""]);
    // The popup lies under the inputs, which stay free.
    await press(input("end"));
    await closed();
    expect(at()).toBe("end");
    await user.keyboard("1/22/2027{Enter}");
    await expect.poll(calls).toEqual(["2027-01-20/2027-01-22"]);
  });

  it("a double click on a day is a range of one day", async () => {
    await mount(<Picker />);
    await press(q("trigger"));
    await opened();
    await press(day(WED20), 2);
    await closed();
    expect(calls()).toEqual(["2027-01-20/2027-01-20"]);
  });

  // Not in jsdom: the deferred render that ends the adoption does not come under `act`.
  it("a kept range that the parent adopts is no draft any more", async () => {
    let set: (range: DateRangeLike) => void = () => {};
    function Parent() {
      const [value, setValue] = useState<DateRangeLike>({
        start: "2027-01-10",
        end: "2027-01-14",
      });
      useEffect(() => void (set = setValue), []);
      return <Picker value={value} valueChangeAction={(_next, details) => details.keepDraft()} />;
    }
    await mount(<Parent />);
    await write("end", "1/20/2027");
    await user.keyboard("{Enter}");
    await expect.poll(() => q("root").hasAttribute("data-unsaved")).toBe(true);
    set({ start: "2027-01-10", end: "2027-01-20" });
    await expect.poll(() => q("root").hasAttribute("data-unsaved")).toBe(false);
    await sleep(100);
    set({ start: "2027-01-10", end: "2027-01-21" });
    await expect.poll(shown).toEqual(["01/10/2027", "01/21/2027"]);
  });

  // The save ends when the row says so: with a timer, a slow machine has it fail before the typing (#387).
  describe.each(["typed", "picked"])("the save of a %s end fails", (how) => {
    it.each([
      // With no draft open, the pair is the saved one again.
      ["before the start has the focus", 0, "01/14/2027"],
      ["with only the focus in the start", 1, "01/14/2027"],
      // With one, nothing that the inputs show changes, and leaving requests both.
      ["after one key in the start", 2, "01/20/2027"],
      ["in the middle of the typing", 3, "01/20/2027"],
      ["when the start is typed", 4, "01/20/2027"],
    ])("%s", async (_when, moment, end) => {
      const save = deferred();
      const action = vi.fn(async (_next: DateRange | null, details: { reject: () => void }) => {
        if (action.mock.calls.length > 1) return;
        await save.promise;
        details.reject();
      });
      await mount(
        <>
          <Picker valueChangeAction={action} />
          <button data-testid="after">After</button>
        </>,
      );
      if (how === "typed") {
        await write("end", "1/20/2027");
        await user.keyboard("{Enter}");
      } else {
        await press(q("trigger"));
        await opened();
        await press(day(label(10, "Sunday")));
        await press(day(WED20));
        await closed();
      }
      const steps = [
        async () => {
          await user.click(input("start"));
          input("start").select();
        },
        () => user.keyboard("1"),
        () => user.keyboard("/1"),
        () => user.keyboard("2/2027"),
      ];
      for (const step of steps.slice(0, moment)) await step();
      expect(shown()[1]).toBe("01/20/2027");
      expect(q("root").hasAttribute("data-pending")).toBe(true);
      save.resolve();
      await expect.poll(() => q("root").hasAttribute("data-pending")).toBe(false);
      await expect.poll(() => shown()[1]).toBe(end);
      for (const step of steps.slice(moment)) await step();
      expect(shown()).toEqual(["1/12/2027", end]);
      expect(action).toHaveBeenCalledTimes(1);
      await user.click(q("after"));
      await expect.poll(() => action.mock.calls.length).toBe(2);
      const [next] = action.mock.calls[1]!;
      expect(`${next!.start}/${next!.end}`).toBe(
        end === "01/14/2027" ? "2027-01-12/2027-01-14" : "2027-01-12/2027-01-20",
      );
      await expect.poll(shown).toEqual(["01/12/2027", end]);
    });
  });

  // Not in jsdom, as above.
  it("the half of a failed save is no draft once the parent gives its date", async () => {
    const save = deferred();
    let set: (range: DateRangeLike) => void = () => {};
    function Parent() {
      const [value, setValue] = useState<DateRangeLike>({
        start: "2027-01-10",
        end: "2027-01-14",
      });
      useEffect(() => void (set = setValue), []);
      return (
        <Picker
          value={value}
          valueChangeAction={async (_next, details) => {
            await save.promise;
            details.reject();
          }}
        />
      );
    }
    await mount(<Parent />);
    await write("end", "1/20/2027");
    await user.keyboard("{Enter}");
    await write("start", "1/12/2027");
    save.resolve();
    await expect.poll(() => q("root").hasAttribute("data-unsaved")).toBe(true);
    set({ start: "2027-01-10", end: "2027-01-20" });
    await expect.poll(() => q("root").hasAttribute("data-unsaved")).toBe(false);
    await sleep(100);
    set({ start: "2027-01-10", end: "2027-01-21" });
    await expect.poll(shown).toEqual(["1/12/2027", "01/21/2027"]);
  });

  describe("in a Field", () => {
    const Stay = (props: Parameters<typeof Picker>[0]) => (
      <Form.Root data-testid="form" autoReset={false} action={() => {}}>
        <Field.Root>
          <Field.Label>Stay</Field.Label>
          <Picker {...props} />
          <Field.Error data-testid="error" />
        </Field.Root>
        <button data-testid="submit">Send</button>
      </Form.Root>
    );
    const error = () => q("error")?.textContent ?? null;

    it("one date alone: no error on the way to the other input, one after it, none when it is there", async () => {
      await mount(<Stay {...alone} />);
      await write("start", "1/20/2027");
      await user.keyboard("{Tab}");
      expect(at()).toBe("end");
      await user.keyboard("x{Backspace}{Shift>}{Tab}{/Shift}");
      expect(at()).toBe("start");
      await sleep(100);
      expect(error()).toBeNull();
      await user.keyboard("{Tab}{Tab}");
      expect(at()).toBe("trigger");
      await sleep(100);
      expect(error()).toBeNull();
      await user.keyboard("{Tab}");
      await expect.poll(error).not.toBeNull();
      expect(input("end").getAttribute("aria-invalid")).toBe("true");
      expect(input("start").getAttribute("aria-invalid")).toBe("false");
      await write("end", "1/22/2027");
      await user.keyboard("{Enter}");
      await expect.poll(error).toBeNull();
      expect(calls()).toEqual(["2027-01-20/2027-01-22"]);
    });

    it.each([false, true])(
      "a start typed, then the calendar (the press keeps the focus: %s): no error, and one pick is enough",
      async (keepsFocus) => {
        await mount(<Stay {...alone} keepsFocus={keepsFocus} />);
        await write("start", "1/20/2027");
        await press(q("trigger"));
        await opened();
        await expect.poll(at).toBe(WED20);
        await sleep(100);
        expect(error()).toBeNull();
        await press(day(FRI22));
        await closed();
        expect(calls()).toEqual(["2027-01-20/2027-01-22"]);
        expect(error()).toBeNull();
      },
    );

    it("a submission with one date is refused, and the empty input has the focus", async () => {
      const submitted = vi.fn();
      document.addEventListener("submit", submitted);
      onCleanup(() => document.removeEventListener("submit", submitted));
      await mount(<Stay {...alone} />);
      await write("start", "1/20/2027");
      await press(q("submit"));
      await expect.poll(error).not.toBeNull();
      await expect.poll(at).toBe("end");
      expect(submitted).not.toHaveBeenCalled();
      await user.keyboard("1/22/2027");
      await press(q("submit"));
      await expect.poll(() => submitted.mock.calls.length).toBe(1);
      const data = new FormData(q<HTMLFormElement>("form"));
      expect([data.get("from"), data.get("to")]).toEqual(["2027-01-20", "2027-01-22"]);
    });

    it("required, passed through once: still no error on the way to the other input", async () => {
      await mount(<Stay {...alone} required />);
      await user.click(input("start"));
      await user.keyboard("{Tab}{Tab}{Tab}");
      await sleep(100);
      expect(error()).toBeNull();
      await write("start", "1/20/2027");
      await user.keyboard("{Tab}x{Backspace}{Shift>}{Tab}{/Shift}");
      expect(at()).toBe("start");
      await sleep(100);
      expect(error()).toBeNull();
    });

    it("required, typed and cleared again: no error in the field, one after it", async () => {
      await mount(<Stay {...alone} required />);
      await write("start", "1/20/2027");
      await user.keyboard("{Tab}{Shift>}{Tab}{/Shift}");
      input("start").select();
      await user.keyboard("{Backspace}{Tab}{Tab}");
      expect(at()).toBe("trigger");
      await sleep(100);
      expect(error()).toBeNull();
      await user.keyboard("{Tab}");
      await expect.poll(error).not.toBeNull();
      expect(input("start").getAttribute("aria-invalid")).toBe("true");
      await write("start", "1/20/2027");
      await user.keyboard("{Tab}1/22/2027{Enter}");
      await expect.poll(error).toBeNull();
      expect(calls()).toEqual(["2027-01-20/2027-01-22"]);
    });

    it("a server error under `endName`: the end has the focus, and a pick makes the form go again", async () => {
      const sent: unknown[] = [];
      await mount(
        <Form.Root
          autoReset={false}
          action={async (data) => {
            sent.push([data.get("from"), data.get("to")]);
            await sleep(20);
            return sent.length === 1 ? { errors: { to: "Full" } } : undefined;
          }}
        >
          <Field.Root>
            <Picker />
            <Field.Error data-testid="error" />
          </Field.Root>
          <button data-testid="submit">Send</button>
        </Form.Root>,
      );
      await press(q("submit"));
      await expect.poll(error).toBe("Full");
      await expect.poll(at).toBe("end");
      expect(input("end").getAttribute("aria-invalid")).toBe("true");
      await press(q("trigger"));
      await opened();
      await press(day(WED20));
      await expect.poll(error).toBeNull();
      await press(day(FRI22));
      await closed();
      await press(q("submit"));
      await expect.poll(() => sent.at(-1)).toEqual(["2027-01-20", "2027-01-22"]);
      expect(error()).toBeNull();
    });

    it("an end before the start has the browser's message for `min`", async () => {
      await mount(<Stay />);
      await write("start", "1/20/2027");
      await press(q("submit"));
      await expect.poll(error).not.toBeNull();
      expect(input("end").validity.valid).toBe(false);
      const probe = Object.assign(document.createElement("input"), {
        type: "date",
        min: "2027-01-20",
        value: "2027-01-14",
      });
      expect(error()).toBe(probe.validationMessage);
      expect(calls()).toEqual([]);
    });
  });
});
